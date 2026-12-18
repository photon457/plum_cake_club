// The family and pets, from the Blender models, with walking and sleeping poses. Every character faces +x.
// A look (shared/appearance.ts) picks the hair, outfit and extras, and tints the skin, clothes and hair.
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Node } from '@babylonjs/core/node';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { type Appearance, PRESETS, type PresetId } from '../../../../shared/appearance';
import { type Models, copyTree, flipNode, spawnProp } from './models';

export type Who = PresetId;

const MODEL_HEIGHT = 1.72; // the Blender body, with hair, is this tall
const LONG = new Set(['mundu', 'saree', 'skirt']);
const GARMENT: Record<string, string> = { mundu: 'ch_mundu', saree: 'ch_saree', skirt: 'ch_skirt', lungi: 'ch_lungi' };

export function buildPerson(models: Models, who: Who, look: Appearance = PRESETS[who]) {
  const scene = models.scene;
  const tints: Record<string, StandardMaterial> = {};
  for (const [slot, hex] of Object.entries({ Skin: look.skin, Top: look.top, Bottom: look.bottom, Hair: look.hair, Accent: look.accent })) {
    const base = models.materials.get(slot)!;
    const m = base.clone(`${who}-${slot}`);
    m.diffuseColor = Color3.FromHexString(hex);
    tints[slot] = m;
  }
  // Below a lungi or skirt the legs show, so they use skin rather than trouser colour.
  const bareLegs = look.outfit !== 'pants';
  const mapping = (part: 'legs' | 'other') => (name: string) =>
    part === 'legs' && bareLegs && name === 'Bottom' ? tints.Skin : tints[name] ?? null;

  const s = look.height / MODEL_HEIGHT;
  const root = new TransformNode(who, scene);
  const body = new TransformNode(`${who}-body`, scene);
  body.parent = root;
  const flip = flipNode(models, `${who}-flip`, body);
  const grab = (name: string, kind: 'legs' | 'other' = 'other', parent: Node = flip) => {
    const source = models.parts.get(name);
    return source ? copyTree(source, parent, mapping(kind)) : null;
  };

  grab('ch_body');
  const legs = [grab('ch_legL', 'legs'), grab('ch_legR', 'legs')] as TransformNode[];
  const arms = [grab('ch_armL'), grab('ch_armR')] as TransformNode[];
  if (look.outfit !== 'pants') grab(GARMENT[look.outfit]);
  if (look.hairStyle !== 'none') grab(`ch_hair_${look.hairStyle}`);
  for (const extra of look.extras) grab(`ch_${extra}`);

  // The cousin carries a candle in the right hand; the arm is held out in front.
  const candle = who === 'cousin';
  let flame: Mesh | null = null;
  let lampGlass: StandardMaterial | null = null;
  if (candle) {
    const hand = new TransformNode('hand', scene);
    hand.parent = arms[0]; // the character's right hand (+z is its left)
    hand.position.set(0, -0.56, 0);
    hand.rotation.z = -1.15;
    // A hurricane lamp: a dark metal base and cap, a glass chimney, and a ring to carry it by.
    const metal = new StandardMaterial('lamp-metal', scene);
    metal.diffuseColor = new Color3(0.13, 0.12, 0.11);
    metal.specularColor = new Color3(0.4, 0.4, 0.4);
    lampGlass = new StandardMaterial('lamp-glass', scene);
    lampGlass.diffuseColor = Color3.Black();
    lampGlass.disableLighting = true;
    lampGlass.fogEnabled = false;
    const part = (mesh: Mesh, y: number, material: StandardMaterial) => { mesh.material = material; mesh.parent = hand; mesh.position.y = y; mesh.isPickable = false; return mesh; };
    part(MeshBuilder.CreateCylinder('lamp-base', { diameter: 0.1, height: 0.04, tessellation: 12 }, scene), 0.02, metal);
    part(MeshBuilder.CreateCylinder('lamp-glass', { diameter: 0.075, height: 0.14, tessellation: 12 }, scene), 0.11, lampGlass);
    part(MeshBuilder.CreateCylinder('lamp-cap', { diameterTop: 0.03, diameterBottom: 0.09, height: 0.05, tessellation: 12 }, scene), 0.205, metal);
    const handle = part(MeshBuilder.CreateTorus('lamp-ring', { diameter: 0.07, thickness: 0.008, tessellation: 12 }, scene), 0.26, metal);
    handle.rotation.x = Math.PI / 2;
    flame = MeshBuilder.CreateSphere('flame', { diameter: 0.045, segments: 6 }, scene);
    const glow = new StandardMaterial('flame', scene);
    glow.disableLighting = true;
    glow.emissiveColor = new Color3(1, 0.7, 0.28);
    glow.diffuseColor = Color3.Black();
    glow.fogEnabled = false;
    flame.material = glow;
    flame.parent = hand;
    flame.position.y = 0.1;
    flame.scaling.y = 1.7;
    flame.isPickable = false;
  }

  const width = look.girth;
  const stride = LONG.has(look.outfit) ? 0.3 : 1; // long cloth hides the legs, so they barely swing
  let phase = 0;
  let last = { x: 0, z: 0 };
  return {
    root,
    flame,
    meshes: root.getChildMeshes() as Mesh[],
    /** The lamp glows when lit and goes dull and dark when it is off. */
    setLamp(on: boolean) {
      if (!lampGlass) return;
      lampGlass.emissiveColor = on ? new Color3(1, 0.74, 0.34) : new Color3(0.05, 0.05, 0.06);
      lampGlass.alpha = on ? 0.85 : 0.45;
    },
    /** Removes this person and their tinted materials, so the look can be rebuilt. */
    dispose() {
      root.dispose(false, false);
      Object.values(tints).forEach((m) => m.dispose());
    },
    /** Stands at (x, z) facing `yaw`; legs and arms swing with the distance walked. */
    stand(x: number, z: number, yaw: number, dt: number, crouch = false, lift = 0) {
      const moved = Math.hypot(x - last.x, z - last.z);
      last = { x, z };
      phase += moved * 6;
      const swing = moved > dt * 0.2 ? Math.sin(phase) * 0.55 : 0;
      legs[0].rotation.z = swing * stride;
      legs[1].rotation.z = -swing * stride;
      arms[0].rotation.z = candle ? 1.15 : -swing * 0.8;
      arms[1].rotation.z = swing * 0.8;
      root.position.set(x, lift + Math.abs(swing) * 0.04, z);
      root.rotation.y = yaw;
      body.rotation.set(0, 0, crouch ? -0.3 : 0);
      body.position.set(0, 0, 0);
      body.scaling.set(s, crouch ? s * 0.8 : s, s * width);
    },
    /** Lies on its back on a bed; (x, z) is the middle of the bed. */
    sleep(x: number, z: number, height: number, time: number, stirring: boolean) {
      root.position.set(x + look.height * 0.5, height, z);
      root.rotation.y = 0;
      body.rotation.set(stirring ? Math.sin(time * 9) * 0.12 : 0, 0, Math.PI / 2);
      body.position.set(0, 0.17, 0);
      body.scaling.set(s * (1 + Math.sin(time * 1.8) * 0.03), s, s * width); // breathing
      for (const l of [...legs, ...arms]) l.rotation.z = 0;
      last = { x, z };
    },
  };
}

export function buildAnimal(models: Models, kind: 'dog' | 'cat') {
  const holder = spawnProp(models, kind, 0, 0, 0)!;
  holder.getChildMeshes().forEach((m) => { m.isPickable = false; });
  return { root: holder };
}
