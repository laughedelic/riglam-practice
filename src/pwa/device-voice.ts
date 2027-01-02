// The PWA's `deviceVoice` capability: sentences read aloud by a small speech model that runs on this device. Three models are on trial, each in a file of ./speech:
// Phonon, mesm-tts and kale-tts (English, Apache-2.0). Only the model of the chosen voice is downloaded from Hugging Face, the first time, and kept in the browser's
// cache, so later readings need no connection and send nothing anywhere; and only one model is in memory at a time. Until the voice is ready a clip is refused with
// `loading` at once, so that the page reads that question with the device's own voice instead of waiting.
import type { Speaker } from "../platform/types";
import { kale } from "./speech/kale";
import { mesm } from "./speech/mesm";
import type { DeviceModel, Engine } from "./speech/model";
import { phonon } from "./speech/phonon";
import { wavSeconds } from "./speech/wav";
import { tutorError } from "./tutor";

/** The first voice of the first model is the default. */
const MODELS: DeviceModel[] = [phonon, mesm, kale];
const DEVICE_VOICES = MODELS.flatMap((m) => m.voices.map((v) => ({ ...v, group: m.group })));
const modelOf = (voice: string) => MODELS.find((m) => m.voices.some((v) => v.id === voice)) as DeviceModel;
const known = (voice?: string) => (DEVICE_VOICES.some((v) => v.id === voice) ? voice as string : DEVICE_VOICES[0].id);

/** Whether this browser can run a model at all: a module worker and WebAssembly. */
export const deviceVoicePossible = (): boolean => typeof Worker === "function" && typeof WebAssembly === "object" && typeof caches === "object";

const mb = (n: number) => Math.round(n / 1e6);
const sec = (n: number) => (n < 10 ? n.toFixed(1) : String(Math.round(n)));

/** A reading asked for. `ahead`: for a question that is not on screen yet, so it gives way to one that is (a model makes one at a time). */
interface Job { text: string; voice: string; ahead: boolean; dropped?: boolean; signal?: AbortSignal; resolve(b: Blob): void; reject(e: unknown): void }

