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
const camera = { zoom: 0.34, x: 0, y: 0 };
let hitRects = [];
let drag = null;
let selected = null;
let placement = null;
let moveMode = false;
let filter = "buildings";

const originalCenter = tileToLocal(49.5, 49.5);

function setStatus(message) {
  status.textContent = message || "";
}

function centerCamera() {
  camera.x = GAME_CONFIG.stageWidth / 2 - originalCenter.x * camera.zoom;
  camera.y = GAME_CONFIG.stageHeight / 2 - originalCenter.y * camera.zoom;
  draw();
}

function setZoom(value, anchor = { x: 380, y: 300 }) {
  const next = Math.max(0.2, Math.min(0.85, value));
  const mapX = (anchor.x - camera.x) / camera.zoom;
  const mapY = (anchor.y - camera.y) / camera.zoom;
  camera.zoom = next;
  camera.x = anchor.x - mapX * next;
  camera.y = anchor.y - mapY * next;
  draw();
}

function drawGround() {
  const terrain = images.get("ground");
  if (!terrain) return;
  for (const expansion of world.map.expansions) {
    const index = Number(expansion) - 1;
    if (index < 0 || index >= 25) continue;
    const col = index % 5;
    const row = Math.floor(index / 5);
    const center = tileToLocal(col * 20 + 9.5, row * 20 + 9.5);
    ctx.drawImage(terrain, center.x - 1080, center.y - 540, 2160, 1080);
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
  const image = images.get(String(item.id));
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
  drawGround();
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
    setStatus("Orden guardada. Actualizando mapa…");
    window.location.reload();
  }).catch((error) => {
    setStatus(error.message);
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
  selectionActions.replaceChildren();
  if (!found) {
    selection.textContent = "Elige un edificio, unidad o troll del mapa.";
    draw();
    return;
  }
  const { item, definition } = found;
  const kind = definition.type === "u" ? "Unidad" : "Edificio";
  const details = [
    kind,
    `Id: ${item.id}`,
    `Casilla: ${item.x}, ${item.y}`,
    `Vida: ${definition.life || "—"}`,
    `Ataque: ${definition.attack || 0}`,
  ];
  if (definition.type === "b" && Number(definition.collect || 0) > 0) {
    details.push(`Recoge: ${definition.collect} ${resourceName(definition.collect_type)}`);
  }
  if (definition.race === "t" || /troll|trol/i.test(definition.name || "")) details.push("Ejército Troll");
  selection.textContent = `${definition.name || "Objeto"} · ${details.join(" · ")}`;
  if (definition.type === "u") {
    addActionButton("Mover", () => {
      placement = null;
      moveMode = true;
      setStatus("Toca una casilla libre para mover esta unidad.");
    });
  }
  const current = world.map.items.find((row) => row === item);
  if (current && definition.type === "b" && Number(definition.collect || 0) > 0) {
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
    if (found) {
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
window.addEventListener("resize", resizeCanvas);

function thumbnailUrl(definition) {
  return `/default01.static.socialpointgames.com/static/socialempires/buildingthumbs/${definition.id}_${encodeURIComponent(definition.img_name || "")}.jpg`;
}

function loadImage(id, name) {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => { images.set(String(id), image); resolve(); };
    image.onerror = () => {
      image.onerror = () => resolve();
      image.src = thumbnailUrl({ id, img_name: name });
    };
    image.src = `/engine-assets/assets/${encodeURIComponent(name)}.webp`;
  });
}

for (const key of ["coins", "wood", "stone", "food"]) {
  const element = document.getElementById(key);
  element.textContent = Number(world.map[key] || 0).toLocaleString("es-CL");
}

renderCatalog();
const mapArt = [...new Map(world.map.items.map((item) => [
  String(item.id),
  { id: item.id, name: (definitions[item.id] || {}).img_name || "" },
])).values()];
await Promise.all([
  loadImage("ground", "terreno"),
  ...mapArt.map((item) => loadImage(item.id, item.name)),
]);
resizeCanvas();
centerCamera();
