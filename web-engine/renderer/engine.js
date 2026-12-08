import { GAME_CONFIG } from "../core/config.js";
import { tileToLocal, localToTile } from "../core/geometry.js";
import { depthFor, readWorldResponse } from "../core/world.js";

const canvas = document.querySelector("#game");
const ctx = canvas.getContext("2d");
const selection = document.querySelector("#selection");
const selectionActions = document.querySelector("#selection-actions");
const zoomLabel = document.querySelector("#zoom-label");
const status = document.querySelector("#status");
const input = window.SOCIALFREN_PREVIEW;
const catalog = Array.isArray(input.catalog) ? input.catalog : [];
const world = readWorldResponse(input.response, input.definitions);
const definitions = input.definitions || {};
const images = new Map();
const townhallFrames = new Map();
const trollFighterFrames = [];
const trollAttackStarts = new Map();
const camera = { zoom: 0.34, x: 0, y: 0 };
let hitRects = [];
let drag = null;
let selected = null;
let placement = null;
let moveMode = false;
let attackMode = false;
let filter = "buildings";
let gridVisible = false;
const mapVariantSelect = document.querySelector("#map-variant");
mapVariantSelect.value = "1";

const originalCenter = tileToLocal(49.5, 49.5);

function setStatus(message) {
  status.textContent = message || "";
}

let redrawScheduled = false;
function scheduleDraw() {
  if (redrawScheduled) return;
  redrawScheduled = true;
  window.requestAnimationFrame(() => {
    redrawScheduled = false;
    draw();
  });
}

function centerCamera() {
  camera.zoom = 0.34;
  camera.x = GAME_CONFIG.stageWidth / 2 - originalCenter.x * camera.zoom;
  camera.y = GAME_CONFIG.stageHeight / 2 - originalCenter.y * camera.zoom;
  draw();
}

function fitMap() {
  const corners = [
    tileToLocal(0, 0),
    tileToLocal(GAME_CONFIG.mapWidth, 0),
    tileToLocal(0, GAME_CONFIG.mapHeight),
    tileToLocal(GAME_CONFIG.mapWidth, GAME_CONFIG.mapHeight),
  ];
  const bounds = {
    left: Math.min(...corners.map((point) => point.x)),
    right: Math.max(...corners.map((point) => point.x)),
    top: Math.min(...corners.map((point) => point.y)),
    bottom: Math.max(...corners.map((point) => point.y)),
  };
  camera.zoom = Math.max(0.055, Math.min(
    GAME_CONFIG.stageWidth / (bounds.right - bounds.left),
    GAME_CONFIG.stageHeight / (bounds.bottom - bounds.top)
  ) * 0.92);
  camera.x = GAME_CONFIG.stageWidth / 2 - ((bounds.left + bounds.right) / 2) * camera.zoom;
  camera.y = GAME_CONFIG.stageHeight / 2 - ((bounds.top + bounds.bottom) / 2) * camera.zoom;
  draw();
}

function setZoom(value, anchor = { x: 380, y: 300 }) {
  const next = Math.max(0.055, Math.min(0.85, value));
  const mapX = (anchor.x - camera.x) / camera.zoom;
  const mapY = (anchor.y - camera.y) / camera.zoom;
  camera.zoom = next;
  camera.x = anchor.x - mapX * next;
  camera.y = anchor.y - mapY * next;
  draw();
}

function parcelCorners(col, row) {
  const x = col * GAME_CONFIG.tilesPerBigTile;
  const y = row * GAME_CONFIG.tilesPerBigTile;
  return [
    tileToLocal(x, y),
    tileToLocal(x + GAME_CONFIG.tilesPerBigTile, y),
    tileToLocal(x + GAME_CONFIG.tilesPerBigTile, y + GAME_CONFIG.tilesPerBigTile),
    tileToLocal(x, y + GAME_CONFIG.tilesPerBigTile),
  ];
}

function tracePolygon(points) {
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath();
}

