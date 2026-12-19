# KrisKrill

A 2D Christmas quiz. Seven open questions, 25 seconds each. Every right answer lifts your paper star off the Christmas tree, and the rarer the answer, the higher it goes: rooftops, snow clouds, Santa's flight path, northern lights, deep space, and at 7,000 m the Christmas Star.

Everyone gets the same seven questions on the same day. "Play again" deals a random seven.

**Play with friends:** two to four players in a room with a four-letter code or an invite link. All get the same questions at the same time, answers stay hidden until everyone is done, and friends' stars fly beside yours.

## Run it

```powershell
npm --prefix web install
npm --prefix web run dev      # http://localhost:5173
npm --prefix web test
npm --prefix web run build    # production build in web/dist
```

It plays without a backend: the built-in lists in `shared/questions.ts` decide what counts.

To try rooms without AWS, put `VITE_WS_URL=ws://localhost:8787` in `web/.env.local` and run the local room server beside the game:

```powershell
npm --prefix infra run rooms
```

## Questions

All questions are made before anyone plays: 14 in `shared/questions.ts` and the rest in `shared/bank.json`. To add more with Claude on Bedrock, run this, then read the new ones before you commit them:

```powershell
npm --prefix infra run questions
```

The script drops any question that fails `faults()`: no answers at some rarity, a spelling listed twice, or a badly formed prompt. It cannot tell whether an answer is true.

## Backend (AWS CDK)

WebSocket API → Lambda `relay` → DynamoDB: rooms. The host's browser runs the game (`web/src/party.ts`); the relay only passes messages.

`POST /answer` → Lambda:
1. The built-in list is tried first.
2. An answer not on the list goes to Claude on **Bedrock**, once. The verdict is kept in **DynamoDB** for 90 days.
3. DynamoDB counts every right answer. Once a question has 100 answers, real shares ("3% of players said it") replace our guessed points.

```powershell
npm --prefix infra install
npm --prefix infra test
npm --prefix infra run deploy
```

Put the printed `ApiUrl` and `WsUrl` in `web/.env.local` as `VITE_API_URL=...` and `VITE_WS_URL=...`. If a call fails or takes over 6 seconds, the game uses its own list.

## Points

| Rarity | Points | Share of players |
|---|---|---|
| Everyone says that | 10 | 20% or more |
| Good one | 25 | 10% or more |
| Not many say that | 45 | 4% or more |
| Rare | 70 | 1.5% or more |
| Star-bright | 100 | less |

One point is 10 metres.

## Files

- `shared/questions.ts`: questions, answer matching, scoring
- `web/src/sky.ts`: draws the whole climb on one canvas, no image files
- `web/src/main.ts`: the game; `judge.ts`: backend call with fallback
- `web/src/party.ts`: rules for playing together; `room.ts`: the connection
- `infra/lambda/answer.ts`, `infra/lambda/relay.ts`, `infra/lib/kriskrill-stack.ts`: backend
