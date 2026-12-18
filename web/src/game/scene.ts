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
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Scene } from '@babylonjs/core/scene';
import { CONFIG } from '../config';
import { isActive } from '../sim/events';
import { type Adult, isAwake } from '../sim/family';
import type { Game } from '../sim/game';
import { BEDS, DOG_MAT, FLOOR_H, HOUSE, OFFSET, at, heightAt, isWall, levelOf, toWorld } from '../sim/grid';
import type { NoisyKind } from '../sim/objects';
import { buildAnimal, buildPerson, type Who } from './art/characters';
import { buildHouse } from './art/house';
import { createKit } from './art/kit';
import { type Look, followCamera } from './follow';

const CONE_RAYS = 24;
type Sleeper = keyof typeof BEDS;

export function createScene(canvas: HTMLCanvasElement) {
  const low = new URLSearchParams(location.search).has('low'); // ?low skips the candle's shadows
  const engine = new Engine(canvas, true);
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0.025, 0.035, 0.07, 1);
  scene.fogMode = Scene.FOGMODE_EXP2;
  scene.fogDensity = 0.035;
  scene.fogColor = new Color3(0.025, 0.035, 0.07);
  const camera = new FreeCamera('camera', new Vector3(22, 3, -34), scene);
  camera.inputs.clear(); // main.ts drives the view from the mouse
  camera.minZ = 0.05;
  camera.maxZ = 90;
  camera.fov = 1.05;
  let reach = 2; // eased, so pulling in and out of corners is smooth
  const kit = createKit(scene);
  const { box, cyl, ball, paint, node } = kit;

  // Lights, kept to eight so every material can use all of them: sky, moon, candle, four torches, one lamp.
  const sky = new HemisphericLight('sky', new Vector3(0, 1, 0), scene);
  sky.diffuse = new Color3(0.45, 0.52, 0.85);
  sky.groundColor = new Color3(0.1, 0.08, 0.1);
  sky.intensity = 0.2;
  const moon = new DirectionalLight('moon', new Vector3(0.35, -1, 0.45), scene);
  moon.position = new Vector3(0, 40, 0);
  moon.diffuse = new Color3(0.55, 0.65, 1);
  moon.intensity = 0.45;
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

  const chunks = buildHouse(kit);
  // Moonlight: the roof and slabs keep it out of the house. The house never moves, so draw it once.
  const moonShadows = new ShadowGenerator(2048, moon);
  moonShadows.usePercentageCloserFiltering = true;
  moonShadows.darkness = 0.4;
  const casters = chunks.filter((c) => !c.ground).map((c) => c.mesh);
  casters.forEach((m) => moonShadows.addShadowCaster(m));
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
  const candleList: Mesh[] = [];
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
    candleList.length = 0;
  }

  const person = (who: Who) => {
    const p = buildPerson(kit, who);
    p.meshes.forEach((m) => moonShadows.addShadowCaster(m));
    return p;
  };
  const player = person('cousin');
  const kunjumon = person('kunjumon');
  const family = { appachan: person('appachan'), ammachi: person('ammachi'), uncle: person('uncle'), aunty: person('aunty') };
  const dog = buildAnimal(kit, 'dog');
  const cat = buildAnimal(kit, 'cat');
  const mat = toWorld(DOG_MAT);
  box(paint('#7d3b3b'), 0.9, 0.04, 0.7, mat.x, 0.02, mat.z); // Kuttan's mat
  const peopleMeshes = [...player.meshes, ...Object.values(family).flatMap((f) => f.meshes), ...kunjumon.meshes, ...dog.root.getChildMeshes() as Mesh[]];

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

  // The torch cone is clipped by walls so what you see matches what they see.
  function drawCone(cone: Mesh, a: Adult) {
    const lift = heightAt(a.pos) + 0.07;
    const shift = levelOf(a.pos) * OFFSET;
    const positions = [a.pos.x - shift, lift, -a.pos.y];
    const indices: number[] = [];
    for (let i = 0; i <= CONE_RAYS; i++) {
      const angle = a.facing + CONFIG.adult.sightHalfAngle * ((2 * i) / CONE_RAYS - 1);
      let d = 0;
      while (d < CONFIG.adult.sightRange && !isWall(a.pos.x + Math.cos(angle) * d, a.pos.y + Math.sin(angle) * d)) d += 0.1;
      positions.push(a.pos.x - shift + Math.cos(angle) * d, lift, -(a.pos.y + Math.sin(angle) * d));
      if (i > 0) indices.push(0, i, i + 1);
    }
    const data = new VertexData();
    data.positions = positions;
    data.indices = indices;
    data.applyToMesh(cone, true);
  }

  function createThing(kind: NoisyKind): TransformNode {
    const n = node(kind);
    const steel = paint('#c3ccd6', 0.12, 0.8);
    if (kind === 'tumblers') {
      for (const [x, y, z] of [[-0.12, 0.11, 0], [0.12, 0.11, 0.05], [0, 0.33, 0.02], [0.02, 0.11, -0.16]]) cyl(steel, 0.17, 0.22, x, y, z, n, 0.21);
    } else if (kind === 'chappals') {
      ['#2e6fb0', '#2e6fb0', '#c2452d', '#c2452d'].forEach((c, i) => {
        const sole = box(paint(c, 0.15), 0.3, 0.04, 0.13, (i % 2) * 0.2 - 0.1, 0.03 + i * 0.012, i * 0.12 - 0.18, n);
        sole.rotation.y = i * 0.7;
        box(paint('#222222'), 0.03, 0.04, 0.12, 0.06, 0.04, 0, sole);
      });
    } else if (kind === 'chairs') {
      const red = paint('#d8342c', 0.12, 0.4);
      for (const x of [-0.2, 0.2]) for (const z of [-0.2, 0.2]) cyl(red, 0.06, 0.45, x, 0.22, z, n);
      for (const y of [0.42, 0.52, 0.62]) box(red, 0.5, 0.05, 0.5, 0, y, 0, n);
      box(red, 0.06, 0.45, 0.5, -0.24, 0.85, 0, n);
    } else if (kind === 'scraper') {
      box(paint('#7a4a26'), 0.6, 0.14, 0.22, 0, 0.07, 0, n);
      cyl(steel, 0.05, 0.25, 0.28, 0.2, 0, n);
      cyl(steel, 0.18, 0.04, 0.34, 0.34, 0, n).rotation.z = -1;
    } else {
      // A creaky door standing ajar, with its worn threshold.
      box(paint('#3a2415'), 0.95, 0.03, 0.95, 0, 0.015, 0, n);
      box(paint('#7a4b28'), 0.07, 1.9, 0.7, -0.36, 0.95, 0.1, n).rotation.y = 0.12;
      ball(paint('#e8b04b', 0.3), 0.07, -0.28, 0.95, 0.34, n);
    }
    return n;
  }

  const tinGold = paint('#d4ab2c', 0.3, 0.7);
  const tinOpen = paint('#55514a');
  const tins: TransformNode[] = [];
  const carried = node('cake');
  cyl(paint('#5a2d14'), 0.34, 0.16, 0, 0, 0, carried);
  for (let i = 0; i < 6; i++) ball(paint('#f0d9a8'), 0.06, Math.cos(i) * 0.1, 0.09, Math.sin(i) * 0.1, carried);

  const circle = Array.from({ length: 49 }, (_, i) => new Vector3(Math.cos((i / 48) * 2 * Math.PI), 0, Math.sin((i / 48) * 2 * Math.PI)));
  const rings: { mesh: ReturnType<typeof CreateLines>; age: number; radius: number }[] = [];
  let ringCooldown = 0;
  let objects: Game['objects'] = [];
  let things: TransformNode[] = [];
  let clock = 0;
  let heading = -Math.PI / 2;
  const lamp = (p: { x: number; y: number }, lift: number) => { const w = toWorld(p, lift); return new Vector3(w.x, w.y, w.z); };

  return {
    engine,
    render(state: Game, dt: number, look: Look) {
      clock += dt;
      const here = levelOf(state.player);
      // Turn smoothly toward the direction of travel.
      const turn = Math.atan2(Math.sin(state.facing - heading), Math.cos(state.facing - heading));
      heading += turn * Math.min(1, dt * 12);
      const me = toWorld(state.player);
      player.stand(me.x, me.z, heading, dt, state.hiding !== null, me.y);
      player.meshes.forEach((m) => (m.visibility = state.hiding ? 0.35 : 1));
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
      dog.head.position.y = barking || state.dog.wake > 0.35 ? 0.54 : 0.28;
      dog.tail.rotation.y = barking ? Math.sin(clock * 20) : 0;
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
          tins[i] = node(`tin${i}`);
          cyl(tinGold, 0.34, 0.22, 0, 0, 0, tins[i]);
          cyl(paint('#a8262f', 0.3), 0.36, 0.05, 0, 0.12, 0, tins[i]);
        }
        const w = toWorld(tin.spot.pos, tin.spot.lift ?? 0.73);
        tins[i].position.set(w.x, w.y, w.z);
        if (tin.opened) tins[i].getChildMeshes().forEach((m) => (m.material = tinOpen));
      });
      carried.setEnabled(state.hasCake);
      carried.position.set(me.x, me.y + (state.hiding ? 0.7 : 1.35), me.z);

      // Lights: the candle, power cuts and the poltergeist.
      const power = !isActive(state, 'powerCut');
      const flicker = isActive(state, 'poltergeist') ? (Math.sin(clock * 37) > 0.2 ? 1 : 0.1) : 1;
      sky.intensity = (power ? 0.2 : 0.13) * (0.5 + flicker / 2);
      pooja.intensity = (0.75 + Math.sin(clock * 7) * 0.06 + Math.sin(clock * 17.3) * 0.04) * flicker;
      const flame = player.flame!;
      flame.computeWorldMatrix(true);
      const hand = flame.getAbsolutePosition();
      candle.position.set(hand.x, hand.y + 0.1, hand.z);
      const shake = 0.88 + Math.sin(clock * 11) * 0.06 + Math.sin(clock * 23.7) * 0.05 + Math.sin(clock * 3.1) * 0.04;
      candle.intensity = (state.hiding ? 0.25 : CONFIG.candle.intensity) * shake;
      flame.scaling.set(1, 1.7 * (0.85 + (shake - 0.88) * 3), 1);
      flame.setEnabled(!state.hiding);
      listAge += dt;
      if (candleShadows && listAge > 0.25) {
        listAge = 0;
        refreshCandleList(candle.position, peopleMeshes);
      }

      ringCooldown -= dt;
      if (state.loudness > CONFIG.noise.floor && ringCooldown <= 0) {
        const mesh = CreateLines('ring', { points: circle }, scene);
        mesh.color = new Color3(1, 0.8, 0.35);
        const source = state.clanks.length ? state.clanks[state.clanks.length - 1].noise.pos : state.player;
        const w = toWorld(source, 0.09);
        mesh.position.set(w.x, w.y, w.z);
        rings.push({ mesh, age: 0, radius: state.loudness * CONFIG.noise.range });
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
      const view = followCamera(state.player, state.hiding ? { ...look, distance: 1.4 } : look);
      reach = view.distance < reach ? view.distance : reach + (view.distance - reach) * Math.min(1, dt * 6);
      const eased = followCamera(state.player, { ...look, distance: reach });
      camera.position.set(eased.eye.x - here * OFFSET, eased.eye.height, -eased.eye.y);
      camera.setTarget(new Vector3(eased.target.x - here * OFFSET, eased.target.height, -eased.target.y));
      // Fade the cousin when the camera is pushed right up against them.
      if (reach < 0.8) player.meshes.forEach((m) => (m.visibility = 0.15));
      scene.render();
    },
    /** For debugging: how many lights and meshes the scene holds. */
    stats: () => ({ lights: scene.lights.length, meshes: scene.meshes.length, chunks: chunks.length, house: HOUSE, floor: FLOOR_H, lamp: lamp({ x: 0, y: 0 }, 0) }),
  };
}
