// The PWA's `deviceVoice` capability: sentences read aloud by a small speech model that runs on this device (Phonon 31m by Gradium, English, Apache-2.0; the
// `phonon-tts` package runs it as WebAssembly in a worker). The model (about 65 MB) and each voice (about 250 KB) are downloaded from Hugging Face the first
// time and kept in the browser's cache, so later readings need no connection and send nothing anywhere. Until the model is ready a clip is refused with
// `loading` at once, so that the page reads that question with the device's own voice instead of waiting.
import type { Speaker } from "../platform/types";
import { tutorError } from "./tutor";
import wasmUrl from "phonon-tts/wasm/phonon_tts_bg.wasm?url";
import simdWasmUrl from "phonon-tts/wasm/phonon_tts_simd_bg.wasm?url";

type Phonon = import("phonon-tts").PhononTTS;

const HUB = "https://huggingface.co/gradium";
// Pinned revisions, so that a change upstream does not change what the app reads with
const MODEL = HUB + "/phonon-31m-en/resolve/92741c5b07d085ff840e26fea8ce43110b87852f/";
const VOICES = HUB + "/phonon-voices/resolve/bedb08b99d9e5470eb17fc0005b0049c7e54f748/voices/";

/** The English voices offered, from Gradium's catalog (voices.jsonl there): id = the catalog's file name. The first is the default. */
export const DEVICE_VOICES: { id: string; name: string }[] = [
  { id: "LMDIYE0Oa377Qh6Z", name: "Easton (American)" },
  { id: "bXwrkHhURL1VFJdG", name: "Hadley (American)" },
  { id: "qIxlZ7Ei8KvWlyQH", name: "Preston (American)" },
  { id: "vjFyp2BcCyTlUmYb", name: "Everly (American)" },
  { id: "zUCxzrOrugTSis03", name: "Edwin (British)" },
  { id: "gfP44RlHwr2kEwk7", name: "Bryony (British)" },
];

/** Whether this browser can run the model at all: a module worker and WebAssembly. */
export const deviceVoicePossible = (): boolean => typeof Worker === "function" && typeof WebAssembly === "object" && typeof caches === "object";

const mb = (n: number) => Math.round(n / 1e6);

// Hugging Face refuses a download whose request names a page on workers.dev as its referrer (it answers 404, without the CORS header, so the
// browser says only "Failed to fetch"), and this app is served from workers.dev. The files are therefore fetched here without a referrer and put
// in the cache that phonon-tts reads before it fetches anything itself (CACHE_NAME in its fetch.js, by the same URLs), so that it finds them all there.
const PHONON_CACHE = "phonon-tts-v1";
// The model's WebAssembly is one of the app's own files, kept by the service worker as it goes by (vite.config.js). On the first visit no worker watches the
// page yet, so the build this browser runs is put in the same cache from here: with Relaxed SIMD where the browser has it, as phonon-tts chooses (its simd.js,
// which it does not export). The builds with threads need a cross-origin isolated page, which this app is not.
const WASM_CACHE = "phonon-wasm";
const RELAXED_SIMD_PROBE = new Uint8Array([
  0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 61, 1, 59, 0, 253, 12,
  ...Array(16).fill(0), 253, 12, ...Array(16).fill(0), 253, 12, ...Array(16).fill(0), 253, 133, 2, 11,
]);
const ownFile = (u: string) => new URL(u, location.href).href;
async function keepWasm(): Promise<void> {
  const url = ownFile(WebAssembly.validate(RELAXED_SIMD_PROBE) ? wasmUrl : simdWasmUrl);
  const cache = await caches.open(WASM_CACHE);
  if (await cache.match(url)) return;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`the app answered ${res.status}`);
  await cache.put(url, res);
}
async function download(urls: string[], progress: (loaded: number, total: number) => void): Promise<void> {
  const cache = await caches.open(PHONON_CACHE);
  const missing: string[] = [];
  for (const u of urls) if (!(await cache.match(u))) missing.push(u);
  if (!missing.length) return;
  const responses = await Promise.all(missing.map(async (u) => {
    const res = await fetch(u, { referrerPolicy: "no-referrer", mode: "cors" });
    if (!res.ok) throw new Error(`the download answered ${res.status}`);
    return [u, res] as const;
  }));
  const sizes = responses.map(([, r]) => Number(r.headers.get("content-length")) || 0);
  const total = sizes.reduce((a, b) => a + b, 0);
  const got = responses.map(() => 0);
  let told = 0;
  await Promise.all(responses.map(async ([u, res], i) => {
    // kept from a clone, streamed beside the read that counts the bytes, as phonon-tts does itself
    const kept = cache.put(u, res.clone());
    const reader = res.body!.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      got[i] += value.length;
      const loaded = got.reduce((a, b) => a + b, 0);
      if (total > 1e6 && loaded - told > 5e5) { told = loaded; progress(loaded, total); }
    }
    await kept;
  }));
}

/** A reading asked for. `ahead`: for a question that is not on screen yet, so it gives way to one that is (phonon-tts makes one at a time, in the order asked). */
interface Job { text: string; voice: string; ahead: boolean; dropped?: boolean; signal?: AbortSignal; resolve(b: Blob): void; reject(e: unknown): void }