function drawMapBackground() {
  // The village uses the original grass terrain texture from the game assets.
  // The mapa1..mapa5 files are island-selection artwork, not village terrain.
  const corners = [
    tileToLocal(0, 0),
    tileToLocal(GAME_CONFIG.mapWidth, 0),
    tileToLocal(GAME_CONFIG.mapWidth, GAME_CONFIG.mapHeight),
    tileToLocal(0, GAME_CONFIG.mapHeight),
  ];
  ctx.save();
  tracePolygon(corners);
  ctx.clip();
  ctx.fillStyle = "#669c2c";
  ctx.fill();
  drawGround();
  ctx.restore();
}

function drawGround() {
  const terrain = images.get("ground");
  if (!terrain) return;
  for (const expansion of world.map.expansions) {
    const index = Number(expansion) - 1;
    if (index < 0 || index >= 25) continue;
    const col = index % 5;
    const row = Math.floor(index / 5);
    const center = tileToLocal(
      col * GAME_CONFIG.tilesPerBigTile + 9.5,
      row * GAME_CONFIG.tilesPerBigTile + 9.5
    );
    ctx.drawImage(terrain, center.x - 1080, center.y - 540, 2160, 1080);
  }
}

function drawMapParcels() {
  if (!gridVisible) return;
  const owned = new Set(world.map.expansions.map(Number));
  for (let index = 0; index < 25; index += 1) {
    const col = index % 5;
    const row = Math.floor(index / 5);
    const expansion = index + 1;
    const points = parcelCorners(col, row);
    const isOwned = owned.has(expansion);

    tracePolygon(points);
    if (!isOwned) {
      ctx.fillStyle = "rgba(22, 37, 23, 0.38)";
      ctx.fill();
    }
    ctx.strokeStyle = isOwned ? "rgba(246, 215, 130, 0.78)" : "rgba(43, 49, 33, 0.85)";
    ctx.lineWidth = isOwned ? 8 : 12;
    ctx.setLineDash(isOwned ? [] : [34, 22]);
    ctx.stroke();
    ctx.setLineDash([]);

    if (isOwned && gridVisible) drawParcelGrid(col, row);

    if (!isOwned) {
      const center = tileToLocal(
        col * GAME_CONFIG.tilesPerBigTile + 9.5,
        row * GAME_CONFIG.tilesPerBigTile + 9.5
      );
      ctx.fillStyle = "rgba(28, 35, 22, .72)";
      ctx.strokeStyle = "#e7c76a";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(center.x - 110, center.y - 27, 220, 56, 13);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#fff0ad";
      ctx.font = "bold 31px Arial";
      ctx.textAlign = "center";
      ctx.fillText("COMPRAR", center.x, center.y + 10);
    }
  }
}

function drawParcelGrid(col, row) {
  const startX = col * GAME_CONFIG.tilesPerBigTile;
  const startY = row * GAME_CONFIG.tilesPerBigTile;
  ctx.strokeStyle = "rgba(244, 230, 174, 0.20)";
  ctx.lineWidth = 1.2;
  for (let step = 0; step <= GAME_CONFIG.tilesPerBigTile; step += 2) {
    const x1 = tileToLocal(startX + step, startY);
    const x2 = tileToLocal(startX + step, startY + GAME_CONFIG.tilesPerBigTile);
    ctx.beginPath();
    ctx.moveTo(x1.x, x1.y);
    ctx.lineTo(x2.x, x2.y);
    ctx.stroke();

    const y1 = tileToLocal(startX, startY + step);
    const y2 = tileToLocal(startX + GAME_CONFIG.tilesPerBigTile, startY + step);
    ctx.beginPath();
    ctx.moveTo(y1.x, y1.y);
    ctx.lineTo(y2.x, y2.y);
    ctx.stroke();
  }
}

