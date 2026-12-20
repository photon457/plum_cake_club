# Chrillion

![A star flies past the clouds after a rare answer](../docs/images/chrillion.webp)

One of the five games in [Plum Cake Club](../README.md), at `/chrillion/`. Seven questions, 25 seconds each, one answer. Any true answer lifts your star off the Christmas tree, and the fewer people who would say it, the higher it goes: past the rooftops, the wool clouds, Santa's flight path and the northern lights, up to the Christmas Star at 7,000 m. (It was first called KrisKrill; the old address sends people on.)

- **Today's climb:** the same seven questions for everyone, once a day. No question returns until the whole bank has been used.
- **Free climb:** a random seven, as often as you like.
- **With friends:** up to eight in a room, by invite link or six-letter code, same questions at the same moment.

## Run it

From the `web` folder:

```powershell
npm install
npm run dev
```

Then open http://localhost:5173/chrillion/. The dev server has its own judge and rooms, so nothing else is needed. For the AI judge, put this in `web/.env.local` (never in a `VITE_` variable, which everyone can read) and start the dev server again:

```
OPENROUTER_API_KEY=your key
```

`OPENROUTER_MODEL` there picks another model. The default is `anthropic/claude-haiku-5.5`. Without a key, only the built-in lists count.

## Scoring

| Rank | Points | Said by about |
|---|---|---|
| Lump of coal | 0 | no answer that counts |
| Tinsel | 10 to 20 | 30 in 100 or more, down to 17 |
| Candy cane | 25 to 40 | 13 in 100 |
| Silver bell | 45 to 65 | 6 in 100 |
| Santa's sleigh | 70 to 85 | 2 or 3 in 100 |
| Chrillion | 90 to 100 | fewer than 1 in 100 |

One point is 10 metres.

- **Guess to fact:** points start from the list's or the AI's guess, and move towards how often people really give the answer. Our guess weighs as much as 300 real answers (`GUESS_WEIGHT`). Players see the real share once a question has 100 answers.
- **The lantern** doubles one answer in a climb. It is spent even if the answer doesn't count.
- **Three tries** at each question while the lights last. The clock stops while an answer is judged.
- **The same answer as a friend:** you split its points.

## How an answer is judged

`POST /answer` with `{ question, answer }`:
1. The question's own list is tried first, forgiving small typing slips.
2. An answer not on the list goes to an AI through OpenRouter, once. It gets the whole list as a measuring stick, says whether the answer counts, how many people in 100 would say it, and one line for the player. The ruling is kept for 90 days.
3. If the AI is slow, down or has no key, the list decides.

The prompt is `SYSTEM` in `shared/chrillion/judge.ts`. What the player typed is wrapped in `<answer>` and can't close that tag.

## Where things are

| Where | What |
|---|---|
| `shared/chrillion/questions.ts`, `bank.json` | the 49 questions, matching, the daily seven |
| `shared/chrillion/ranks.ts` | points, ranks, sharing, the lantern |
| `shared/chrillion/judge.ts` | the judge, its prompt and the OpenRouter call |
| `shared/chrillion/relay.ts` | rooms; passes messages and never reads game data |
| `web/src/chrillion/` | `main.ts` screens, `party.ts` rules of a room (run in the host's browser), `climb.ts` scenery, `sound.ts` music and effects, `diary.ts` records |
| `web/tools/chrillion-dev.ts` | judge and rooms inside the dev server |
| `web/tools/felt_scenes.py` | the Blender scenes for the art; `convert-chrillion.mjs` turns renders into webp |
| `chrillion/infra/` | the same judge and rooms on AWS |

## Deploy the backend

The stack holds two functions: `answer` judges answers, and `relay` keeps rooms together for this game and for Find the Grinch.

From the `chrillion/infra` folder:

```powershell
npm install
npm run deploy
```

The stack keeps its first name, `KrisKrill`, so it updates the live one and its addresses in `web/.env.production` stay the same. The key is a SecureString in Parameter Store, in `ap-southeast-2`, named `/family-games/openrouter-key`, shared with Resolution Roulette. Add it in the AWS console under Systems Manager, Parameter Store.

Until this version is deployed, the live server still judges with Bedrock, gives no remarks, and lets in four players, not eight, and closes a room as soon as its host loses the connection.

## More questions

From the `chrillion/infra` folder:

```powershell
npm run questions
```

Writes new ones into the bank with an AI on OpenRouter, using the key in `web/.env.local`. Anything that fails `faults()` is dropped, but it can't tell whether an answer is true, so read them before you commit.