export function createDeviceSpeaker(): Speaker {
  let tts: Phonon | null = null;
  let loading: Promise<Phonon> | null = null;
  let status = "";
  let failedOnce = false;
  const listeners = new Set<() => void>();
  const tell = (s: string) => {
    status = s;
    for (const l of listeners) { try { l(); } catch { /* a listener's trouble is its own */ } }
  };
  const load = (): Promise<Phonon> => {
    if (tts) return Promise.resolve(tts);
    if (loading) return loading;
    failedOnce = false; // a new try: until it fails too, the voice is loading and not unavailable
    tell("Getting the voice ready… Your device’s own voice reads meanwhile.");
    const spec = {
      weights: { q8: MODEL + "model.q8.gguf" },
      tokenizer: MODEL + "tokenizer.json",
      config: MODEL + "config.json",
      voices: Object.fromEntries(DEVICE_VOICES.map((v) => [v.id, VOICES + v.id + ".safetensors"])),
      defaultVoice: DEVICE_VOICES[0].id,
    };
    const files = [spec.weights.q8, spec.tokenizer, spec.config, ...Object.values(spec.voices)];
    loading = download(files, (loaded, total) => tell(`Downloading the voice: ${mb(loaded)} of ${mb(total)} MB. Your device’s own voice reads meanwhile.`))
      .then(keepWasm)
      .then(() => import("phonon-tts"))
      .then(({ PhononTTS }) => PhononTTS.load({ lang: "en", quant: "q8", threads: "auto", model: spec, wasmUrl: ownFile(wasmUrl), simdWasmUrl: ownFile(simdWasmUrl) }))
      .then((t) => {
        tts = t;
        tell("Ready: Phonon reads on this device, also offline.");
        return t;
      }, (e: unknown) => {
        loading = null;
        failedOnce = true;
        tell(typeof navigator !== "undefined" && navigator.onLine === false
          ? "Could not download the voice: no connection. It tries again when switched on next time."
          : "Could not start the voice on this device: " + String((e as Error)?.message || e).slice(0, 120));
        throw e;
      });
    return loading;
  };
  const jobs: Job[] = [];
  let now: { job: Job; ctl: AbortController } | null = null;
  const drop = (job: Job) => { const i = jobs.indexOf(job); if (i >= 0) { jobs.splice(i, 1); job.reject(tutorError("cancelled", "cancelled")); } };
  /** Makes the next clip, one that is waited for before those made ahead; one made ahead is given up for it and made again after. */
  const pump = (): void => {
    const urgent = jobs.find((j) => !j.ahead);
    if (now) { if (now.job.ahead && urgent) now.ctl.abort(); return; }
    const job = urgent ?? jobs[0];
    if (!job || !tts) return;
    jobs.splice(jobs.indexOf(job), 1);
    const mine = { job, ctl: new AbortController() };
    now = mine;
    const stop = () => mine.ctl.abort();
    job.signal?.addEventListener("abort", stop, { once: true });
    tts.synthWav(job.text, { voice: job.voice, signal: mine.ctl.signal }).then((blob) => {
      // phonon-tts ends a cancelled reading without an error, with the part it had made
      if (mine.ctl.signal.aborted) throw tutorError("cancelled", "cancelled");
      if (!blob.size) throw tutorError("unavailable", "the clip is empty");
      job.resolve(blob);
    }).catch((e: unknown) => {
      if (job.signal?.aborted || job.dropped) job.reject(tutorError("cancelled", "cancelled"));
      else if (mine.ctl.signal.aborted) jobs.unshift(job);
      else if (typeof (e as { code?: unknown })?.code === "string") job.reject(e);
      else { const why = tutorError("unavailable", String((e as Error)?.message || e)); job.reject(why); broke(why); }
    }).finally(() => { job.signal?.removeEventListener("abort", stop); now = null; pump(); });
  };
  /** The model stopped (its worker does not come back once it failed): it is let go, and the next reading, or the switch, starts it again from what was downloaded. */
  const broke = (why: unknown): void => {
    try { tts?.dispose(); } catch { /* gone already */ }
    tts = null; loading = null;
    for (const j of jobs.splice(0)) j.reject(why);
    tell("The voice on this device stopped. It starts again with a later question, or when switched off and on.");
  };
  return {
    voices: DEVICE_VOICES,
    local: true,
    prepare() { void load().catch(() => {}); },
    status: () => status,
    onStatus(l) { listeners.add(l); return () => void listeners.delete(l); },
    async clip(text, voice, options = {}) {
      if (!tts) {
        // the first reading starts the download; meanwhile the device's own voice reads (a failed start is not retried on every question)
        if (!failedOnce) void load().catch(() => {});
        throw tutorError(failedOnce ? "unavailable" : "loading", "the voice is not ready yet");
      }
      const { signal } = options;
      if (signal?.aborted) throw tutorError("cancelled", "cancelled");
      const id = DEVICE_VOICES.some((v) => v.id === voice) ? voice : DEVICE_VOICES[0].id;
      return new Promise<Blob>((resolve, reject) => {
        const job: Job = { text, voice: id, ahead: !!options.ahead, signal, resolve, reject };
        signal?.addEventListener("abort", () => drop(job), { once: true });
        jobs.push(job);
        pump();
      });
    },
    hurry(text, voice, signal) {
      const job = [...(now ? [now.job] : []), ...jobs].find((j) => j.text === text && j.voice === voice);
      if (!job || signal?.aborted) return;
      job.ahead = false;
      // the reading that waited for it was cut off: it gives way again to the next one
      signal?.addEventListener("abort", () => { job.ahead = true; pump(); }, { once: true });
      pump();
    },
    rest() {
      for (const j of [...jobs]) drop(j);
      if (now) { now.job.dropped = true; now.ctl.abort(); }
    },
  };
}
