# Family Games landing page

The front door to the games: a scroll past sleeping Appachan, the biscuit tin, the New Year countdown, and a box for room codes. Four letters open Don't Wake Appachan, five open Resolution Roulette. It has no backend.

## Run it

```powershell
npm --prefix web install
npm --prefix web run dev -- --port 5176     # http://localhost:5176
npm --prefix web test
npm --prefix web run build                  # production build in web/dist
```

The links expect the games on these ports, set in `web/.env.development`. Start each from the repository's root:

```powershell
npm --prefix appachan/web run dev -- --port 5173
npm --prefix roulette/web run dev -- --port 5175
npm --prefix kriskrill/web run dev -- --port 5174
npm --prefix imposter/web run dev -- --port 5177
```

For the live site the links are in `web/.env.production`. Variables set on the host (such as Amplify) win over both files.

## Files

- `web/index.html`: the whole page
- `web/src/main.ts`: snow, the tiptoe past Appachan, swinging ornaments, joining by code
- `web/src/newyear.ts`: the countdown to midnight in India. `?now=` pretends it is another time while developing
- `web/src/design/`: fonts, colours and the tin. `roulette/web/src/design/` has its own copy
- `web/tools/`: the felt pictures. `sh tools/render-felt.sh <scene>` renders with Blender, then `node tools/convert-felt.mjs` makes the webp files; run both in `web/`. It also makes the pictures Resolution Roulette uses
