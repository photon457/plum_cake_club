# Resolution Roulette

A New Year game for 3 to 8 people, each on their own phone. Write a resolution for a friend, guess who wrote what, then seal everything in a biscuit tin that opens on the last day of next year.

## Run it

```powershell
npm --prefix web install
npm --prefix web run dev      # http://localhost:5173
npm --prefix web test
npm --prefix web run build    # production build in web/dist
```

The dev server runs the whole game with rooms in memory, so it needs no AWS. `web/.env.local` can hold `OPENROUTER_API_KEY` (AI prophecies) and `ROULETTE_NOW=2026-12-31T23:59:30` (pretend it is that time in India).

## Backend (AWS CDK)

WebSocket API → Lambda `roulette` → DynamoDB. The server runs the game, not a host's browser: a browser could read the authors, and phones lock.

| Where | What |
|---|---|
| `shared/protocol.ts` | the messages between the phones and the server |
| `shared/game.ts` | the rules: draw, guessing, scoring, sealing, and `viewFor`, which decides what each player may know |
| `shared/server.ts` | rooms, reconnecting by token, and the tin; needs only a `Store` |
| `shared/host.ts` | Appachan's lines, his decoy resolutions, and the OpenRouter call for prophecies |
| `infra/lambda/roulette.ts` | the same game on API Gateway WebSocket, Lambda and DynamoDB |
| `infra/lib/roulette-stack.ts` | the AWS resources |
| `web/tools/roulette-dev.ts` | the same game inside the dev server |

- **Secrets:** the author and the private resolutions leave the server only at the reveal and at the opening.
- **Decoys:** Appachan adds two resolutions of his own with three players, one with more, so nobody can work out the authors by elimination.
- **Races:** each change is written only if the room's `version` has not moved, and tried again if it has.
- **Deadlines:** Lambda has no timers. Phones send `poke` when time is up, and the server checks its own clock.
- **The tin:** `Capsules` is a separate table, kept when the stack is deleted, with point-in-time recovery. The link holds a 128-bit id and is the only key, so treat it as a secret.

```powershell
npm --prefix infra install
npm --prefix infra run deploy
```

Put the printed `RouletteWsUrl` in `web/.env.local` as `VITE_ROULETTE_WS_URL=...`. For AI prophecies, store the OpenRouter key as a SecureString in Parameter Store, in the stack's region, named `/family-games/openrouter-key`. Never put it in a `VITE_` variable: those are public. Without a key the game uses its own prophecies.
