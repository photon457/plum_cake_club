# Plum Cake Club: how it works

![Every path from a player's browser to AWS](docs/images/architecture.webp)

Sections 1 to 10 cover Don't Wake Appachan, the first game and the one the project began with. The others follow: [Resolution Roulette](#11-resolution-roulette), [Chrillion](#12-chrillion), [room codes](#13-room-codes), [Find the Grinch](#14-find-the-grinch), [phones](#15-phones) and [Christmas Friend](#16-christmas-friend). [Back to the main README](README.md)

Locked stack: TypeScript · Babylon.js · laptop first · custom Blender `.glb` · API Gateway WebSocket + Lambda relay (host-authoritative) · AWS CDK · Vite · Amplify Hosting. Game rules: `DESIGN.md`. Features: `ABSTRACT.md`.

## 1. Big rules
- **The host laptop is the brain.** It runs the family AI, noise → wake meters, event director, seed and win/lose. Guests send input; the host sends snapshots. Solo play = host with no guests (same code).
- **No game loop on AWS.** Lambda only relays messages and runs the AI calls (excuse, diary). Gameplay never waits on AWS.
- **Shared types.** `shared/protocol.ts` defines every message; the game and all Lambdas import it.
- **Voice lines are pre-made** with Polly at build time and shipped with the app. Live Polly is used only for Ammachi's excuse reply and the diary.

## 2. Repo layout
```
plum cake club/
├─ web/                    Vite + TypeScript + Babylon.js
│  ├─ public/models/       .glb from Blender (house, family, props)
│  ├─ public/voices/       pre-made Polly mp3, one per line in src/audio/voiceLines.json
│  ├─ public/sounds/       night, cat and carol recordings; sources in CREDITS.md
│  └─ src/
│     ├─ ui/               intro film, map, character looks, touch controls
│     ├─ game/             3D scene, house and character models
│     ├─ sim/              HOST ONLY: seed RNG, family FSM, noise, path finding, events, cake/win
│     ├─ audio/            mic loudness + calibration, excuse PCM recorder, sfx/voices
│     └─ net/              WebSocket client (snapshots, interpolation), HTTP client
├─ shared/protocol.ts      message + API types (used by web and infra)
├─ infra/                  AWS CDK app (TypeScript)
│  ├─ lib/appachan-stack.ts
│  └─ lambda/              relay.ts · excuseJudge.ts · gameEnd.ts · roulette.ts · friend.ts
├─ chrillion/infra/        a second CDK app, for Chrillion and Find the Grinch (§12)
├─ scripts/gen-voices.mjs  voiceLines.json → Polly → web/public/voices
└─ docs/images/            pictures for the READMEs
```

## 3. Frontend (browser)
| Module | Job |
|---|---|
| `game/house` | Load `.glb`, moonlight, live lamps and torches |
| `main.ts` | Keyboard, mouse and touch: move, sneak, use, hide, throw. The third-person camera follows the player; V changes the distance |
| `sim/*` (host only) | Seed RNG · family FSM (SLEEP → STIR → SEARCH → CHASE → RETURN) · path finding on the floor grid · noise falloff by distance + walls → wake meters · event director · cake/key/decoys · win/lose |
| `audio/mic` | `getUserMedia` → `AnalyserNode` → smoothed loudness above 3 s calibration; key/tap fallback |
| `audio/excuse` | Capture 16 kHz 16-bit PCM clip (~6 s) from the same mic stream |
| `net/ws` | Send input 10 Hz; apply host snapshots with interpolation |
| `net/http` | `/excuse`, `/game-end` |

## 4. Backend (AWS, CDK)
| Resource | Details |
|---|---|
| API Gateway WebSocket API | Routes `$connect`, `$disconnect`, `$default` → `relay` |
| API Gateway HTTP API | `POST /excuse` → `excuseJudge` · `POST /game-end` → `gameEnd`; stage throttling |
| λ `relay` | Join/leave rooms; relay guest → host only, host → everyone (`postToConnection`); validate message type and size (≤ 8 KB) |
| λ `excuseJudge` | PCM → Transcribe Streaming (en-IN) → Bedrock verdict JSON → Polly reply audio |
| λ `gameEnd` | Event log → Bedrock diary → Polly narration → S3; return a presigned URL |
| DynamoDB `Rooms` | On-demand, TTL (see §6) |
| S3 `Media` | Private; diary mp3s, deleted after 7 days; presigned GET URLs |
| Bedrock · Transcribe · Polly | Managed AI |
| CloudWatch · IAM | Logs and metrics; one least-privilege role per Lambda |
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

There is no leaderboard, and results are not saved.

## 7. Main flows
1. **Load** — Amplify serves the Vite build, `.glb` models and voice mp3s over HTTPS (HTTPS is required for the mic).
2. **Realtime** — host opens a room (`join`) → guests join with the code (everyone gives a name first) → the waiting room lists who is in → host presses start → the story plays for all → guests send `input` → `relay` forwards to the host → host simulates → `snapshot` to the guests. Guests walk at once on their own screen; the host puts them back after an impossible move.
3. **Caught** — the snapshot marks the cousin as questioned → that player speaks or types → `POST /excuse` with the talk so far → Transcribe → Bedrock returns `{ done, believed, reply }` → Polly speaks the reply → guest sends `answer` → host applies it. The night goes on for the others; alone, it waits. Not believed: that cousin is in bed and watches the rest. The adult who caught them waits during questioning.
4. **Game end** — host posts the event log (capped, ≤ 200 entries) and names → Bedrock writes the diary → Polly narrates → S3 → a presigned link back to the host, who passes the text on to the guests.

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
Every game uses six letters: two for the game (`AP` Don't Wake Appachan, `RR` Resolution Roulette, `CH` Chrillion, `FG` Find the Grinch, `CF` Christmas Friend) and four for the room. `shared/codes.ts` reads and checks them. Servers only know the room's four letters: each game's connection file adds the first two when it shows a code and drops them when it joins, so the servers did not have to change together.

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

## 16. Christmas Friend
A Secret Santa by post at `/friend/`, for 3 to 24 people over days or weeks. ("Christmas Friend" is what Secret Santa is called in Kerala.)

| Where | What |
|---|---|
| `shared/friend/draw.ts` | the draw, the repair, and what is wrong when no draw is possible |
| `shared/friend/group.ts` | the rules of a group, and `viewFor`, which decides what each person may know |
| `shared/friend/server.ts` | groups and who may do what; needs only the same `Store` as Roulette |
| `infra/lambda/friend.ts` | the same on the HTTP API (`POST /friend`) and DynamoDB, through `infra/lambda/store.ts` |
| `web/tools/friend-dev.ts` | the same inside `npm run dev`, kept in `node_modules/.cache/friend.json` |

- **The draw.** Nobody draws themselves, and pairs the organiser keeps apart never draw each other. It shuffles until the result is allowed, which makes every possible draw equally likely. If the pairs are so many that 3,000 shuffles fail, it solves the draw as an assignment problem (the Hungarian method), so it only ever fails when no draw exists. The organiser's page says who is stuck before they try, and warns when someone could only ever draw one person.
- **A late dropout.** The gap is closed by the same solver: keeping your person costs nothing, changing costs 1, and changing after you have bought something costs 100 more. So as few people as possible change, and buyers only if there is no other way. Usually it is one person, the one who was buying for whoever left.
- **What gives nothing away.** Everyone gets the same notice ("look in your stocking again"), and only those who changed see "You have someone new". The organiser is told that too. Pairs lock after the draw, because watching what a new pair changes would reveal it. The gift day can then only move later, because the names come out that day (midnight, Indian time).
- **If no repair is possible** (fewer than three left, or the pairs block it), the group goes back to gathering. The old draw is kept on the server, so the next one still changes as little as it can.
- **Latecomers** wait until the organiser lets them in. One other person changes.
- **Who you are** is a 128-bit token in `localStorage`, or your own link (`/friend/#CODE.token`), whose token the browser never sends in an address. There is no account and no email, so the page cannot message anyone: the organiser gets a message to paste into the group chat.
- **Private data:** a wishlist and an address go to their writer and to the person buying for them. A group is deleted 30 days after its gift day, and a person's details as soon as they leave. Whoever runs the AWS account can read the table. Anyone with a code can join before the draw, so the organiser is asked to check the names.
- **Turning it on:** `cdk deploy` in `infra/`. The page uses `VITE_API_URL`, so there is no new variable.
- **Art:** `web/tools/felt_scenes.py`, then `node tools/convert-friend.mjs`.
