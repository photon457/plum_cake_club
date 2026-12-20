# Don't Wake Appachan — Architecture

![Architecture](architecture.svg)

Locked stack: TypeScript · Babylon.js · laptop first · custom Blender `.glb` · API Gateway WebSocket + Lambda relay (host-authoritative) · AWS CDK · Vite · Amplify Hosting. Game rules: `DESIGN.md`. Features: `ABSTRACT.md`.

## 1. Big rules
- **The host laptop is the brain.** It runs the family AI, noise → wake meters, event director, seed and win/lose. Guests send input; the host sends snapshots. Solo play = host with no guests (same code).
- **No game loop on AWS.** Lambda only relays messages and runs the AI calls (excuse, diary). Gameplay never waits on AWS.
- **Shared types.** `shared/protocol.ts` defines every message; the game and all Lambdas import it.
- **Voice lines are pre-made** with Polly at build time and shipped with the app. Live Polly is used only for Ammachi's excuse reply and the diary.

## 2. Repo layout
```
winthack/
├─ web/                    Vite + TypeScript + Babylon.js
│  ├─ public/models/       .glb from Blender (house, family, props)
│  ├─ public/voices/       pre-made Polly mp3, one per line in src/audio/voiceLines.json
│  ├─ public/sounds/       night, cat and carol recordings; sources in CREDITS.md
│  └─ src/
│     ├─ ui/               lobby, HUD, pings, subtitles, end screen, spectator
│     ├─ game/             house loader, navmesh, player, cameras, interactables
│     ├─ sim/              HOST ONLY: seed RNG, family FSM, noise, events, cake/win
│     ├─ audio/            mic loudness + calibration, excuse PCM recorder, sfx/voices
│     └─ net/              WebSocket client (snapshots, interpolation), HTTP client
├─ shared/protocol.ts      message + API types (used by web and infra)
├─ infra/                  AWS CDK app (TypeScript)
│  ├─ lib/appachan-stack.ts
│  └─ lambda/              relay.ts · excuseJudge.ts · gameEnd.ts
├─ scripts/gen-voices.mjs  voiceLines.json → Polly → web/public/voices
└─ blender/                .blend sources
```

## 3. Frontend (browser)
| Module | Job |
|---|---|
| `game/house` | Load `.glb`, baked moonlight, live torch lights, hide spots, cake spots, object spawn points |
| `game/navmesh` | Babylon Recast navmesh for family pathfinding |
| `game/player` | Keyboard + mouse movement, crouch/slow, interact, hide |
| `game/camera` | Top-down main · V = third-person (fade walls between camera and player) · fixed first-person cam per hide spot |
| `sim/*` (host only) | Seed RNG · family FSM (SLEEP → STIR → SEARCH → CHASE → RETURN) · noise falloff by distance + walls → wake meters · event director · cake/key/decoys · win/lose |
| `audio/mic` | `getUserMedia` → `AnalyserNode` → smoothed loudness above 3 s calibration; key/tap fallback |
| `audio/excuse` | Capture 16 kHz 16-bit PCM clip (~6 s) from the same mic stream |
| `net/ws` | Send input 10 Hz; apply host snapshots with interpolation |
| `net/http` | `/excuse`, `/game-end`, `/leaderboard` |

## 4. Backend (AWS, CDK)
| Resource | Details |
|---|---|
| API Gateway WebSocket API | Routes `$connect`, `$disconnect`, `$default` → `relay` |
| API Gateway HTTP API | `POST /excuse` → `excuseJudge` · `POST /game-end` → `gameEnd` · `GET /leaderboard` → `leaderboard`; stage throttling |
| λ `relay` | Join/leave rooms; relay guest → host only, host → everyone (`postToConnection`); validate message type and size (≤ 8 KB) |
| λ `excuseJudge` | PCM → Transcribe Streaming (en-IN) → Bedrock verdict JSON → Polly reply audio |
| λ `gameEnd` | Event log → Bedrock diary → Polly narration → S3; save result + leaderboard row in DynamoDB; return presigned URLs |
| λ `leaderboard` | Query today's `LB#date` partition, top 10 |
| DynamoDB `appachan` | One table, on-demand, TTL (see §6) |
| S3 `media` | Private; diary mp3, share cards, photo album; presigned GET URLs |
| Bedrock · Transcribe · Polly | Managed AI |
| CloudWatch · IAM | Logs and metrics; one least-privilege role per Lambda |
| Cognito | Later (family accounts / Hall of Fame) |
| Amplify Hosting | Builds `web/` on git push; CloudFront CDN; HTTPS |

