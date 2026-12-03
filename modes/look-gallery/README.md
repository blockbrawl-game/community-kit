# Look Gallery

The reference for the shared look ([docs/look.md](../../docs/look.md)): one offline page with every piece of it.

- `look.start()` installs the HUD classes, the images and the font, and follows the player's cosmetics.
- The board and tiles are painted with `look.paintBoard` and `look.paintTile` in the current theme; `look.onChange`
  redraws them when the player's loadout or the base theme changes.
- Buttons, the popup, panel, pill, bar, text field, divider and icons are plain HTML with the `bb-*` classes.

`brawl-modes dev look-gallery` shows the kit's stand-in art. With `--pack <folder>` it shows another pack's art, such
as the game's.