function drawFallback(item, definition, point) {
  const unit = definition.type === "u";
  const width = Math.max(30, Math.min(112, Number(definition.width || 1) * 27));
  const height = Math.max(30, Math.min(100, Number(definition.height || 1) * 23));
  ctx.fillStyle = definition.race === "t" ? "#735338" : (unit ? "#425c7a" : "#5c6438");
  ctx.strokeStyle = "#f3d98d";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(point.x, point.y - height / 2, width / 2, height / 2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#fff5d8";
  ctx.font = "bold 11px Arial";
  ctx.textAlign = "center";
  ctx.fillText(String(definition.name || "Objeto").slice(0, 15), point.x, point.y + 4 - height / 2);
}

function drawItem(item, definition) {
  const point = tileToLocal(item.x, item.y);
  const animationKey = `${item.id}:${item.x}:${item.y}`;
  const attackStart = trollAttackStarts.get(animationKey);
  let image = images.get(String(item.id));
  const townhallStages = townhallFrames.get(String(item.id));
  if (townhallStages) {
    const storedLevel = Number(
      item.dynamicData?.level ??
      item.dynamicData?.buildingLevel ??
      item.dynamicData?.building_level ??
      1
    );
    const stage = Number.isFinite(storedLevel)
      ? Math.max(0, Math.min(2, Math.floor(storedLevel) - 1))
      : 0;
    image = townhallStages[stage];
  }
  if (Number(item.id) === 50032 && trollFighterFrames.length) {
    if (attackStart !== undefined && performance.now() - attackStart < 720) {
      image = trollFighterFrames[1 + Math.floor((performance.now() - attackStart) / 120) % 6];
    } else {
      if (attackStart !== undefined) trollAttackStarts.delete(animationKey);
      image = trollFighterFrames[0];
    }
  }
  let x, y, width, height;
  if (image && image.complete && image.naturalWidth) {
    const footprintWidth = Math.max(1, Number(definition.width || 1));
    const footprintHeight = Math.max(1, Number(definition.height || 1));
    const maxWidth = Math.max(54, Math.min(430, footprintWidth * GAME_CONFIG.tileWidth));
    const maxHeight = Math.max(54, Math.min(350, footprintHeight * GAME_CONFIG.tileWidth * 1.2));
    const ratio = Math.min(maxWidth / image.naturalWidth, maxHeight / image.naturalHeight);
    width = image.naturalWidth * ratio;
    height = image.naturalHeight * ratio;
    x = point.x - width / 2;
    y = point.y - height;
    ctx.drawImage(image, x, y, width, height);
  } else {
    width = Math.max(30, Number(definition.width || 1) * 27);
    height = Math.max(30, Number(definition.height || 1) * 23);
    x = point.x - width / 2;
    y = point.y - height;
    drawFallback(item, definition, point);
  }
  if (definition.type === "u" && Number(definition.life || 0) > 0) {
    const maxHealth = Math.max(1, Number(definition.life));
    const health = Math.max(0, Math.min(maxHealth, Number(item.html5Health ?? item.dynamicData?.html5_hp ?? maxHealth)));
    const barWidth = Math.min(width, 72);
    const barX = point.x - barWidth / 2;
    const barY = point.y - height - 8;
    ctx.fillStyle = "#241b17";
    ctx.fillRect(barX, barY, barWidth, 6);
    ctx.fillStyle = health / maxHealth > 0.5 ? "#68c64a" : health / maxHealth > 0.25 ? "#e5bd43" : "#d64b3d";
    ctx.fillRect(barX + 1, barY + 1, (barWidth - 2) * health / maxHealth, 4);
  }
  hitRects.push({ item, definition, x, y, width, height });
}

function draw() {
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, canvas.width / ratio, canvas.height / ratio);
  ctx.fillStyle = "#669c2c";
  ctx.fillRect(0, 0, canvas.width / ratio, canvas.height / ratio);
  ctx.setTransform(ratio * camera.zoom, 0, 0, ratio * camera.zoom, ratio * camera.x, ratio * camera.y);
  hitRects = [];
  drawMapBackground();
  drawMapParcels();
  const ordered = [...world.map.items].sort((a, b) => {
    return depthFor(a, definitions[a.id] || {}) - depthFor(b, definitions[b.id] || {});
  });
  for (const item of ordered) {
    const definition = definitions[item.id] || { name: "Objeto " + item.id, width: 1, height: 1 };
    drawItem(item, definition);
    if (selected && selected.item === item) {
      const rect = hitRects[hitRects.length - 1];
      ctx.strokeStyle = "#fff06a";
      ctx.lineWidth = 3 / camera.zoom;
      ctx.strokeRect(rect.x - 3, rect.y - 3, rect.width + 6, rect.height + 6);
    }
  }
  zoomLabel.textContent = `${Math.round(camera.zoom * 100)}%`;
}

