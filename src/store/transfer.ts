// Export and import of everything the page keeps: the documents in the `db` capability and the settings in localStorage.
//
// One JSON file holds it all, so a person can back it up, move it to another device, or bring in the history collected
// in another place (the Claude artifact). Documents are copied as they are, keyed by collection and id; no stored shape
// is changed here. The file carries a format version so that a later change of a shape can migrate old files.
//
// Import only adds and updates: it never deletes a document or a setting. A document that is already there is replaced
// only when the file's copy has a later timestamp, so importing the same file twice, or an old file into a device that
// has moved on, changes nothing it should not.

import { SYNC_COLLECTIONS } from "../account/protocol";
import { canon, stampOf } from "../account/sync";
import { fromNineStages } from "../domain/stages";
import type { Db, Doc } from "../platform/types";

export { stampOf };

export const FORMAT = "riglam-practice-data";
/** 2: the stages in `rd-stages` are numbered on the ladder of twelve stages (src/domain/stages.ts, LADDER). A file of version 1 has them on the ladder of nine, and is renumbered as it is read. */
export const VERSION = 2;

/** Device-only keys of What's new (the newest item this device has shown, and whether the next start opens it; src/app/path/news.tsx): not carried by export and import. */
export const NEWS_KEYS = ["rd-news-seen", "rd-news-open"] as const;

/** The collections the page reads and writes. A file may carry others; import skips them. */
export const COLLECTIONS = SYNC_COLLECTIONS;

/** The localStorage keys of the page's settings (notation, wording, timers ...). tests/unit/transfer.test.ts checks this list against app.js. `rd-exlevels` is read once, where `rd-stages` is not yet set (state.js); `rd-terms` (the course terms met) goes with the stages. `rd-daily-mix` and `rd-daily-from` are what a session of daily practice is made of (src/app/practice/daily.ts). */
export const PREFERENCE_KEYS = ["rd-notation", "rd-deflang", "rd-langs", "rd-ab", "rd-wording", "rd-timer", "rd-timer-rel", "rd-timer-syl", "rd-timer-q", "rd-timer-cats", "rd-timer-cat", "rd-blitz", "rd-quorum", "rd-autoexplain", "rd-findrel", "rd-negation", "rd-neg-brackets", "rd-pace", "rd-stages", "rd-stages-kept", "rd-terms", "rd-exlevels", "rd-cats-ask", "rd-share", "rd-syllogism-wording", "rd-syllogism-level", "rd-syllogism-thesis", "rd-syllogism-counter", "rd-voice", "rd-voice-natural", "rd-challenge-on", "rd-voice-read", "rd-voice-answer", "rd-voice-confirm", "rd-voice-result", "rd-voice-name", "rd-voice-rate", "rd-voice-hush", "rd-per-ex", "rd-daily-mix", "rd-daily-from"] as const;
/** Kept on the device only, not carried by export and import: the exercise opened last and the pinned menu, which depend on this device and its screen, whether this device was asked if its examples may be kept (the one-time dialog has to be answered on each device), the runs towards an offer of the stages and each exercise's, and each exercise's picked level of guidance (which the progress document carries), when the offer of a negation step was last answered, how many pairs still lean to three possibilities after a stage was added, that the device has started with the stages, and the design this device shows with the look it was given (both on trial while the Path is built), and where the Path opens at a cold start ("exercise" keeps the exercise it was last in; without it the roadmap, src/app/app.js firstScreen; the browser tests set it), and whether the microphone has been used on this device (`rd-voice-tried`: the hint under the answers goes once it has), and the last session of daily practice done on this device (`rd-daily`: its day, how many that day, and its categories, which the next session passes over; src/app/practice/daily.ts). And how each question of each challenge went on this device (`rd-challenge`, by the challenge's id, src/app/practice/challenge.ts): a challenge is done on each device. */
export const DEVICE_KEYS = ["rd-ex", "rd-share-told", "rd-stage-run", "rd-ex-runs", "rd-guided", "rd-neg-offer", "rd-stage-lean", "rd-ladder", "rd-look", "rd-start", "rd-attempt", "rd-exp", "rd-voice-tried", "rd-daily", "rd-challenge"] as const;

/** What an export carries and an import restores: the settings above, the Sounds switch, and the Voice on this device switch of Experiments (src/pwa/device-voice.ts). */
export const EXPORTED_KEYS = [...PREFERENCE_KEYS, "rd-sounds", "rd-voice-local"] as const;

