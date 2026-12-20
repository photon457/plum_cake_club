# The site

Plum Cake Club’s landing page and its five games. Plain TypeScript and Vite, with Babylon.js for the 3D house in Don’t Wake Appachan. [Back to the main README](../README.md)

![The landing page and four of the games on phones](../docs/images/phones.webp)

## Run it

```bash
npm install
npm run dev
```

Open http://localhost:5173. The dev server answers for Resolution Roulette, Chrillion, Find the Grinch and Christmas Friend, so you can open rooms without AWS. Rooms and groups are kept in `node_modules/.cache/`.

| Command | What it does |
|---|---|
| `npm run dev` | Starts the site and the local game servers |
| `npm test` | Runs the tests |
| `npm run build` | Checks types, then builds into `dist/` and packs the 3D models |

## Pages

| Address | Page | Code |
|---|---|---|
| `/` | Landing page, the room code box, the New Year countdown and the hidden letter | `src/landing/` |
| `/appachan/` | Don’t Wake Appachan | `src/main.ts`, `src/sim/` (rules), `src/game/` (3D), `src/audio/`, `src/net/`, `src/ui/` |
| `/roulette/` | Resolution Roulette | `src/roulette/` |
| `/chrillion/` | Chrillion | `src/chrillion/` |
| `/grinch/` | Find the Grinch | `src/grinch/` |
| `/friend/` | Christmas Friend | `src/friend/` |

Colours, fonts and buttons shared by every page are in `src/design/`.

## Settings

Put these in `web/.env.local`, which git ignores, and start the dev server again. None of them is needed to run the site.

| Name | What it turns on |
|---|---|
| `VITE_API_URL` | Ammachi’s judging and the diary in Don’t Wake Appachan. On the built site, Christmas Friend too |
| `VITE_WS_URL` | Multiplayer in Don’t Wake Appachan |
| `OPENROUTER_API_KEY` | The AI judge in Chrillion and the AI prophecies in Roulette, in the dev server |

Anything that starts with `VITE_` is public, because it’s built into the page. **Never put a key in one.** The live addresses the built site uses are in `.env.production`.

## The art

Everything you see was modelled in Blender by the scripts in `tools/`.

| Script | What it makes |
|---|---|
| `build_structure.py`, `build_land.py`, `build_yard.py`, `build_props.py`, `build_chars.py` | The 3D house, the land round it, the things inside and the family, in `public/models/` |
| `felt_scenes.py` | The felt figures. `render-felt.sh` runs it, and the `convert-*.mjs` scripts turn the results into webp |

The sounds and their licences are in [public/sounds/CREDITS.md](public/sounds/CREDITS.md). The voices come from Amazon Polly: change a line in `src/audio/voiceLines.json`, then run `node scripts/gen-voices.mjs` from the top folder.