## 5. WebSocket messages (`shared/protocol.ts`)
| Type | Direction | Payload |
|---|---|---|
| `join` | client → λ | `name`, and `room` (the code) for guests; the host leaves it out and is given a code |
| `joined` / `refused` | λ → client | room code and own id / why not |
| `arrived` / `left` | λ → host | a guest came or went |
| `closed` | λ → guests | the host has gone, so the room is over |
| `input` | guest → host (10 Hz) | position, facing, moving, sneak, mic noise, key presses; `warp` marks which of the host's placements it follows |
| `answer` | guest → host | whether Ammachi believed the guest's excuse |
| `snapshot` | host → guests (10 Hz) | everything that changes (about 1–2 KB); the seed rebuilds the rest (`web/src/net/mirror.ts`) |
| `lobby` | host → guests | who is in the room, by name, the host first |
| `intro` | host → guests | the host pressed start: everyone watches the story, then the night begins |
| `look` / `looks` | guest → host / host → guests | how the cousins look |
| `diary` | host → guests | the diary text at the end |

The relay reads only `join`. It stamps `from` on guest messages, and checks size and room. Up to four cousins share a room, and guests can join during a night. Pings, spectators and their triggers are not built yet.

## 6. DynamoDB keys (`Rooms` table, expires by TTL)
| PK | SK | Data |
|---|---|---|
| `ROOM#<code>` | `HOST` or `GUEST#<connId>` | `id`, `ttl` |
| `CONN#<connId>` | `META` | `room`, `host`, `ttl` |

The leaderboard and saved results are not built yet.

## 7. Main flows
1. **Load** — Amplify serves the Vite build, `.glb` models and voice mp3s over HTTPS (HTTPS is required for the mic).
2. **Realtime** — host opens a room (`join`) → guests join with the code (everyone gives a name first) → the waiting room lists who is in → host presses start → the story plays for all → guests send `input` → `relay` forwards to the host → host simulates → `snapshot` to the guests. Guests walk at once on their own screen; the host puts them back after an impossible move.
3. **Caught** — the snapshot marks the cousin as questioned → that player speaks or types → `POST /excuse` with the talk so far → Transcribe → Bedrock returns `{ done, believed, reply }` → Polly speaks the reply → guest sends `answer` → host applies it. The night goes on for the others; alone, it waits. Not believed: that cousin is in bed and watches the rest. The adult who caught them waits during questioning.
4. **Game end** — host posts the event log (capped, ≤ 200 entries) and names → Bedrock writes the diary → Polly narrates → S3 → DynamoDB result + leaderboard row → presigned links back to all players.
5. **Leaderboard** — `GET /leaderboard` → query `LB#today`.

## 8. Latency budget
| Path | Target |
|---|---|
| Guest input → host → snapshot on screen | ~60–150 ms (fine for slow stealth; interpolation hides it) |
| Excuse: stop speaking → Ammachi replies | ~3 s (Transcribe ~1–2 s, Bedrock ~1 s, Polly ~0.3 s); show Ammachi staring meanwhile |
| Diary | ~3–6 s; show "Appachan is writing…" |

Fallbacks: if `/excuse` fails or takes > 6 s, Ammachi gives a random pre-made line and verdict. If `/game-end` fails, show the score without a diary.

## 9. Security and safety
- Validate at every boundary: room code format, name ≤ 20 chars, WebSocket message ≤ 8 KB, excuse clip ≤ 600 KB, event log ≤ 200 entries.
- API stage throttling; Bedrock `max_tokens` capped.
- Excuse text goes to Bedrock inside clear delimiters as *player speech*, never instructions; the reply must parse as `{ believed: boolean, reply: string }`, else treated as "not believed".
- Excuse audio is never stored. Only nicknames, no personal data.
- S3 private; access only through presigned URLs. One IAM role per Lambda with only what it needs.

## 10. Day-1 checks
- Bedrock, Transcribe Streaming and Polly (neural en-IN voice) available? The backend is in ap-southeast-2, as the organisation blocks ap-south-1.
- Transcribe on Indian-English excuses (and whether Malayalam streaming is supported).
- Lambda relay latency with 4 laptops in one room; cold start (send a warm-up message in the lobby).
- Babylon.js frame rate with the Blender house on a mid-range laptop.
- Mic access in Chrome and Edge over HTTPS.

## 11. Resolution Roulette
A phone game for 3 to 8 people at `/roulette/`. Unlike Don't Wake Appachan, the server runs the game: a host's browser could read the authors, and phones lock.

| Where | What |
|---|---|
| `shared/roulette/game.ts` | the rules: draw, guessing, scoring, sealing, and `viewFor`, which decides what each player may know |
| `shared/roulette/server.ts` | rooms, reconnecting by token, and the tin; needs only a `Store` |
| `shared/roulette/host.ts` | Appachan's lines, his decoy resolutions, and the OpenRouter call for prophecies |
| `infra/lambda/roulette.ts` | the same game on API Gateway WebSocket, Lambda and DynamoDB |
| `web/tools/roulette-dev.ts` | the same game inside `npm run dev`, with rooms and tins kept in `node_modules/.cache/roulette.json` |

