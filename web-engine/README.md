# Socialfren HTML5 engine migration

This branch keeps the Ruffle/Flash version available while the replacement browser engine is built and compared. The preview route is a separate game view and reads the signed-in player's saved map.

## Migrated systems

- The original game catalog now feeds the HTML5 view, including buildings and units for the active civilization, enemy entries, neutral entries, and the Troll civilization.
- The map renderer reads the original saved item tuples and displays item names, stats, footprints, and available sprite/thumb art.
- The catalog has separate building, unit, and Troll views. Troll-only items remain visible as references on other civilizations, while server checks prevent placing another civilization's buildings.
- The new view can send these normal village orders to the existing save system: build, train the unit assigned to a selected barracks, move, collect, rotate, and sell.
- The map still uses the original coordinate, parcel ownership, and footprint rules. Ruffle remains reachable from the HTML5 view.

## How to open

After signing in, open `/engine-preview.html`. The classic Flash game remains available at `/ruffle.html`.

## Art and migration limits

The renderer first uses the extracted WebP assets and falls back to the game's existing item thumbnails. Some items still need full-size sprite extraction and animation work. The current Python command layer does not implement local battle resolution for the HTML5 view; combat and battle screens remain in the classic Ruffle version while the village systems are ported.

The original SWF files and assets remain intact. The new renderer is a separate route, so it does not replace or overwrite the Ruffle entry point.
