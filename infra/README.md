# The AWS backend

One CDK stack, `Appachan`, for Don’t Wake Appachan, Resolution Roulette and Christmas Friend. Chrillion and Find the Grinch use the stack in [`chrillion/infra`](../chrillion/README.md#deploy-the-backend). [Back to the main README](../README.md)

![Every path from a player’s browser to AWS](../docs/images/architecture.webp)

## What it creates

| Function | Reached by | What it does | Uses |
|---|---|---|---|
| `relay` | WebSocket | Passes messages between the cousins in a room | DynamoDB |
| `excuseJudge` | `POST /excuse` | Hears your excuse, decides, and answers as Ammachi | Transcribe, Bedrock, Polly |
| `gameEnd` | `POST /game-end` | Writes and reads out Appachan’s diary | Bedrock, Polly, S3 |
| `roulette` | WebSocket | Runs Resolution Roulette and keeps the sealed tins | DynamoDB, Parameter Store |
| `friend` | `POST /friend` | Runs Christmas Friend: the draw, dropouts and wishlists | DynamoDB |

- **Kept safe:** the tables for sealed tins and gift groups have point-in-time recovery and stay if the stack is deleted. Rooms and diary recordings do not.
- **Kept private:** each function has its own role. The S3 bucket is closed to the public, and recordings open with links that last an hour. Spoken excuses are never stored.
- **Kept cheap:** every API has a request limit, tables are paid for by use, and rooms and recordings delete themselves.

## Deploy it

You need an AWS login on your computer. The region is Sydney (`ap-southeast-2`), set at the end of `lib/appachan-stack.ts`.

```bash
npm install
npm run deploy
```

The first time in an account and region, run `npx cdk bootstrap` before the deploy.

It prints three addresses. Put them in `web/.env.production`, or in the environment variables in Amplify:

| Printed as | Goes in |
|---|---|
| `ApiUrl` | `VITE_API_URL` |
| `WsUrl` | `VITE_WS_URL` |
| `RouletteWsUrl` | `VITE_ROULETTE_WS_URL` |

**For AI prophecies in Roulette,** add an OpenRouter key in the AWS console, under Systems Manager, Parameter Store, as a SecureString named `/family-games/openrouter-key`. Without it, the game uses prophecies of its own.

## Check it

```bash
npm test
npm run build
npm run synth
```

These run the tests, check the types, and show what would be deployed without deploying it.
