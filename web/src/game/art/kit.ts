// Small building blocks for the art: cached materials, painted textures and shapes.
import { Constants } from '@babylonjs/core/Engines/constants';
import '@babylonjs/core/Engines/Extensions/engine.dynamicTexture';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import type { Vec2 } from '../../../../shared/protocol';

export const world = (p: Vec2, height = 0) => new Vector3(p.x, height, -p.y);

export type Kit = ReturnType<typeof createKit>;

export function createKit(scene: Scene) {
  const materials = new Map<string, StandardMaterial>();

  /** A flat coloured material. `glow` makes it shine by itself. */
  function paint(color: string, glow = 0, shine = 0): StandardMaterial {
    const key = `${color}-${glow}-${shine}`;
    let m = materials.get(key);
    if (!m) {
      m = new StandardMaterial(key, scene);
      m.diffuseColor = Color3.FromHexString(color);
      m.specularColor = new Color3(shine, shine, shine);
      m.emissiveColor = m.diffuseColor.scale(glow);
      m.maxSimultaneousLights = 10;
      materials.set(key, m);
    }
    return m;
  }

  /** A material painted on a canvas, so no image files are needed. */
  function painted(name: string, base: string, draw: (c: CanvasRenderingContext2D, size: number) => void, repeatU = 1, repeatV = 1) {
    const size = 256;
    const texture = new DynamicTexture(name, size, scene, true, Constants.TEXTURE_TRILINEAR_SAMPLINGMODE);
    const c = texture.getContext() as CanvasRenderingContext2D;
    c.fillStyle = base;
    c.fillRect(0, 0, size, size);
    draw(c, size);
    texture.update();
    texture.uScale = repeatU;
    texture.vScale = repeatV;
    const m = new StandardMaterial(name, scene);
    m.diffuseTexture = texture;
    m.specularColor = new Color3(0.08, 0.08, 0.08);
    m.maxSimultaneousLights = 10;
    return m;
  }

  const place = (mesh: Mesh, material: StandardMaterial, x: number, y: number, z: number, parent?: TransformNode) => {
    mesh.material = material;
    mesh.position.set(x, y, z);
    if (parent) mesh.parent = parent;
    return mesh;
  };

  return {
    scene,
    paint,
    painted,
    box(material: StandardMaterial, w: number, h: number, d: number, x: number, y: number, z: number, parent?: TransformNode) {
      return place(MeshBuilder.CreateBox('box', { width: w, height: h, depth: d }, scene), material, x, y, z, parent);
    },
    cyl(material: StandardMaterial, diameter: number, height: number, x: number, y: number, z: number, parent?: TransformNode, top = diameter) {
      return place(MeshBuilder.CreateCylinder('cyl', { diameterBottom: diameter, diameterTop: top, height, tessellation: 14 }, scene), material, x, y, z, parent);
    },
    ball(material: StandardMaterial, diameter: number, x: number, y: number, z: number, parent?: TransformNode) {
      return place(MeshBuilder.CreateSphere('ball', { diameter, segments: 10 }, scene), material, x, y, z, parent);
    },
    node(name: string, parent?: TransformNode) {
      const n = new TransformNode(name, scene);
      if (parent) n.parent = parent;
      return n;
    },
  };
}

/** Joins still meshes that share a material, so the house draws quickly. */
export function mergeByMaterial(meshes: Mesh[]): Mesh[] {
  const groups = new Map<unknown, Mesh[]>();
  for (const m of meshes) groups.set(m.material, [...(groups.get(m.material) ?? []), m]);
  return [...groups.values()].map((group) => Mesh.MergeMeshes(group, true, true)!);
}

export interface Chunk { mesh: Mesh; level: 0 | 1; ground: boolean }

/** Joins still meshes into one per material per 14 m square, so the house draws quickly but can still be culled. */
export function mergeChunks(meshes: Mesh[], levelHeight: number, flat: Set<unknown>, size = 14): Chunk[] {
  const groups = new Map<string, Mesh[]>();
  for (const m of meshes) {
    m.computeWorldMatrix(true);
    const c = m.getBoundingInfo().boundingBox.centerWorld;
    const level = c.y >= levelHeight - 0.3 ? 1 : 0;
    const key = `${m.material?.uniqueId}|${Math.floor(c.x / size)}|${Math.floor(c.z / size)}|${level}`;
    groups.set(key, [...(groups.get(key) ?? []), m]);
  }
  return [...groups.values()].map((group) => {
    const level = group[0].getBoundingInfo().boundingBox.centerWorld.y >= levelHeight - 0.3 ? 1 : 0;
    const ground = flat.has(group[0].material);
    const mesh = Mesh.MergeMeshes(group, true, true)!;
    return { mesh, level: level as 0 | 1, ground };
  });
}
