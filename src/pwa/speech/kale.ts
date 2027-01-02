// kale-tts-1-tiny (English, Apache-2.0): one model of about 80 MB for all voices, run by onnxruntime-web (WebAssembly, about 15 MB, one of the app's own files);
// with a dictionary for each accent, about 5 MB. Its code is in src/vendor/kale-tts.
import type { DeviceModel } from "./model";
import { MODEL_CACHE, download, keepOwn, ownFile, type Progress } from "./files";
import { startWorker } from "./worker-engine";
import { KALE, KALE_VOICES, kaleFiles } from "./kale-files";
import wasmUrl from "onnxruntime-web/ort-wasm-simd-threaded.wasm?url";
import workerUrl from "./kale.worker.ts?worker&url";

const get = (voice: string, progress: Progress, signal: AbortSignal) => download(kaleFiles(voice).map((f) => KALE + f), MODEL_CACHE, progress, signal);

export const kale: DeviceModel = {
  name: "kale-tts",
  group: "kale-tts · 100 MB",
  voices: Object.entries(KALE_VOICES).map(([id, v]) => ({ id, name: v.name })),
  async open(voice, progress, signal) {
    await Promise.all([get(voice, progress, signal), keepOwn([workerUrl, wasmUrl], signal)]);
    const worker = startWorker(workerUrl, { wasm: ownFile(wasmUrl) });
    signal.addEventListener("abort", worker.dispose, { once: true });   // another model was chosen while this one starts
    try { await worker.ready(voice); } catch (e) { worker.dispose(); throw e; } finally { signal.removeEventListener("abort", worker.dispose); }
    return {
      wav: worker.wav,
      async add(other, more, stop) { await get(other, more, stop); await worker.ready(other); },
      dispose: worker.dispose,
    };
  },
};
