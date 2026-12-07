# Socialfren HTML5 engine migration

This directory begins a gradual port of the existing Social Empires client. The original SWF artwork and current Flash page are left intact while equivalent systems are implemented and compared.

The reference SWFs are:
- `SELoader.swf`
- `SocialEmpires0926bsec.swf`

The game's ActionScript was exported for local analysis with JPEXS Free Flash Decompiler. The main game contains 1,505 AS3 classes. The decompiled source is kept outside the repository because it is generated reference material, not the new runtime.

## Ported foundations

- `core/config.js`: original map dimensions and isometric tile scale.
- `core/geometry.js`: the `Utils.TileToPixel` and `Utils.PixelToTile` coordinate transforms.
- `core/world.js`: the existing player response and saved item tuple format, plus parcel, footprint, depth, and placement helpers based on `Base.processMap`, `Base.onUnownedLand`, and `Utils.assignZIndex`.
- `renderer/engine.js`: first browser renderer for the player's saved map, camera pan/zoom, item selection, resource display, and parcel artwork.
- `assets/*.webp`: lossless WebP exports of the original game's terrain and starter-village sprites.

After signing in, open `/engine-preview.html` to see the in-progress renderer. It is a separate preview route; `/play.html` continues to open the existing Flash game through Ruffle. The preview reads the authenticated player's current map and resources but does not yet send movement, construction, training, collection, or combat commands. It shows sprite art for the objects with converted images; further art extraction is needed for the rest of the game's item library.

The original pixel-art files are exported directly from the bundled SWF and converted to lossless WebP. No replacement artwork is used. This route is the first visual foundation for the port, not a complete replacement for Ruffle yet.