function resizeCanvas() {
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(GAME_CONFIG.stageWidth * ratio);
  canvas.height = Math.round(GAME_CONFIG.stageHeight * ratio);
  draw();
}

function eventPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * GAME_CONFIG.stageWidth / rect.width,
    y: (event.clientY - rect.top) * GAME_CONFIG.stageHeight / rect.height,
  };
}

function mapPoint(point) {
  const x = (point.x - camera.x) / camera.zoom;
  const y = (point.y - camera.y) / camera.zoom;
  return { x, y, tile: localToTile(x, y) };
}

function apiAction(action, fields) {
  setStatus("Aplicando orden…");
  return fetch("/engine-command", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...fields }),
  }).then(async (response) => {
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || "No se pudo aplicar la orden.");
    setStatus(result.message || "Orden guardada. Actualizando mapa…");
    if (result.animation === "troll-peleador") playTrollAttack(fields.attacker_x, fields.attacker_y);
    window.setTimeout(() => window.location.reload(), action === "attack" && result.animation ? 850 : 500);
  }).catch((error) => {
    setStatus(error.message);
  });
}

function playTrollAttack(x, y) {
  if (!trollFighterFrames.length) return;
  const key = `50032:${x}:${y}`;
  trollAttackStarts.set(key, performance.now());
  const started = performance.now();
  function animate(now) {
    draw();
    if (now - started < 720) window.requestAnimationFrame(animate);
    else {
      trollAttackStarts.delete(key);
      draw();
    }
  }
  window.requestAnimationFrame(animate);
}

function loadSprite(url) {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = url;
  });
}

function addActionButton(label, callback, className = "") {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = label;
  if (className) button.className = className;
  button.addEventListener("click", callback);
  selectionActions.append(button);
}

function showSelection(found) {
  selected = found || null;
  placement = null;
  moveMode = false;
  attackMode = false;
  selectionActions.replaceChildren();
  if (!found) {
    selection.textContent = "Elige un edificio, unidad o troll del mapa.";
    renderUnitTray();
    draw();
    return;
  }
  const { item, definition } = found;
  const kind = definition.type === "u" ? "Unidad" : "Edificio";
  const maxHealth = Number(definition.life || 0);
  const currentHealth = Math.max(0, Math.min(maxHealth, Number(item.html5Health ?? item.dynamicData?.html5_hp ?? maxHealth)));
  const details = [
    kind,
    `Id: ${item.id}`,
    `Casilla: ${item.x}, ${item.y}`,
    `Vida: ${maxHealth ? `${currentHealth}/${maxHealth}` : "—"}`,
    `Ataque: ${definition.attack || 0}`,
  ];
  if (definition.type === "b" && Number(definition.collect || 0) > 0) {
    details.push(`Recoge: ${definition.collect} ${resourceName(definition.collect_type)}`);
  }
  if (definition.race === "t" || /troll|trol/i.test(definition.name || "")) details.push("Ejército Troll");
  selection.textContent = `${definition.name || "Objeto"} · ${details.join(" · ")}`;
  if (definition.type === "u" && String(definition.race) === String(world.map.race)) {
    addActionButton("Atacar", () => {
      placement = null;
      moveMode = false;
      attackMode = true;
      setStatus("Toca una unidad enemiga o un troll. Si está lejos, tu unidad se acercará.");
    });
  }
  if (definition.type === "u") {
    addActionButton("Mover", () => {
      placement = null;
      moveMode = true;
      setStatus("Toca una casilla libre para mover esta unidad.");
    });
  }
  if (definition.type === "b" && Number(definition.collect || 0) > 0) {
    addActionButton("Recoger", () => apiAction("collect", { item_id: item.id, x: item.x, y: item.y }));
  }
  addActionButton("Girar", () => apiAction("rotate", { item_id: item.id, x: item.x, y: item.y }));
  addActionButton("Vender", () => {
    if (window.confirm(`¿Vender ${definition.name || "este objeto"}?`)) {
      apiAction("sell", { item_id: item.id, x: item.x, y: item.y });
    }
  }, "quiet-button");

  const trainId = Number(definition.trains || 0);
  const trainedUnit = catalog.find((entry) => Number(entry.id) === trainId && entry.type === "u");
  if (definition.type === "b" && trainedUnit) {
    addActionButton(`Entrenar: ${trainedUnit.name}`, () => {
      placement = { action: "train", definition: trainedUnit, building: { item, definition } };
      moveMode = false;
      setStatus(`Toca una casilla libre para sacar a ${trainedUnit.name}.`);
    });
  }
  renderUnitTray();
  draw();
}

