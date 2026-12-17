// Camera, lights and everything that moves. Grid (x, y) maps to world (x, 0, -y).
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Engine } from '@babylonjs/core/Engines/engine';
import '@babylonjs/core/Layers/effectLayerSceneComponent';
import { GlowLayer } from '@babylonjs/core/Layers/glowLayer';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { PointLight } from '@babylonjs/core/Lights/pointLight';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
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
import { isBlocked, isWall } from '../sim/grid';
import type { NoisyKind } from '../sim/objects';
import { buildAnimal, buildPerson, type Who } from './art/characters';
import { buildHouse } from './art/house';
import { createKit, world } from './art/kit';
import { type Look, followCamera } from './follow';

const CONE_RAYS = 24;
// Middle of the bed each sleeper lies on, and its height.
const BEDS = {
  appachan: { x: 21, y: 3.5, h: 0.5 },
  ammachi: { x: 17, y: 3.5, h: 0.5 },
  aunty: { x: 13, y: 3.5, h: 0.5 },
  uncle: { x: 16, y: 9.45, h: 0.38 },
};
type Sleeper = keyof typeof BEDS;
// Height at which each tin sits.
const TIN_HEIGHT: Record<string, number> = {
  'almirah-top': 1.48, rice: 0.84, fridge: 1.44, cupboard: 0.89, 'guest-shelf': 0.63, 'under-cot': 0.13, 'tree-tin': 0.14,
};

