const CHUNK_SIZE = 64 * 1024;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

export class ImageStorageDurableObject {
  constructor(state) { this.state = state; }

  async fetch(request) {
    const method = request.method.toUpperCase();
    if (method === 'PUT') {
      const bytes = new Uint8Array(await request.arrayBuffer());
      if (!bytes.byteLength || bytes.byteLength > MAX_IMAGE_BYTES) {
        return Response.json({ error: 'Image size is outside the storage limit.' }, { status: 413 });
      }
      try {
        await this.state.storage.deleteAll();
        const count = Math.ceil(bytes.byteLength / CHUNK_SIZE);
        for (let start = 0; start < count; start += 100) {
          const entries = {};
          for (let index = start; index < Math.min(count, start + 100); index++) {
            entries[`chunk:${index}`] = bytes.slice(index * CHUNK_SIZE, Math.min(bytes.byteLength, (index + 1) * CHUNK_SIZE));
          }
          await this.state.storage.put(entries);
        }
        await this.state.storage.put('meta', { size: bytes.byteLength, chunks: count, contentType: 'image/png', storedAt: Date.now() });
        await this.state.storage.setAlarm(Date.now() + RETENTION_MS);
        return Response.json({ ok: true, size: bytes.byteLength });
      } catch (error) {
        await this.state.storage.deleteAll();
        throw error;
      }
    }

    if (method === 'GET') {
      const meta = await this.state.storage.get('meta');
      if (!meta || !Number.isInteger(meta.chunks) || meta.chunks < 1 || meta.size > MAX_IMAGE_BYTES) return new Response('Not found', { status: 404 });
      const bytes = new Uint8Array(meta.size);
      let offset = 0;
      for (let index = 0; index < meta.chunks; index++) {
        const chunk = await this.state.storage.get(`chunk:${index}`);
        if (!(chunk instanceof Uint8Array)) return new Response('Not found', { status: 404 });
        bytes.set(chunk, offset);
        offset += chunk.byteLength;
      }
      if (offset !== meta.size) return new Response('Not found', { status: 404 });
      return new Response(bytes, { headers: { 'Content-Type': meta.contentType || 'image/png', 'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff' } });
    }

    if (method === 'DELETE') {
      await this.state.storage.deleteAll();
      await this.state.storage.deleteAlarm();
      return new Response(null, { status: 204 });
    }
    return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, PUT, DELETE' } });
  }

  async alarm() { await this.state.storage.deleteAll(); }
}

function getImageStub(env, key) {
  if (!env?.IMAGE_STORAGE || typeof key !== 'string' || !key || key.length > 512) throw new Error('Image storage is not configured.');
  return env.IMAGE_STORAGE.get(env.IMAGE_STORAGE.idFromName(key));
}

export async function storeImageBytes(env, key, bytes) {
  const response = await getImageStub(env, key).fetch('https://image-storage.internal/image', { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream' }, body: bytes });
  if (!response.ok) throw new Error('Image storage write failed.');
  return true;
}

export async function readImageBytes(env, key) {
  return getImageStub(env, key).fetch('https://image-storage.internal/image', { method: 'GET' });
}

export async function deleteImageBytes(env, key) {
  const response = await getImageStub(env, key).fetch('https://image-storage.internal/image', { method: 'DELETE' });
  if (!response.ok && response.status !== 404) throw new Error('Image storage cleanup failed.');
  return true;
}