function resourceName(code) {
  return ({ g: "oro", w: "madera", s: "piedra", f: "comida" })[code] || "recurso";
}

function visibleCatalog() {
  return catalog.filter((item) => {
    if (filter === "trolls") {
      return item.race === "t" || /troll|trol/i.test(item.name || "") || /trol/i.test(item.img_name || "");
    }
    if (item.race !== world.map.race) return false;
    if (filter === "buildings") return item.type === "b" && Number(item.in_store) > 0;
    return item.type === "u" && Number(item.in_store) > 0;
  });
}

function thumbnailUrl(definition) {
  return `/default01.static.socialpointgames.com/static/socialempires/buildingthumbs/${definition.id}_${encodeURIComponent(definition.img_name || "")}.jpg`;
}

function renderCatalog() {
  const list = document.querySelector("#catalog-list");
  list.replaceChildren();
  for (const item of visibleCatalog()) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "catalog-item";
    const icon = document.createElement("img");
    icon.alt = "";
    icon.loading = "lazy";
    icon.src = thumbnailUrl(item);
    icon.onerror = () => { icon.hidden = true; };
    const text = document.createElement("span");
    const name = document.createElement("b");
    name.textContent = item.name || `Objeto ${item.id}`;
    const cost = document.createElement("small");
    cost.textContent = `${item.cost || 0} ${resourceName(item.cost_type)} · ${item.width || 1}×${item.height || 1}`;
    text.append(name, cost);
    button.append(icon, text);
    button.addEventListener("click", () => {
      if (filter === "trolls" && item.race !== world.map.race) {
        setStatus("Ese objeto se muestra como referencia y no se puede construir en esta aldea.");
        return;
      }
      if (item.type === "b") {
        placement = { action: "build", definition: item };
        moveMode = false;
        setStatus(`Coloca ${item.name} en una casilla libre.`);
      } else if (selected && selected.definition.type === "b" && Number(selected.definition.trains) === Number(item.id)) {
        placement = { action: "train", definition: item, building: selected };
        moveMode = false;
        setStatus(`Toca una casilla libre para sacar a ${item.name}.`);
      } else {
        setStatus("Selecciona primero el cuartel que entrena esta unidad.");
      }
    });
    list.append(button);
  }
  if (!list.children.length) {
    const empty = document.createElement("div");
    empty.className = "help";
    empty.textContent = "No hay objetos de esta categoría disponibles para esta aldea.";
    list.append(empty);
  }
}

function renderUnitTray() {
  const tray = document.querySelector("#unit-tray");
  tray.replaceChildren();
  const units = world.map.items
    .filter((item) => (definitions[item.id] || {}).type === "u")
    .slice(0, 8);
  if (!units.length) {
    const empty = document.createElement("div");
    empty.className = "unit-card";
    empty.innerHTML = '<img src="/img/villager.png" alt=""><b>Sin unidades</b><small>Entrena en un cuartel</small>';
    tray.append(empty);
    return;
  }
  for (const item of units) {
    const definition = definitions[item.id] || {};
    const card = document.createElement("button");
    card.type = "button";
    card.className = "unit-card" + (selected && selected.item === item ? " selected" : "");
    const image = document.createElement("img");
    image.alt = "";
    image.src = definition.race === "t" ? "/img/troll-peleador-idle.png" : "/img/villager.png";
    image.onerror = () => { image.src = thumbnailUrl(definition); image.onerror = () => { image.hidden = true; }; };
    const name = document.createElement("b");
    name.textContent = definition.name || `Unidad ${item.id}`;
    const stats = document.createElement("small");
    stats.textContent = `❤️ ${definition.life || "—"} · ⚔️ ${definition.attack || 0}`;
    card.append(image, name, stats);
    card.addEventListener("click", () => {
      const rect = hitRects.find((entry) => entry.item === item);
      showSelection({ item, definition, ...rect });
      setStatus("");
    });
    tray.append(card);
  }
}

