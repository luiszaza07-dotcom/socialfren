// Core constants read from the original Social Empires SWF (Config.as).
// Keep these values aligned with the 0.9.26b game until the port is complete.
export const GAME_CONFIG = Object.freeze({
  mapWidth: 100,
  mapHeight: 100,
  tilesPerBigTile: 20,
  tileWidth: 108,
  tileHeight: 54,
  initialTopX: 0,
  initialTopY: -2700,
  buildOutlineOffsetY: 54,
  stageWidth: 760,
  stageHeight: 600,
});

export const STARTING_EXPANSIONS = Object.freeze([13]);
export const AVAILABLE_FIRST_EXPANSIONS = Object.freeze([7, 8, 9, 12, 14, 17, 18, 19]);
