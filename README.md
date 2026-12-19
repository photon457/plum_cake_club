# Family Games

One site, one folder for each part: `landing/` (the front page), `appachan/`, `roulette/`, `kriskrill/` and `imposter/`. Each has its own README.

## Put it online

```powershell
node site.mjs           # builds everything into dist/
node site.mjs deploy    # builds it and puts it on AWS Amplify (app "family-games", Sydney)
```

Run `npm --prefix <name>/web install` once for each folder first. Backends are deployed apart from the site: `npm --prefix <name>/infra run deploy`.

## Add a game

1. Make `<name>/web`, and `<name>/infra` if it needs a server. Load files through `import.meta.env.BASE_URL`, because the game lives at `/<name>/`.
2. Deploy its backend and put the printed addresses in `<name>/web/.env.production`.
3. Add `<name>` to `GAMES` in `site.mjs`.
4. Link to it from `landing/web/index.html`, with its address in `landing/web/.env.development` and `.env.production`.
5. `node site.mjs deploy`