document.querySelectorAll("#catalog-tabs button").forEach((button) => {
  button.addEventListener("click", () => {
    filter = button.dataset.filter;
    document.querySelectorAll("#catalog-tabs button").forEach((tab) => {
      tab.setAttribute("aria-pressed", String(tab === button));
    });
    renderCatalog();
  });
});

canvas.addEventListener("pointerdown", (event) => {
  const point = eventPoint(event);
  drag = { pointerId: event.pointerId, x: point.x, y: point.y, moved: false };
  canvas.setPointerCapture(event.pointerId);
});

canvas.addEventListener("pointermove", (event) => {
  if (!drag || drag.pointerId !== event.pointerId) return;
  const point = eventPoint(event);
  const dx = point.x - drag.x;
  const dy = point.y - drag.y;
  if (Math.abs(dx) + Math.abs(dy) > 2) drag.moved = true;
  camera.x += dx;
  camera.y += dy;
  drag.x = point.x;
  drag.y = point.y;
  draw();
});

canvas.addEventListener("pointerup", (event) => {
  if (!drag || drag.pointerId !== event.pointerId) return;
  const point = eventPoint(event);
  if (!drag.moved) {
    const map = mapPoint(point);
    const found = [...hitRects].reverse().find((rect) =>
      map.x >= rect.x && map.x <= rect.x + rect.width &&
      map.y >= rect.y && map.y <= rect.y + rect.height
    );
    if (attackMode && selected) {
      if (found) {
        const attacker = selected;
        attackMode = false;
        apiAction("attack", {
          item_id: attacker.item.id,
          attacker_x: attacker.item.x,
          attacker_y: attacker.item.y,
          target_id: found.item.id,
          target_x: found.item.x,
          target_y: found.item.y,
        });
      } else {
        attackMode = false;
        setStatus("No hay una unidad enemiga en ese punto. Selecciona un troll o enemigo.");
      }
    } else if (found) {
      showSelection(found);
      setStatus("");
    } else if (placement) {
      const fields = { item_id: placement.definition.id, x: map.tile.tx, y: map.tile.ty };
      if (placement.action === "train") {
        fields.building_id = placement.building.item.id;
        fields.building_x = placement.building.item.x;
        fields.building_y = placement.building.item.y;
      }
      const current = placement;
      placement = null;
      apiAction(current.action, fields);
    } else if (moveMode && selected) {
      const fields = {
        item_id: selected.item.id,
        from_x: selected.item.x,
        from_y: selected.item.y,
        x: map.tile.tx,
        y: map.tile.ty,
      };
      moveMode = false;
      apiAction("move", fields);
    } else {
      showSelection(null);
      setStatus("");
    }
  }
  drag = null;
  draw();
});

canvas.addEventListener("wheel", (event) => {
  event.preventDefault();
  setZoom(camera.zoom + (event.deltaY < 0 ? 0.04 : -0.04), eventPoint(event));
}, { passive: false });

document.querySelector("#zoom-in").addEventListener("click", () => setZoom(camera.zoom + 0.06));
document.querySelector("#zoom-out").addEventListener("click", () => setZoom(camera.zoom - 0.06));
document.querySelector("#center-map").addEventListener("click", centerCamera);
document.querySelector("#fit-map").addEventListener("click", fitMap);

