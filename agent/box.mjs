// Box, through the Sprites gateway. No key ever reaches this Sprite: the gateway adds it.
// The connector can read, upload and make folders. It cannot delete or share.
import { createHash } from 'node:crypto';

const GATEWAY = 'http://sprite.internal/v1/gateway/list';
// The gateway's own note for Box: "Use /2.0 for the Box API and /upload for direct uploads on this connection URL."
export const PATHS = { api: '/2.0', upload: '/upload' };
export const sha1 = (body) => createHash('sha1').update(body).digest('hex');

export class BoxTrouble extends Error { constructor(message, status, retryMs) { super(message); this.status = status; this.retryMs = retryMs; } }

/** The gateway address for Box, or null while nobody has connected it for this Sprite. */
export async function findBox(list = GATEWAY) {
  const r = await fetch(list, { signal: AbortSignal.timeout(10_000) });
  if (!r.ok) throw new BoxTrouble(`The gateway answered ${r.status}`, r.status);
  const hit = (await r.json()).connections?.find((c) => c.provider === 'box');
  return hit?.gateway_base_url?.replace(/\/+$/, '') ?? null;
}

export function boxClient(base, paths = PATHS) {
  async function call(method, path, { body, headers, timeout = 30_000 } = {}) {
    let r; try { r = await fetch(base + path, { method, body, headers, signal: AbortSignal.timeout(timeout) }); } catch (e) { throw new BoxTrouble(`Could not reach Box: ${e.message}`, 0); }
    const text = await r.text(); let data = null; try { data = text ? JSON.parse(text) : null; } catch { /* not JSON: the status still says enough */ }
    if (r.ok) return data;
    const wait = Number(r.headers.get('retry-after')); throw new BoxTrouble(`Box answered ${r.status}${data?.code ? ` ${data.code}` : ''}`, r.status, wait > 0 ? wait * 1000 : undefined);
  }
  const put = async (path, attributes, body) => {
    const form = new FormData(); form.append('attributes', JSON.stringify(attributes)); form.append('file', new Blob([body]), attributes.name); // attributes must come first
    const file = (await call('POST', paths.upload + path, { body: form, timeout: 60_000 }))?.entries?.[0];
    if (!file?.id) throw new BoxTrouble('Box did not say where it put the file', 502);
    if (file.sha1 && file.sha1 !== sha1(body)) throw new BoxTrouble('Box holds a different file from the one we sent', 502);
    return { id: String(file.id), sha1: sha1(body) };
  };
  /** Finds something by name. Box compares names without regard to case, so we do too. */
  async function find(folder, name, type) {
    for (let offset = 0; ; offset += 1000) { const page = await call('GET', `${paths.api}/folders/${folder}/items?fields=id,type,name,sha1&limit=1000&offset=${offset}`), hit = page.entries.find((e) => e.type === type && e.name.toLowerCase() === name.toLowerCase()); if (hit) return hit; if (page.entries.length < 1000) return null; }
  }
  return {
    find,
    async folder(name, parent = '0') {
      const there = await find(parent, name, 'folder'); if (there) return String(there.id);
      try { return String((await call('POST', `${paths.api}/folders`, { headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, parent: { id: parent } }) })).id); }
      catch (e) { const now = e.status === 409 && (await find(parent, name, 'folder')); if (now) return String(now.id); throw e; }
    },
    create: (folder, name, body) => put('/files/content', { name, parent: { id: folder } }, body),
    replace: (id, name, body) => put(`/files/${id}/content`, { name }, body),
  };
}
