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
2. **Realtime** — host opens a room (`join`) → guests join with the code → host presses play → guests send `input` → `relay` forwards to the host → host simulates → `snapshot` to the guests. Guests walk at once on their own screen; the host puts them back after an impossible move.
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