document.querySelector("#toggle-grid").addEventListener("click", (event) => {
  gridVisible = !gridVisible;
  event.currentTarget.setAttribute("aria-pressed", String(gridVisible));
  draw();
});
document.querySelector("#open-buildings").addEventListener("click", () => {
  filter = "buildings";
  document.querySelector('[data-filter="buildings"]').click();
  document.querySelector("#catalog-list").scrollIntoView({ behavior: "smooth", block: "nearest" });
});
document.querySelector("#open-units").addEventListener("click", () => {
  filter = "units";
  document.querySelector('[data-filter="units"]').click();
  document.querySelector("#catalog-list").scrollIntoView({ behavior: "smooth", block: "nearest" });
});
window.addEventListener("resize", resizeCanvas);

function showTutorial() {
  const overlay = document.querySelector("#tutorial");
  const title = document.querySelector("#tutorial-title");
  const copy = document.querySelector("#tutorial-copy");
  const detail = document.querySelector("#tutorial-detail");
  const next = document.querySelector("#tutorial-next");
  const steps = [
    ["¡Bienvenido a tu imperio!", "¡Hola! Soy Arturo. Te enseñaré a administrar tu imperio.", "Vamos a comenzar."],
    ["Administra tus recursos", "Aquí puedes revisar el oro, la madera, la comida y la piedra.", "Tus recursos cambian al construir y recoger."],
    ["Ordena tus unidades", "Selecciona una unidad del mapa o de la barra inferior.", "Luego pulsa Mover y elige una casilla."],
    ["Construye tu aldea", "Abre Construir para ver edificios disponibles.", "Elige uno y toca una casilla libre de tu terreno."],
  ];
  let step = 0;
  function paintStep() {
    title.textContent = steps[step][0];
    copy.textContent = steps[step][1];
    detail.textContent = steps[step][2];
    next.textContent = step === steps.length - 1 ? "¡Jugar!" : "Siguiente";
  }
  function closeTutorial() {
    overlay.classList.remove("visible");
    try { localStorage.setItem(`socialfren-tutorial-${input.tutorialKey}`, "done"); } catch (_) {}
  }
  next.onclick = () => {
    if (step >= steps.length - 1) closeTutorial();
    else { step += 1; paintStep(); }
  };
  document.querySelector("#tutorial-skip").onclick = closeTutorial;
  paintStep();
  overlay.classList.add("visible");
}

document.querySelector("#show-tutorial").addEventListener("click", showTutorial);



function removeConnectedWhiteBackground(canvas) {
  const frameContext = canvas.getContext("2d", { willReadFrequently: true });
  const frame = frameContext.getImageData(0, 0, canvas.width, canvas.height);
  const pixels = frame.data;
  const visited = new Uint8Array(canvas.width * canvas.height);
  const stack = [];
  const isBackground = (pixelIndex) => {
    const offset = pixelIndex * 4;
    const red = pixels[offset];
    const green = pixels[offset + 1];
    const blue = pixels[offset + 2];
    return Math.min(red, green, blue) >= 242 &&
      Math.max(red, green, blue) - Math.min(red, green, blue) <= 16;
  };
  const addEdgePixel = (pixelIndex) => {
    if (visited[pixelIndex]) return;
    visited[pixelIndex] = 1;
    if (isBackground(pixelIndex)) {
      pixels[pixelIndex * 4 + 3] = 0;
      stack.push(pixelIndex);
    }
  };

  for (let x = 0; x < canvas.width; x += 1) {
    addEdgePixel(x);
    addEdgePixel((canvas.height - 1) * canvas.width + x);
  }
  for (let y = 0; y < canvas.height; y += 1) {
    addEdgePixel(y * canvas.width);
    addEdgePixel(y * canvas.width + canvas.width - 1);
  }
  while (stack.length) {
    const pixelIndex = stack.pop();
    const x = pixelIndex % canvas.width;
    const y = Math.floor(pixelIndex / canvas.width);
    if (x > 0) addEdgePixel(pixelIndex - 1);
    if (x + 1 < canvas.width) addEdgePixel(pixelIndex + 1);
    if (y > 0) addEdgePixel(pixelIndex - canvas.width);
    if (y + 1 < canvas.height) addEdgePixel(pixelIndex + canvas.width);
  }
  frameContext.putImageData(frame, 0, 0);
}

