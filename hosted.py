"""Single-owner web deployment of the Socialfren test server."""
import hmac
import os

from flask import Response, redirect, request, send_from_directory

from server import ASSETS_DIR, app

app.secret_key = os.environ["SECRET_KEY"]
password = os.environ["GAME_PASSWORD"].encode()
if not app.secret_key or not password:
    raise RuntimeError("Set SECRET_KEY and GAME_PASSWORD before starting the web server.")
app.config.update(SESSION_COOKIE_SECURE=True, SESSION_COOKIE_HTTPONLY=True, SESSION_COOKIE_SAMESITE="Lax")


@app.before_request
def require_owner():
    if request.path == "/healthz":
        return "", 204
    auth = request.authorization
    if not (auth and auth.type == "basic" and auth.username == "socialfren"
            and hmac.compare_digest((auth.password or "").encode(), password)):
        return Response(status=401, headers={"WWW-Authenticate": 'Basic realm="Socialfren"'})
    if request.endpoint == "play":
        return redirect("/ruffle.html")
    if request.endpoint == "static_assets_loader":
        return send_from_directory(ASSETS_DIR, request.view_args["path"])


@app.route("/player/<path:filename>")
def player_runtime(filename):
    return send_from_directory("web-player", filename)


@app.context_processor
def local_player_script():
    return {"player_script": "/player/ruffle.js"}