export function createScene(canvas: HTMLCanvasElement) {
  const engine = new Engine(canvas, true);
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0.03, 0.045, 0.1, 1);
  const camera = new FreeCamera('camera', new Vector3(3.5, 2, 0), scene);
  camera.inputs.clear(); // main.ts drives the view from the mouse
  camera.minZ = 0.05;
  camera.fov = 1.05;
  let reach = 2; // eased, so pulling in and out of corners is smooth
  const kit = createKit(scene);
  const { box, cyl, ball, paint, node } = kit;

  const sky = new HemisphericLight('sky', new Vector3(0, 1, 0), scene);
  sky.diffuse = new Color3(0.62, 0.7, 1);
  sky.groundColor = new Color3(0.2, 0.14, 0.12);
  const moon = new DirectionalLight('moon', new Vector3(0.35, -1, -0.45), scene);
  moon.position = new Vector3(2, 14, 4);
  moon.diffuse = new Color3(0.7, 0.78, 1);
  moon.intensity = 0.55;
  const lamp = (x: number, y: number, color: string, range: number) => {
    const light = new PointLight(`lamp${x}-${y}`, new Vector3(x, 1.8, -y), scene);
    light.diffuse = Color3.FromHexString(color);
    light.range = range;
    return light;
  };
  const lamps = [lamp(12, 8, '#ffb060', 9), lamp(22, 9, '#ff9a70', 6), lamp(12.5, 12.5, '#ff8840', 5)];
  const phoneTorch = lamp(3, 2, '#cfe6ff', 4);
  lamps.push(lamp(11.5, 2.5, '#ffc890', 8));
  new GlowLayer('glow', scene, { blurKernelSize: 24 }).intensity = 0.6;

  const house = buildHouse(kit);
  const shadows = new ShadowGenerator(1024, moon);
  shadows.usePercentageCloserFiltering = true;
  shadows.darkness = 0.35;
  house.forEach((m) => shadows.addShadowCaster(m));

  const person = (who: Who) => {
    const p = buildPerson(kit, who);
    p.meshes.forEach((m) => shadows.addShadowCaster(m));
    return p;
  };
  const player = person('cousin');
  const kunjumon = person('kunjumon');
  const family = { appachan: person('appachan'), ammachi: person('ammachi'), uncle: person('uncle'), aunty: person('aunty') };
  const dog = buildAnimal(kit, 'dog');
  const cat = buildAnimal(kit, 'cat');
  box(paint('#7d3b3b'), 0.9, 0.04, 0.7, 7.5, 0.02, -9.5); // Kuttan's mat

  const coneMaterial = new StandardMaterial('torchlight', scene);
  coneMaterial.diffuseColor = Color3.Black();
  coneMaterial.emissiveColor = new Color3(1, 0.85, 0.4);
  coneMaterial.alpha = 0.22;
  coneMaterial.backFaceCulling = false;
  const torch = (name: string) => {
    const mesh = new Mesh(name, scene);
    mesh.material = coneMaterial;
    return mesh;
  };
  const cones = { appachan: torch('t1'), ammachi: torch('t2'), uncle: torch('t3'), aunty: torch('t4') };

  // The torch cone is clipped by walls so what you see matches what they see.
  function drawCone(cone: Mesh, a: Adult) {
    const positions = [a.pos.x, 0.07, -a.pos.y];
    const indices: number[] = [];
    for (let i = 0; i <= CONE_RAYS; i++) {
      const angle = a.facing + CONFIG.adult.sightHalfAngle * ((2 * i) / CONE_RAYS - 1);
      let d = 0;
      while (d < CONFIG.adult.sightRange && !isWall(a.pos.x + Math.cos(angle) * d, a.pos.y + Math.sin(angle) * d)) d += 0.1;
      positions.push(a.pos.x + Math.cos(angle) * d, 0.07, -(a.pos.y + Math.sin(angle) * d));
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
  let heading = Math.PI / 2;

  return {
    engine,
    render(state: Game, dt: number, look: Look) {
      clock += dt;
      // Turn smoothly toward the direction of travel.
      const turn = Math.atan2(Math.sin(state.facing - heading), Math.cos(state.facing - heading));
      heading += turn * Math.min(1, dt * 12);
      player.stand(state.player.x, -state.player.y, heading, dt, state.hiding !== null);
      player.meshes.forEach((m) => (m.visibility = state.hiding ? 0.35 : 1));
      kunjumon.stand(state.kunjumon.pos.x, -state.kunjumon.pos.y, state.kunjumon.facing, dt);

      for (const id of Object.keys(family) as Sleeper[]) {
        const model = family[id];
        const adult = state.adults.find((a) => a.id === id);
        model.root.setEnabled(!!adult);
        cones[id].setEnabled(!!adult && isAwake(adult));
        if (!adult) continue;
        if (isAwake(adult)) {
          model.stand(adult.pos.x, -adult.pos.y, adult.facing, dt);
          drawCone(cones[id], adult);
        } else {
          const bed = BEDS[id];
          model.sleep(bed.x, -bed.y, bed.h, clock, adult.state === 'stir');
        }
      }

      const barking = state.dog.barking > 0;
      dog.root.position.set(state.dog.pos.x, barking ? Math.abs(Math.sin(clock * 12)) * 0.3 : -0.08, -state.dog.pos.y);
      dog.head.position.y = barking || state.dog.wake > 0.35 ? 0.54 : 0.28;
      dog.tail.rotation.y = barking ? Math.sin(clock * 20) : 0;
      cat.root.setEnabled(state.cat.left > 0);
      cat.root.position.set(state.cat.pos.x + 0.6, 0, -state.cat.pos.y);
      cat.root.rotation.y = Math.PI;

      // A new round places new things, so rebuild when the list changes.
      if (objects !== state.objects) {
        things.forEach((n) => n.dispose());
        tins.splice(0).forEach((n) => n.dispose());
        objects = state.objects;
        things = objects.map((o) => {
          const n = createThing(o.kind);
          n.position = world(o.pos);
          return n;
        });
      }
      state.tins.forEach((tin, i) => {
        if (!tins[i]) {
          tins[i] = node(`tin${i}`);
          cyl(tinGold, 0.34, 0.22, 0, 0, 0, tins[i]);
          cyl(paint('#a8262f', 0.3), 0.36, 0.05, 0, 0.12, 0, tins[i]);
        }
        const height = TIN_HEIGHT[tin.spot.id] ?? (isBlocked(tin.spot.pos.x, tin.spot.pos.y) ? 0.73 : 0.13);
        tins[i].position = world(tin.spot.pos, height);
        if (tin.spot.id === 'under-cot') tins[i].position.z -= 0.5; // peeks out in front of the cot
        if (tin.opened) tins[i].getChildMeshes().forEach((m) => (m.material = tinOpen));
      });
      carried.setEnabled(state.hasCake);
      carried.position = world(state.player, state.hiding ? 0.7 : 1.35);

      // Lights: power cuts and the poltergeist.
      const power = !isActive(state, 'powerCut');
      const flicker = isActive(state, 'poltergeist') ? (Math.sin(clock * 37) > 0.2 ? 1 : 0.1) : 1;
      lamps.forEach((l) => (l.intensity = power ? 0.85 * flicker : 0));
      sky.intensity = (power ? 0.7 : 0.4) * (0.5 + flicker / 2);
      phoneTorch.position.set(state.player.x, 1.4, -state.player.y);
      phoneTorch.intensity = state.hiding ? 0.05 : power ? 0.25 : 0.8;

      ringCooldown -= dt;
      if (state.loudness > CONFIG.noise.floor && ringCooldown <= 0) {
        const mesh = CreateLines('ring', { points: circle }, scene);
        mesh.color = new Color3(1, 0.8, 0.35);
        const source = state.clanks.length ? state.clanks[state.clanks.length - 1].noise.pos : state.player;
        mesh.position = world(source, 0.09);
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
      camera.position.set(eased.eye.x, eased.eye.height, -eased.eye.y);
      camera.setTarget(new Vector3(eased.target.x, eased.target.height, -eased.target.y));
      // Fade the cousin when the camera is pushed right up against them.
      if (reach < 0.8) player.meshes.forEach((m) => (m.visibility = 0.15));
      scene.render();
    },
  };
}
