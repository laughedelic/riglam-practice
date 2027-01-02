// The files the speech models on this device are made of: downloaded from Hugging Face once and kept in the browser's cache, where the models read them.

/** The models' code and WebAssembly are the app's own files. The service worker keeps them as they go by (vite.config.js); on the first visit no worker watches the page yet, so they are put in the same cache from here. */
const OWN_CACHE = "phonon-wasm";
/** The downloaded files of the models that read them from here (phonon-tts has a cache of its own). */
export const MODEL_CACHE = "speech-models-v1";

export const ownFile = (u: string): string => new URL(u, location.href).href;

export async function keepOwn(urls: string[], signal?: AbortSignal): Promise<void> {
  const cache = await caches.open(OWN_CACHE);
  await Promise.all(urls.map(async (u) => {
    const url = ownFile(u);
    if (await cache.match(url)) return;
    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error(`the app answered ${res.status}`);
    await cache.put(url, res);
  }));
}

/** Tells how far a download is, in bytes. */
export type Progress = (loaded: number, total: number) => void;

/**
 * Downloads those of `urls` that are not kept yet. Hugging Face refuses a request whose referrer is a page on workers.dev (it answers 404, without the CORS header, so the
 * browser says only "Failed to fetch"), and this app is served from workers.dev: so they are fetched without a referrer.
 */
export async function download(urls: string[], cacheName: string, progress: Progress, signal?: AbortSignal): Promise<void> {
  const cache = await caches.open(cacheName);
  const missing: string[] = [];
  for (const u of urls) if (!(await cache.match(u))) missing.push(u);
  if (!missing.length) return;
  const responses = await Promise.all(missing.map(async (u) => {
    const res = await fetch(u, { referrerPolicy: "no-referrer", mode: "cors", signal });
    if (!res.ok) throw new Error(`the download answered ${res.status}`);
    return [u, res] as const;
  }));
  const sizes = responses.map(([, r]) => Number(r.headers.get("content-length")) || 0);
  const total = sizes.reduce((a, b) => a + b, 0);
  const got = responses.map(() => 0);
  let told = 0;
  await Promise.all(responses.map(async ([u, res], i) => {
    // kept from a clone, streamed beside the read that counts the bytes, as phonon-tts does itself
    const write = cache.put(u, res.clone());
    const reader = res.body!.getReader();
    const count = async () => { for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      got[i] += value.length;
      const loaded = got.reduce((a, b) => a + b, 0);
      if (total > 1e6 && loaded - told > 5e5) { told = loaded; progress(loaded, total); }
    } };
    await Promise.all([write, count()]);
  }));
}

/** A file that was downloaded or kept before, for a worker: the models' workers read nothing from the network. */
export async function kept(url: string): Promise<Response> {
  const res = await caches.match(url);
  if (!res) throw new Error("a file of the voice is missing: " + url.split("/").pop());
  return res;
}
