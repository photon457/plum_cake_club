// Camera, lights and everything that moves. A grid position maps to the world with `toWorld`.
// Night: dim moon and sky, one candle in the cousin's hand, torches on the adults that are awake.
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
import { isActive } from '../sim/events';
import { type Adult, isAwake } from '../sim/family';
import { type Game, type Pickup, carrier, tensionOf } from '../sim/game';
import { ease } from '../net/mirror';
import { BEDS, DOG_MAT, OFFSET, at, heightAt, levelOf, sightDistance, toWorld } from '../sim/grid';
import type { NoisyKind } from '../sim/objects';
import { buildAnimal, buildPerson, type Who } from './art/characters';
import { createKit } from './art/kit';
import { type Appearance, CLOTH_COLORS, HAIR_COLORS, PRESETS, SKIN_TONES } from '../../../shared/appearance';
import { loadModels, placeFurniture, spawnProp } from './art/models';
import { type Look, followCamera } from './follow';

const CONE_RAYS = 24;
type Sleeper = keyof typeof BEDS;

export type Quality = 'low' | 'medium' | 'high';

export async function createScene(canvas: HTMLCanvasElement, quality: Quality = 'medium', onProgress?: (fraction: number) => void) {
  const low = quality === 'low'; // no candle shadows, no glow, a smaller picture
  const engine = new Engine(canvas, !low);
  if (low) engine.setHardwareScalingLevel(1.5);
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0.025, 0.035, 0.07, 1);
  scene.fogMode = Scene.FOGMODE_EXP2;
  scene.fogDensity = 0.022;
  scene.fogColor = new Color3(0.025, 0.035, 0.07);
  const camera = new FreeCamera('camera', new Vector3(22, 3, -34), scene);
  camera.inputs.clear(); // main.ts drives the view from the mouse
  camera.minZ = 0.05;
  camera.maxZ = 150;
  camera.fov = 1.05;
  let reach = 2; // eased, so pulling in and out of corners is smooth
  const kit = createKit(scene);
  const { box, paint } = kit;
  const models = await loadModels(scene, onProgress);

  // Lights, kept to eight so every material can use all of them: sky, moon, candle, four torches, one lamp.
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
  const torches = ['appachan', 'ammachi', 'uncle', 'aunty'].map((id) => {
    const light = new SpotLight(`torch-${id}`, Vector3.Zero(), new Vector3(1, -0.2, 0), 1.5, 2, scene);
    light.diffuse = new Color3(1, 0.92, 0.7);
    light.range = 9;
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
  /** Swaps the player's look (hair, outfit, colours): the title screen shows it live. */
  function setLook(look: Appearance) {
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
    ...PRESETS.kunjumon,
    skin: SKIN_TONES[(i * 5) % SKIN_TONES.length],
    top: CLOTH_COLORS[(i * 4 + 1) % CLOTH_COLORS.length],
    bottom: CLOTH_COLORS[(i * 7 + 3) % CLOTH_COLORS.length],
    hair: HAIR_COLORS[i % 3],
    hairStyle: STYLES[i % STYLES.length],
    outfit: i % 4 === 1 ? 'skirt' : 'pants',
    extras: i % 3 === 0 ? ['santa'] : i % 3 === 1 ? ['flowers'] : [],
    height: 1.05 + ((i * 37) % 30) / 100,
  }));
  const carolKids = kidLooks.map((look) => person('kunjumon', look));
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
  const kidPose = (k: (typeof carolKids)[number], i: number, time: number) => {
    const p = toWorld({ x: kidSpots[i][0], y: kidSpots[i][1] });
    const sway = Math.sin(time * 2.4 + i * 1.7);
    k.stand(p.x, p.z, -Math.PI / 2 + (i % 2 ? 0.25 : -0.25) + sway * 0.06, 0, false, p.y + Math.abs(Math.sin(time * 4.8 + i)) * 0.03);
  };
  function setCutscene(on: boolean) {
    carolKids.forEach((k, i) => { k.root.setEnabled(on); if (on) kidPose(k, i, 0); });
    lanterns.forEach((l) => l.mesh.setEnabled(on));
    pole.setEnabled(on);
    if (on) {
      const c = toWorld(CAROL_CENTRE);
      pole.position.set(c.x, 2.5, c.z - 0.4);
    }
  }
  const lastStand = { x: 0, z: 0, yaw: 0, lift: 0 };
  // The other cousins, built when one first appears. They are shown gliding, as their positions arrive in steps.
  const others: { model: ReturnType<typeof buildPerson>; shown: { pos: Vec2; facing: number } }[] = [];
  const otherCousin = (i: number) => (others[i] ??= {
    model: buildPerson(models, 'cousin', { ...PRESETS.cousin, top: CONFIG.cousinColors[i] }),
    shown: { pos: { x: -99, y: 0 }, facing: 0 },
  });
  const kunjumon = person('kunjumon');
  const family = { appachan: person('appachan'), ammachi: person('ammachi'), uncle: person('uncle'), aunty: person('aunty') };
  const dog = buildAnimal(models, 'dog');
  const cat = buildAnimal(models, 'cat');
  const mat = toWorld(DOG_MAT);
  box(paint('#7d3b3b'), 0.9, 0.04, 0.7, mat.x, 0.02, mat.z); // Kuttan's mat
  const peopleMeshes = () => [...player.meshes, ...Object.values(family).flatMap((f) => f.meshes), ...kunjumon.meshes, ...dog.root.getChildMeshes() as Mesh[], ...cat.root.getChildMeshes() as Mesh[]];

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

  const propAt = (name: string) => spawnProp(models, name, 0, 0, 0)!;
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

  // Rain: streaks that fall around the camera while it is raining.
  const rainStreak = MeshBuilder.CreateBox('rain', { width: 0.012, height: 0.5, depth: 0.012 }, scene);
  const rainMaterial = new StandardMaterial('rain', scene);
  rainMaterial.disableLighting = true;
  rainMaterial.emissiveColor = new Color3(0.55, 0.65, 0.85);
  rainMaterial.alpha = 0.35;
  rainMaterial.fogEnabled = false;
  rainStreak.material = rainMaterial;
  rainStreak.isVisible = false;
  const drops = Array.from({ length: low ? 0 : 160 }, (_, i) => ({ mesh: rainStreak.createInstance(`rain${i}`), x: (Math.random() - 0.5) * 18, y: Math.random() * 9, z: (Math.random() - 0.5) * 18, v: 11 + Math.random() * 5 }));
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
    render(state: Game, dt: number, look: Look, film?: { eye: { x: number; y: number; z: number }; target: { x: number; y: number; z: number } }) {
      clock += dt;
      for (const f of flies) {
        f.mesh.position.set(f.x + Math.sin(clock * f.speed + f.phase) * 1.8, f.y + Math.sin(clock * f.speed * 1.7 + f.phase * 2) * 0.35, f.z + Math.cos(clock * f.speed * 0.8 + f.phase) * 1.8);
        f.mesh.isVisible = Math.sin(clock * 2.2 + f.phase * 5) > -0.25; // they blink
      }
      const self = state.me;
      const here = levelOf(self.pos);
      // Turn smoothly toward the direction of travel.
      const turn = Math.atan2(Math.sin(self.facing - heading), Math.cos(self.facing - heading));
      heading += turn * Math.min(1, dt * 12);
      const me = toWorld(self.pos);
      Object.assign(lastStand, { x: me.x, z: me.z, yaw: heading, lift: me.y });
      player.stand(me.x, me.z, heading, dt, self.hiding !== null, me.y);
      player.meshes.forEach((m) => (m.visibility = self.hiding ? 0.35 : 1));
      others.forEach((o) => o.model.root.setEnabled(false));
      state.cousins.forEach((cousin, i) => {
        if (cousin === self || cousin.out) return;
        const { model, shown } = otherCousin(i);
        ease(shown, cousin, dt);
        const p = toWorld(shown.pos);
        model.root.setEnabled(true);
        model.stand(p.x, p.z, shown.facing, dt, cousin.hiding !== null, p.y);
        model.flame!.setEnabled(!cousin.hiding);
      });
      const kid = toWorld(state.kunjumon.pos);
      kunjumon.stand(kid.x, kid.z, state.kunjumon.facing, dt, false, kid.y);

      for (const id of Object.keys(family) as Sleeper[]) {
        const model = family[id];
        const adult = state.adults.find((a) => a.id === id);
        model.root.setEnabled(!!adult);
        cones[id].setEnabled(!!adult && isAwake(adult));
        const torch = torches[Object.keys(family).indexOf(id)];
        torch.intensity = 0;
        torch.range = 9;
        torch.diffuse.set(1, 0.92, 0.7);
        if (!adult) continue;
        if (isAwake(adult)) {
          const p = toWorld(adult.pos);
          model.stand(p.x, p.z, adult.facing, dt, false, p.y);
          drawCone(cones[id], adult);
          torch.position.set(p.x, p.y + 1.1, p.z);
          torch.direction.set(Math.cos(adult.facing), -0.25, -Math.sin(adult.facing));
          torch.intensity = 1.2;
        } else {
          const bed = BEDS[id];
          const lie = toWorld(bed.lie);
          model.sleep(lie.x, lie.z, lie.y + bed.height, clock, adult.state === 'stir');
        }
      }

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
        const p = thief === self ? me : toWorld(otherCousin(state.cousins.indexOf(thief)).shown.pos);
        carried.position.set(p.x, p.y + (thief.hiding ? 0.7 : 1.35), p.z);
      }

      // Dawn: in the last stretch of the night the sky warms before the rooster.
      const dawn = Math.max(0, Math.min(1, (state.time / CONFIG.round.seconds - 0.8) / 0.2));
      Color3.LerpToRef(nightFog, dawnFog, dawn, scene.fogColor);
      scene.clearColor.set(scene.fogColor.r, scene.fogColor.g, scene.fogColor.b, 1);
      moon.intensity = 0.5 + dawn * 0.25;
      moon.diffuse.set(0.55 + dawn * 0.45, 0.65 + dawn * 0.05, 1 - dawn * 0.45);
      scene.fogDensity = 0.022 - dawn * 0.008;

      // Rain, drawn only while it is raining.
      const raining = isActive(state, 'rain');
      rainAmount += ((raining ? 1 : 0) - rainAmount) * Math.min(1, dt * 1.5);
      const eye = camera.position;
      for (const d of drops) {
        const on = rainAmount > 0.05;
        d.mesh.setEnabled(on);
        if (!on) continue;
        d.y -= d.v * dt;
        if (d.y < 0) { d.y = 9; d.x = (Math.random() - 0.5) * 18; d.z = (Math.random() - 0.5) * 18; }
        d.mesh.position.set(eye.x + d.x, eye.y - 3 + d.y, eye.z + d.z);
      }

      // Lights: the candle, power cuts and the poltergeist.
      const power = !isActive(state, 'powerCut');
      const flicker = isActive(state, 'poltergeist') ? (Math.sin(clock * 37) > 0.2 ? 1 : 0.1) : 1;
      sky.intensity = (power ? 0.3 : 0.18) * (0.5 + flicker / 2);
      pooja.position.set(poojaAt.x, poojaAt.y, poojaAt.z);
      pooja.range = 7;
      pooja.intensity = (0.75 + Math.sin(clock * 7) * 0.06 + Math.sin(clock * 17.3) * 0.04) * flicker;
      const flame = player.flame!;
      flame.computeWorldMatrix(true);
      const hand = flame.getAbsolutePosition();
      candle.position.set(hand.x, hand.y + 0.1, hand.z);
      const shake = 0.88 + Math.sin(clock * 11) * 0.06 + Math.sin(clock * 23.7) * 0.05 + Math.sin(clock * 3.1) * 0.04;
      candle.intensity = (self.hiding ? 0.25 : CONFIG.candle.intensity) * shake;
      flame.scaling.set(1, 1.7 * (0.85 + (shake - 0.88) * 3), 1);
      flame.setEnabled(!self.hiding);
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
        carolKids.forEach((k, i) => kidPose(k, i, clock));
        // The carollers' own light: a warm pool on the group, a little fill from the side, and glowing lanterns. The rest stays night.
        const c = toWorld(CAROL_CENTRE);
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
        lanterns.forEach((l) => { const p = toWorld({ x: kidSpots[l.kid][0] + 0.25, y: kidSpots[l.kid][1] - 0.15 }); l.mesh.position.set(p.x, p.y + 0.95 + Math.sin(clock * 3 + l.kid) * 0.04, p.z); l.mesh.rotation.y = clock; });
        pole.rotation.y = clock * 0.6;
        player.meshes.forEach((m) => (m.visibility = 1));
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
    setCutscene,
  };
}
