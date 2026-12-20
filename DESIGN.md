# Don't Wake Appachan: the rules

How the 3D game works under the hood. [Back to the main README](README.md)

![Walking up to the house at night](docs/images/appachan.webp)

## Loop
Cross the yard, enter the house, take the key (always under Appachan's pillow, upstairs), open the right tin on either floor (one cake, four decoys), and carry the cake to the gate. Everything you do makes noise; the family and Kuttan wake by distance, walls and floors.

## Systems (`web/src/sim`, pure TypeScript)
- `game.ts`: one night. Movement, noise, hiding, items, cake, catching, scoring.
- `family.ts`: sleep → stir → search → chase → return. `dog.ts`, `events.ts`.
- `grid.ts` / `layout.ts`: two floors on one grid (first floor offset by 48 columns), stairs as a ramp.
- `config.ts`: every tunable number.

## Noise
Your voice (mic) or key presses set loudness 0..1. Walls halve it, floors cut it to 40%. Events mask it (carol, bells, poltergeist 0.5×, rain 0.55×, fan 0.9×).

## Hiding
Safe unless an adult watched you get in. If an adult is within 2.2 m you must hold your breath: anything above 0.08 loudness gives you away. A steady soft hum (0.14 to 0.30) for 1.6 s counts as a fake snore and sends adults within 4.4 m back to bed.

## Items
Chappal (F): throw, loud slap where it lands. Oil can: silences one creaky door. Chicken bone: Kuttan chews for 45 s. Snacks: +75 points each, with a crunch.

## Score
`1000 + stars × 200 + snacks × 75 + seconds left`. Stars: win, under 12 noise-seconds, under half the round.

## Art
Blender scripts in `web/tools` build house, land, props and characters into four GLBs. Characters are modular parts tinted from `shared/appearance.ts`.