/** Largest file accepted, in bytes; a person's history is a few hundred kilobytes. */
export const MAX_FILE_BYTES = 40 * 1024 * 1024;
const MAX_DOC_BYTES = 256 * 1024; // the limit of the stores (local-db.ts, the artifact runtime)
const ID = /^[A-Za-z0-9_\-.~:@+]{1,200}$/;
/** `__proto__` passes the pattern, but the page builds objects keyed by document id, and assigning that key changes the object's prototype. */
const validId = (id: string): boolean => ID.test(id) && id !== "." && id !== ".." && id !== "__proto__";

export interface DataFile {
  format: typeof FORMAT;
  version: number;
  exportedAt: string;
  /** collection -> document id -> document */
  collections: Record<string, Record<string, Doc>>;
  /** localStorage key -> value */
  preferences: Record<string, string>;
}

/** A refusal with a message fit for the person to read. */
export class TransferError extends Error {}

const isPlain = (v: unknown): v is Record<string, any> => !!v && typeof v === "object" && !Array.isArray(v);

function storageOf(given?: Storage | null): Storage | null {
  if (given !== undefined) return given;
  try { return globalThis.localStorage ?? null; } catch { return null; }
}

/** Reads every known collection and the settings into a file object. */
export async function exportData(db: Db, opts: { storage?: Storage | null; now?: Date } = {}): Promise<DataFile> {
  const collections: DataFile["collections"] = {};
  for (const name of COLLECTIONS) {
    const docs: Record<string, Doc> = {};
    try {
      const snap = await db.collection(name).get();
      for (const d of snap.docs) if (validId(d.id)) docs[d.id] = d.data() ?? {};
    } catch (e) {
      throw new TransferError(`The ${name} could not be read (${(e as { code?: string })?.code ?? "error"}).`);
    }
    collections[name] = docs;
  }
  const preferences: Record<string, string> = {};
  const storage = storageOf(opts.storage);
  for (const key of EXPORTED_KEYS) {
    try {
      const v = storage?.getItem(key);
      if (typeof v === "string") preferences[key] = v;
    } catch { /* storage blocked: the settings are left out */ }
  }
  return { format: FORMAT, version: VERSION, exportedAt: (opts.now ?? new Date()).toISOString(), collections, preferences };
}

export const serialize = (file: DataFile): string => JSON.stringify(file, null, 1);

/** The name a downloaded file gets: riglam-practice-2026-10-13.json. */
export const fileName = (now: Date = new Date()): string => `riglam-practice-${now.toISOString().slice(0, 10)}.json`;

/** Checks the text of a file and returns its content; throws a TransferError saying what is wrong. */
export function parseDataFile(text: string): DataFile {
  if (text.length > MAX_FILE_BYTES) throw new TransferError("That file is too large to be a data file from this app.");
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { throw new TransferError("That is not a data file from this app: it is not valid JSON."); }
  if (!isPlain(raw) || raw.format !== FORMAT) throw new TransferError("That is not a data file from this app.");
  if (!Number.isInteger(raw.version) || raw.version < 1) throw new TransferError("That data file has no valid version number.");
  if (raw.version > VERSION) throw new TransferError("That file was made by a newer version of the app. Update the app and try again.");
  if (!isPlain(raw.collections)) throw new TransferError("That data file holds no collections.");
  const preferences: Record<string, string> = {};
  if (isPlain(raw.preferences)) for (const [k, v] of Object.entries(raw.preferences)) if (typeof v === "string") preferences[k] = v;
  // Quorum's switch was stored as "rd-lab" while it was a lab of the page: a file from then carries the choice under that name
  if ("rd-lab" in preferences) {
    if (!("rd-quorum" in preferences)) preferences["rd-quorum"] = preferences["rd-lab"];
    delete preferences["rd-lab"];
  }
  // A file of version 1 numbers its stages on the ladder of nine: 7 to 12 are 10 to 15 since causes and effects became stages 7 to 9
  // (src/domain/stages.ts, fromNineStages). Its `progress` document needs nothing here: it says its own numbering, and the page renumbers it when it takes it.
  if (raw.version < 2 && "rd-stages" in preferences) preferences["rd-stages"] = fromNineStages(preferences["rd-stages"]).join(",");
  return {
    format: FORMAT,
    version: raw.version,
    exportedAt: typeof raw.exportedAt === "string" ? raw.exportedAt : "",
    collections: raw.collections as DataFile["collections"],
    preferences,
  };
}

export interface Counts {
  /** not on this device yet */
  add: number;
  /** on this device, older than the file's copy */
  update: number;
  /** identical on this device */
  same: number;
  /** on this device and at least as new (or the file's copy has no timestamp) */
  keep: number;
}
const zero = (): Counts => ({ add: 0, update: 0, same: 0, keep: 0 });

