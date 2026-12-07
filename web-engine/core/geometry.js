import { GAME_CONFIG } from "./config.js";

function numberOr(value, fallback) {
  const result = Number(value);
  return Number.isFinite(result) ? result : fallback;
}

/**
 * Port of Utils.TileToPixel from SocialEmpires0926bsec.swf.
 * tx/ty are the same zero-based map coordinates stored by the old game.
 */
export function tileToLocal(tx, ty, view = {}) {
  const height = numberOr(view.tileHeight, GAME_CONFIG.tileHeight);
  const topX = numberOr(view.topX, GAME_CONFIG.initialTopX);
  const topY = numberOr(view.topY, GAME_CONFIG.initialTopY);
  const outlineOffset = numberOr(
    view.buildOutlineOffsetY,
    GAME_CONFIG.buildOutlineOffsetY
  );

  return {
    x: topX - height * ty + height * tx,
    y: topY - outlineOffset + (height * 0.5) * ty + (height * 0.5) * tx - 27,
  };
}

/**
 * Port of Utils.PixelToTile. Input coordinates must be relative to the map layer.
 */
export function localToTile(pixelX, pixelY, view = {}) {
  const height = numberOr(view.tileHeight, GAME_CONFIG.tileHeight);
  const topX = numberOr(view.topX, GAME_CONFIG.initialTopX);
  const topY = numberOr(view.topY, GAME_CONFIG.initialTopY);
  const adjustedTopY = topY - 54;

  const rowFloat =
    (2 * (pixelY - adjustedTopY) - pixelX + topX) / (2 * height);
  const tx = Math.floor((pixelX - topX + height * rowFloat) / height + 1);
  const ty = Math.floor(rowFloat + 1);

  return { tx, ty };
}

/** Convert map coordinates to browser coordinates using the original map layer. */
export function tileToScreen(tx, ty, view = {}) {
  const point = tileToLocal(tx, ty, view);
  const zoom = numberOr(view.zoom, 1);
  return {
    x: point.x * zoom + numberOr(view.layerX, GAME_CONFIG.stageWidth / 2),
    y: point.y * zoom + numberOr(view.layerY, GAME_CONFIG.stageHeight / 2),
  };
}

/** Convert browser coordinates back to the original zero-based map coordinates. */
export function screenToTile(screenX, screenY, view = {}) {
  const zoom = numberOr(view.zoom, 1);
  if (zoom <= 0) throw new RangeError("zoom must be greater than zero");

  const pointX =
    (screenX - numberOr(view.layerX, GAME_CONFIG.stageWidth / 2)) / zoom;
  const pointY =
    (screenY - numberOr(view.layerY, GAME_CONFIG.stageHeight / 2)) / zoom;

  return localToTile(pointX, pointY, view);
}
