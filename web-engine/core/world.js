import { GAME_CONFIG } from "./config.js";

function asNumber(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function tileKey(x, y) {
  return String(x) + "," + String(y);
}

/**
 * Decode the existing get_player_info.php response without changing its save format.
 * Item tuple layout is taken from Base.processMap in the original SWF:
 * [id, x, y, orientation, activation, collectedAt, extras, dynamicData].
 */
export function readWorldResponse(response, definitions = new Map()) {
  if (!response || typeof response !== "object" || !response.map) {
    throw new TypeError("Expected a Social Empires player response with map data");
  }

  const map = response.map;
  const items = Array.isArray(map.items) ? map.items : [];

  return {
    player: response.playerInfo || {},
    map: {
      id: map.id,
      race: map.race || "h",
      width: GAME_CONFIG.mapWidth,
      height: GAME_CONFIG.mapHeight,
      coins: asNumber(map.coins),
      wood: asNumber(map.wood),
      stone: asNumber(map.stone),
      food: asNumber(map.food),
      expansions: (Array.isArray(map.expansions) ? map.expansions : [])
        .map((value) => asNumber(value, NaN))
        .filter(Number.isInteger),
      items: items
        .filter((row) => Array.isArray(row) && row.length >= 4)
        .map((row) => ({
          id: asNumber(row[0]),
          x: asNumber(row[1]),
          y: asNumber(row[2]),
          orientation: asNumber(row[3]),
          activation: asNumber(row[4]),
          collectedAt: asNumber(row[5]),
          extras: Array.isArray(row[6]) ? row[6] : [],
          dynamicData:
            row[7] && typeof row[7] === "object" ? row[7] : {},
          html5Health: row.length > 8 ? asNumber(row[8], NaN) : NaN,
          raw: row.slice(),
        })),
    },
    privateState: response.privateState || {},
    definitions,
  };
}

/**
 * Return the exact tile footprint used by the old game's map collision code.
 * Saved x/y are the lower/right edge of the occupied rectangle.
 */
export function footprintFor(item, definition) {
  const width = Math.max(1, asNumber(definition.width, 1));
  const height = Math.max(1, asNumber(definition.height, 1));
  const rotated = Math.abs(asNumber(item.orientation)) % 2 === 1;
  const occupiedWidth = rotated ? height : width;
  const occupiedHeight = rotated ? width : height;
  const cells = [];

  for (let y = item.y - occupiedHeight + 1; y <= item.y; y += 1) {
    for (let x = item.x - occupiedWidth + 1; x <= item.x; x += 1) {
      cells.push({ x, y });
    }
  }
  return cells;
}

/** Expansion number mapping ported from Base.onUnownedLand. */
export function expansionForTile(x, y) {
  return (
    Math.floor(x / GAME_CONFIG.tilesPerBigTile) +
    5 * Math.floor(y / GAME_CONFIG.tilesPerBigTile) +
    1
  );
}

/** Port of Utils.assignZIndex's base depth formula. */
export function depthFor(item, definition) {
  const width = Math.max(1, asNumber(definition.width, 1));
  return 20000 + GAME_CONFIG.mapWidth * item.x +
    GAME_CONFIG.mapWidth * item.y -
    GAME_CONFIG.mapWidth * width;
}

/**
 * Check placement against map bounds, owned parcels, and existing occupied cells.
 * Building definitions must come from the game's existing static data.
 */
export function checkPlacement(world, definition, x, y, orientation = 0) {
  if (!world || !world.map || !definition) {
    return { ok: false, reason: "missing-world-or-definition", cells: [] };
  }

  const item = { x: asNumber(x, NaN), y: asNumber(y, NaN), orientation };
  if (!Number.isInteger(item.x) || !Number.isInteger(item.y)) {
    return { ok: false, reason: "invalid-coordinate", cells: [] };
  }

  const cells = footprintFor(item, definition);
  const owned = new Set(world.map.expansions);

  for (const cell of cells) {
    if (
      cell.x < 0 ||
      cell.y < 0 ||
      cell.x >= world.map.width ||
      cell.y >= world.map.height
    ) {
      return { ok: false, reason: "out-of-bounds", cells };
    }
    if (!owned.has(expansionForTile(cell.x, cell.y))) {
      return { ok: false, reason: "unowned-land", cells };
    }
  }

  const occupied = new Set();
  for (const placed of world.map.items) {
    const placedDefinition = world.definitions instanceof Map
      ? world.definitions.get(placed.id)
      : world.definitions && world.definitions[placed.id];
    if (!placedDefinition) continue;
    for (const cell of footprintFor(placed, placedDefinition)) {
      occupied.add(tileKey(cell.x, cell.y));
    }
  }

  if (cells.some((cell) => occupied.has(tileKey(cell.x, cell.y)))) {
    return { ok: false, reason: "occupied", cells };
  }
  return { ok: true, reason: null, cells };
}
