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
import { type Game, carrier } from '../sim/game';
import { ease } from '../net/mirror';
import { PRESETS } from '../../../shared/appearance';
import { BEDS, DOG_MAT, OFFSET, at, heightAt, levelOf, sightDistance, toWorld } from '../sim/grid';
import type { NoisyKind } from '../sim/objects';
import { buildAnimal, buildPerson, type Who } from './art/characters';
import { createKit } from './art/kit';
import { loadModels, placeFurniture, spawnProp } from './art/models';
import { type Look, followCamera } from './follow';

const CONE_RAYS = 24;
type Sleeper = keyof typeof BEDS;

export async function createScene(canvas: HTMLCanvasElement) {
  const low = new URLSearchParams(location.search).has('low'); // ?low skips the candle's shadows
  const engine = new Engine(canvas, true);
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
  const models = await loadModels(scene);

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
  new GlowLayer('glow', scene, { blurKernelSize: 24 }).intensity = 0.7;

  const furniture = placeFurniture(models);
  // Moonlight: the roof and slabs keep it out of the house. The house never moves, so draw it once.
  const moonShadows = new ShadowGenerator(2048, moon);
  moonShadows.usePercentageCloserFiltering = true;
  moonShadows.darkness = 0.4;
  // The yard and house cast moon shadows; furniture only matters to the candle.
  const casters = [...models.casters, ...(furniture as Mesh[])];
  models.casters.forEach((m) => moonShadows.addShadowCaster(m));
  moonShadows.getShadowMap()!.refreshRate = 0;

  // The candle: a cube shadow map of what is near, so walls hold the light in each room.
  let candleShadows: ShadowGenerator | null = null;
  if (!low) {
    candleShadows = new ShadowGenerator(512, candle);
    candleShadows.usePoissonSampling = true;
    candleShadows.bias = 0.012;
    candleShadows.darkness = 0.05;
    candleShadows.getShadowMap()!.refreshRate = 2;
  }
  let listAge = 99;
  function refreshCandleList(center: Vector3, extra: Mesh[]) {
    if (!candleShadows) return;
    const list = candleShadows.getShadowMap()!.renderList!;
    list.length = 0;
    for (const m of casters) {
      const sphere = m.getBoundingInfo().boundingSphere;
      if (Vector3.Distance(sphere.centerWorld, center) < sphere.radiusWorld + CONFIG.candle.range) list.push(m);
    }
    list.push(...extra);
  }

  const person = (who: Who) => {
    const p = buildPerson(models, who);
    p.meshes.forEach((m) => moonShadows.addShadowCaster(m));
    return p;
  };
  const player = person('cousin');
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
  const peopleMeshes = [...player.meshes, ...Object.values(family).flatMap((f) => f.meshes), ...kunjumon.meshes, ...dog.root.getChildMeshes() as Mesh[], ...cat.root.getChildMeshes() as Mesh[]];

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
    render(state: Game, dt: number, look: Look) {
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
      const thief = carrier(state);
      carried.setEnabled(!!thief);
      if (thief) {
        const p = thief === self ? me : toWorld(otherCousin(state.cousins.indexOf(thief)).shown.pos);
        carried.position.set(p.x, p.y + (thief.hiding ? 0.7 : 1.35), p.z);
      }

      // Lights: the candle, power cuts and the poltergeist.
      const power = !isActive(state, 'powerCut');
      const flicker = isActive(state, 'poltergeist') ? (Math.sin(clock * 37) > 0.2 ? 1 : 0.1) : 1;
      sky.intensity = (power ? 0.3 : 0.18) * (0.5 + flicker / 2);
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
        refreshCandleList(candle.position, peopleMeshes);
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

      // Over the shoulder; close in when hiding so you peek out from the spot.
      const view = followCamera(self.pos, self.hiding ? { ...look, distance: 1.4 } : look);
      reach = view.distance < reach ? view.distance : reach + (view.distance - reach) * Math.min(1, dt * 6);
      const eased = followCamera(self.pos, { ...look, distance: reach });
      camera.position.set(eased.eye.x - here * OFFSET, eased.eye.height, -eased.eye.y);
      camera.setTarget(new Vector3(eased.target.x - here * OFFSET, eased.target.height, -eased.target.y));
      // Fade the cousin when the camera is pushed right up against them.
      if (reach < 0.8) player.meshes.forEach((m) => (m.visibility = 0.15));
      scene.render();
    },
    /** For debugging: how many lights and meshes the scene holds. */
    stats: () => ({ lights: scene.lights.length, meshes: scene.meshes.length, active: scene.getActiveMeshes().length, tris: Math.round(scene.getActiveIndices() / 3) }),
    models,
  };
}
