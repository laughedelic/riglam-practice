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
    tell("Getting the voice ready… Your device’s own voice reads meanwhile.");
    const got: Record<string, number> = {};
    const sizes: Record<string, number> = {};
    loading = import("phonon-tts").then(({ PhononTTS }) => PhononTTS.load({
      lang: "en",
      quant: "q8",
      threads: "auto",
      model: {
        weights: { q8: MODEL + "model.q8.gguf" },
        tokenizer: MODEL + "tokenizer.json",
        config: MODEL + "config.json",
        voices: Object.fromEntries(DEVICE_VOICES.map((v) => [v.id, VOICES + v.id + ".safetensors"])),
        defaultVoice: DEVICE_VOICES[0].id,
      },
      onProgress(p) {
        got[p.file] = p.loaded;
        if (p.total) sizes[p.file] = p.total;
        if (p.cached) return;
        const total = Object.values(sizes).reduce((a, b) => a + b, 0);
        const loaded = Object.values(got).reduce((a, b) => a + b, 0);
        if (total > 1e6) tell(`Downloading the voice: ${mb(loaded)} of ${mb(total)} MB. Your device’s own voice reads meanwhile.`);
      },
    })).then((t) => {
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
