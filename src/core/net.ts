// Downloads the page's own files. A request that goes quiet is dropped and tried again, so nothing waits for ever.
import { tr } from './lang';
const QUIET = 20000,
  TRIES = 4,
  WAIT = 700;
/** What the loading screen shows: bytes so far, and which file is being asked for again. */
export const net: { bytes: number; at: number; again: string } = ((window as any).net ??= { bytes: 0, at: 0, again: '' });
const once = async (url: string, fresh: boolean): Promise<ArrayBuffer> => {
  const early = (window as any).early?.[url];
  if (early) {
    delete (window as any).early[url];
    const b = await Promise.race([early, new Promise<null>((r) => setTimeout(r, QUIET, null))]);
    if (b) return b;
  } // index.html asked for it before the program was here
  const stop = new AbortController();
  let t: any;
  const alive = () => {
    clearTimeout(t);
    t = setTimeout(() => stop.abort(), QUIET);
    net.at = performance.now();
  };
  alive();
  try {
    const r = await fetch(url, { signal: stop.signal, cache: fresh ? 'reload' : 'default' });
    if (!r.ok) throw new Error(`${r.status}`);
    alive();
    if (!r.body) {
      const b = await r.arrayBuffer();
      net.bytes += b.byteLength;
      return b;
    }
    const from = r.body.getReader(),
      parts: Uint8Array[] = [];
    let n = 0;
    for (;;) {
      const { done, value } = await from.read();
      if (done) break;
      parts.push(value);
      n += value.length;
      net.bytes += value.length;
      alive();
    }
    const all = new Uint8Array(n);
    let i = 0;
    for (const p of parts) {
      all.set(p, i);
      i += p.length;
    }
    return all.buffer;
  } catch (e) {
    throw stop.signal.aborted ? new Error(tr('沒有回應')) : e;
  } finally {
    clearTimeout(t);
  }
};
/** The file as bytes, turned into what is wanted by read. A damaged file counts as a failed try. */
export const get = async <T = ArrayBuffer>(url: string, read: (b: ArrayBuffer) => T | Promise<T> = (b) => b as T): Promise<T> => {
  for (let n = 1; ; n++)
    try {
      const v = await read(await once(url, n > 1));
      if (net.again === url) net.again = '';
      return v;
    } catch (e) {
      if (n >= TRIES) {
        if (net.again === url) net.again = '';
        const f: Error & { file?: boolean } = new Error(tr`${url.split('/').pop()}：${e.message}`);
        f.file = true;
        throw f;
      }
      net.again = url;
      await new Promise((r) => setTimeout(r, WAIT * 2 ** (n - 1)));
    }
};
export const getJson = (url: string): Promise<any> => get(url, (b) => JSON.parse(new TextDecoder().decode(b)));
