# Don't Wake Appachan

A Kerala Christmas-Eve stealth game. You are the cousin outside the family tharavadu with a candle. Sneak in, find the key, open the tin, take Appachan's plum cake and carry it back to the gate before the 5 am rooster. **Your real microphone is the noise meter.**

See [ABSTRACT.md](ABSTRACT.md) for the pitch, [ARCHITECTURE.md](ARCHITECTURE.md) for the AWS plan and [DESIGN.md](DESIGN.md) for how the game works.

## Run it

```powershell
cd web
npm install
npm run dev      # http://localhost:5173
npm test         # simulation tests (vitest)
npm run build    # production build in web/dist
```

URL flags: `?seed=123` replays the same night, `?quality=low|medium|high` sets graphics (also on the title screen).

## The games hub (landing page)

The site opens on a hub at `/`: a scroll-driven Santa flight into Appachan's window, then a shelf of games. The game itself lives at `/appachan/`. The hub is plain TypeScript with GSAP (ScrollTrigger and MotionPath) and Lenis, loaded only on the hub, so the game's bundle does not carry them.

- **Where things are:** `web/index.html` and `web/src/landing/` (config, scenes, components, styles); the game page is `web/appachan/index.html`.
- **Rename the site:** change `SITE_NAME` in `web/src/landing/config/site.ts`. It feeds the nav, footer, page title and meta tags. It is a placeholder (`Family Games`) until the name is decided.
- **Add a game:** add an entry to `web/src/landing/config/games.ts`. Set `status: 'live'` and a `url` when it is playable; every other game shows "Santa is wrapping this one."
- **Tune the scroll story:** the `TIMING` object at the top of `web/src/landing/scenes/Flight.ts` holds every beat (percent of the pinned scroll), the pin length, the zoom and the text beats. The sleigh's route is the `ROUTE` path just below it.
- **Artwork:** the sprites in `web/public/assets/landing/` are placeholders drawn by `web/tools/make-landing-assets.mjs` (`node tools/make-landing-assets.mjs`). Blender renders replace the `.webp` files under the same names.
- **Test the plain page:** open `/?motion=off` (this is also what people with reduced-motion settings get: no pin, no scrub, the three phrases as normal paragraphs).
- **Join links:** the join strip sends people to `/appachan/?join=CODE`, and the game joins that room on load.
- **Deploy on Amplify:** `amplify.yml` builds `web/` and serves `web/dist`. Add one rewrite in the Amplify console: source `/appachan`, target `/appachan/index.html`, type 200 (Rewrite). Optional env vars are in `web/.env.example`: `VITE_APPACHAN_URL`, `VITE_GITHUB_URL`, `VITE_DEMO_VIDEO_URL`.

## Controls

Mouse look · WASD move · Shift sneak · E use / hide / take · F throw a chappal · V or wheel zoom · Q R turn · M mute · N make noise (no mic).

## What is in the build (frontend)

- Two-floor tharavadu, yard, village, paddy, canal, church and temple, all authored in Blender (`web/tools/*.py`) and exported as GLB.
- Candle-lit dynamic lighting, moon shadows, fireflies, rain, dawn light.
- Family AI (Appachan, Ammachi, Uncle, Aunty), Kuttan the dog, Kunjumon, Pinky the cat, random events (carol singers, power cut, bells, rain, Gulf call, the cake being moved).
- Items: chappals (throw to distract), coconut-oil can (silences a creaky door), chicken bone (keeps Kuttan busy), snack jars (bonus points, but crunchy).
- Hide in cupboards and under tables; hold your breath, or **snore softly into the mic** to send a searching adult back to bed.
- Character customisation on the title screen (saved in the browser; `shared/appearance.ts`).
- The excuse and Appachan's Diary screens call the backend when it exists and fall back to local text.

## Not built yet

Multiplayer, spectators, and the AWS backend (WebSocket relay, Transcribe, Bedrock, Polly). The simulation in `web/src/sim` is pure TypeScript so the host can run it unchanged.

## Performance notes

- Models are about 6.5 MB uncompressed. To shrink them, run `npx @gltf-transform/cli optimize web/public/models/house.glb web/public/models/house.glb --compress meshopt` (and likewise for the other GLBs).
- Quality **Low** drops candle shadows, glow and rain, and renders at lower resolution.