export interface Write { collection: string; id: string; doc: Doc }

/** What import does with the file's copy of a document, given the copy on this device (undefined when there is none). */
function decide(mine: Doc | undefined, theirs: Doc): keyof Counts {
  if (!mine) return "add";
  if (canon(mine) === canon(theirs)) return "same";
  const t = stampOf(theirs), o = stampOf(mine);
  return t !== undefined && (o === undefined || t > o) ? "update" : "keep";
}

export interface ImportPlan {
  /** per known collection, what import would do */
  counts: Record<string, Counts>;
  totals: Counts;
  writes: Write[];
  /** documents in the file that are not valid (bad id, not an object, too large) and are left out */
  invalid: number;
  /** collections in the file that this app does not use, and are left out */
  ignored: string[];
  /** settings from the file that this device has not set yet */
  preferences: Record<string, string>;
  /** the file's export time, for the person to recognise the file */
  exportedAt: string;
}

/** Compares the file with what is on this device and lists what import would write. Writes nothing. */
export async function planImport(db: Db, file: DataFile, opts: { storage?: Storage | null } = {}): Promise<ImportPlan> {
  const counts: Record<string, Counts> = {};
  const totals = zero();
  const writes: Write[] = [];
  let invalid = 0;
  for (const name of COLLECTIONS) {
    const incoming = file.collections[name];
    const c = (counts[name] = zero());
    if (incoming === undefined) continue;
    if (!isPlain(incoming)) { invalid += 1; continue; }
    const have = new Map<string, Doc>();
    try {
      for (const d of (await db.collection(name).get()).docs) have.set(d.id, d.data() ?? {});
    } catch (e) {
      throw new TransferError(`The ${name} on this device could not be read (${(e as { code?: string })?.code ?? "error"}).`);
    }
    for (const [id, doc] of Object.entries(incoming)) {
      if (!validId(id) || !isPlain(doc) || JSON.stringify(doc).length > MAX_DOC_BYTES) { invalid += 1; continue; }
      const verdict = decide(have.get(id), doc);
      c[verdict] += 1;
      if (verdict === "add" || verdict === "update") writes.push({ collection: name, id, doc });
    }
    for (const k of Object.keys(totals) as (keyof Counts)[]) totals[k] += c[k];
  }
  const ignored = Object.keys(file.collections).filter((n) => !(COLLECTIONS as readonly string[]).includes(n));
  const preferences: Record<string, string> = {};
  const storage = storageOf(opts.storage);
  for (const key of EXPORTED_KEYS) {
    const v = file.preferences[key];
    if (typeof v !== "string") continue;
    try { if (storage && storage.getItem(key) === null) preferences[key] = v; } catch { /* blocked */ }
  }
  return { counts, totals, writes, invalid, ignored, preferences, exportedAt: file.exportedAt };
}

export interface ImportReport {
  written: number;
  /** documents that changed on this device after the preview, so that the file's copy was no longer the one to write */
  skipped: number;
  /** documents that could not be written, as "collection/id (code)" */
  failed: string[];
  preferencesRestored: number;
}

/**
 * Writes the planned documents and restores the planned settings. A document that fails is reported and the rest go on.
 * The preview can be minutes old (a flag or another tab may have saved a newer copy since), so each document is
 * compared again just before it is written, with the same rule as the plan.
 */
export async function applyImport(db: Db, plan: ImportPlan, opts: { storage?: Storage | null } = {}): Promise<ImportReport> {
  const failed: string[] = [];
  let written = 0;
  let skipped = 0;
  const CHUNK = 10;
  for (let i = 0; i < plan.writes.length; i += CHUNK) {
    await Promise.all(
      plan.writes.slice(i, i + CHUNK).map(async (w) => {
        try {
          const ref = db.collection(w.collection).doc(w.id);
          const now = await ref.get();
          const verdict = decide(now.exists ? now.data() ?? {} : undefined, w.doc);
          if (verdict !== "add" && verdict !== "update") { skipped += 1; return; }
          await ref.set(w.doc);
          written += 1;
        } catch (e) {
          failed.push(`${w.collection}/${w.id} (${(e as { code?: string })?.code ?? "error"})`);
        }
      }),
    );
  }
  let preferencesRestored = 0;
  const storage = storageOf(opts.storage);
  for (const [key, value] of Object.entries(plan.preferences)) {
    try {
      if (storage && storage.getItem(key) === null) { storage.setItem(key, value); preferencesRestored += 1; }
    } catch { /* blocked */ }
  }
  return { written, skipped, failed, preferencesRestored };
}
