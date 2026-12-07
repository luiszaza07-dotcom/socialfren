print (" [+] Loading basics...")
import os
import json
import urllib
if os.name == 'nt':
    os.system("color")
    os.system("title Social Empires Server")
else:
    import sys
    sys.stdout.write("\x1b]2;Social Empires Server\x07")

print (" [+] Loading game config...")
from get_game_config import get_game_config, patch_game_config

print (" [+] Loading players...")
from get_player_info import get_player_info, get_neighbor_info
from sessions import load_saved_villages, all_saves_userid, all_saves_info, save_info, new_village, fb_friends_str, ensure_troll_tutorial_completed
load_saved_villages()

print (" [+] Loading server...")
from flask import Flask, render_template, send_from_directory, request, redirect, session
from flask.debughelpers import attach_enctype_error_multidict
from command import command
from engine import timestamp_now
from version import version_name
from constants import Constant
from quests import get_quest_map
from bundle import ASSETS_DIR, STUB_DIR, TEMPLATES_DIR, BASE_DIR

host = '127.0.0.1'
port = 5050

app = Flask(__name__, template_folder=TEMPLATES_DIR)

print (" [+] Configuring server routes...")

##########
# ROUTES #
##########

## PAGES AND RESOURCES

@app.route("/", methods=['GET', 'POST'])
def login():
    # Reload saves. Allows saves modification without server reset
    load_saved_villages()
    # If logging in, set session USERID, and go to play
    if request.method == 'POST':
        userid = request.form.get('USERID', '')
        gameversion = request.form.get('GAMEVERSION', 'SocialEmpires0926bsec.swf')
        if 'EMPIRE_NAME' in request.form:
            name = request.form['EMPIRE_NAME'].strip().casefold()
            matches = [
                save['userid'] for save in all_saves_info()
                if name and save['name'].strip().casefold() == name
            ]
            if len(matches) != 1:
                session['empire_login_error'] = (
                    'Hay varias aldeas con ese nombre. Elige la tuya en la lista.'
                    if matches else 'No encontramos una aldea guardada con ese nombre.'
                )
                return redirect("/")
            userid = matches[0]
        if userid not in all_saves_userid():
            return redirect("/")
        session['USERID'] = userid
        session['GAMEVERSION'] = gameversion
        session.permanent = True
        print("[LOGIN] USERID:", userid)
        print("[LOGIN] GAMEVERSION:", gameversion)
        return redirect("/play.html")
    # Login page
    if request.method == 'GET':
        saves_info = all_saves_info()
        current_userid = session.get('USERID')
        current_save = None
        if current_userid in all_saves_userid():
            current_save = save_info(current_userid)
        else:
            session.pop('USERID', None)
            session.pop('GAMEVERSION', None)
        return render_template("login.html", saves_info=saves_info, current_save=current_save, version=version_name, login_error=session.pop('empire_login_error', None))

@app.route("/switch-empire.html")
def switch_empire():
    session.pop('USERID', None)
    session.pop('GAMEVERSION', None)
    return redirect("/")

@app.route("/play.html")
def play():
    print(session)

    if 'USERID' not in session:
        return redirect("/")
    if 'GAMEVERSION' not in session:
        return redirect("/")

    if session['USERID'] not in all_saves_userid():
        return redirect("/")
    
    USERID = session['USERID']
    ensure_troll_tutorial_completed(USERID)
    GAMEVERSION = session['GAMEVERSION']
    print("[PLAY] USERID:", USERID)
    print("[PLAY] GAMEVERSION:", GAMEVERSION)
    return render_template("play.html", save_info=save_info(USERID), serverTime=timestamp_now(), friendsInfo=fb_friends_str(USERID), version=version_name, GAMEVERSION=GAMEVERSION, SERVERIP=host)

@app.route("/ruffle.html")
def ruffle():
    print(session)

    if 'USERID' not in session:
        return redirect("/")
    if 'GAMEVERSION' not in session:
        return redirect("/")

    if session['USERID'] not in all_saves_userid():
        return redirect("/")
    
    USERID = session['USERID']
    ensure_troll_tutorial_completed(USERID)
    GAMEVERSION = session['GAMEVERSION']
    print("[RUFFLE] USERID:", USERID)
    print("[RUFFLE] GAMEVERSION:", GAMEVERSION)
    return render_template("ruffle.html", save_info=save_info(USERID), serverTime=timestamp_now(), version=version_name, GAMEVERSION=GAMEVERSION, SERVERIP=host)


