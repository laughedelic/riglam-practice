// The PWA's `deviceVoice` capability: sentences read aloud by a small speech model that runs on this device (Phonon 31m by Gradium, English, Apache-2.0; the
// `phonon-tts` package runs it as WebAssembly in a worker). The model (about 65 MB) and each voice (about 250 KB) are downloaded from Hugging Face the first
// time and kept in the browser's cache, so later readings need no connection and send nothing anywhere. Until the model is ready a clip is refused with
// `loading` at once, so that the page reads that question with the device's own voice instead of waiting.
import type { Speaker } from "../platform/types";
import { tutorError } from "./tutor";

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

const isAbort = (e: unknown) => e instanceof DOMException && e.name === "AbortError" || (e as { name?: string })?.name === "AbortError";
const mb = (n: number) => Math.round(n / 1e6);

// Hugging Face refuses a download whose request names a page on workers.dev as its referrer (it answers 404, without the CORS header, so the
// browser says only "Failed to fetch"), and this app is served from workers.dev. The files are therefore fetched here without a referrer and put
// in the cache that phonon-tts reads before it fetches anything itself (CACHE_NAME in its fetch.js, by the same URLs), so that it finds them all there.
const PHONON_CACHE = "phonon-tts-v1";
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
      .then(() => import("phonon-tts"))
      .then(({ PhononTTS }) => PhononTTS.load({ lang: "en", quant: "q8", threads: "auto", model: spec }))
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
      const id = DEVICE_VOICES.some((v) => v.id === voice) ? voice : DEVICE_VOICES[0].id;
      try {
        const blob = await tts.synthWav(text, { voice: id, signal: options.signal });
        // phonon-tts ends a cancelled reading without an error, with the part it had made
        if (options.signal?.aborted) throw tutorError("cancelled", "cancelled");
        if (!blob.size) throw tutorError("unavailable", "the clip is empty");
        return blob;
      } catch (e) {
        if (typeof (e as { code?: unknown })?.code === "string") throw e;
        if (options.signal?.aborted || isAbort(e)) throw tutorError("cancelled", "cancelled");
        throw tutorError("unavailable", String((e as Error)?.message || e));
      }
    },
  };
}
