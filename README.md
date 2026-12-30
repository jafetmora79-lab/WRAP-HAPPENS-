# Wrap Happens!

You are the new elf. The presents do not want to be wrapped. Calm each one down, wrap it by hand, tape it, add a bow and throw it down the chute before the bell rings. Five nights until Christmas.

![An angry cat on the bench](docs/screenshots/02-first-shift.jpg)

## Run it

```bash
npm install
npm run dev
```

The build goes to `dist/` and uses relative paths, so it works from any folder or sub-path:

```bash
npm run build
```

`.github/workflows/pages.yml` tests, builds and publishes to GitHub Pages on every push. In the repository's **Settings → Pages**, set the source to **GitHub Actions** once. (A private repository needs a paid GitHub plan for Pages; otherwise make it public.)

## Controls

Everything is done with the mouse.

| Action | How |
| --- | --- |
| Use a tool | Click its bin, then click the present. Or drag it over |
| Place a calm present | Drag it to the green mat, or click it |
| Fold | Swipe the sides across, then the ends in. Or click the paper |
| Tape, bow | Swipe the seam, then click the parcel. Or click for both |
| Ship | Throw it to the right, or click it |
| Put a tool back, take a present off the mat | Right click |
| Pause | Esc, or the button. Losing focus pauses too |

## What is in it

- Fifteen presents in five families, each with its own behaviour and countermeasure
- Five nights, a lesson on the first delivery, and an endless shift afterwards
- Eighteen upgrades that appear on the bench, six modifiers, workshop events, combos
- Santa's Naughty List, with a turning 3D view of everything you have met
- Synthesised sound and music, volume controls, three quality levels, a reduced motion switch
- A versioned save, written after each shift and purchase. Refreshing during a shift banks nothing

## Adding models

Put a GLB in `public/assets/models/` with the name listed in `src/config/models.js` and refresh. It is centred, scaled and stood on the floor automatically; `scale`, `rotation` (degrees), `offset` and `attach` in that file are for nudging. A missing or broken file is never fatal: a built-in stand-in is used.

- Imported now: `cat crab frog goose hedgehog pufferfish raccoon`
- Drawn in code: `basketball robot cactus jack umbrella fan magnet teeth`. To replace one, add an entry in `models.js` and `model: '<id>'` on the gift in `src/config/gifts.js`
- Optional background cameos: `elf.glb`, `santa.glb`

Shrink a raw export first (30 MB becomes about 400 KB). Add `--keep-rig` to keep the skeleton and animations:

```bash
npm run models -- raw.glb public/assets/models/cat.glb
```

An `ogg` at `public/assets/audio/workshop.ogg` replaces the built-in music.

## Development tools

In `npm run dev` only: `?dev` opens a panel to spawn presents with modifiers, pick a night, add coins or unlock everything. `?preview=all` (or `?preview=cat`) shows the models.

## Tests

```bash
npm test
```

Rules, every present, upgrades and a soak test.

```bash
npm run test:sim
```

Simulated beginner, average and expert elves play the campaign with three shopping styles. Quotas in `src/config/nights.js` are tuned with it.

```bash
npm run build && npm run test:e2e
```

Plays the game in Chromium with a real mouse, including the full campaign. Needs Playwright. Name parts to run only those, for example `npm run test:e2e -- gifts`.

## How it is put together

`src/sim` is the game itself with no graphics and emits events. `src/view` draws it, `src/floor.js` turns events into sound and effects, `src/input.js` handles the mouse, `src/ui` is the interface, `src/config` holds all the data and tuning.

## Known limitations

- Desktop and mouse only; not designed for touch screens
- One save slot, kept in the browser
- If `elf.glb` and `santa.glb` are absent the browser console shows harmless 404 lines

## Credits

Creature models were made with Meshy. Workshop pieces come from the author's own projects Timberlane and Second-Hand; `public/assets/environment/MANIFEST.json` lists every file's origin. Fonts: Sansita Swashed and Alegreya Sans (SIL Open Font License). Built with Three.js and Vite.
