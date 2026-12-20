<p align="center">
  <img src="docs/images/banner.webp" alt="Plum Cake Club: five Christmas games for people who can’t be in the same room. A felt biscuit tin, a letterbox, Appachan with his plum cake, a Christmas tree and the Grinch stand on a snowy hill." width="100%" />
</p>

<!-- Before you submit: add the two links below, then delete the comment marks around them.
<h3 align="center">
  <a href="https://YOUR-SITE.amplifyapp.com">Play it now</a> &nbsp;&nbsp;|&nbsp;&nbsp; <a href="https://YOUR-VIDEO-LINK">Watch the demo (under 3 minutes)</a>
</h3>
-->

Christmas is loud when everyone is home. It is very quiet in a hostel room, on a night shift, or in a city where it isn’t even midnight yet.

**Plum Cake Club** gives those people one evening together. One person opens a room and sends six letters to the group chat. Everyone else joins from the browser on their phone or laptop, with nothing to install and no account to make.

Built in four days on AWS for [Winter Hacks](https://www.wemakedevs.org/aws/winter), by WeMakeDevs and AWS Builder Center, 17 to 20 December 2026.

**On this page:** [The games](#the-games) | [How it runs on AWS](#how-it-runs-on-aws) | [The hard parts](#the-hard-parts) | [Run it yourself](#run-it-yourself) | [What’s in the repo](#whats-in-the-repo)

## The games

### Don’t Wake Appachan

<img src="docs/images/appachan.webp" alt="Walking up to a Kerala house at night, past paper lanterns and a flower pattern on the ground, towards a door with a red paper star." width="100%" />

It’s Christmas Eve in your grandfather’s old house in Kerala, and his plum cake is hidden somewhere inside. Creep in, take the key from under his pillow, and get the cake back to the gate before the rooster crows.

**Your real microphone is the noise meter.** If you laugh, he wakes up. If Ammachi (grandmother) catches you, you talk your way out: say your excuse out loud, and she listens, argues back and decides whether she believes you. In the morning, Appachan writes a diary about what you did.

*A 3D game for 1 to 4 players. It works without a microphone too.*

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/images/grinch.webp" alt="Five snowmen in a row. One has its head pulled off, and the Grinch is underneath." width="100%" />
      <h3>Find the Grinch</h3>
      Everyone gets the same secret word, except the Grinch in the snowman suit. Give a clue each, work out who’s bluffing, then pull off their head.
      <br /><br /><em>3 to 8 online, or up to 12 passing one phone round.</em>
    </td>
    <td width="50%" valign="top">
      <img src="docs/images/chrillion.webp" alt="A smiling star flies past clouds and a parachute to 1,000 metres after a rare answer." width="100%" />
      <h3>Chrillion</h3>
      Seven Christmas questions. Give an answer that’s true but that hardly anyone would think of, and your star flies off the tree towards 7,000 metres.
      <br /><br /><em>1 player, or up to 8 friends. There’s a new climb every day.</em>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/images/roulette.webp" alt="Folded paper slips in a red felt biscuit tin, beside the form to open a room." width="100%" />
      <h3>Resolution Roulette</h3>
      Write a New Year resolution for a friend and guess who wrote yours. Then everything is sealed in a biscuit tin that really does stay shut until midnight on New Year’s Day.
      <br /><br /><em>3 to 8 players, each on their own phone.</em>
    </td>
    <td width="50%" valign="top">
      <img src="docs/images/christmas-friend.webp" alt="Five named stockings on a line, and a gift tag that says who you are buying for." width="100%" />
      <h3>Christmas Friend</h3>
      A Secret Santa by post. Share wishlists in private, keep couples apart, and carry on when somebody drops out late, without anyone’s secret getting out.
      <br /><br /><em>3 to 24 people, over days or weeks.</em>
    </td>
  </tr>
</table>

### On the phone in your hand

<img src="docs/images/phones.webp" alt="Five phones showing the landing page, Chrillion, Resolution Roulette, Find the Grinch and Christmas Friend." width="100%" />

Every page works from a 320-pixel phone up to a laptop, upright and sideways. The 3D game asks you to turn your phone, then gives you a thumb stick and buttons.

### And something hidden in the cake

On the landing page, tap the plum cake Appachan is holding. We won’t say more than that.

## How it runs on AWS

<img src="docs/images/architecture.webp" alt="Seven paths from the player’s browser through API Gateway and Lambda to DynamoDB, Transcribe, Bedrock, Polly and S3. The table below says the same in words." width="100%" />

The whole backend is serverless and written in TypeScript with the AWS CDK. There are two stacks: [`infra/`](infra) and [`chrillion/infra/`](chrillion/infra).

| Service | What it does here |
|---|---|
| **Amplify Hosting** | Builds the site and serves it over HTTPS, which browsers require before they allow a microphone |
| **API Gateway** | Three WebSocket APIs keep rooms in step, and two HTTP APIs handle everything that’s one question and one answer |
| **Lambda** | Seven small functions: relays, judges, the diary, the sealed tin and the Secret Santa draw |
| **DynamoDB** | Rooms that expire on their own, plus the sealed tins and gift groups, which have point-in-time recovery |
| **Amazon Transcribe** | Turns your spoken excuse into text, live, in Indian English |
| **Amazon Bedrock** | Claude plays Ammachi, who judges your excuse, and writes Appachan’s diary |
| **Amazon Polly** | Speaks Ammachi’s replies and reads the diary. It also recorded the family’s 58 voice clips |
| **S3** | Keeps diary recordings privately for seven days, opened with links that expire |
| **Systems Manager** | Holds the key for Chrillion’s answer judge and Roulette’s prophecies, which use Claude through OpenRouter |

**When the AI is slow or down, the games carry on.** Ammachi falls back to lines of her own, Chrillion uses its built-in answer lists, and Roulette has prophecies ready.

### Follow one excuse

You’re caught on the stairs and you say, “I only wanted some water.”

1. The browser sends a few seconds of sound to `POST /excuse`.
2. Transcribe turns it into words.
3. Claude, on Bedrock, reads the conversation and what’s in your hands. Water is believable. Water while you’re holding the cake is not.
4. Polly speaks her answer, and the game lets you go or sends you to bed.

The recording is never stored.

## The hard parts

**Keeping a secret when somebody drops out.** In Christmas Friend, nobody may draw themselves or anyone the organiser keeps apart. If a late dropout leaves a gap, the server treats the draw as an assignment problem and finds the repair that changes the fewest people, avoiding anyone who has already bought a present. Then everybody gets the same message, “look in your stocking again”, so nobody can tell whose person changed. The rules are in [`shared/friend/draw.ts`](shared/friend/draw.ts).

**A tin nobody can open early.** Roulette’s resolutions stay on the server until midnight, Indian time, on 1 January. Not even the person who opened the room can read them from their browser.

**Hiding a word on a shared line.** In Find the Grinch, one relay sends the same messages to everyone. So each player’s card is scrambled with a number only they and the host have.

**A phone that falls asleep.** Switching apps to send the room code can cut the connection. The Chrillion and Grinch rooms wait two minutes for the host to come back, and players get their seats and points back.

**A 3D house on a slow connection.** The house was 6.6 MB of models. The build now packs it to 1.3 MB and the browser unpacks it. On a simulated slow phone with 4G, the game is ready in 3.7 seconds instead of 8.1.

## Run it yourself

You need [Node.js](https://nodejs.org) 22 or newer. You don’t need an AWS account: the dev server runs its own copy of the Roulette, Chrillion, Grinch and Christmas Friend servers.

```bash
git clone https://github.com/photon457/unamed_aws_winter_hack_website.git
cd unamed_aws_winter_hack_website/web
npm install
npm run dev
```

Then open http://localhost:5173. To try a room on your own, open a second browser window and join with the code.

Without AWS, Don’t Wake Appachan plays in single player, and Ammachi and the diary use their built-in lines. [`web/README.md`](web/README.md) shows how to connect it to your own backend.

### Put it on AWS

Run these two lines inside `infra/`, then again inside `chrillion/infra/`:

```bash
npm install
npm run deploy
```

[`infra/README.md`](infra/README.md) covers what it creates and where its addresses go.

### Test it

Run `npm test` inside `web/`, `infra/` and `chrillion/infra/`. There are 187 tests. The Secret Santa ones compare the draw with every possible answer on small groups, check that each draw is equally likely, and make sure no page is ever sent something it shouldn’t know.

## What’s in the repo

| Folder | What’s inside |
|---|---|
| [`web/`](web/README.md) | The site and all five games: TypeScript, Vite, and Babylon.js for the 3D house |
| [`shared/`](shared) | Game rules and message formats, used by both the browser and Lambda |
| [`infra/`](infra/README.md) | The AWS backend for Appachan, Roulette and Christmas Friend |
| [`chrillion/`](chrillion/README.md) | Chrillion’s scoring and judge, and the AWS backend that Find the Grinch shares |
| [`ARCHITECTURE.md`](ARCHITECTURE.md) | How everything works, in detail |
| [`DESIGN.md`](DESIGN.md) | The rules of Don’t Wake Appachan |

The felt figures and the 3D house were modelled in Blender by the Python scripts in [`web/tools/`](web/tools). The night sounds and carols are CC0 or public domain, and [their sources are listed here](web/public/sounds/CREDITS.md).

## What it doesn’t do yet

- **Invites:** the site can’t message anyone. It gives the organiser a message to paste into the group chat.
- **Trust:** in Appachan, Chrillion and Find the Grinch, the host’s browser runs the game, so a determined host could cheat. Roulette and Christmas Friend run on the server for that reason.
- **Codes:** anyone with a room code can join, so share it only with your group.

## Who made it

[photon457](https://github.com/photon457), Deva Nandan and Adityashankarps.

<p align="center">
  <img src="docs/images/letter.webp" alt="The letter from the plum cake. It begins: For everyone who can’t be home this year." width="460" /><br />
  <em>All right, we’ll say a little more. Happy Christmas from Kerala.</em>
</p>
