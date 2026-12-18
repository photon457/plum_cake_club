// Not a real test: writes the layout to assets/layout.json so Blender can build the house from the same data.
import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import * as L from '../src/sim/layout';
import { TIN_SPOTS } from '../src/sim/spots';

it('exports the layout', () => {
  writeFileSync('assets/layout.json', JSON.stringify({
    map: L.MAP, offset: L.OFFSET, floorH: L.FLOOR_H, wallH: L.WALL_H, house: L.HOUSE, stairs: L.STAIRS, gate: L.GATE,
    furniture: L.FURNITURE, doors: L.DOORS, palms: L.PALMS, bananas: L.BANANAS, pillars: L.PILLARS, tulsi: L.TULSI, well: L.WELL,
    compound: [L.COMPOUND_W, L.COMPOUND_H], spawn: L.SPAWN, tins: TIN_SPOTS,
  }));
});
