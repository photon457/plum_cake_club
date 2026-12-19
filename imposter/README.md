# Christmas Imposter

A Christmas and New Year party game for 3 to 12 people and one phone. Pass it around: everyone sees the secret word behind the curtains, except the imposter. Then talk, and work out who is bluffing. It has no backend and works offline.

## Run it

```powershell
npm --prefix web install
npm --prefix web run dev -- --port 5177     # http://localhost:5177
npm --prefix web test
npm --prefix web run build                  # production build in web/dist
npm --prefix web run preview                # serves that build; offline mode only works here, not in dev
```

## Change it

- `web/src/words.ts`: the secret words
- `web/src/config.ts`: points, player limits and how long to press

## Put it online

With the other games, from the repository's root: `node site.mjs deploy`. It then lives at `/imposter/`.

On its own, any static host will do. It must be HTTPS, or phones will not install it or run it offline.

- **Netlify:** run the build, then drop `web/dist` on https://app.netlify.com/drop
- **GitHub Pages:** `npm --prefix web run build -- --base=/<repository>/`, then publish `web/dist` as the Pages site

To install it on a phone, open it once online, then choose "Add to Home Screen" (Safari) or "Install app" (Chrome).

## Files

- `web/src/game.ts`: the rules, as plain functions
- `web/src/App.tsx`: picks the screen for the phase the game is in, and saves the game after every step, so a locked phone does not lose a round
- `web/src/screens/`: setup, reveal, guess, scores
- `web/src/components/`: the curtains, the snow and fireworks, the fairy lights
- `web/src/sound.ts`: every sound, made in code
- `web/public/`: the icons. The PNGs are drawn from `icon.svg`

## Good to know

- **Who guessed right:** one phone cannot tell who said the right name, so after an imposter is caught you tap everyone who did.
- **Screenshots:** a web page cannot block them. The word is on the page only while a finger holds the curtains open.
