import { GAME_CONFIG } from "../core/config.js";
import { tileToLocal } from "../core/geometry.js";
import { depthFor, readWorldResponse } from "../core/world.js";

const canvas = document.querySelector("#game");
const ctx = canvas.getContext("2d");
const selection = document.querySelector("#selection");
const zoomLabel = document.querySelector("#zoom-label");
const input = window.SOCIALFREN_PREVIEW;
const world = readWorldResponse(input.response, input.definitions);
const definitions = input.definitions;
const assetIds = new Set(["terreno", "ayuntamiento", "arbol1", "caballo1", "arquero1", "casa1", "torredefensa1", "trol1"]);
const images = new Map();
const camera = { zoom: 0.34, x: 0, y: 0 };
let hitRects = [];
let drag = null;

const originalCenter = tileToLocal(49.5, 49.5);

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
  const terrain = images.get("terreno");
  if (!terrain) return;

  // Each expansion is one original 20x20 land parcel (id 1000 in game config).
  for (const expansion of world.map.expansions) {
    const index = expansion - 1;
    if (index < 0 || index >= 25) continue;
    const col = index % 5;
    const row = Math.floor(index / 5);
    const centerX = col * GAME_CONFIG.tilesPerBigTile + 9.5;
    const centerY = row * GAME_CONFIG.tilesPerBigTile + 9.5;
    const center = tileToLocal(centerX, centerY);
    ctx.drawImage(terrain, center.x - 1080, center.y - 540, 2160, 1080);
  }
}

function drawItem(item, definition) {
  const image = images.get(definition.img_name);
  if (!image) return;
  const point = tileToLocal(item.x, item.y);
  const x = point.x - image.naturalWidth / 2;
  const y = point.y - image.naturalHeight;
  ctx.drawImage(image, x, y);
  hitRects.push({ item, definition, x, y, width: image.naturalWidth, height: image.naturalHeight });
}

function draw() {
  const ratio = window.devicePixelRatio || 1;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, canvas.width / ratio, canvas.height / ratio);
  ctx.fillStyle = "#669c2c";
  ctx.fillRect(0, 0, canvas.width / ratio, canvas.height / ratio);
  ctx.setTransform(ratio * camera.zoom, 0, 0, ratio * camera.zoom, ratio * camera.x, ratio * camera.y);

  hitRects = [];
  drawGround();
  const ordered = [...world.map.items].sort((a, b) => {
    const aDefinition = definitions[a.id];
    const bDefinition = definitions[b.id];
    return depthFor(a, aDefinition || {}) - depthFor(b, bDefinition || {});
  });
  for (const item of ordered) {
    const definition = definitions[item.id];
    if (definition) drawItem(item, definition);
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
    const mapX = (point.x - camera.x) / camera.zoom;
    const mapY = (point.y - camera.y) / camera.zoom;
    const found = [...hitRects].reverse().find((rect) =>
      mapX >= rect.x && mapX <= rect.x + rect.width && mapY >= rect.y && mapY <= rect.y + rect.height
    );
    if (found) {
      selection.innerHTML = `<b>${escapeHtml(found.definition.name || "Elemento")}</b><br>Id: ${found.item.id}<br>Coordenadas: ${found.item.x}, ${found.item.y}`;
    } else {
      selection.textContent = "Haz clic en una unidad o edificio del mapa.";
    }
  }
  drag = null;
});

canvas.addEventListener("wheel", (event) => {
  event.preventDefault();
  setZoom(camera.zoom + (event.deltaY < 0 ? 0.04 : -0.04), eventPoint(event));
}, { passive: false });

document.querySelector("#zoom-in").addEventListener("click", () => setZoom(camera.zoom + 0.06));
document.querySelector("#zoom-out").addEventListener("click", () => setZoom(camera.zoom - 0.06));
document.querySelector("#center-map").addEventListener("click", centerCamera);
window.addEventListener("resize", resizeCanvas);

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]);
}

for (const key of ["coins", "wood", "stone", "food"]) {
  const element = document.getElementById(key);
  element.textContent = Number(world.map[key] || 0).toLocaleString("es-CL");
}

const requiredAssets = new Set(["terreno"]);
for (const definition of Object.values(definitions)) {
  if (definition.img_name && assetIds.has(definition.img_name)) requiredAssets.add(definition.img_name);
}
await Promise.all([...requiredAssets].map((name) => new Promise((resolve) => {
  const image = new Image();
  image.onload = () => { images.set(name, image); resolve(); };
  image.onerror = () => resolve();
  image.src = `/engine-assets/assets/${name}.webp`;
})));
resizeCanvas();
centerCamera();
