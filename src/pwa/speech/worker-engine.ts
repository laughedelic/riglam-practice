// A speech model in a worker of this app (mesm.worker.ts, kale.worker.ts), so that the page stays free while a clip is made. Each request gets one answer, in order.
import { tutorError } from "../tutor";
import { ownFile } from "./files";

/** Asked of a worker: get `voice` ready, or make a clip with it. */
export type Ask = { voice: string; text?: string; own?: Record<string, string> };
export type Answer = { id: number; wav?: ArrayBuffer; error?: string; code?: string };

/** The worker's side: answers each request after the one before it. */
export function answerWith(handle: (ask: Ask) => Promise<ArrayBuffer | void>): void {
  const scope = self as unknown as { onmessage: ((e: MessageEvent) => void) | null; postMessage(m: Answer, move?: Transferable[]): void };
  let last: Promise<void> = Promise.resolve();
  scope.onmessage = (e: MessageEvent<Ask & { id: number }>) => {
    const { id, ...ask } = e.data;
    last = last.then(async () => {
      try {
        const wav = await handle(ask);
        scope.postMessage(wav ? { id, wav } : { id }, wav ? [wav] : []);
      } catch (err) { scope.postMessage({ id, error: String((err as Error)?.message || err), code: (err as { code?: string })?.code }); }
    });
  };
}

/** The page's side. `own`: the app's files the worker needs, by name. */
export function startWorker(url: string, own: Record<string, string>) {
  const worker = new Worker(ownFile(url), { type: "module" });
  const waiting = new Map<number, { resolve(a: Answer): void; reject(e: unknown): void }>();
  let n = 0, gone: Error | null = null;
  const end = (why: Error) => { gone = why; worker.terminate(); for (const w of waiting.values()) w.reject(why); waiting.clear(); };
  worker.onmessage = (e: MessageEvent<Answer>) => {
    const w = waiting.get(e.data.id);
    waiting.delete(e.data.id);
    if (e.data.error === undefined) w?.resolve(e.data);
    else w?.reject(e.data.code ? tutorError(e.data.code as Parameters<typeof tutorError>[0], e.data.error) : new Error(e.data.error));
  };
  worker.onerror = (e) => end(new Error(e.message || "the voice's worker failed"));
  const ask = (a: Ask) => new Promise<Answer>((resolve, reject) => {
    if (gone) { reject(gone); return; }
    waiting.set(++n, { resolve, reject });
    worker.postMessage({ id: n, ...a });
  });
  return {
    ready: async (voice: string) => { await ask({ voice, own }); },
    /** A clip cannot be stopped half-way: a cancelled one is given up at once, and what the worker still makes of it is thrown away. */
    wav: (text: string, voice: string, signal: AbortSignal) => new Promise<Blob>((resolve, reject) => {
      const stop = () => reject(tutorError("cancelled", "cancelled"));
      if (signal.aborted) { stop(); return; }
      signal.addEventListener("abort", stop, { once: true });
      ask({ voice, text }).then((a) => resolve(new Blob([a.wav!], { type: "audio/wav" })), reject).finally(() => signal.removeEventListener("abort", stop));
    }),
    dispose: () => end(new Error("the voice was switched")),
  };
}
