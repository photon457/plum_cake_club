// Places in the house that can be used: hiding spots, cake tins and keys.
import type { Vec2 } from '../../../shared/protocol';

export interface Spot { id: string; name: string; pos: Vec2 }

export const HIDE_SPOTS: Spot[] = [
  { id: 'cot-cousins', name: 'under your cot', pos: { x: 2.5, y: 3.5 } },
  { id: 'cot-guest', name: 'under the guest cot', pos: { x: 12.5, y: 3.5 } },
  { id: 'table-hall', name: 'under the hall table', pos: { x: 11.5, y: 8.5 } },
  { id: 'curtain', name: 'behind the curtain', pos: { x: 1.5, y: 9.5 } },
  { id: 'tree', name: 'behind the Christmas tree', pos: { x: 22.5, y: 9.5 } },
  { id: 'almirah', name: 'inside the almirah', pos: { x: 2.5, y: 12.5 } },
  { id: 'table-dining', name: 'under the dining table', pos: { x: 18.5, y: 13.5 } },
];

export const TIN_SPOTS: Spot[] = [
  { id: 'almirah-top', name: 'on top of the steel almirah', pos: { x: 2.5, y: 13.5 } },
  { id: 'rice', name: 'in the rice bin', pos: { x: 11.5, y: 12.5 } },
  { id: 'fridge', name: 'in the fridge', pos: { x: 13.5, y: 12.5 } },
  { id: 'under-cot', name: "under Appachan's cot", pos: { x: 21.5, y: 3.5 } },
  { id: 'tree-tin', name: 'under the Christmas tree', pos: { x: 22.5, y: 8.6 } },
  { id: 'cupboard', name: 'in the dining cupboard', pos: { x: 19.5, y: 12.5 } },
  { id: 'guest-shelf', name: 'on the guest room shelf', pos: { x: 13.5, y: 3.5 } },
];

export const KEY_SPOTS: Spot[] = [
  { id: 'pillow', name: "Appachan's pillow", pos: { x: 20.5, y: 3.5 } },
  { id: 'hook', name: 'the kitchen key hook', pos: { x: 14.5, y: 11.5 } },
];
