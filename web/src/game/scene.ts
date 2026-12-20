// Camera, lights and everything that moves. A grid position maps to the world with `toWorld`.
// Night: dim moon and sky, one candle in the cousin's hand, torches on the adults that are awake.
import { Camera } from '@babylonjs/core/Cameras/camera';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Engine } from '@babylonjs/core/Engines/engine';
import '@babylonjs/core/Layers/effectLayerSceneComponent';
import { GlowLayer } from '@babylonjs/core/Layers/glowLayer';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { PointLight } from '@babylonjs/core/Lights/pointLight';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
import { SpotLight } from '@babylonjs/core/Lights/spotLight';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateLines } from '@babylonjs/core/Meshes/Builders/linesBuilder';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Scene } from '@babylonjs/core/scene';
import type { Vec2 } from '../../../shared/protocol';
import { CONFIG } from '../config';
import { isActive, powerOn } from '../sim/events';
import { isLit } from '../sim/lights';
import { FUSE } from '../sim/spots';
import { type Adult, isAwake } from '../sim/family';
import { type Game, type Pickup, carrier, tensionOf } from '../sim/game';
import { ease } from '../net/mirror';
import { BEDS, DOG_MAT, OFFSET, ROOMS, at, distance, heightAt, levelOf, shiftLevel, sightDistance, toWorld } from '../sim/grid';
import { ROOFS } from '../sim/layout';
import type { NoisyKind } from '../sim/objects';
import { buildAnimal, buildPerson, type Who } from './art/characters';
import { createKit } from './art/kit';
import { type Appearance, CLOTH_COLORS, HAIR_COLORS, PRESETS, SKIN_TONES } from '../../../shared/appearance';
import { loadModels, placeFurniture, spawnProp } from './art/models';
import { type Look, followCamera } from './follow';

const CONE_RAYS = 24;
type Sleeper = keyof typeof BEDS;

/** A scripted camera for the films. `mode` says what to put in front of it. */
export interface FilmShot {
  eye: { x: number; y: number; z: number };
  target: { x: number; y: number; z: number };
  mode?: 'intro' | 'outro' | 'diary' | 'showcase';
  dawn?: number;
  facing?: number;
}

export type Quality = 'low' | 'medium' | 'high';

