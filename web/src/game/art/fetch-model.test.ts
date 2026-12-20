import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchModel } from './fetch-model';

const real = new Uint8Array(200_000).map((_, i) => (i < 4 ? 'glTF'.charCodeAt(i) : (i * i) % 251));
const small = async () => new Uint8Array(await new Response(new Blob([real]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
const serve = (files: Record<string, Uint8Array | string>) => {
  const asked: string[] = [];
  vi.stubGlobal('fetch', async (url: string) => { asked.push(url); return url in files ? new Response(files[url] as BodyInit, { headers: { 'content-length': String(files[url].length) } }) : new Response('no', { status: 404 }); });
  return asked;
};
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('fetching a model', () => {
  it('unpacks the small copy to exactly the original', async () => {
    const asked = serve({ '/models/a.packed': await small() }), seen: number[] = [];
    expect(await fetchModel('a', (f) => seen.push(f), true)).toEqual(real);
    expect(asked).toEqual(['/models/a.packed']);
    expect(seen.at(-1)).toBe(1);
  });
  it.each([['missing', {}], ['a web page', { '/models/a.packed': '<!doctype html>' }]])('uses the full file when the small one is %s', async (_, files) => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    serve({ ...files, '/models/a.glb': real });
    expect(await fetchModel('a', () => {}, true)).toEqual(real);
  });
  it('says so when there is nothing to load', async () => {
    serve({});
    await expect(fetchModel('a', () => {}, false)).rejects.toThrow('did not load (404)');
  });
});