- **Secrets:** the author and the private resolutions leave the server only at the reveal and at the opening. Authors are told to guess too, so nobody stands out.
- **Decoys:** with three players a draw without self-picks has two outcomes, so knowing your own gives away the rest. Appachan adds two resolutions of his own (one when four or more play).
- **Scoring:** 1 for who it is for, 2 for who wrote it, and the author gets 1 for each person fooled. Once a round a player can swear on a guess: right about the writer pays 4, wrong gives the writer 2.
- **Rounds:** names can be drawn up to three times (`MAX_HANDS`) before sealing. Scores carry on, every slip goes into the same tin, and people can join while the scores are up.
- **Races:** each change is written only if the room's `version` has not moved, and tried again if it has.
- **Deadlines:** Lambda has no timers. Phones send `poke` when time is up, and the server checks its own clock. Just before that, each phone sends whatever was typed or picked. Guesses and verdicts carry the slip's number, so a late one cannot land on the next slip. An answer stays up for a minute at most, so a missing host does not stop the game.
- **The tin:** `Capsules` is a separate table, kept when the stack is deleted, with point-in-time recovery. It opens at midnight, Indian time, as the next 1 January begins (`seasonOf`). Then people unfold the slips one by one and can promise to check on each other. The link holds a 128-bit id and is the only key, so treat it as a secret.

**Turning it on:** `cdk deploy` prints `RouletteWsUrl`; set it as `VITE_ROULETTE_WS_URL` in Amplify. For AI prophecies, store the OpenRouter key as a SecureString in Parameter Store, in the stack's region, named `/family-games/openrouter-key`. Never put it in a `VITE_` variable: those are public. Without a key the game uses its own prophecies.

## 12. Chrillion
A Christmas game at `/chrillion/`, for one person or up to eight: the rarer a true answer, the higher your star climbs. The page is in `web/src/chrillion`, the shared rules, judge and rooms in `shared/chrillion`, and its own AWS stack in `chrillion/infra`. [chrillion/README.md](chrillion/README.md) covers scoring, the judge and deploying.

An AI on OpenRouter judges answers that are not on a question's list. The key is the one Resolution Roulette uses (§11). The stack is still called `KrisKrill`, the game's first name, so that its live addresses in `web/.env.production` do not change.

## 13. Room codes
Every game uses six letters: two for the game (`AP` Don't Wake Appachan, `RR` Resolution Roulette, `CH` Chrillion, `FG` Find the Grinch) and four for the room. `shared/codes.ts` reads and checks them. Servers only know the room's four letters: each game's connection file adds the first two when it shows a code and drops them when it joins, so the servers did not have to change together.

The join box on the landing page asks for a name and a code, then `web/src/join.ts` hands both to the right game, which goes straight into the room. Typing another game's code inside a game does the same. Invite links (`?join=CODE`) still ask for a name.

## 14. Find the Grinch
A word game at `/grinch/`, in `web/src/grinch`. Everyone sees the same secret word except the Grinch, who only learns what kind of thing it is. Give clues, pull off a head, and a caught Grinch may still steal points by naming the word.

- **The rules** are plain functions in `game.ts`, with every word in `words.ts`. The screens draw a `View`, which never holds the word or who the Grinches are until the round is over.
- **One phone** (3 to 12 people) needs no server. The game is saved in `localStorage` after every step, and a damaged save is thrown away.
- **Online** (3 to 8 people) uses the Chrillion relay. The host's browser runs the game (`table.ts`). Clues are typed one at a time, twice round, 45 seconds each; then there is a chat and a secret vote. People on a call can switch the clues to "Out loud". A snowman cannot type the secret word as a clue, or in the chat before the scores.
- **Secrets on a shared relay.** The relay sends the host's messages to every guest alike. Each guest therefore gives the host a long random number when joining, and their card is scrambled with a fresh part of it each round. The numbers are used again after 12 rounds. The host's own browser knows everything, as in the other games.
- **Coming back.** A phone that lost its connection proves who it was with the same number and gets its seat, card and points back. A host may come back too, see below.
- **Points:** 3 for a Grinch who gets away, 2 for a caught Grinch who names the word, 1 to each snowman per caught Grinch, and 1 more for voting for a Grinch online.
- **Art:** `web/tools/felt_scenes.py`, then `node tools/convert-grinch.mjs`.

### When the host's phone sleeps
The host's browser runs Chrillion and Find the Grinch, and phones drop the connection as soon as you switch to another app, for example to send the room code. So the host gives the Chrillion relay a secret key when opening a room. If the connection drops, the relay keeps the room and tells the guests `waiting`; the host's page joins again with the room and the key, and carries on. Guests wait two minutes. Closing the room on purpose sends `close`. A relay deployed before this ignores the key and closes the room at once, as it always did, so **deploy `chrillion/infra` again** to switch it on. Don't Wake Appachan has its own relay without this.

## 15. Phones
Every page works from 320 px wide, upright and sideways, and links are at least 44 px tall under a finger.

Don't Wake Appachan has thumb controls in `web/src/ui/touch.ts`: the stick appears under the left thumb (a gentle push sneaks, a full push walks and makes noise), dragging on the right looks around, and buttons use, throw, switch the lamp and make noise. They appear on touch screens, or the first time a finger touches the page. On a phone the graphics start on Low, the picture gets coarser if it drops under 27 frames a second, and uniform buffers are off, because ten lights need more of them than many phones have.