export async function createScene(canvas: HTMLCanvasElement, quality: Quality = 'medium', onProgress?: (fraction: number) => void) {
  const low = quality === 'low'; // no candle shadows, no glow, a smaller picture
  const engine = new Engine(canvas, !low);
  const phone = matchMedia('(pointer: coarse)').matches;
  // Phones pack in pixels, so a little under full sharpness looks the same and runs much faster.
  let grain = phone ? 1 / Math.min(devicePixelRatio, low ? 1.5 : 2) : low ? 1.5 : 1;
  engine.setHardwareScalingLevel(grain);
  // Ten lights need more uniform buffers than many phones have, which would leave everything black.
  if (phone) engine.disableUniformBuffers = true;
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0.025, 0.035, 0.07, 1);
  if (phone) scene.imageProcessingConfiguration.exposure = 1.45; // phones are played in lit rooms, on dimmer screens
  scene.fogMode = Scene.FOGMODE_EXP2;
  scene.fogDensity = 0.022;
  scene.fogColor = new Color3(0.025, 0.035, 0.07);
  const camera = new FreeCamera('camera', new Vector3(22, 3, -34), scene);
  camera.inputs.clear(); // main.ts drives the view from the mouse
  camera.minZ = 0.05;
  camera.maxZ = 150;
  // Held upright, a phone would see a thin slice of the room, so there the width is fixed instead of the height.
  const frame = () => {
    const upright = engine.getRenderWidth() < engine.getRenderHeight();
    camera.fovMode = upright ? Camera.FOVMODE_HORIZONTAL_FIXED : Camera.FOVMODE_VERTICAL_FIXED;
    camera.fov = upright ? 0.92 : 1.05;
  };
  frame();
  engine.onResizeObservable.add(frame);
  // A phone that cannot keep up gets a coarser picture, a step at a time.
  if (phone) setInterval(() => {
    if (document.hidden || grain >= 1.5 || engine.getFps() > 27) return;
    grain = Math.min(1.5, grain * 1.3);
    engine.setHardwareScalingLevel(grain);
  }, 4000);
  let reach = 2; // eased, so pulling in and out of corners is smooth
  const kit = createKit(scene);
  const { box, paint } = kit;
  const models = await loadModels(scene, onProgress);

  // Lights, kept to ten so every material can use all of them: sky, moon, candle, two torches, and from below
  // the pooja lamp, two room lights and two for the other cousins' lamps: ten, the most a material takes (see maxSimultaneousLights).
  const sky = new HemisphericLight('sky', new Vector3(0, 1, 0), scene);
  sky.diffuse = new Color3(0.45, 0.52, 0.85);
  sky.groundColor = new Color3(0.16, 0.13, 0.15);
  sky.intensity = 0.3;
  const moon = new DirectionalLight('moon', new Vector3(0.35, -0.8, -0.25), scene);
  moon.position = new Vector3(0, 40, 0);
  moon.diffuse = new Color3(0.55, 0.65, 1);
  moon.intensity = 0.5;
  const candle = new PointLight('candle', new Vector3(22, 1.2, -30), scene);
  candle.diffuse = new Color3(1, 0.7, 0.38);
  candle.specular = new Color3(1, 0.7, 0.4);
  candle.range = CONFIG.candle.range;
  candle.intensity = CONFIG.candle.intensity;
  const poojaAt = toWorld(at(1, 22.5, 15.5), 1.3);
  const pooja = new PointLight('pooja', new Vector3(poojaAt.x, poojaAt.y, poojaAt.z), scene);
  pooja.diffuse = new Color3(1, 0.62, 0.25);
  pooja.range = 7;
  pooja.intensity = 0.8;
  // Shared by whichever awake adults are nearest; the rest still show their beam on the floor.
  const torches = [0, 1].map((i) => {
    const light = new SpotLight(`torch-${i}`, Vector3.Zero(), new Vector3(1, -0.2, 0), 1.5, 2, scene);
    light.diffuse = new Color3(1, 0.92, 0.7);
    light.range = 9;
    light.intensity = 0;
    return light;
  });
  // House lights: a glowing bulb in every room, and two real lights that follow whichever lit rooms are nearest the camera.
  const bulbGlow = new StandardMaterial('bulb', scene);
  bulbGlow.disableLighting = true;
  bulbGlow.emissiveColor = new Color3(1, 0.9, 0.6);
  bulbGlow.diffuseColor = Color3.Black();
  bulbGlow.fogEnabled = false;
  const bulbs = ROOMS.map((room) => {
    const bulb = MeshBuilder.CreateSphere('bulb', { diameter: 0.28, segments: 8 }, scene);
    bulb.material = bulbGlow;
    bulb.isPickable = false;
    const w = toWorld(room.pos, 2.45);
    bulb.position.set(w.x, w.y, w.z);
    bulb.setEnabled(false);
    return bulb;
  });
  const roomLights = [0, 1].map((i) => {
    const light = new PointLight(`room-${i}`, Vector3.Zero(), scene);
    light.diffuse = new Color3(1, 0.88, 0.62);
    light.range = 10;
    light.intensity = 0;
    return light;
  });
  // The other cousins' hand lamps. With three of them, the pooja lamp's light stands in for the third.
  const friendLights = [0, 1].map((i) => {
    const light = new PointLight(`friend-${i}`, Vector3.Zero(), scene);
    light.diffuse = candle.diffuse;
    light.specular = candle.specular;
    light.range = CONFIG.candle.friendRange;
    light.intensity = 0;
    return light;
  });
  if (!low) new GlowLayer('glow', scene, { blurKernelSize: 24 }).intensity = 0.7;

  const furniture = placeFurniture(models);
  // Moonlight: the roof and slabs keep it out of the house. The house never moves, so draw it once.
  const moonShadows = new ShadowGenerator(low ? 1024 : 2048, moon);
  moonShadows.usePercentageCloserFiltering = true;
  moonShadows.darkness = 0.4;
  // The yard and house cast moon shadows; furniture only matters to the candle.
  // For the candle, only what is on the player's floor can matter: that keeps the cube shadow map cheap.
  const level = (m: Mesh): 0 | 1 => (/^Shell1/.test(m.parent?.name ?? m.name) ? 1 : 0);
  const casters = [
    ...models.casters.filter((m) => /^(Shell|Yard)/.test(m.parent?.name ?? m.name)).map((mesh) => ({ mesh, level: level(mesh) })),
    ...furniture,
  ];
  models.casters.forEach((m) => moonShadows.addShadowCaster(m));
  moonShadows.getShadowMap()!.refreshRate = 0;

  // The candle: a cube shadow map of what is near, so walls hold the light in each room.
  let candleShadows: ShadowGenerator | null = null;
  if (!low) {
    candleShadows = new ShadowGenerator(quality === 'high' ? 1024 : 512, candle);
    candleShadows.usePoissonSampling = true;
    candleShadows.bias = 0.012;
    candleShadows.darkness = 0.05;
    candleShadows.getShadowMap()!.refreshRate = 2;
  }
  let listAge = 99;
  function refreshCandleList(center: Vector3, floor: 0 | 1, extra: Mesh[]) {
    if (!candleShadows) return;
    const list = candleShadows.getShadowMap()!.renderList!;
    list.length = 0;
    for (const c of casters) {
      if (c.level !== floor) continue;
      const sphere = c.mesh.getBoundingInfo().boundingSphere;
      if (Vector3.Distance(sphere.centerWorld, center) < sphere.radiusWorld + CONFIG.candle.range) list.push(c.mesh as Mesh);
    }
    list.push(...extra);
  }

  const person = (who: Who, look?: Appearance) => {
    const p = buildPerson(models, who, look);
    p.meshes.forEach((m) => moonShadows.addShadowCaster(m));
    return p;
  };
  let player = person('cousin');
  const lookKey = (l?: Appearance) => (l ? JSON.stringify(l) : '');
  let playerKey = '';
  /** Swaps the player's look (hair, outfit, colours): the title screen shows it live. */
  function setLook(look: Appearance) {
    playerKey = lookKey(look);
    const old = player;
    old.meshes.forEach((m) => moonShadows.removeShadowCaster(m));
    old.dispose();
    player = person('cousin', look);
    player.stand(lastStand.x, lastStand.z, lastStand.yaw, 0, false, lastStand.lift);
  }
  // The carol kids waiting at the gate: only drawn during the opening film.
  const STYLES = ['short', 'long', 'bun', 'curly', 'side'] as const;
  const kidSpots: [number, number][] = [];
  for (let i = 0; i < 8; i++) kidSpots.push([17.3 + i * 1.2, 32.2 + (i % 2) * 0.25]);
  for (let i = 0; i < 5; i++) kidSpots.push([18.0 + i * 1.6, 33.7 + (i % 2) * 0.2]);
  const kidLooks: Appearance[] = kidSpots.map((_, i) => ({
    ...PRESETS.kid,
    skin: SKIN_TONES[(i * 5) % SKIN_TONES.length],
    top: CLOTH_COLORS[(i * 4 + 1) % CLOTH_COLORS.length],
    bottom: CLOTH_COLORS[(i * 7 + 3) % CLOTH_COLORS.length],
    hair: HAIR_COLORS[i % 3],
    hairStyle: STYLES[i % STYLES.length],
    outfit: i % 4 === 1 ? 'skirt' : 'pants',
    extras: i % 3 === 0 ? ['santa'] : i % 3 === 1 ? ['flowers'] : [],
    height: 1.05 + ((i * 37) % 30) / 100,
  }));
  const carolKids = kidLooks.map((look) => person('kid', look));
  carolKids.forEach((k) => k.root.setEnabled(false));
  // Star lanterns the kids hold up, and a big one on a pole. They glow, so the group reads in the dark.
  const lanternMaterial = new StandardMaterial('lantern', scene);
  lanternMaterial.disableLighting = true;
  lanternMaterial.diffuseColor = Color3.Black();
  lanternMaterial.emissiveColor = new Color3(1, 0.82, 0.42);
  lanternMaterial.fogEnabled = false;
  const lanterns = [0, 3, 6, 9, 11].map((kid) => {
    const m = MeshBuilder.CreatePolyhedron(`lantern${kid}`, { type: 1, size: 0.1 }, scene);
    m.material = lanternMaterial;
    m.isPickable = false;
    m.setEnabled(false);
    return { mesh: m, kid };
  });
  const pole = MeshBuilder.CreatePolyhedron('starpole', { type: 1, size: 0.3 }, scene);
  pole.material = lanternMaterial;
  pole.setEnabled(false);
  const CAROL_CENTRE = { x: 21.5, y: 32.6 };
  const propAt = (name: string) => spawnProp(models, name, 0, 0, 0)!;
  // After the win the kids stand in a ring around the cake and eat it.
  const RING_CENTRE = { x: 21.5, y: 33.2 };
  const ringSpots = kidSpots.map((_, i) => {
    const turn = (i / kidSpots.length) * Math.PI * 2 + 0.3;
    return { x: RING_CENTRE.x + Math.cos(turn) * 1.55, y: RING_CENTRE.y + Math.sin(turn) * 1.25 };
  });
  const kidSpot = (i: number, mode: string | null) => (mode === 'outro' ? ringSpots[i] : { x: kidSpots[i][0], y: kidSpots[i][1] });
  const kidPose = (k: (typeof carolKids)[number], i: number, time: number, mode: string | null) => {
    const spot = kidSpot(i, mode);
    const p = toWorld(spot);
    const sway = Math.sin(time * 2.4 + i * 1.7);
    if (mode === 'outro') {
      const yaw = Math.atan2(RING_CENTRE.y - spot.y, RING_CENTRE.x - spot.x);
      k.stand(p.x, p.z, yaw + sway * 0.12, 0, false, p.y + Math.abs(Math.sin(time * 6 + i * 1.3)) * 0.1);
    } else {
      k.stand(p.x, p.z, -Math.PI / 2 + (i % 2 ? 0.25 : -0.25) + sway * 0.06, 0, false, p.y + Math.abs(Math.sin(time * 4.8 + i)) * 0.03);
    }
  };
  const crate = MeshBuilder.CreateBox('cakecrate', { width: 0.8, height: 0.5, depth: 0.8 }, scene);
  crate.material = paint('#6b4a2e');
  const filmCake = propAt('cake');
  filmCake.scaling.setAll(1.9);
  const slices = kidSpots.map((_, i) => {
    const m = MeshBuilder.CreateBox(`slice${i}`, { width: 0.11, height: 0.07, depth: 0.14 }, scene);
    m.material = paint('#6b3a22');
    return m;
  });
  const filmThings = [crate, ...slices, filmCake as unknown as Mesh];
  let filmMode: string | null = null;
  /** Shows what each kind of film needs and hides the rest. */
  function applyMode(mode: string | null) {
    filmMode = mode;
    const kids = mode === 'intro' || mode === 'outro';
    carolKids.forEach((k) => k.root.setEnabled(kids));
    lanterns.forEach((l) => l.mesh.setEnabled(kids));
    pole.setEnabled(kids);
    filmThings.forEach((m) => m.setEnabled(mode === 'outro'));
    if (kids) {
      const c = toWorld(mode === 'outro' ? RING_CENTRE : CAROL_CENTRE);
      pole.position.set(c.x, 2.5, c.z - (mode === 'outro' ? 0 : 0.4));
    }
  }
  applyMode(null);
  const lastStand = { x: 0, z: 0, yaw: 0, lift: 0 };
  // The other cousins, built when one first appears. They are shown gliding, as their positions arrive in steps.
  const others: { model: ReturnType<typeof buildPerson>; shown: { pos: Vec2; facing: number }; key: string }[] = [];
  const otherLook = (i: number, look?: Appearance): Appearance => look ?? { ...PRESETS.cousin, top: CONFIG.cousinColors[i] };
  const otherCousin = (i: number, look?: Appearance) => {
    const key = lookKey(look);
    if (others[i] && others[i].key !== key) { others[i].model.dispose(); delete others[i]; }
    return (others[i] ??= {
      model: buildPerson(models, 'cousin', otherLook(i, look)),
      shown: { pos: { x: -99, y: 0 }, facing: 0 },
      key,
    });
  };
  const family = { appachan: person('appachan'), ammachi: person('ammachi'), uncle: person('uncle'), aunty: person('aunty') };
  const dog = buildAnimal(models, 'dog');
  const cat = buildAnimal(models, 'cat');
  const mat = toWorld(DOG_MAT);
  box(paint('#7d3b3b'), 0.9, 0.04, 0.7, mat.x, 0.02, mat.z); // Kuttan's mat
  // The main fuse: a grey meter box on the east wall outside, with a red switch and a pilot light.
  const fuse = toWorld(FUSE.pos, 0);
  box(paint('#6c7076', 0, 0.2), 0.14, 0.7, 0.5, fuse.x - 0.93, 1.35, fuse.z);
  box(paint('#2a2d31'), 0.04, 0.5, 0.34, fuse.x - 0.85, 1.35, fuse.z);
  box(paint('#c8342c', 0.15), 0.07, 0.16, 0.08, fuse.x - 0.83, 1.42, fuse.z + 0.06);
  box(paint('#4be36a', 0.9), 0.04, 0.05, 0.05, fuse.x - 0.84, 1.22, fuse.z - 0.1);
  const peopleMeshes = () => [...player.meshes, ...Object.values(family).flatMap((f) => f.meshes), ...dog.root.getChildMeshes() as Mesh[], ...cat.root.getChildMeshes() as Mesh[]];

  const coneMaterial = new StandardMaterial('torchlight', scene);
  coneMaterial.diffuseColor = Color3.Black();
  coneMaterial.emissiveColor = new Color3(1, 0.85, 0.4);
  coneMaterial.alpha = 0.16;
  coneMaterial.backFaceCulling = false;
  coneMaterial.disableLighting = true;
  const makeCone = (name: string) => {
    const mesh = new Mesh(name, scene);
    mesh.material = coneMaterial;
    return mesh;
  };
  const cones = { appachan: makeCone('t1'), ammachi: makeCone('t2'), uncle: makeCone('t3'), aunty: makeCone('t4') };

  // The torch cone is clipped by walls and tall furniture, so what you see matches what they see.
  function drawCone(cone: Mesh, a: Adult) {
    const lift = heightAt(a.pos) + 0.07;
    const shift = levelOf(a.pos) * OFFSET;
    const positions = [a.pos.x - shift, lift, -a.pos.y];
    const indices: number[] = [];
    for (let i = 0; i <= CONE_RAYS; i++) {
      const angle = a.facing + CONFIG.adult.sightHalfAngle * ((2 * i) / CONE_RAYS - 1);
      const d = sightDistance(a.pos, angle, CONFIG.adult.sightRange);
      positions.push(a.pos.x - shift + Math.cos(angle) * d, lift, -(a.pos.y + Math.sin(angle) * d));
      if (i > 0) indices.push(0, i, i + 1);
    }
    const data = new VertexData();
    data.positions = positions;
    data.indices = indices;
    data.applyToMesh(cone, true);
  }

  const createThing = (kind: NoisyKind): TransformNode => propAt(kind);

  const tinOpen = paint('#55514a');
  const tins: TransformNode[] = [];
  const carried = propAt('cake');
  carried.scaling.setAll(1.4);

  // Fireflies drifting over the yard, the canal and the fields; one shared sphere, many instances.
  const flyMaterial = new StandardMaterial('firefly', scene);
  flyMaterial.disableLighting = true;
  flyMaterial.diffuseColor = Color3.Black();
  flyMaterial.emissiveColor = new Color3(0.8, 1, 0.3);
  flyMaterial.fogEnabled = false;
  const flySource = MeshBuilder.CreateSphere('firefly', { diameter: 0.07, segments: 3 }, scene);
  flySource.material = flyMaterial;
  flySource.isVisible = false;
  const flies = Array.from({ length: 48 }, (_, i) => ({
    mesh: flySource.createInstance(`firefly${i}`),
    x: -6 + Math.random() * 56, z: 6 - Math.random() * 58, y: 0.5 + Math.random() * 2.2,
    phase: Math.random() * 6.28, speed: 0.25 + Math.random() * 0.5,
  }));
  flies.forEach((f) => { f.mesh.isPickable = false; });

  // Things to pick up: an oil can, a bone, snack jars. One simple mesh each, hidden once taken.
  const pickupLook: Record<Pickup['kind'], { color: string; make: (name: string) => Mesh }> = {
    oil: { color: '#d9b43a', make: (n) => MeshBuilder.CreateCylinder(n, { diameter: 0.14, height: 0.22, tessellation: 8 }, scene) },
    bone: { color: '#f1ead6', make: (n) => MeshBuilder.CreateCapsule(n, { radius: 0.03, height: 0.2, tessellation: 6, capSubdivisions: 2 }, scene) },
    snack: { color: '#a8662c', make: (n) => MeshBuilder.CreateCylinder(n, { diameter: 0.2, height: 0.26, tessellation: 10 }, scene) },
  };
  let pickups: Game['pickups'] = [];
  let pickupMeshes: Mesh[] = [];

  // Rain: streaks that fall around the camera while it is raining, but never under a roof.
  const RAIN_TALL = 12;
  const underRoof = (x: number, z: number) => ROOFS.some((r) => x > r.x1 && x < r.x2 && -z > r.y1 && -z < r.y2);
  const rainStreak = MeshBuilder.CreateBox('rain', { width: 0.012, height: 0.5, depth: 0.012 }, scene);
  const rainMaterial = new StandardMaterial('rain', scene);
  rainMaterial.disableLighting = true;
  rainMaterial.emissiveColor = new Color3(0.55, 0.65, 0.85);
  rainMaterial.alpha = 0.35;
  rainMaterial.fogEnabled = false;
  rainStreak.material = rainMaterial;
  rainStreak.isVisible = false;
  const drops = Array.from({ length: low ? 0 : 320 }, (_, i) => ({ mesh: rainStreak.createInstance(`rain${i}`), x: (Math.random() - 0.5) * 18, y: Math.random() * RAIN_TALL, z: (Math.random() - 0.5) * 18, v: 11 + Math.random() * 5 }));
  drops.forEach((d) => { d.mesh.isPickable = false; d.mesh.setEnabled(false); });
  let rainAmount = 0;
  const nightFog = new Color3(0.025, 0.035, 0.07);
  const dawnFog = new Color3(0.42, 0.26, 0.2);

  const circle = Array.from({ length: 49 }, (_, i) => new Vector3(Math.cos((i / 48) * 2 * Math.PI), 0, Math.sin((i / 48) * 2 * Math.PI)));
  const rings: { mesh: ReturnType<typeof CreateLines>; age: number; radius: number }[] = [];
  let ringCooldown = 0;
  let objects: Game['objects'] = [];
  let things: TransformNode[] = [];
  let clock = 0;
  let heading = -Math.PI / 2;

  return {
    engine,
    scene,
    render(state: Game, dt: number, look: Look, film?: FilmShot) {
      clock += dt;
      if ((film?.mode ?? null) !== filmMode) applyMode(film?.mode ?? null);
      for (const f of flies) {
        f.mesh.position.set(f.x + Math.sin(clock * f.speed + f.phase) * 1.8, f.y + Math.sin(clock * f.speed * 1.7 + f.phase * 2) * 0.35, f.z + Math.cos(clock * f.speed * 0.8 + f.phase) * 1.8);
        f.mesh.isVisible = Math.sin(clock * 2.2 + f.phase * 5) > -0.25; // they blink
      }
      const self = state.me;
      const here = levelOf(self.pos);
      // Turn smoothly toward the direction of travel.
      const turn = Math.atan2(Math.sin(self.facing - heading), Math.cos(self.facing - heading));
      heading += turn * Math.min(1, dt * 12);
      if (self.look && lookKey(self.look) !== playerKey) setLook(self.look);
      const me = toWorld(self.pos);
      Object.assign(lastStand, { x: me.x, z: me.z, yaw: heading, lift: me.y });
      player.stand(me.x, me.z, heading, dt, self.hiding !== null, me.y);
      player.meshes.forEach((m) => (m.visibility = self.hiding ? 0.35 : 1));
      others.forEach((o) => o.model.root.setEnabled(false));
      const friends: { at: Vector3; d: number }[] = []; // lit lamps on this floor
      state.cousins.forEach((cousin, i) => {
        if (cousin.id === self.id || cousin.out) return;
        const { model, shown } = otherCousin(i, cousin.look);
        ease(shown, cousin, dt);
        const p = toWorld(shown.pos);
        model.root.setEnabled(true);
        model.stand(p.x, p.z, shown.facing, dt, cousin.hiding !== null, p.y);
        model.flame!.setEnabled(cousin.lamp && !cousin.hiding);
        model.setLamp(cousin.lamp);
        if (cousin.lamp && !cousin.hiding && levelOf(shown.pos) === here) {
          const at = model.flame!;
          at.computeWorldMatrix(true);
          const hand = at.getAbsolutePosition().clone();
          hand.y += 0.1;
          friends.push({ at: hand, d: Math.hypot(p.x - me.x, p.z - me.z) });
        }
      });

      for (const id of Object.keys(family) as Sleeper[]) {
        const model = family[id];
        const adult = state.adults.find((a) => a.id === id);
        model.root.setEnabled(!!adult);
        cones[id].setEnabled(!!adult && isAwake(adult));
        if (!adult) continue;
        if (isAwake(adult)) {
          const p = toWorld(adult.pos);
          model.stand(p.x, p.z, adult.facing, dt, false, p.y);
          drawCone(cones[id], adult);
        } else {
          const bed = BEDS[id];
          const lie = toWorld(bed.lie);
          model.sleep(lie.x, lie.z, lie.y + bed.height, clock, adult.state === 'stir');
        }
      }

      const searching = state.adults.filter(isAwake)
        .map((a) => ({ a, p: toWorld(a.pos), d: distance(shiftLevel(a.pos, levelOf(a.pos), here), self.pos) + (levelOf(a.pos) === here ? 0 : 50) }))
        .sort((x, y) => x.d - y.d);
      torches.forEach((torch, k) => {
        const s = searching[k];
        torch.intensity = s ? 1.2 : 0;
        torch.range = 9;
        torch.diffuse.set(1, 0.92, 0.7);
        if (!s) return;
        torch.position.set(s.p.x, s.p.y + 1.1, s.p.z);
        torch.direction.set(Math.cos(s.a.facing), -0.25, -Math.sin(s.a.facing));
      });

      const barking = state.dog.barking > 0;
      const woof = toWorld(state.dog.pos);
      dog.root.position.set(woof.x, woof.y + (barking ? Math.abs(Math.sin(clock * 12)) * 0.3 : -0.08), woof.z);
      dog.root.rotation.z = barking ? Math.sin(clock * 20) * 0.06 : 0;
      cat.root.setEnabled(state.cat.left > 0);
      const pinky = toWorld(state.cat.pos);
      cat.root.position.set(pinky.x + 0.6, pinky.y, pinky.z);
      cat.root.rotation.y = Math.PI;

      // A new round places new things, so rebuild when the list changes.
      if (objects !== state.objects) {
        things.forEach((n) => n.dispose());
        tins.splice(0).forEach((n) => n.dispose());
        objects = state.objects;
        things = objects.map((o) => {
          const n = createThing(o.kind);
          const w = toWorld(o.pos);
          n.position.set(w.x, w.y, w.z);
          return n;
        });
      }
      state.tins.forEach((tin, i) => {
        if (!tins[i]) {
          // A clone per tin, so an opened one can swap to a dull material.
          tins[i] = spawnProp(models, 'tin', 0, 0, 0, (name) => models.materials.get(name) ?? null)!;
          tins[i].scaling.setAll(1.6);
        }
        const w = toWorld(tin.spot.pos, tin.spot.lift ?? 0.73);
        tins[i].position.set(w.x, w.y, w.z);
        if (tin.opened) tins[i].getChildMeshes().forEach((m) => (m.material = tinOpen));
      });
      if (pickups !== state.pickups) {
        pickupMeshes.forEach((m) => m.dispose());
        pickups = state.pickups;
        pickupMeshes = pickups.map((p) => {
          const spec = pickupLook[p.kind];
          const m = spec.make(`pickup-${p.id}`);
          m.material = paint(spec.color);
          const w = toWorld(p.pos, p.kind === 'bone' ? 0.1 : 0.15);
          m.position.set(w.x, w.y, w.z);
          if (p.kind === 'bone') m.rotation.z = Math.PI / 2;
          m.isPickable = false;
          return m;
        });
      }
      pickups.forEach((p, i) => pickupMeshes[i].setEnabled(!p.taken));
      const thief = carrier(state);
      carried.setEnabled(!!thief);
      if (thief) {
        const p = thief.id === self.id ? me : toWorld(otherCousin(state.cousins.indexOf(thief), thief.look).shown.pos);
        carried.position.set(p.x, p.y + (thief.hiding ? 0.7 : 1.35), p.z);
      }

      // Dawn: in the last stretch of the night the sky warms before the rooster.
      const setDawn = (dawn: number) => {
        Color3.LerpToRef(nightFog, dawnFog, dawn, scene.fogColor);
        scene.clearColor.set(scene.fogColor.r, scene.fogColor.g, scene.fogColor.b, 1);
        moon.intensity = 0.5 + dawn * 0.25;
        moon.diffuse.set(0.55 + dawn * 0.45, 0.65 + dawn * 0.05, 1 - dawn * 0.45);
        scene.fogDensity = 0.022 - dawn * 0.008;
      };
      setDawn(Math.max(0, Math.min(1, (state.time / CONFIG.round.seconds - 0.8) / 0.2)));

      // Rain, drawn only while it is raining.
      const raining = isActive(state, 'rain');
      rainAmount += ((raining ? 1 : 0) - rainAmount) * Math.min(1, dt * 1.5);
      const eye = camera.position;
      for (const d of drops) {
        const on = rainAmount > 0.05;
        d.mesh.setEnabled(on);
        if (!on) continue;
        d.y -= d.v * dt;
        if (d.y < 0) { d.y += RAIN_TALL; d.x = (Math.random() - 0.5) * 18; d.z = (Math.random() - 0.5) * 18; }
        const x = eye.x + d.x, z = eye.z + d.z;
        d.mesh.isVisible = !underRoof(x, z) && Math.hypot(d.x, d.z) > 1.2; // one against the lens looks like a post
        d.mesh.position.set(x, eye.y - 5 + d.y, z);
      }

      // Lights: the candle, power cuts and the poltergeist.
      const power = powerOn(state);
      const flicker = isActive(state, 'poltergeist') ? (Math.sin(clock * 37) > 0.2 ? 1 : 0.1) : 1;
      sky.intensity = (power ? 0.3 : 0.18) * (0.5 + flicker / 2);
      pooja.position.set(poojaAt.x, poojaAt.y, poojaAt.z);
      pooja.range = 7;
      pooja.intensity = (0.75 + Math.sin(clock * 7) * 0.06 + Math.sin(clock * 17.3) * 0.04) * flicker;
      friends.sort((a, b) => a.d - b.d);
      const friendShake = CONFIG.candle.friendIntensity * (0.94 + Math.sin(clock * 10.3) * 0.05 + Math.sin(clock * 21.1) * 0.04);
      friendLights.forEach((light, k) => {
        light.intensity = friends[k] ? friendShake : 0;
        if (friends[k]) light.position.copyFrom(friends[k].at);
      });
      if (friends[2] && here === 0) { // the pooja room is upstairs, so its light is free down here
        pooja.position.copyFrom(friends[2].at);
        pooja.intensity = friendShake;
      }
      const flame = player.flame!;
      flame.computeWorldMatrix(true);
      const hand = flame.getAbsolutePosition();
      candle.position.set(hand.x, hand.y + 0.1, hand.z);
      const shake = 0.88 + Math.sin(clock * 11) * 0.06 + Math.sin(clock * 23.7) * 0.05 + Math.sin(clock * 3.1) * 0.04;
      candle.intensity = (self.hiding ? 0.25 : CONFIG.candle.intensity) * shake;
      flame.scaling.set(1, 1.7 * (0.85 + (shake - 0.88) * 3), 1);
      // The hand lamp: L turns it off, and then the dark closes in but you are hard to see.
      const lit = self.lamp && !self.hiding;
      flame.setEnabled(lit);
      candle.intensity = lit ? candle.intensity : 0;
      player.setLamp(self.lamp);
      // The house lights: bulbs in lit rooms, and a real light in the two nearest the eye.
      const lamps: { i: number; d: number }[] = [];
      bulbs.forEach((bulb, i) => {
        const on = isLit(state, i);
        bulb.setEnabled(on);
        if (on && ROOMS[i].level === here) lamps.push({ i, d: Vector3.DistanceSquared(bulb.position, camera.position) });
      });
      lamps.sort((a, b) => a.d - b.d);
      roomLights.forEach((light, k) => {
        const spot = lamps[k];
        const target = spot ? 0.85 : 0;
        light.intensity += (target - light.intensity) * Math.min(1, dt * 8);
        if (spot) light.position.copyFrom(bulbs[spot.i].position).y -= 0.2;
      });
      listAge += dt;
      if (candleShadows && listAge > 0.25) {
        listAge = 0;
        refreshCandleList(candle.position, here, peopleMeshes());
      }

      ringCooldown -= dt;
      const loudness = Math.max(self.loudness, ...state.clanks.map((k) => k.noise.loudness));
      if (loudness > CONFIG.noise.floor && ringCooldown <= 0) {
        const mesh = CreateLines('ring', { points: circle }, scene);
        mesh.color = new Color3(1, 0.8, 0.35);
        const source = state.clanks.length ? state.clanks[state.clanks.length - 1].noise.pos : self.pos;
        const w = toWorld(source, 0.09);
        mesh.position.set(w.x, w.y, w.z);
        rings.push({ mesh, age: 0, radius: loudness * CONFIG.noise.range });
        ringCooldown = 0.25;
      }
      for (let i = rings.length - 1; i >= 0; i--) {
        const ring = rings[i];
        ring.age += dt;
        const t = ring.age / 0.8;
        ring.mesh.scaling.setAll(Math.max(0.01, ring.radius * t));
        ring.mesh.alpha = Math.max(0, 0.7 * (1 - t));
        if (t >= 1) { ring.mesh.dispose(); rings.splice(i, 1); }
      }

      if (film) {
        camera.position.set(film.eye.x, film.eye.y, film.eye.z);
        camera.setTarget(new Vector3(film.target.x, film.target.y, film.target.z));
        const mode = film.mode ?? 'intro';
        if (film.dawn !== undefined) setDawn(film.dawn);
        player.meshes.forEach((m) => (m.visibility = 1));
        if (mode === 'intro' || mode === 'outro') {
          carolKids.forEach((k, i) => kidPose(k, i, clock, mode));
          // The carollers' own light: a warm pool on the group, a little fill from the side, and glowing lanterns. The rest stays night.
          const c = toWorld(mode === 'outro' ? RING_CENTRE : CAROL_CENTRE);
          pooja.position.set(c.x, 2.3, c.z + 0.2);
          pooja.range = 11;
          pooja.intensity = 1.9 + Math.sin(clock * 9) * 0.1;
          const fill = torches[0];
          fill.position.set(c.x + 5.5, 2.6, c.z + 4.2);
          fill.direction = new Vector3(c.x - fill.position.x, 1.0 - fill.position.y, c.z - fill.position.z).normalize();
          fill.angle = 1.5;
          fill.range = 16;
          fill.diffuse.set(1, 0.8, 0.55);
          fill.intensity = 1.4;
          lanterns.forEach((l) => { const spot = kidSpot(l.kid, mode); const p = toWorld({ x: spot.x + 0.25, y: spot.y - 0.15 }); l.mesh.position.set(p.x, p.y + 0.95 + Math.sin(clock * 3 + l.kid) * 0.04, p.z); l.mesh.rotation.y = clock; });
          pole.rotation.y = clock * 0.6;
        }
        if (mode === 'outro') {
          // The cousin hands the cake over at the gate; the kids eat it in a ring, slice to mouth.
          const gate = toWorld({ x: 21.5, y: 30.7 });
          player.stand(gate.x, gate.z, Math.PI / 2, dt, false, gate.y);
          const middle = toWorld(RING_CENTRE);
          crate.position.set(middle.x, 0.25, middle.z);
          filmCake.position.set(middle.x, 0.5, middle.z);
          slices.forEach((m, i) => {
            const spot = kidSpot(i, 'outro');
            const p = toWorld({ x: spot.x + (RING_CENTRE.x - spot.x) * 0.16, y: spot.y + (RING_CENTRE.y - spot.y) * 0.16 });
            const bite = (Math.sin(clock * 3.2 + i * 1.9) + 1) / 2;
            m.position.set(p.x, p.y + (kidLooks[i].height ?? 1.2) * (0.5 + bite * 0.3) + Math.abs(Math.sin(clock * 6 + i * 1.3)) * 0.1, p.z);
          });
        } else if (mode === 'diary') {
          // Upstairs, Appachan stands by his bed in the lamplight, writing.
          const bed = BEDS.appachan.floor;
          const there = toWorld(bed);
          const lampAt = toWorld({ x: bed.x + 0.7, y: bed.y + 0.5 }, 1.5);
          pooja.position.set(lampAt.x, lampAt.y, lampAt.z);
          pooja.range = 7;
          pooja.intensity = 1.7 + Math.sin(clock * 7) * 0.08;
          family.appachan.root.setEnabled(true);
          family.appachan.stand(there.x, there.z, film.facing ?? Math.PI / 2, dt, false, there.y);
        } else if (mode === 'showcase') {
          // The title screen: the cousin in the candle's own glow, a little fill from the front.
          const p = toWorld(self.pos);
          pooja.position.set(p.x - 0.8, 2.2, p.z + 1.4);
          pooja.range = 6;
          pooja.intensity = 0.9;
        }
        scene.render();
        return;
      }
      // Over the shoulder; close in when hiding so you peek out from the spot.
      const view = followCamera(self.pos, self.hiding ? { ...look, distance: 1.4 } : look);
      reach = view.distance < reach ? view.distance : reach + (view.distance - reach) * Math.min(1, dt * 6);
      const eased = followCamera(self.pos, { ...look, distance: reach });
      camera.position.set(eased.eye.x - here * OFFSET, eased.eye.height, -eased.eye.y);
      // The nearer an awake adult, the more the view trembles.
      const tense = tensionOf(state, self);
      const tremble = tense > 0.35 ? (tense - 0.35) * 0.03 : 0;
      camera.position.x += Math.sin(clock * 53) * tremble;
      camera.position.y += Math.sin(clock * 61) * tremble;
      camera.setTarget(new Vector3(eased.target.x - here * OFFSET, eased.target.height, -eased.target.y));
      // Fade the cousin when the camera is pushed right up against them.
      if (reach < 0.8) player.meshes.forEach((m) => (m.visibility = 0.15));
      scene.render();
    },
    /** For debugging: how many lights and meshes the scene holds. */
    stats: () => ({ lights: scene.lights.length, meshes: scene.meshes.length, active: scene.getActiveMeshes().length, tris: Math.round(scene.getActiveIndices() / 3) }),
    models,
    setLook,
  };
}