@app.route("/engine-preview.html")
def engine_preview():
    """Show the in-progress HTML5 renderer using this logged-in player's save."""
    if 'USERID' not in session or session['USERID'] not in all_saves_userid():
        return redirect("/")

    USERID = session['USERID']
    response = get_player_info(USERID)
    map_data = response.get("map", {})
    map_item_ids = {str(row[0]) for row in map_data.get("items", []) if row}
    map_item_ids.add("1000")
    map_race = str(map_data.get("race", "h"))
    all_items = get_game_config().get("items", [])
    trained_ids = {
        str(item.get("trains", "0"))
        for item in all_items
        if str(item.get("race", "")) == map_race and str(item.get("trains", "0")) not in ("", "0")
    }
    public_fields = (
        "id", "name", "type", "race", "in_store", "category_id", "subcategory_id",
        "subcat_functional", "img_name", "width", "height", "cost", "cost_type",
        "collect", "collect_type", "collect_xp", "activation", "attack", "defense",
        "life", "velocity", "attack_range", "attack_interval", "population",
        "trains", "upgrades_to", "min_level", "unit_capacity",
    )
    catalog = [
        {key: item.get(key) for key in public_fields}
        for item in all_items
        if str(item.get("type", "")) in ("b", "u")
        and str(item.get("race", "")) in (map_race, "n", "e", "t")
        and (
            str(item.get("in_store", "0")) not in ("", "0")
            or str(item.get("id")) in map_item_ids
            or str(item.get("id")) in trained_ids
        )
    ]
    catalog_ids = {str(item["id"]) for item in catalog}
    catalog_ids.update(map_item_ids)
    definitions = {
        str(item.get("id")): {key: item.get(key) for key in public_fields}
        for item in all_items
        if str(item.get("id")) in catalog_ids
    }
    # The replacement renderer only needs the public player/map portion of this response.
    preview_data = {
        "playerInfo": response.get("playerInfo", {}),
        "map": response.get("map", {}),
    }
    return render_template(
        "engine-preview.html",
        save_info=save_info(USERID),
        preview_data=preview_data,
        definitions=definitions,
        catalog=catalog,
    )


