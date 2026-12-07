"""Single-owner web deployment of the Socialfren test server."""
import hmac
import json
import os
from datetime import timedelta

from flask import redirect, render_template, render_template_string, request, send_from_directory, session

from server import ASSETS_DIR, app, timestamp_now
from sessions import all_saves_userid, fb_friends_str

password = os.environ.get("GAME_PASSWORD", "").encode()
secret_key = os.environ.get("SECRET_KEY") or os.environ.get("GAME_PASSWORD")
if not password or not secret_key:
    raise RuntimeError("Set GAME_PASSWORD in the Render environment before starting the web server.")
app.secret_key = secret_key
app.config.update(SESSION_COOKIE_SECURE=True, SESSION_COOKIE_HTTPONLY=True, SESSION_COOKIE_SAMESITE="Lax")
app.permanent_session_lifetime = timedelta(days=30)


@app.before_request
def require_owner():
    if request.path == "/healthz":
        return "", 204
    if request.endpoint == "host_login":
        return None
    if not session.get("host_authenticated"):
        if request.path == "/":
            return render_template_string(
                """<!doctype html>
<html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Entrar a Socialfren</title>
<style>
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#142016;color:#f7f4e9;font:16px Arial,sans-serif}
main{width:min(360px,calc(100% - 40px));padding:30px;border:1px solid #60734b;border-radius:14px;background:#202d20;box-sizing:border-box}
h1{font-size:24px;margin:0 0 10px}p{color:#d0d5c8}input,button{box-sizing:border-box;width:100%;padding:12px;margin-top:12px;border-radius:8px;font-size:16px}
input{border:1px solid #82906e;background:#121a13;color:white}button{border:0;background:#d7b85a;color:#211d10;font-weight:bold;cursor:pointer}
</style>
<main><h1>Socialfren</h1><p>Escribe la contraseña configurada para este servidor.</p>
<form method="post" action="/host-login"><input type="password" name="password" placeholder="Contraseña" required autofocus>
<button type="submit">Entrar</button></form></main></html>"""
            )
        return redirect("/")
    session.permanent = True
    if request.endpoint == "play":
        return redirect("/ruffle.html")
    if request.endpoint == "static_assets_loader":
        return send_from_directory(ASSETS_DIR, request.view_args["path"])


@app.route("/host-login", methods=["POST"])
def host_login():
    submitted_password = request.form.get("password", "").encode()
    if not hmac.compare_digest(submitted_password, password):
        return redirect("/")
    session["host_authenticated"] = True
    return redirect("/")


@app.route("/player/<path:filename>")
def player_runtime(filename):
    return send_from_directory("web-player", filename)


@app.context_processor
def local_player_script():
    return {"player_script": "/player/ruffle.js"}


@app.route("/awayfl-frame.html")
def awayfl_frame():
    userid = session.get("USERID")
    if userid not in all_saves_userid():
        return redirect("/")
    game_version = session.get("GAMEVERSION", "SocialEmpires0926bsec.swf")
    if game_version not in {"SocialEmpires0926bsec.swf", "SocialEmpires1.1.5sec.swf", "SocialEmpires1.4.07sec.swf"}:
        return "Versión no disponible para AwayFL.", 400
    return render_template(
        "awayfl.html", userid=userid, game_version=game_version,
        server_time=timestamp_now(), friends=json.dumps(fb_friends_str(userid)),
    )


@app.route("/away-player/<path:filename>")
def away_player_runtime(filename):
    return send_from_directory("away-player", filename)
