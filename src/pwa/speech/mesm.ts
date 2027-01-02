// mesm-tts (English, Apache-2.0): a model of its own for each voice, about 6 MB, made after voices of Phonon; with a dictionary for all of them, about 4 MB.
// Its code is in src/vendor/mesm-tts.
import type { DeviceModel } from "./model";
import { MODEL_CACHE, download, keepOwn, ownFile, type Progress } from "./files";
import { startWorker } from "./worker-engine";
import { MESM, MESM_SHARED, MESM_VOICES } from "./mesm-files";
import wasmUrl from "../../vendor/mesm-tts/pdn.wasm?url&no-inline";
import relaxedWasmUrl from "../../vendor/mesm-tts/pdn_r.wasm?url&no-inline";
import workerUrl from "./mesm.worker.ts?worker&url";

const get = (voice: string, progress: Progress, signal: AbortSignal) =>
  download([...MESM_SHARED, MESM_VOICES[voice].file].map((f) => MESM + f), MODEL_CACHE, progress, signal);

export const mesm: DeviceModel = {
  name: "mesm-tts",
  group: "mesm-tts · 10 MB, then 6 MB a voice",
  voices: Object.entries(MESM_VOICES).map(([id, v]) => ({ id, name: v.name })),
  async open(voice, progress, signal) {
    await Promise.all([get(voice, progress, signal), keepOwn([workerUrl, wasmUrl, relaxedWasmUrl], signal)]);
    const worker = startWorker(workerUrl, { wasm: ownFile(wasmUrl), relaxed: ownFile(relaxedWasmUrl) });
    signal.addEventListener("abort", worker.dispose, { once: true });   // another model was chosen while this one starts
    try { await worker.ready(voice); } catch (e) { worker.dispose(); throw e; } finally { signal.removeEventListener("abort", worker.dispose); }
    return {
      wav: worker.wav,
      async add(other, more, stop) { await get(other, more, stop); await worker.ready(other); },
      dispose: worker.dispose,
    };
  },
};
