# Wrap Happens!

You are the new elf. The presents do not want to be wrapped. Calm each one down, wrap it by hand, tape it, add a bow and throw it down the chute before the bell rings. Five nights until Christmas.

![The workshop on the first night](docs/screenshots/02-first-shift.jpg)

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

If the source is still "Deploy from a branch", the page forwards to `play/`, a committed copy of the built code. Refresh that copy with `npm run branch-page` before pushing. Once the source is GitHub Actions, `play/`, its tool and the forwarding line in `index.html` can go.

## Controls

Everything is done by grabbing and dragging. Clicking only pokes things: it cracks ice, winds down clockwork and presses switches.

| Action | How |
| --- | --- |
| Use a tool, give a treat | Drag it from its bin onto the present. A clicked tool stays in the hand |
| Move a present | Drag it. Mind where you hold a cactus or a crab |
| Pull paper | Grab the loose edge of the roll behind the mat and pull it toward you, up to the marks. Click another roll to change the pattern |
| Cut | Slide the brass cutter right across the sheet. Too short? Pull another |
| Fold | Grab the edge of one sheet or box flap and pull it across. One pull, one flap. Pull it back to open it again |
| Tape | Drag it onto the paper's edge, where it glows, pull a little and let go to cut. On a tear it makes a patch |
| Ribbon | Drag it from its spool right across the parcel |
| Bow | Drag one onto the ribbon |
| Ship | Pick the parcel up and carry or throw it into the chute |
| Let go of everything | Right click |
| Pause | Esc, or the button. Losing focus pauses too |

## What is in it

- Fifteen troublesome presents in five families, each with its own behaviour and countermeasure, and one teddy bear that simply behaves
![Every present, wrapped](docs/screenshots/shapes.jpg)

- Four ways to wrap, each from one continuous sheet cut to the present's real size: boxed with triangular end folds, gathered into a pleated neck, rolled with twisted ends, and cardboard boxes for anything with legs. Rigid presents are never squeezed to fit
- Every parcel is graded, Poor to Perfect, on measuring, coverage, folds, tape, damage and ribbon. The grade sets the pay, never whether it ships
- A solid bench: presents roll, bump, get swatted and walk round each other
- Five nights, a lesson on the first four presents, and an endless shift afterwards
- A workshop that is staffed: Santa drops in to inspect, a supervisor keeps a list, elves carry toys from the shelf to the line and presents to the sack, a toy train circles the tree
- Twenty-three upgrades that appear on the bench (one of them is an elf you can hire), six modifiers, workshop events, combos
- Santa's Naughty List, with a turning 3D view of everything you have met
- Synthesised sound and music, volume controls, three quality levels, a reduced motion switch
- A versioned save, written after each shift and purchase. Refreshing during a shift banks nothing

## Adding paper patterns

Six patterns are drawn in code. To replace one, put a square, tileable WebP (1024 or 2048) in `public/assets/textures/wrapping/` under its name and rebuild: `north_pole midnight_delivery evergreen candy_factory santas_workshop golden_christmas`. A missing file simply keeps the drawn pattern. The cream reverse and cut edges are added by the game.

## Adding models

Put a GLB in `public/assets/models/` with the name listed in `src/config/models.js` and refresh. It is centred, scaled and stood on the floor automatically; `scale`, `rotation` (degrees), `offset` and `attach` in that file are for nudging. A missing or broken file is never fatal: a built-in stand-in is used.

- Presents: `basketball cactus cat crab fan frog goose hedgehog jack magnet pufferfish raccoon robot teddy teeth umbrella`. Every gift now uses a supplied model; the ones drawn in code only step in when a file is missing
- Moving parts (fan blades and button, jaws, crank, lid, canopy) are driven by `src/view/adapters.js`, always from the simulation's own pose. Belts, bands, boots and cosies are cut to the model in `src/view/hug.js`
- The staff, with skeleton and walk cycle: `santa supervisor elf elf_female`. Heights are in `PEOPLE` in the same file
- Decorations, in `public/assets/environment/`: `christmas_tree gift_sack rocking_horse nutcracker wreath toy_train`. Heights are in `DECOR`

Shrink a raw export first (30 MB becomes about 400 KB). Add `--keep-rig` to keep the skeleton and animations:

```bash
npm run models -- raw.glb public/assets/models/cat.glb
```

The fan, the teeth, the jack-in-the-box and the robot came as single pieces. `node tools/split-models.mjs <raw folder> <out folder>` cuts them into named, pivoted parts before they are shrunk with `--keep-rig`.

An `ogg` at `public/assets/audio/workshop.ogg` replaces the built-in music.

## Development tools

In `npm run dev` only: `?dev` opens a panel to spawn presents with modifiers, pick a night, add coins, unlock everything or show the colliders. `?preview=all` (or `?preview=cat`) shows the models.

## Tests

```bash
npm test
```

Rules, every present, upgrades and a soak test.

```bash
npm run test:sim
```

Simulated beginner, average and expert elves play the campaign with three shopping styles. Quotas in `src/config/nights.js` are tuned with it and then checked with a real mouse in the browser tests below, which also print how long each gesture takes.

```bash
npm run build && npm run test:e2e
```

Plays the game in Chromium with a real mouse, including every night of the campaign. Needs Playwright. Name parts to run only those, for example `npm run test:e2e -- hands trouble`.

## How it is put together

`src/sim` is the game itself with no graphics and emits events. `src/view` draws it, `src/floor.js` turns events into sound and effects, `src/input.js` handles the mouse, `src/ui` is the interface, `src/config` holds all the data and tuning. `src/config/handling.js` says how each present is wrapped, held and collides; `src/sim/physics.js` is the tabletop; `src/view/parcel.js` folds the paper; `src/view/actor.js` animates one person (walk cycle, poses, hands that reach real points), `src/view/crew.js` says what each of them does, `src/view/scenery.js` is the raised deck behind the bench with its line, tree and train; `src/view/rigs.js` moves the animals. `src/guide.js` works out the next sensible gesture for the lesson's ghost hand, and the browser tests follow it with a real mouse.

## Known limitations

- Desktop and mouse only; not designed for touch screens
- One save slot, kept in the browser
- The nutcracker's jaw and the train's wheels are part of one solid mesh, so they do not move by themselves
- The staff have no finger bones: a thumbs up is a raised mitten

## Credits

Creature, staff and decoration models were made with Meshy. Workshop pieces come from the author's own projects Timberlane and Second-Hand; `public/assets/environment/MANIFEST.json` lists every file's origin. Interface artwork is drawn by `npm run ui-art` (`tools/ui-art.mjs`). Fonts: Lilita One, Alegreya Sans, Caveat Brush and Old Standard TT (SIL Open Font License). Built with Three.js and Vite.
