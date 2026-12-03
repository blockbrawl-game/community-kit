# Vendors: shared libraries the host supplies

Some libraries are too big to copy into every mode: PixiJS is about 1 MB, and a game with ten Pixi modes would carry
ten copies. The kit ships them as **vendors** instead. A mode imports them as usual; the built client does not carry
them; the host (the dev kit, the game's match page) puts them into the mode frame.

| Import | Vendor | What it is |
|---|---|---|
| `@blockbrawl/mode-sdk/pixi` | `pixi@8.23.0` | PixiJS, built for the mode frame ([rendering.md](rendering.md)) |
| `@blockbrawl/mode-sdk/look` | `look@1.0.0` | BlockBrawl's look: themes, cosmetics, tiles, HUD pieces, icons, font ([look.md](look.md)) |
| `@blockbrawl/mode-sdk/look-pixi` | `look-pixi@1.0.0` | The look for Pixi views: atlas, particles, the winter scene (needs `pixi` and `look`) |

## For a mode

Nothing to do: import from the paths above. `brawl-modes build` prints the vendors your client names:

```
Client sha256 for my-mode@1.0.0#client: 3f1c...
Vendors: pixi@8.23.0
```

- The vendors are not part of your client's hash or its 5 MB budget.
- Do not copy another build of these libraries into your mode: it would be your code to review, and would fail the
  source policy.
- A mode pins the vendor version of the kit it was built with. A new kit with a new Pixi changes your client's hash
  (a new build) but never an approved one: the game keeps every vendor version it has approved.

## For a host

The build writes the vendors right after the doctype, in the order they must run:

```html
<!doctype html><meta name="bb-vendors" content="pixi@8.23.0 look@1.0.0 look-pixi@1.0.0">
```

1. Read the ids (`vendorsOf(html)` in `shell/shell.js`, or `devkit/vendors.js` in Node). An id is
   `<name>@<x.y.z>`; ignore anything else.
2. Look each one up in your own approved copies. `vendors/vendors.json` lists the kit's files with their sha256; the
   game approves them like mode builds (`vendor:<id>`). Refuse the mode when one is missing.
3. Pass the scripts to the shell: `createShell({ frame, modeHtml, transport, vendors, pack })`. The shell puts the
   look pack (data, see [look.md](look.md)) and then the vendor scripts after its content security policy and before
   the mode's document, so they are there when the mode's module scripts run.

A document without the meta carries everything itself (a mode built before kit 0.11, or one that imports no
vendor): pass no vendors. A vendor script sets `globalThis.__bbVendors[<id>]`; the mode's import reads it and fails
with "The host did not supply <id>" when it is not there.

Rebuilding a vendor is a deliberate change: `scripts/vendor-pixi.mjs` and `scripts/vendor-look.mjs` write the files and
their hashes. A new library version is a new id; never change the file of an id that has been released.
