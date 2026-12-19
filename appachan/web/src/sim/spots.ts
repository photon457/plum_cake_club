// Places in the house that can be used: hiding spots, cake tins and keys.
import type { Vec2 } from '../../../shared/protocol';
import { at } from './layout';

export interface Spot { id: string; name: string; pos: Vec2; lift?: number; upstairs?: boolean }

export const HIDE_SPOTS: Spot[] = [
  { id: 'cot-guest', name: 'under the guest cot', pos: at(0, 2.5, 1.5) },
  { id: 'table-dining', name: 'under the dining table', pos: at(0, 15.5, 3.5) },
  { id: 'table-hall', name: 'under the hall table', pos: at(0, 6.5, 10.5) },
  { id: 'tree', name: 'behind the Christmas tree', pos: at(0, 1.5, 9.5) },
  { id: 'curtain', name: 'behind the curtain', pos: at(0, 1.5, 11.5) },
  { id: 'almirah-store', name: 'inside the store almirah', pos: at(0, 1.5, 14.5) },
  { id: 'almirah-ammachi', name: "inside Ammachi's almirah", pos: at(1, 1.5, 6.5) },
  { id: 'cot-spare', name: 'under the spare cot', pos: at(1, 16.5, 1.5) },
  { id: 'table-up', name: 'under the upstairs table', pos: at(1, 5.5, 11.5) },
];

/** Where the plum cake can be. Only upstairs spots are real: the rest hold decoys. */
export const TIN_SPOTS: Spot[] = [
  { id: 'shelf-appachan', name: "on the shelf above Appachan's cot", pos: at(1, 3.5, 1.5), lift: 1.65, upstairs: true },
  { id: 'almirah-top', name: "on top of Ammachi's almirah", pos: at(1, 1.5, 5.5), lift: 2.1, upstairs: true },
  { id: 'pooja-cupboard', name: 'in the pooja room cupboard', pos: at(1, 25.5, 16.5), lift: 1.65, upstairs: true },
  { id: 'spare-trunk', name: 'in the spare room trunk', pos: at(1, 20.5, 6.5), lift: 0.62, upstairs: true },
  { id: 'nursery-trunk', name: 'in the nursery trunk', pos: at(1, 25.5, 5.5), lift: 0.62, upstairs: true },
  { id: 'rice', name: 'in the rice bin', pos: at(0, 22.5, 1.5), lift: 0.72 },
  { id: 'fridge', name: 'in the fridge', pos: at(0, 25.5, 1.5), lift: 1.9 },
  { id: 'dining-cupboard', name: 'in the dining cupboard', pos: at(0, 14.5, 1.5), lift: 1.6 },
  { id: 'guest-almirah', name: 'in the guest almirah', pos: at(0, 6.5, 1.5), lift: 2.1 },
  { id: 'work-cupboard', name: 'in the work area cupboard', pos: at(0, 25.5, 14.5), lift: 1.6 },
  { id: 'store-trunk', name: 'in the store room trunk', pos: at(0, 4.5, 16.5), lift: 0.62 },
];

export type PickupKind = 'oil' | 'bone' | 'snack';
export interface Pickup { id: string; kind: PickupKind; name: string; pos: Vec2; taken: boolean }

/** Things lying about that help: oil for a creaky door, a bone for Kuttan, and snack jars for bonus points. */
export const PICKUPS: Omit<Pickup, 'taken'>[] = [
  { id: 'oil', kind: 'oil', name: 'the coconut oil can', pos: at(0, 23.5, 11.5) },
  { id: 'bone', kind: 'bone', name: 'a chicken bone', pos: at(0, 24.5, 2.5) },
  { id: 'achappam', kind: 'snack', name: 'the achappam jar', pos: at(0, 16.5, 5.5) },
  { id: 'kuzhalappam', kind: 'snack', name: 'the kuzhalappam jar', pos: at(0, 10.5, 15.5) },
  { id: 'unniyappam', kind: 'snack', name: 'the unniyappam jar', pos: at(1, 18.5, 5.5) },
];

/** The main fuse, in a box on the east wall outside. Pulling it puts the whole house in the dark. */
export const FUSE: Spot = { id: 'fuse', name: 'the main fuse', pos: at(0, 29, 9.5) };

export const KEY_SPOTS: Spot[] = [
  { id: 'pillow', name: "Appachan's pillow", pos: at(1, 2.5, 1.5) },
  { id: 'hook', name: 'the kitchen key hook', pos: at(0, 24.5, 6.5) },
];