function makeTownhallStages(sheet) {
  const frameHeight = Math.floor(sheet.naturalHeight / 3);
  return [0, 1, 2].map((index) => {
    const frame = document.createElement("canvas");
    frame.width = sheet.naturalWidth;
    frame.height = frameHeight;
    const frameContext = frame.getContext("2d", { willReadFrequently: true });
    frameContext.drawImage(
      sheet,
      0, index * frameHeight, sheet.naturalWidth, frameHeight,
      0, 0, sheet.naturalWidth, frameHeight
    );
    removeConnectedWhiteBackground(frame);
    return frame;
  });
}

function loadImage(id, name) {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => {
      if (name.toLowerCase() === "ayuntamiento") {
        const stages = makeTownhallStages(image);
        townhallFrames.set(String(id), stages);
        images.set(String(id), stages[0]);
        scheduleDraw();
        resolve(stages[0]);
        return;
      }
      images.set(String(id), image);
      scheduleDraw();
      resolve(image);
    };
    image.onerror = () => {
      const thumbnail = new Image();
      thumbnail.onload = () => {
        images.set(String(id), thumbnail);
        scheduleDraw();
        resolve(thumbnail);
      };
      thumbnail.onerror = () => {
        scheduleDraw();
        resolve(null);
      };
      thumbnail.src = thumbnailUrl({ id, img_name: name });
    };
    const imageName = name.toLowerCase() === "ayuntamiento"
      ? "ayuntamiento-niveles"
      : name;
    image.src = `/engine-assets/assets/${encodeURIComponent(imageName)}.webp`;
  });
}

async function loadImageBatch(items, concurrency = 4) {
  const queue = [...items];
  let next = 0;
  const workers = Array.from({ length: Math.min(concurrency, queue.length) }, async () => {
    while (next < queue.length) {
      const item = queue[next++];
      await loadImage(item.id, item.name);
    }
  });
  await Promise.all(workers);
}

for (const key of ["coins", "wood", "stone", "food"]) {
  const element = document.getElementById(key);
  element.textContent = Number(world.map[key] || 0).toLocaleString("es-CL");
}
document.querySelector("#cash").textContent = Number(world.player.cash || 0).toLocaleString("es-CL");
const currentPopulation = world.map.items.reduce((total, item) => {
  const definition = definitions[item.id] || {};
  return total + (definition.type === "u" ? Math.max(1, Number(definition.population || 1)) : 0);
}, 0);
const maxPopulation = world.map.items.reduce((total, item) => {
  const definition = definitions[item.id] || {};
  return total + (definition.type === "b" ? Number(definition.population || 0) : 0);
}, 0);
document.querySelector("#population").textContent = `Población ${currentPopulation}/${maxPopulation || "—"}`;

renderCatalog();
renderUnitTray();
// Paint the map and controls immediately. Sprite files load afterward so one slow
// thumbnail cannot leave the canvas blank.
resizeCanvas();
centerCamera();
setStatus("Mapa listo. Selecciona una unidad y usa Mover.");
loadImage("ground", "terreno");
const mapArt = [...new Map(world.map.items.map((item) => [
  String(item.id),
  { id: item.id, name: (definitions[item.id] || {}).img_name || "" },
])).values()];
void loadImageBatch(mapArt);
if (world.map.items.some((item) => Number(item.id) === 50032)) {
  const names = ["idle", "attack-01", "attack-02", "attack-03", "attack-04", "attack-05", "attack-06"];
  void Promise.all(names.map((name) => loadSprite(`/img/troll-peleador-${name}.png`))).then((loaded) => {
    if (loaded.every(Boolean)) {
      trollFighterFrames.push(...loaded);
      images.set("50032", trollFighterFrames[0]);
      draw();
    }
  });
}

let tutorialDone = false;
try {
  tutorialDone = localStorage.getItem(`socialfren-tutorial-${input.tutorialKey}`) === "done";
} catch (_) {}
if (!tutorialDone && !world.player.completed_tutorial) showTutorial();
