# Socialfren HTML5 engine migration

This branch keeps the Ruffle/Flash version available while the replacement browser engine is built and compared. The HTML5 preview reads the signed-in player's saved map and resources.

## Migrated systems

- The original game catalog feeds the HTML5 view, including buildings and units for the active civilization, enemy entries, neutral entries, and the Troll civilization.
- The renderer loads the complete saved 100x100 map, paints owned 20x20 parcels, marks unowned land, and shows the isometric tile grid. Use the map fit control to see the full map or zoom in to the active village.
- The HTML5 view includes a classic-style resource HUD, unit cards, selection details, and an Arthur tutorial overlay.
- Village orders supported in the new view: build, train the unit assigned to a selected barracks, move, collect, rotate, and sell.
- The original coordinate and parcel ownership rules remain in use. Ruffle stays available from the HTML5 view.

## How to open

After signing in, open `/engine-preview.html`. The classic version remains available at `/ruffle.html`.

## Remaining migration work

The current Python command layer does not implement local battle resolution for the HTML5 view. Combat and battle screens remain in Ruffle. Some items still use store thumbnails; full-size sprite extraction and animation work are separate follow-up tasks.