@app.route("/engine-command", methods=["POST"])
def engine_command():
    """Apply a small set of normal game orders from the HTML5 engine."""
    if "USERID" not in session or session["USERID"] not in all_saves_userid():
        return ({"error": "Inicia sesión para usar el motor nuevo."}, 401)

    user_id = session["USERID"]
    body = request.get_json(silent=True) or {}
    action = str(body.get("action", ""))
    try:
        response = get_player_info(user_id)
        map_data = response.get("map", {})
        town_id = int(map_data.get("id", 0))
        items = get_game_config().get("items", [])
        by_id = {int(item["id"]): item for item in items if str(item.get("id", "")).isdigit()}
        saved_items = map_data.get("items", [])
        item_id = int(body.get("item_id", 0))
        x = int(body.get("x", 0))
        y = int(body.get("y", 0))
        definition = by_id.get(item_id)

        def reject(message, status=400):
            return ({"error": message}, status)

        def saved_at(item_x, item_y, wanted_id=None):
            return next((row for row in saved_items
                if len(row) >= 3 and int(row[1]) == item_x and int(row[2]) == item_y
                and (wanted_id is None or int(row[0]) == wanted_id)), None)

        def has_funds(item):
            cost = int(float(item.get("cost", 0) or 0))
            kind = str(item.get("cost_type", ""))
            field = {"g": "coins", "w": "wood", "s": "stone", "f": "food"}.get(kind)
            if kind == "c":
                return int(response.get("playerInfo", {}).get("cash", 0) or 0) >= cost
            return field is not None and int(map_data.get(field, 0) or 0) >= cost

        def footprint_clear(item, px, py, moving=None):
            width = max(1, int(float(item.get("width", 1) or 1)))
            height = max(1, int(float(item.get("height", 1) or 1)))
            cells = [(cx, cy) for cy in range(py - height + 1, py + 1)
                     for cx in range(px - width + 1, px + 1)]
            expansions = {int(value) for value in map_data.get("expansions", [])}
            for cx, cy in cells:
                if cx < 0 or cy < 0 or cx >= 100 or cy >= 100:
                    return False
                expansion = (cx // 20) + 5 * (cy // 20) + 1
                if expansion not in expansions:
                    return False
            for row in saved_items:
                if len(row) < 3 or (moving is not None and row is moving):
                    continue
                other = by_id.get(int(row[0]))
                if not other:
                    continue
                ow = max(1, int(float(other.get("width", 1) or 1)))
                oh = max(1, int(float(other.get("height", 1) or 1)))
                for cx, cy in cells:
                    if int(row[1]) - ow + 1 <= cx <= int(row[1]) and int(row[2]) - oh + 1 <= cy <= int(row[2]):
                        return False
            return True

        if not definition:
            return reject("No encontramos ese objeto en el catálogo.")
        if action == "build":
            if str(definition.get("type")) != "b" or str(definition.get("race")) != str(map_data.get("race", "h")):
                return reject("Ese edificio no pertenece a esta aldea.")
            if str(definition.get("in_store", "0")) in ("", "0") or not has_funds(definition):
                return reject("El edificio no está disponible o faltan recursos.")
            if not footprint_clear(definition, x, y):
                return reject("El espacio está ocupado o queda fuera de tu terreno.")
            cmd, args = Constant.CMD_BUY, [item_id, x, y, 0, town_id, 0, 1, "b"]
        elif action == "train":
            building_x, building_y = int(body.get("building_x", -1)), int(body.get("building_y", -1))
            building_id = int(body.get("building_id", 0))
            building_row = saved_at(building_x, building_y, building_id)
            building = by_id.get(building_id)
            if not building_row or not building or str(building.get("type")) != "b":
                return reject("Selecciona un cuartel válido antes de entrenar.")
            if str(definition.get("type")) != "u" or str(definition.get("race")) != str(map_data.get("race", "h")):
                return reject("Esa unidad no pertenece a esta aldea.")
            if str(building.get("trains", "0")) != str(item_id) or not has_funds(definition):
                return reject("Este edificio no entrena esa unidad o faltan recursos.")
            if not footprint_clear(definition, x, y):
                return reject("El lugar de salida está ocupado o fuera de tu terreno.")
            cmd, args = Constant.CMD_BUY, [item_id, x, y, 0, town_id, 0, 1, "u"]
        elif action == "move":
            old_x, old_y = int(body.get("from_x", -1)), int(body.get("from_y", -1))
            row = saved_at(old_x, old_y, item_id)
            if not row:
                return reject("No encontramos la unidad en la posición seleccionada.")
            if not footprint_clear(definition, x, y, moving=row):
                return reject("El destino está ocupado o fuera de tu terreno.")
            cmd, args = Constant.CMD_MOVE, [old_x, old_y, item_id, x, y, 0, town_id, "HTML5"]
        elif action == "collect":
            row = saved_at(x, y, item_id)
            if not row or int(float(definition.get("collect", 0) or 0)) <= 0:
                return reject("Este objeto no tiene recursos para recoger.")
            cmd, args = Constant.CMD_COLLECT, [x, y, town_id, item_id, 0, 1, 0]
        elif action == "rotate":
            row = saved_at(x, y, item_id)
            if not row:
                return reject("No encontramos ese objeto en el mapa.")
            orientation = (int(row[3] if len(row) > 3 else 0) + 1) % 4
            cmd, args = Constant.CMD_ORIENT, [x, y, orientation, town_id]
        elif action == "sell":
            row = saved_at(x, y, item_id)
            if not row:
                return reject("No encontramos ese objeto en el mapa.")
            cmd, args = Constant.CMD_SELL, [x, y, item_id, town_id, 0, "HTML5"]
        else:
            return reject("Esa orden todavía no está disponible en el motor nuevo.")
        command(user_id, {
            "ts": timestamp_now(), "first_number": 0, "accessToken": "html5",
            "tries": 0, "publishActions": 1, "commands": [{"cmd": cmd, "args": args}],
        })
        return ({"ok": True}, 200)
    except (TypeError, ValueError, KeyError, IndexError) as error:
        return ({"error": "No se pudo aplicar la orden: " + str(error)}, 400)


@app.route("/new.html")
def new():
    session['USERID'] = new_village()
    session['GAMEVERSION'] = "SocialEmpires0926bsec.swf"
    session.permanent = True
    return redirect("play.html")

@app.route("/new-troll.html")
def new_troll():
    session['USERID'] = new_village("t")
    session['GAMEVERSION'] = "SocialEmpires0926bsec.swf"
    session.permanent = True
    return redirect("play.html")

@app.route("/crossdomain.xml")
def crossdomain():
    return send_from_directory(STUB_DIR, "crossdomain.xml")

@app.route("/img/<path:path>")
def images(path):
    return send_from_directory(TEMPLATES_DIR + "/img", path)

@app.route("/engine-assets/<path:path>")
def engine_assets(path):
    return send_from_directory(os.path.join(BASE_DIR, "web-engine"), path)

@app.route("/css/<path:path>")
def css(path):
    return send_from_directory(TEMPLATES_DIR + "/css", path)

## GAME STATIC


@app.route("/default01.static.socialpointgames.com/static/socialempires/swf/05122012_projectiles.swf")
def similar_05122012_projectiles():
    return send_from_directory(ASSETS_DIR + "/swf", "20130417_projectiles.swf")

@app.route("/default01.static.socialpointgames.com/static/socialempires/swf/05122012_magicParticles.swf")
def similar_05122012_magicParticles():
    return send_from_directory(ASSETS_DIR + "/swf", "20131010_magicParticles.swf")

@app.route("/default01.static.socialpointgames.com/static/socialempires/swf/05122012_dynamic.swf")
def similar_05122012_dynamic():
    return send_from_directory(ASSETS_DIR + "/swf", "120608_dynamic.swf")

@app.route("/default01.static.socialpointgames.com/static/socialempires/<path:path>")
def static_assets_loader(path):
    # return send_from_directory(ASSETS_DIR, path)
    if not os.path.exists(ASSETS_DIR + "/"+ path):
        # File does not exists in provided assets
        if not os.path.exists(f"{BASE_DIR}/download_assets/assets/{path}"):
            # Download file from SP's CDN if it doesn't exist

            # Make directory
            directory = os.path.dirname(f"{BASE_DIR}/download_assets/assets/{path}")
            if not os.path.exists(directory):
                os.makedirs(directory)

            # Download File
            URL = f"https://static.socialpointgames.com/static/socialempires/assets/{path}"
            try:
                response = urllib.request.urlretrieve(URL, f"{BASE_DIR}/download_assets/assets/{path}")
            except urllib.error.HTTPError:
                return ("", 404)

            print(f"====== DOWNLOADED ASSET: {URL}")
            return send_from_directory(f"{BASE_DIR}/download_assets/assets", path)
        else:
            # Use downloaded CDN asset
            print(f"====== USING EXTERNAL: download_assets/assets/{path}")
            return send_from_directory(f"{BASE_DIR}/download_assets/assets", path)
    else:
        # Use provided asset
        return send_from_directory(ASSETS_DIR, path)

## GAME DYNAMIC

@app.route("/dynamic.flash1.dev.socialpoint.es/appsfb/socialempiresdev/srvempires/track_game_status.php", methods=['POST'])
def track_game_status_response():
    status = request.values['status']
    installId = request.values['installId']
    user_id = request.values['user_id']

    print(f"track_game_status: status={status}, installId={installId}, user_id={user_id}. --", request.values)
    return ("", 200)

@app.route("/dynamic.flash1.dev.socialpoint.es/appsfb/socialempiresdev/srvempires/get_game_config.php", methods=['GET','POST'])
def get_game_config_response():
    spdebug = None

    USERID = request.values['USERID']
    user_key = request.values['user_key']
    if 'spdebug' in request.values:
        spdebug = request.values['spdebug']
    language = request.values['language']

    print(f"get_game_config: USERID: {USERID}. --", request.values)
    return get_game_config()

@app.route("/dynamic.flash1.dev.socialpoint.es/appsfb/socialempiresdev/srvempires/get_player_info.php", methods=['POST'])
def get_player_info_response():

    USERID = request.values['USERID']
    user_key = request.values['user_key']
    spdebug = request.values['spdebug'] if 'spdebug' in request.values else None
    language = request.values['language']
    neighbors = request.values['neighbors'] if 'neighbors' in request.values else None
    client_id = request.values['client_id']
    user = request.values['user'] if 'user' in request.values else None
    map = int(request.values['map']) if 'map' in request.values else None

    print(f"get_player_info: USERID: {USERID}. user: {user} --", request.values)

    # Current Player
    if user is None:
        return (get_player_info(USERID), 200)
    # Arthur
    elif user == Constant.NEIGHBOUR_ARTHUR_GUINEVERE_1 \
    or user == Constant.NEIGHBOUR_ARTHUR_GUINEVERE_2 \
    or user == Constant.NEIGHBOUR_ARTHUR_GUINEVERE_3:
        return (get_neighbor_info(user, map), 200)
    # Quest
    elif user.startswith("100000"): # Dirty but quick
        return get_quest_map(user)
    # Neighbor
    else:
        return (get_neighbor_info(user, map), 200)

@app.route("/dynamic.flash1.dev.socialpoint.es/appsfb/socialempiresdev/srvempires/sync_error_track.php", methods=['POST'])
def sync_error_track_response():
    spdebug = None

    USERID = request.values['USERID']
    user_key = request.values['user_key']
    if 'spdebug' in request.values:
        spdebug = request.values['spdebug']
    language = request.values['language']
    error = request.values['error']
    current_failed = request.values['current_failed']
    tries = request.values['tries'] if 'tries' in request.values else None
    survival = request.values['survival']
    previous_failed = request.values['previous_failed']
    description = request.values['description']
    user_id = request.values['user_id']

    print(f"sync_error_track: USERID: {USERID}. [Error: {error}] tries: {tries}. --", request.values)
    return ("", 200)

@app.route("/null")
def flash_sync_error_response():
    sp_ref_cat = request.values['sp_ref_cat']

    if sp_ref_cat == "flash_sync_error":
        reason = "reload On Sync Error"
    elif sp_ref_cat == "flash_reload_quest":
        reason = "reload On End Quest"
    elif sp_ref_cat == "flash_reload_attack":
        reason = "reload On End Attack"

    print("flash_sync_error", reason, ". --", request.values)
    return redirect("/play.html")

@app.route("/dynamic.flash1.dev.socialpoint.es/appsfb/socialempiresdev/srvempires/command.php", methods=['POST'])
def command_response():
    spdebug = None

    USERID = request.values['USERID']
    user_key = request.values['user_key']
    if 'spdebug' in request.values:
        spdebug = request.values['spdebug']
    language = request.values['language']
    client_id = request.values['client_id']

    print(f"command: USERID: {USERID}. --", request.values)

    data_str = request.values['data']
    data_hash = data_str[:64]
    assert data_str[64] == ';'
    data_payload = data_str[65:]
    data = json.loads(data_payload)

    command(USERID, data)
    
    return ({"result": "success"}, 200)

@app.route("/dynamic.flash1.dev.socialpoint.es/appsfb/socialempiresdev/srvempires/get_continent_ranking.php")
def get_continent_ranking_response():

    USERID = request.values['USERID']
    worldChange = request.values['worldChange']
    if 'spdebug' in request.values:
        spdebug = request.values['spdebug']
    town_id = request.values['map']
    user_key = request.values['user_key']

    # TODO - stub
    response = {
        "world_id": 0,
        "continent": [
            {"posicion": 0, "nivel": 1, "user_id": 1111}, # villages/AcidCaos
            {"posicion": 1, "nivel": 0},
            {"posicion": 2, "nivel": 0},
            {"posicion": 3, "nivel": 0},
            {"posicion": 4, "nivel": 0},
            {"posicion": 5, "nivel": 0},
            {"posicion": 6, "nivel": 0},
            {"posicion": 7, "nivel": 0}
        ]
    }
    return(response)


########
# MAIN #
########

print (" [+] Running server...")

if __name__ == '__main__':
    app.secret_key = 'SECRET_KEY'
    app.run(host=host, port=port, debug=False)
