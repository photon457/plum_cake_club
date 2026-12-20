/** Fetches a model as bytes, using the packed copy the build makes (see tools/pack-models.ts) where the browser can unpack it. */
export async function fetchModel(name: string, onProgress: (fraction: number) => void, packed = import.meta.env.PROD && 'DecompressionStream' in globalThis): Promise<Uint8Array> {
  const load = async (url: string) => {
    const response = await fetch(url);
    if (!response.ok || !response.body) throw new Error(`${url} did not load (${response.status})`);
    const total = Number(response.headers.get('content-length')), parts: Uint8Array<ArrayBuffer>[] = [];
    let size = 0;
    for (const reader = response.body.getReader(); ;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      size += value.length;
      if (total) onProgress(Math.min(1, size / total));
    }
    return new Blob(parts);
  };
  if (packed) {
    try {
      const file = await load(`/models/${name}.packed`);
      return await model(file.stream().pipeThrough(new DecompressionStream('gzip')));
    } catch (error) { console.warn(`The packed ${name} could not be used, so the full one is loading`, error); }
  }
  return model((await load(`/models/${name}.glb`)).stream());
}

async function model(stream: ReadableStream): Promise<Uint8Array> {
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  // A missing file can come back as a web page, so check that this really is a model.
  if (new TextDecoder().decode(bytes.subarray(0, 4)) !== 'glTF') throw new Error('not a model');
  return bytes;
}
