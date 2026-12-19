// Loads the models made in Blender (public/models/*.glb) and prepares them for the game:
// glTF materials become cheap StandardMaterials that use all eight lights, vertex colours are corrected,
// and templates can be copied (as instances where possible) anywhere in the world.
import '@babylonjs/loaders/glTF';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import type { AssetContainer } from '@babylonjs/core/assetContainer';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import type { Material } from '@babylonjs/core/Materials/material';
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { MultiMaterial } from '@babylonjs/core/Materials/multiMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Node } from '@babylonjs/core/node';
import type { Quaternion } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import { FLOOR_H, FURNITURE, HOUSE } from '../../sim/layout';

/** Ground surfaces: they receive shadows but never cast them. */
const GROUND = new Set(['oxide', 'tile', 'grass', 'earth']);

export interface Models {
  scene: Scene;
  /** Every mesh of the house, yard and sky. */
  houseMeshes: Mesh[];
  /** House meshes that cast shadows (not floors, not sky). */
  casters: Mesh[];
  props: Map<string, Node>;
  parts: Map<string, Node>;
  /** glTF is right-handed; every copy sits under a node that applies the same flip as the loader's root. */
  flip: { scaling: Vector3; rotation: Quaternion | null };
  /** The one material for each name, so copies can swap and tint them. */
  materials: Map<string, StandardMaterial>;
}

const toGamma = (v: number) => v ** (1 / 2.2);

function standard(scene: Scene, cache: Map<string, StandardMaterial>, source: PBRMaterial): StandardMaterial {
  const cached = cache.get(source.name);
  if (cached) return cached;
  const m = new StandardMaterial(source.name, scene);
  m.specularColor = new Color3(0.04, 0.04, 0.04);
  m.maxSimultaneousLights = 10;
  m.backFaceCulling = source.backFaceCulling;
  m.twoSidedLighting = !source.backFaceCulling;
  if (source.name === 'Glow') {
    // Shines by itself: the vertex colour is the light.
    m.disableLighting = true;
    m.diffuseColor = Color3.Black();
    m.emissiveColor = Color3.White();
  } else if (source.albedoTexture) {
    m.diffuseTexture = source.albedoTexture;
  }
  cache.set(source.name, m);
  return m;
}

function convert(scene: Scene, cache: Map<string, StandardMaterial>, material: Material | null): Material | null {
  if (!material) return null;
  if (material instanceof MultiMaterial) {
    material.subMaterials = material.subMaterials.map((sub) => convert(scene, cache, sub));
    return material;
  }
  return standard(scene, cache, material as PBRMaterial);
}

/** glTF vertex colours are linear; StandardMaterial shows them as they are, so convert once. */
function prepare(scene: Scene, container: AssetContainer, cache: Map<string, StandardMaterial>) {
  const done = new Set<unknown>();
  for (const mesh of container.meshes as Mesh[]) {
    if (mesh.material) mesh.material = convert(scene, cache, mesh.material);
    if (!mesh.geometry || done.has(mesh.geometry)) continue;
    done.add(mesh.geometry);
    const colors = mesh.getVerticesData(VertexBuffer.ColorKind);
    if (!colors) continue;
    const out = Array.from(colors);
    const stride = out.length / (mesh.getTotalVertices() || 1);
    for (let i = 0; i < out.length; i += stride) for (let k = 0; k < 3; k++) out[i + k] = toGamma(out[i + k]);
    mesh.updateVerticesData(VertexBuffer.ColorKind, out);
    mesh.hasVertexAlpha = false;
  }
}

function rootOf(container: AssetContainer): TransformNode {
  return [...container.meshes, ...container.transformNodes].find((n) => n.name === '__root__')! as TransformNode;
}

function templates(container: AssetContainer): Map<string, Node> {
  const root = rootOf(container);
  const map = new Map<string, Node>();
  container.addAllToScene();
  for (const node of root.getChildren(undefined, true)) {
    map.set(node.name, node);
    for (const m of [node, ...node.getChildren(undefined, false)]) if (m instanceof Mesh) { m.isVisible = false; m.isPickable = false; m.receiveShadows = true; }
  }
  return map;
}

