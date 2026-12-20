# Don't Wake Appachan: the plan from day one

> **This is where we started, not what we shipped.** It was written on 17 December, when the project was one game. Several ideas here were never built, such as the leaderboard, spectators, pings and the photo album. For what exists today, read [README.md](README.md) and [ARCHITECTURE.md](ARCHITECTURE.md).

> Complete feature summary. Detailed rules and tables: `DESIGN.md`.

## Hackathon
- **Event:** AWS hackathon. **Theme:** Winter and the Festive Season — bring festive cheer / improve someone's winter.
- **Context:** India. **Build time:** 4 days. Must use AWS meaningfully and ship a working, demoable MVP.

## Pitch
**Don't Wake Appachan** is a 3D multiplayer co-op stealth game set in a Kerala (Mallu) Christian family home on Christmas Eve. Cousins sneak through the sleeping house at midnight to find and steal Appachan's (grandfather's) hidden plum cake. **Each player's real microphone is their noise meter** — laugh, cough or let your real dog bark, and the family wakes up and comes looking. Every family member hears, searches and reacts differently.

## Why it fits the theme
- Recreates a familiar Indian festive memory: the full family house at Christmas, plum cake, paper star lantern, cousins up to mischief.
- Built for families and cousins to play together over the holidays — same room or different cities.
- The mic turns the real room into part of the game: laughter is the fun *and* the danger.

## Setting — an authentic Mallu house
- Red oxide / tiled floors (no wooden floorboards — barefoot is quiet; noise comes from objects).
- Rooms: grandparents' bedroom, cousins' room (start/finish), hall, dining, kitchen, work area, store room, guest room, verandah, optional nadumuttam (open courtyard) and thattumpuram (kitchen loft).
- Festive dressing: paper star lantern (nakshatram), Christmas tree, crib (pulkoodu), fairy lights.
- Time: Christmas Eve, midnight until the 5 am rooster crow (~8 minutes real time).

## Core loop
1. Host creates a room; 2–4 cousins join with a code.
2. Each player calibrates their mic (3 seconds of room silence).
3. The house is generated from a random seed.
4. Cousins search for the hidden cake while avoiding the family.
5. Getaway: carry the cake back to the cousins' room as the house grows more alert.
6. End screen: score, stars, Appachan's Diary.

**Win:** cake back in the cousins' room before dawn. **Lose:** caught with cake, whole house awake, or the rooster crows.

---

## Features

### 1. Mic noise system
- Real mic loudness above each player's calibrated baseline becomes noise at **that player's character**.
- Noise fades with distance and walls, filling each sleeper's **wake meter**; silence slowly drains it.
- **Noise cover:** Appachan's snores, ceiling fans, rain on the tiled roof, carol party and poltergeist sounds hide player noise — time your moves to them.
- **Noise rings** show visually how far sound travels.
- **Whisper OK, normal voice not:** cousins in the same room can whisper plans.
- **Fake snore:** when an adult checks a hiding spot, snore into the mic to pass as asleep — too loud and it fails.

### 2. Stealth
- **Hiding spots:** under a cot, behind a curtain, inside the almirah, behind the Christmas tree.
- **Hold breath:** when an adult passes, the hiding player must keep real silence for ~5 seconds.
- **Torches:** awake adults carry torches with visible vision cones; players have a phone torch with limited battery that adults can see.

### 3. The hidden cake (random every session)
- **Hiding places:** top of the steel almirah, rice tin, thattumpuram, fridge, under Appachan's cot, behind the Christmas tree, locked cupboard.
- **Decoy tins:** identical round cookie tins — one has cake, the rest hold a sewing kit, murukku or old bills.
- **Clues:** a smell trail that grows stronger near the cake; Kunjumon's crumb trail; Ammachi talking in her sleep ("cake… almirah…") — heard only up close.
- **Key heist:** the cake is locked; the key is under Appachan's pillow or on Ammachi's keychain.
- **Greed:** a slice is quiet and scores less; the whole cake needs two cousins carrying together and scores more. Carrying more makes you louder.
- **Side snacks:** achappam, kuzhalappam, unniyappam jars for bonus points — crunchy and noisy. Eating cake on the way makes the cashews crunch.

### 4. Kerala noise objects (placed randomly)
Steel tumblers and vessels (clang), chappal pile (step noise), coconut scraper (yelp), iron door bolts (clank unless slow), wooden doors (creak unless oiled), steel almirah (metallic creak), wooden cot (creak), stacked plastic guest chairs (topple), grass mats with relatives sleeping on the floor (rustle), mosquito nets (stir the sleeper), wet mopped floor (slip), mosquitoes (slap = noise, ignore = blurry view), moonlit nadumuttam (shortcut but visible).

### 5. Items
Oil can (silence a door), chicken bone (bribe the dog), pillow (muffle one noise / make a bed dummy), towel (silence a door bell), key (open the cake's hiding place), chappal (throw as a distraction).

### 6. The family — behaviour AI
State machines: **SLEEP → STIR → SEARCH → CHASE → RETURN**, with navmesh pathfinding to the last heard noise.

| Member | Hearing | Reaction |
|---|---|---|
| Appachan (grandfather) | Low; snores | Wakes with a torch; slow, thorough search |
| Ammachi (grandmother) | High | Checks the cake; raises whole-house alert if it's missing; questions caught cousins |
| Uncle (hall sofa) | Medium | Half-wakes and mumbles; fully wakes if bumped |
| Aunty (guest room) | Medium | Calls "Who's there?" and checks nearby rooms |
| Kuttan (dog) | Very high | Barks and wakes everyone — must not be alerted |

Voice lines in Indian English with Malayalam words ("Aara athu?!" — "Who's there?!"), with subtitles.

### 7. Trouble-makers
- **Kunjumon:** little cousin who's awake and wants cake — share or he yells.
- **Pinky the cat:** knocks things over at random.
- **Traitor cousin (optional mode):** one player is secretly Ammachi's spy; can knock over a steel tumbler or slam a door bolt, then blame others.

### 8. Random events
| Event | What happens |
|---|---|
| **Poltergeist** | Lights flicker, spooky sound in a random room; Appachan investigates with his torch; dog gets restless; players hide. Its noise also covers players |
| **Bed check** | Ammachi checks the cousins' room; empty beds raise the alert unless a pillow dummy is under the blanket |
| Carol party | Carol singers with drums at the gate — ~20 s of cover, but an adult gets up to pay them |
| Power cut | Lights and fans stop — fan noise no longer covers players |
| Ammachi's midnight snack | She goes to the kitchen and moves the cake |
| Gulf call | Uncle's phone rings; he walks to the hall to talk |
| Bathroom trip | A random adult walks through the house |
| Rain / thunderstorm | Rain covers noise; lightning lights the house |
| Neighbour's dog | Kuttan stirs |
| Kunjumon sleepwalks | He bumps into things |
| Midnight church bells | ~10 s of free noise cover |

**Event director:** events come more often when cousins are doing well and less when they struggle, keeping tension steady.

### 9. Co-op between cousins
- **Cousin roles:** Lookout (peeks through keyholes and window grills, sees adults on the map), Small one (fits under cots, climbs to the loft), Strong one (carries the whole cake, moves chairs), Sweet talker (one guaranteed excuse).
- **Silent pings:** "stop", "go", "adult here", "cake here" — talking is noise, so cousins communicate with pings.
- **Distraction:** throw a chappal into a far room to pull an adult away while others grab the cake.

### 10. Getting caught — talk your way out
When caught, Ammachi asks "Enthaa ivide?" ("What are you doing here?"). The player has 10 seconds to speak an excuse into the mic. **Amazon Transcribe** converts it to text, **Bedrock** decides whether Ammachi believes it given the situation ("came for water" fails if you're holding cake), and **Polly** speaks her reply. Believed → sent back to bed with a warning; not believed → caught.

### 11. One house, randomised
- **One fixed house map** — the same Mallu house every game. Replay variety comes from randomising what's inside it.
- **One seed per session** decides: cake spot, decoy tins, key location, noise-object placement, where relatives sleep, and which events occur.
- **Daily seed:** everyone gets the same seed each day, with a daily leaderboard.

### 12. Replay and progression
- **12 Nights of Christmas:** Dec 13–25, one new night unlocks each day with its own twist (advent-calendar style).
- **Difficulty:** easy night for kids, hard night for adults.
- **Achievements:** "Kuttan never woke", "Robbed the almirah", "Escaped Ammachi's questioning".
- **Score and stars:** cake taken, time, noise made; "Silent Ninja" rating.
- **Skins:** Christmas Papa costume, lungi, Gulf-uncle sunglasses.
- **Family Hall of Fame:** stats kept across games and Christmases.

### 13. Party and sharing
- **Spectator / audience control:** family watching on a TV or laptop sees the whole house and can trigger the poltergeist, the Gulf call or a door bell from their phones.
- **Appachan's Diary:** after each game, Bedrock writes a funny diary entry from the game's event log using players' names; Polly reads it aloud.
- **Family group chat recap:** the diary shown as group-chat messages and voice notes from Appachan and Ammachi (generic chat look, no third-party branding).
- **Family photo album:** auto-captured funny moments (caught, escape), stored in S3 and shareable.

### 14. Accessibility
Subtitles for all voice lines; no-mic mode (noise from movement speed); keyboard/tap fallback if mic permission is denied; difficulty levels.

---

## Technology
- **Language:** TypeScript everywhere (game, Lambdas, infrastructure).
- **Target:** laptop first (keyboard + mouse); phones later.
- **Engine:** Babylon.js in the browser (mic works via Web Audio API; PBR, shadows, glow, built-in navmesh). Unity ruled out — its Microphone API doesn't work in WebGL builds.
- **Camera mix:** angled top-down "dollhouse" view as main; V key toggles third-person over-shoulder; first-person peek from a fixed camera while hiding (almirah gap, under the cot).
- **Art:** custom models built in Blender (with Claude via a Blender connector), exported as `.glb`; moonlight baked in Blender, torches lit live.
- **Infrastructure:** AWS CDK in TypeScript.
- **Multiplayer:** host-authoritative — the host's client runs the family AI, event director and seed; other clients send position, actions and mic noise ~10×/second.

### AWS services
| Service | Role |
|---|---|
| Amplify Hosting | Serves the game over HTTPS (needed for mic access) |
| API Gateway (WebSocket + HTTP) | WebSocket: real-time multiplayer and spectator link. HTTP: excuse, game end, leaderboard |
| Lambda | Message relay; excuse judging; end-of-game processing |
| DynamoDB | Rooms, connections, scores, leaderboards, achievements, Hall of Fame |
| Transcribe | Converts spoken excuses to text |
| Bedrock | Judges excuses; writes Appachan's Diary |
| Polly | Family voice lines (mostly pre-generated), Ammachi's replies, diary narration |
| S3 | Diary audio, shareable cards, photo album |
| Cognito (later) | Family accounts for Hall of Fame |

```
Cousin + spectator clients (Babylon.js + mic)
      │ wss: move, noise, actions, pings, audience triggers
      ▼
API Gateway WebSocket ──► Lambda relay ──► DynamoDB (rooms, connections)
      ▲
      │ family AI state, events
   Host client (family AI, event director, seed)

Caught ──► Lambda ──► Transcribe (excuse) ──► Bedrock (verdict) ──► Polly (reply)
Game end ──► Lambda ──► Bedrock (diary) + Polly (voice) ──► S3 (audio, cards, album)
Hosting: AWS Amplify (HTTPS)
```

## Scope tiers (proposed)
| Tier | Features |
|---|---|
| **Must (MVP)** | 3D Mallu house; mic noise + calibration + fallback; noise rings; Appachan, Ammachi, Kuttan; hiding + hold breath; hidden random cake + decoy tins; key heist; Kerala noise objects; Poltergeist, carol party, power cut, Ammachi moves the cake; multiplayer 2–4 + silent pings; getaway; talk your way out; diary + Polly; subtitles |
| **If time** | Uncle, Aunty, Kunjumon; bed check + pillow dummy; cousin roles; chappal distraction; spectator triggers; sleep-talk clue; relatives on floor mats; mosquito; Gulf call; event director; items; snore cover; side snacks |
| **Later** | Traitor cousin; 12 Nights of Christmas; daily seed + leaderboard; achievements, skins, Hall of Fame; photo album; group-chat recap; thunderstorm; co-op whole-cake carry; cat; Cognito |

## 4-day plan
| Day | Deliverable |
|---|---|
| 1 | 3D house, one player moving, mic noise + calibration, Appachan wake/search |
| 2 | Ammachi + Kuttan, hiding + hold breath, hidden random cake, Poltergeist → **solo game playable** |
| 3 | Multiplayer + pings, remaining Must events, talk your way out. **Feature freeze** |
| 4 | Diary + Polly, polish, mobile controls, demo rehearsal |

## Demo
Judges join a room. Someone giggles; Appachan wakes and walks toward them. They hide and hold their breath. One gets caught and must talk their way out to Ammachi live. The rest find the cake among decoy tins and escape. The end screen reads a diary entry with their names.

## Risks and day-1 checks
- 3D + multiplayer + mic + AI in 4 days is ambitious — solo playable by end of Day 2, feature freeze end of Day 3.
- Test on Day 1: mic on iPhone Safari; Babylon.js on low-end Android; Lambda relay latency; Transcribe on mixed Malayalam/English; Bedrock, Polly and Transcribe availability in Mumbai (ap-south-1).
- Custom Blender modelling takes time — budget it on Day 1 and keep models low-poly.
- Use only CC0 or own assets; don't copy any existing game's name, characters or art.
