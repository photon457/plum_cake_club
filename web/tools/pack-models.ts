// Hosts compress pages and scripts on their own, but not 3D models. This packs each built .glb to about a fifth of its size
// and leaves the original beside it for older browsers. The name does not say "gz", or some servers would unpack it themselves.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import type { Plugin } from 'vite';

export function packModels(): Plugin {
  let dir = '';
  return {
    name: 'pack-models',
    apply: 'build',
    configResolved(config) { dir = resolve(config.root, config.build.outDir, 'models'); },
    closeBundle() {
      for (const f of readdirSync(dir).filter((name) => name.endsWith('.glb'))) writeFileSync(resolve(dir, f.replace('.glb', '.packed')), gzipSync(readFileSync(resolve(dir, f)), { level: 9 }));
    },
  };
}
