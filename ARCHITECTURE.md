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
│  ├─ public/voices/       pre-made Polly mp3 + subtitles.json
│  └─ src/
│     ├─ ui/               lobby, HUD, pings, subtitles, end screen, spectator
│     ├─ game/             house loader, navmesh, player, cameras, interactables
│     ├─ sim/              HOST ONLY: seed RNG, family FSM, noise, events, cake/win
│     ├─ audio/            mic loudness + calibration, excuse PCM recorder, sfx/voices
│     └─ net/              WebSocket client (snapshots, interpolation), HTTP client
├─ shared/protocol.ts      message + API types (used by web and infra)
├─ infra/                  AWS CDK app (TypeScript)
│  ├─ lib/appachan-stack.ts
│  └─ lambda/              wsHandler.ts · excuseJudge.ts · gameEnd.ts · leaderboard.ts
├─ scripts/gen-voices.ts   Polly batch → web/public/voices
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
| API Gateway WebSocket API | Routes `$connect`, `$disconnect`, `join`, `msg` → `wsHandler` |
| API Gateway HTTP API | `POST /excuse` → `excuseJudge` · `POST /game-end` → `gameEnd` · `GET /leaderboard` → `leaderboard`; stage throttling |
| λ `wsHandler` | Join/leave rooms; relay guest → host only, host → everyone (`postToConnection`); validate message type and size (≤ 4 KB) |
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
| `join` | client → λ | `room`, `name`, `role` (`host` / `player` / `spectator`) |
| `start` | host → all | `seed`, player list, roles |
| `input` | guest → host (10 Hz) | `seq`, `pos`, `rot`, `anim`, `noise` (0–1), `action?` (`hide`, `grab`, `open`, `throw`) |
| `snapshot` | host → all (10 Hz) | `tick`, family `[id, pos, state, torchDir]`, players, changed objects, wake meters |
| `event` | host → all | `type` (`poltergeist`, `carol`, `powerCut`, `bedCheck`…), `room` |
| `ping` | any → all | `kind` (`stop`, `go`, `adult`, `cake`), `pos` |
| `trigger` | spectator → host | `event` (audience control) |
| `caught` / `verdict` | host → all | who was caught; excuse result |
| `end` | host → all | result, score |

The relay never reads game data; it only checks `type`, size and room.

## 6. DynamoDB keys (single table)
| PK | SK | Data |
|---|---|---|
| `ROOM#<code>` | `META` | `hostConnId`, `status`, `ttl` |
| `ROOM#<code>` | `CONN#<connId>` | `name`, `role`, `ttl` |
| `CONN#<connId>` | `META` | `room` (for `$disconnect` lookup), `ttl` |
| `GAME#<id>` | `META` | players, result, diary S3 key |
| `LB#<yyyy-mm-dd>` | `<score padded>#<gameId>` | names, time, stars |

## 7. Main flows
1. **Load** — Amplify serves the Vite build, `.glb` models and voice mp3s over HTTPS (HTTPS is required for the mic).
2. **Realtime** — host creates a room (`join` as host) → guests join with the code → host sends `start {seed}` → guests send `input` → `wsHandler` forwards to the host → host simulates → `snapshot` to everyone.
3. **Caught** — host sends `caught` → caught player records ~6 s PCM → `POST /excuse` with clip + context (holding cake? which room?) → Transcribe → Bedrock returns `{ believed, reply }` → Polly speaks the reply → player gets the verdict → host applies it. The adult who caught them waits during questioning.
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
- Validate at every boundary: room code format, name ≤ 20 chars, WebSocket message ≤ 4 KB, excuse clip ≤ 600 KB, event log ≤ 200 entries.
- API stage throttling; Bedrock `max_tokens` capped.
- Excuse text goes to Bedrock inside clear delimiters as *player speech*, never instructions; the reply must parse as `{ believed: boolean, reply: string }`, else treated as "not believed".
- Excuse audio is never stored. Only nicknames, no personal data.
- S3 private; access only through presigned URLs. One IAM role per Lambda with only what it needs.

## 10. Day-1 checks
- Bedrock, Transcribe Streaming and Polly (neural en-IN voice) available in ap-south-1? If not, call them from us-east-1.
- Transcribe on Indian-English excuses (and whether Malayalam streaming is supported).
- Lambda relay latency with 4 laptops in one room; cold start (send a warm-up message in the lobby).
- Babylon.js frame rate with the Blender house on a mid-range laptop.
- Mic access in Chrome and Edge over HTTPS.
