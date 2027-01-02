// Phonon 31m by Gradium (English, Apache-2.0): the `phonon-tts` package runs it as WebAssembly in a worker of its own. One model, about 65 MB, for all voices (about 250 KB each).
import type { DeviceModel } from "./model";
import { download, keepOwn, ownFile } from "./files";
import { tutorError } from "../tutor";
import wasmUrl from "phonon-tts/wasm/phonon_tts_bg.wasm?url";
import simdWasmUrl from "phonon-tts/wasm/phonon_tts_simd_bg.wasm?url";

const HUB = "https://huggingface.co/gradium";
// Pinned revisions, so that a change upstream does not change what the app reads with
const MODEL = HUB + "/phonon-31m-en/resolve/92741c5b07d085ff840e26fea8ce43110b87852f/";
const VOICES = HUB + "/phonon-voices/resolve/bedb08b99d9e5470eb17fc0005b0049c7e54f748/voices/";
// The cache that phonon-tts reads before it fetches anything itself (CACHE_NAME in its fetch.js, by the same URLs), so that it finds every file there
const PHONON_CACHE = "phonon-tts-v1";
// The build this browser runs: with Relaxed SIMD where the browser has it, as phonon-tts chooses (its simd.js, which it does not export).
// The builds with threads need a cross-origin isolated page, which this app is not.
const RELAXED_SIMD_PROBE = new Uint8Array([
  0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 61, 1, 59, 0, 253, 12,
  ...Array(16).fill(0), 253, 12, ...Array(16).fill(0), 253, 12, ...Array(16).fill(0), 253, 133, 2, 11,
]);

/** The English voices offered, from Gradium's catalog (voices.jsonl there): id = the catalog's file name. */
const voices = [
  { id: "LMDIYE0Oa377Qh6Z", name: "Easton (American)" },
  { id: "bXwrkHhURL1VFJdG", name: "Hadley (American)" },
  { id: "qIxlZ7Ei8KvWlyQH", name: "Preston (American)" },
  { id: "vjFyp2BcCyTlUmYb", name: "Everly (American)" },
  { id: "zUCxzrOrugTSis03", name: "Edwin (British)" },
  { id: "gfP44RlHwr2kEwk7", name: "Bryony (British)" },
];

export const phonon: DeviceModel = {
  name: "Phonon",
  group: "Phonon · 65 MB",
  voices,
  async open(_voice, progress, signal) {
    const spec = {
      weights: { q8: MODEL + "model.q8.gguf" },
      tokenizer: MODEL + "tokenizer.json",
      config: MODEL + "config.json",
      voices: Object.fromEntries(voices.map((v) => [v.id, VOICES + v.id + ".safetensors"])),
      defaultVoice: voices[0].id,
    };
    await download([spec.weights.q8, spec.tokenizer, spec.config, ...Object.values(spec.voices)], PHONON_CACHE, progress, signal);
    await keepOwn([WebAssembly.validate(RELAXED_SIMD_PROBE) ? wasmUrl : simdWasmUrl], signal);
    const { PhononTTS } = await import("phonon-tts");
    const tts = await PhononTTS.load({ lang: "en", quant: "q8", threads: "auto", model: spec, wasmUrl: ownFile(wasmUrl), simdWasmUrl: ownFile(simdWasmUrl) });
    return {
      async wav(text, voice, stop) {
        const blob = await tts.synthWav(text, { voice, signal: stop });
        // phonon-tts ends a cancelled reading without an error, with the part it had made
        if (stop.aborted) throw tutorError("cancelled", "cancelled");
        return blob;
      },
      dispose: () => tts.dispose(),
    };
  },
};