export function createDeviceSpeaker(): Speaker {
  /** the model in memory, with the voices it is ready to read with */
  let current: { model: DeviceModel; engine: Engine; voices: Set<string> } | null = null;
  let loading: { model: DeviceModel; ctl: AbortController } | null = null;
  /** the voice chosen last, and the one that could not be started (it is not tried again with every question) */
  let wanted = "";
  /** the last start of a model, so that the next one begins once it is over and never two are in memory */
  let last: Promise<unknown> = Promise.resolve();
  let failed = "";
  let status = "";
  const listeners = new Set<() => void>();
  const tell = (s: string) => {
    status = s;
    for (const l of listeners) { try { l(); } catch { /* a listener's trouble is its own */ } }
  };
  const jobs: Job[] = [];
  let now: { job: Job; ctl: AbortController } | null = null;
  const has = (voice: string) => !!current?.voices.has(voice);
  const readyNote = (name: string) => `Ready: ${name} reads on this device, also offline.`;
  /** Lets the model in memory go, and with it the readings that wait for it. */
  const close = (why: unknown): void => {
    const gone = current;
    current = null;
    for (const j of jobs.splice(0)) j.reject(why);
    try { gone?.engine.dispose(); } catch { /* gone already */ }
  };
  /** Gets `voice` ready: its model first, when another one (or none) is in memory. */
  const load = (voice: string): void => {
    wanted = voice;
    failed = "";   // a new try: until it fails too, the voice is loading and not unavailable
    const model = modelOf(voice);
    // the same model is on its way: once it is there, it gets the voice that is wanted by then
    if (loading?.model === model) return;
    loading?.ctl.abort();
    loading = null;
    if (has(voice)) { tell(readyNote(model.name)); return; }
    if (current && current.model !== model) { if (now) { now.job.dropped = true; now.ctl.abort(); } close(tutorError("cancelled", "another voice was chosen")); }
    const mine = { model, ctl: new AbortController() }, { signal } = mine.ctl;
    loading = mine;
    tell(`Getting ${model.name} ready… Your device’s own voice reads the questions meanwhile.`);
    const progress = (loaded: number, total: number) => { if (loading === mine) tell(`Downloading ${model.name}: ${mb(loaded)} of ${mb(total)} MB. Your device’s own voice reads the questions meanwhile.`); };
    last = last.then(async () => {
      while (loading === mine && !has(wanted)) {
        const next = wanted;
        try {
          if (current) { await current.engine.add!(next, progress, signal); if (loading === mine) current?.voices.add(next); continue; }
          const engine = await model.open(next, progress, signal);
          if (loading !== mine) { engine.dispose(); return; }
          current = { model, engine, voices: new Set(engine.add ? [next] : model.voices.map((v) => v.id)) };
        } catch (e) { if (loading !== mine || wanted === next) throw e; }   // (another voice of the model was chosen meanwhile: that one is tried)
      }
      if (loading !== mine) return;
      loading = null;
      tell(readyNote(model.name));
    }).catch((e: unknown) => {
      if (loading !== mine) return;   // another voice was chosen meanwhile
      loading = null;
      failed = wanted;
      tell(typeof navigator !== "undefined" && navigator.onLine === false
        ? `Could not download ${model.name}: no connection. It tries again when switched on next time.`
        : `Could not start ${model.name} on this device: ` + String((e as Error)?.message || e).slice(0, 120));
    });
  };
  const drop = (job: Job) => { const i = jobs.indexOf(job); if (i >= 0) { jobs.splice(i, 1); job.reject(tutorError("cancelled", "cancelled")); } };
  /** Makes the next clip, one that is waited for before those made ahead; one made ahead is given up for it and made again after. */
  const pump = (): void => {
    const urgent = jobs.find((j) => !j.ahead);
    if (now) { if (now.job.ahead && urgent) now.ctl.abort(); return; }
    const job = urgent ?? jobs[0];
    if (!job || !current) return;
    jobs.splice(jobs.indexOf(job), 1);
    const mine = { job, ctl: new AbortController() };
    now = mine;
    const stop = () => mine.ctl.abort();
    job.signal?.addEventListener("abort", stop, { once: true });
    const from = performance.now(), { model, engine } = current;
    engine.wav(job.text, job.voice, mine.ctl.signal).then(async (blob) => {
      if (!blob.size) throw tutorError("unavailable", "the clip is empty");
      const took = (performance.now() - from) / 1000;
      if (job.dropped) throw tutorError("cancelled", "cancelled");
      job.resolve(blob);   // (also one that was to give way, when its model could not stop half-way)
      // how fast each model is on this device: what the trial is about
      const length = await wavSeconds(blob);
      if (length && current?.engine === engine && !loading) tell(`${readyNote(model.name)} Its last reading: ${sec(length)} s of speech, made in ${sec(took)} s.`);
    }).catch((e: unknown) => {
      if (job.signal?.aborted || job.dropped) job.reject(tutorError("cancelled", "cancelled"));
      else if (mine.ctl.signal.aborted) jobs.unshift(job);
      else if (typeof (e as { code?: unknown })?.code === "string") job.reject(e);
      else { const why = tutorError("unavailable", String((e as Error)?.message || e)); job.reject(why); broke(why); }
    }).finally(() => { job.signal?.removeEventListener("abort", stop); now = null; pump(); });
  };
  /** The model stopped (its worker does not come back once it failed): it is let go, and the next reading, or the switch, starts it again from what was downloaded. */
  const broke = (why: unknown): void => {
    close(why);
    loading?.ctl.abort();
    loading = null;
    tell("The voice on this device stopped. It starts again with a later question, or when switched off and on.");
  };
  return {
    voices: DEVICE_VOICES,
    local: true,
    prepare(voice) { load(known(voice)); },
    stage(voice) { const id = known(voice); return has(id) ? "ready" : loading && id === wanted ? "loading" : "off"; },
    status: () => status,
    onStatus(l) { listeners.add(l); return () => void listeners.delete(l); },
    async clip(text, voice, options = {}) {
      const id = known(voice);
      // a clip still asked for with the voice used before: it does not bring that one back
      if (wanted && id !== wanted && !has(id)) throw tutorError("cancelled", "another voice was chosen");
      if (!has(id)) {
        // the first reading starts the download; meanwhile the device's own voice reads (a failed start is not retried on every question)
        const given = failed === id;
        if (!given && !loading) load(id);
        throw tutorError(given ? "unavailable" : "loading", "the voice is not ready yet");
      }
      const { signal } = options;
      if (signal?.aborted) throw tutorError("cancelled", "cancelled");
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
      // what is still downloading stops too; the files that are there stay
      loading?.ctl.abort();
      loading = null;
      status = current ? status : "";
    },
  };
}