/** Loads everything; `onProgress` gets 0..1 as the files arrive. */
export async function loadModels(scene: Scene, onProgress: (fraction: number) => void = () => {}): Promise<Models> {
  const cache = new Map<string, StandardMaterial>();
  const files = ['house', 'land', 'props', 'characters'];
  const got = files.map(() => 0);
  const [house, land, props, chars] = await Promise.all(files.map((name, i) => LoadAssetContainerAsync(`${import.meta.env.BASE_URL}models/${name}.glb`, scene, {
    onProgress: (e) => {
      if (!e.lengthComputable || !e.total) return;
      got[i] = e.loaded / e.total;
      onProgress(got.reduce((a, b) => a + b, 0) / files.length);
    },
  })));
  onProgress(1);
  for (const c of [house, land, props, chars]) prepare(scene, c, cache);
  // The loader mirrors x to turn glTF into Babylon's left-handed space. The Blender models are laid out so that
  // Blender (x, y, z) is Babylon (x, z, y), which is a mirror in z instead, so every root is switched to that.
  for (const c of [house, land, props, chars]) {
    const r = rootOf(c);
    r.rotationQuaternion = null;
    r.rotation.set(0, 0, 0);
    r.scaling.set(1, 1, -1);
  }
  const flip = { scaling: new Vector3(1, 1, -1), rotation: null };

  house.addAllToScene();
  const houseMeshes = house.meshes.filter((m): m is Mesh => m instanceof Mesh && m.getTotalVertices() > 0);
  const casters: Mesh[] = [];
  for (const m of houseMeshes) {
    m.receiveShadows = true;
    m.isPickable = false;
    const sky = m.name.startsWith('Sky') || m.parent?.name === 'Sky';
    if (sky) {
      // The sky is far away: it follows the camera and does not fade into the fog.
      const own = (m.material as StandardMaterial).clone('SkyGlow');
      own.fogEnabled = false;
      m.material = own;
      m.infiniteDistance = true;
      m.alwaysSelectAsActiveMesh = true;
      continue;
    }
    const name = (m.material as StandardMaterial | null)?.name ?? '';
    if (!GROUND.has(name)) casters.push(m);
    m.freezeWorldMatrix();
  }
  // The world beyond the wall is only looked at: no shadows, never moves.
  land.addAllToScene();
  for (const m of land.meshes) {
    if (!(m instanceof Mesh) || m.getTotalVertices() === 0) continue;
    m.isPickable = false;
    m.freezeWorldMatrix();
    houseMeshes.push(m);
  }
  // Lamps, stars and windows keep shining through the fog, so the village glimmers in the distance.
  cache.get('Glow')!.fogEnabled = false;
  return { scene, houseMeshes, casters, props: templates(props), parts: templates(chars), flip, materials: cache };
}

/** A node that undoes the loader's handedness flip. Everything copied from a model goes under one. */
export function flipNode(models: Models, name: string, parent: Node | null): TransformNode {
  const n = new TransformNode(name, models.scene);
  n.scaling.copyFrom(models.flip.scaling);
  if (models.flip.rotation) n.rotationQuaternion = models.flip.rotation.clone();
  n.parent = parent;
  return n;
}

/**
 * Copies a template under `parent`. Without `materials`, meshes are instances that share everything;
 * with it, each mesh is a clone whose materials are looked up by name (for tinting, or opened tins).
 */
export function copyTree(source: Node, parent: Node, materials?: (name: string) => Material | null): Node {
  let copy: Node;
  if (source instanceof Mesh) {
    if (materials) {
      const clone = source.clone(source.name, parent);
      clone.isVisible = true;
      const original = source.material;
      if (original instanceof MultiMaterial) {
        const multi = new MultiMaterial(`${source.name}-m`, source.getScene());
        multi.subMaterials = original.subMaterials.map((s) => (s ? materials(s.name) ?? s : null));
        clone.material = multi;
      } else if (original) {
        clone.material = materials(original.name) ?? original;
      }
      copy = clone;
    } else {
      const instance = source.createInstance(source.name);
      instance.parent = parent;
      copy = instance;
    }
  } else {
    const holder = new TransformNode(source.name, source.getScene());
    const t = source as TransformNode;
    holder.position.copyFrom(t.position);
    holder.scaling.copyFrom(t.scaling);
    holder.rotation.copyFrom(t.rotationQuaternion ? t.rotationQuaternion.toEulerAngles() : t.rotation); // Euler, so the game can animate .rotation
    holder.parent = parent;
    for (const child of source.getChildren(undefined, true)) copyTree(child, holder, materials);
    return holder;
  }
  const t = source as Mesh;
  (copy as Mesh).position.copyFrom(t.position);
  (copy as Mesh).scaling.copyFrom(t.scaling);
  (copy as Mesh).rotationQuaternion = null;
  (copy as Mesh).rotation.copyFrom(t.rotationQuaternion ? t.rotationQuaternion.toEulerAngles() : t.rotation);
  return copy;
}

/** A prop copied to a world position. Returns the node to move, plus its meshes. */
export function spawnProp(models: Models, name: string, x: number, y: number, z: number, materials?: (name: string) => Material | null) {
  const source = models.props.get(name);
  if (!source) return null;
  const holder = new TransformNode(`${name}-at`, models.scene);
  holder.position.set(x, y, z);
  copyTree(source, flipNode(models, `${name}-flip`, holder), materials);
  return holder;
}

/** Furniture from the layout, placed on the right floor. Returns every mesh so the candle's shadows can use them. */
export function placeFurniture(models: Models): { mesh: AbstractMesh; level: 0 | 1 }[] {
  const meshes: { mesh: AbstractMesh; level: 0 | 1 }[] = [];
  const SKIP = new Set(['xmastree', 'pulkoodu']); // these are part of the yard model
  for (const it of FURNITURE) {
    if (SKIP.has(it.kind)) continue;
    const name = `${it.kind}_${it.w}x${it.h}`;
    const holder = spawnProp(models, name, HOUSE.x + it.x + it.w / 2, it.level * FLOOR_H, -(HOUSE.y + it.y + it.h / 2));
    if (!holder) { if (import.meta.env.DEV) console.warn('missing prop', name); continue; }
    holder.computeWorldMatrix(true);
    for (const m of holder.getChildMeshes(false)) { m.isPickable = false; m.freezeWorldMatrix(); meshes.push({ mesh: m, level: it.level }); }
  }
  return meshes;
}
