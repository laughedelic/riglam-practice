// The voice on this device (src/pwa/device-voice.ts), with stand-ins for the download, the phonon-tts package and the other models' workers.
import { beforeEach, expect, test, vi } from "vitest";

const synthWav = vi.fn(), dispose = vi.fn(), load = vi.fn(async () => ({ synthWav, dispose }));
vi.mock("phonon-tts", () => ({ PhononTTS: { load: () => load() } }));
import { createDeviceSpeaker } from "../../src/pwa/device-voice";
import { pieces, sayable, sentencesOf } from "../../src/pwa/speech/mesm-text";
import { toWav } from "../../src/pwa/speech/wav";
import { toBritish } from "../../src/vendor/kale-tts/frontend/words/enGb.js";
import { kaleWords, soundsOf } from "../../src/pwa/speech/words";

/** The workers of mesm-tts and kale-tts: each answers every request at once, a reading with a WAV file of one second. */
class FakeWorker {
  static made: FakeWorker[] = [];
  static fail = "";
  asked: { id: number; voice: string; text?: string }[] = [];
  gone = false;
  onmessage: ((e: { data: unknown }) => void) | null = null;
  static most = 0;
  /** answers a reading only when the test says so */
  static hold: (() => void)[] | null = null;
  constructor(public url: string) { FakeWorker.made.push(this); FakeWorker.most = Math.max(FakeWorker.most, FakeWorker.made.filter((w) => !w.gone).length); }
  postMessage(m: { id: number; voice: string; text?: string }) {
    this.asked.push(m);
    const answer = () => this.onmessage?.({ data: FakeWorker.fail ? { id: m.id, error: "no", code: FakeWorker.fail } : m.text === undefined ? { id: m.id } : { id: m.id, wav: toWav(new Float32Array(24000), 24000) } });
    if (FakeWorker.hold && m.text !== undefined) FakeWorker.hold.push(answer); else queueMicrotask(answer);
  }
  terminate() { this.gone = true; }
}
let online = true;
let fetched: string[] = [];
let kept: string[] = [];
beforeEach(() => {
  online = true;
  kept = [];
  fetched = [];
  FakeWorker.made = [];
  FakeWorker.fail = "";
  FakeWorker.most = 0;
  FakeWorker.hold = null;
  vi.stubGlobal("Worker", FakeWorker);
  load.mockClear();
  synthWav.mockReset();
  vi.stubGlobal("caches", { open: async (name: string) => ({ match: async () => undefined, put: async (u: string) => void kept.push(name + " " + u) }) });
  vi.stubGlobal("location", { href: "https://app.test/" });
  vi.stubGlobal("fetch", async (u: string) => { fetched.push(u); if (!online) throw new Error("Failed to fetch"); return new Response("x"); });
});
const until = async (ok: () => boolean) => { await vi.waitFor(() => { if (!ok()) throw new Error("not yet"); }); };

test("a reading that was cancelled is not taken for a clip, though the package ends it with the part it had made", async () => {
  const s = createDeviceSpeaker();
  s.prepare!();
  await until(() => s.status!().startsWith("Ready"));
  const ctl = new AbortController();
  synthWav.mockImplementation(async () => { ctl.abort(); return new Blob(["part"]); });
  await expect(s.clip("Hello.", "", { signal: ctl.signal })).rejects.toMatchObject({ code: "cancelled" });
  synthWav.mockImplementation(async () => new Blob(["whole"]));
  expect((await s.clip("Hello.", "", {})).size).toBe(5);
});

test("while a failed download is tried again the voice is loading, not unavailable", async () => {
  const s = createDeviceSpeaker();
  online = false;
  s.prepare!();
  await until(() => s.status!().startsWith("Could not"));
  await expect(s.clip("Hello.", "", {})).rejects.toMatchObject({ code: "unavailable" });
  online = true;
  s.prepare!();
  await expect(s.clip("Hello.", "", {})).rejects.toMatchObject({ code: "loading" });
  await until(() => s.status!().startsWith("Ready"));
});

/** A ready speaker whose readings end when the test says so, or when they are cancelled. */
async function ready() {
  const s = createDeviceSpeaker();
  s.prepare!();
  await until(() => s.status!().startsWith("Ready"));
  const made: string[] = [];
  const ends: (() => void)[] = [];
  synthWav.mockImplementation((text: string, o: { signal: AbortSignal }) => new Promise<Blob>((res) => {
    made.push(text);
    ends.push(() => res(new Blob([text])));
    o.signal.addEventListener("abort", () => res(new Blob(["part"])));
  }));
  return { s, made, end: () => ends[ends.length - 1]() };
}

test("the WebAssembly is kept on this device before the voice says that it reads offline", async () => {
  await ready();
  expect(kept.filter((k) => /^phonon-wasm .*\.wasm/.test(k))).toHaveLength(1);
});

test("a question on screen goes before the clips made ahead, which are made after it", async () => {
  const { s, made, end } = await ready();
  const a = s.clip("a", "", { ahead: true }), b = s.clip("b", "", { ahead: true }), q = s.clip("now", "", {});
  await until(() => made.length === 2);
  expect(made).toEqual(["a", "now"]);
  end(); expect(await (await q).text()).toBe("now");
  await until(() => made.length === 3); end(); expect(await (await a).text()).toBe("a");
  await until(() => made.length === 4); end(); expect(await (await b).text()).toBe("b");
});

test("a clip made ahead that is waited for now is hurried, and one given up on while it waits is not made", async () => {
  const { s, made, end } = await ready();
  const voice = s.voices[0].id, ctl = new AbortController();
  void s.clip("a", voice, { ahead: true });
  const gone = s.clip("gone", voice, { ahead: true, signal: ctl.signal }), c = s.clip("c", voice, { ahead: true });
  ctl.abort();
  await expect(gone).rejects.toMatchObject({ code: "cancelled" });
  s.hurry!("c", voice);
  await until(() => made.length === 2);
  end(); expect(await (await c).text()).toBe("c");
  expect(made).toEqual(["a", "c", "a"]);   // "a" gave way and is made again; "gone" never was
});

test("a model that stopped is let go, and a later reading starts it again", async () => {
  const { s } = await ready();
  synthWav.mockRejectedValue(new Error("phonon-tts worker failed"));
  const one = s.clip("a", "", {}), two = s.clip("b", "", { ahead: true });
  await expect(one).rejects.toMatchObject({ code: "unavailable" });
  await expect(two).rejects.toMatchObject({ code: "unavailable" });
  expect(dispose).toHaveBeenCalled();
  expect(s.status!()).toContain("stopped");
  await expect(s.clip("c", "", {})).rejects.toMatchObject({ code: "loading" });
  await until(() => s.status!().startsWith("Ready"));
  expect(load).toHaveBeenCalledTimes(2);
});

test("a hurried clip whose reading was cut off gives way to the next question", async () => {
  const { s, made, end } = await ready();
  const voice = s.voices[0].id, reading = new AbortController();
  const old = s.clip("old", voice, { ahead: true });
  s.hurry!("old", voice, reading.signal);
  reading.abort();
  const next = s.clip("next", voice, {});
  await until(() => made.length === 2);
  expect(made).toEqual(["old", "next"]);
  end(); expect(await (await next).text()).toBe("next");
  await until(() => made.length === 3); end(); expect(await (await old).text()).toBe("old");
});

test("switched off, nothing more is made, and it reads again when asked", async () => {
  const { s, made, end } = await ready();
  const a = s.clip("a", "", { ahead: true }), b = s.clip("b", "", { ahead: true });
  s.rest!();
  await expect(a).rejects.toMatchObject({ code: "cancelled" });
  await expect(b).rejects.toMatchObject({ code: "cancelled" });
  expect(made).toEqual(["a"]);
  const c = s.clip("c", "", {});
  await until(() => made.length === 2); end(); expect(await (await c).text()).toBe("c");
});

const withStatus = (s: ReturnType<typeof createDeviceSpeaker>, part: string) => until(() => s.status!().includes(part));

test("only the model of the chosen voice is downloaded, and another one takes its place in memory", async () => {
  const s = createDeviceSpeaker();
  expect(s.stage!("mesm-edwin")).toBe("off");
  s.prepare!("mesm-edwin");
  expect(s.stage!("mesm-edwin")).toBe("loading");
  await withStatus(s, "Ready: mesm-tts");
  expect(s.stage!("mesm-edwin")).toBe("ready");
  expect(s.stage!("kale-jack")).toBe("off");
  expect(fetched.filter((u) => u.includes("huggingface")).every((u) => u.includes("/mesm-tts/"))).toBe(true);
  expect(fetched.some((u) => u.endsWith("edwin.pdn"))).toBe(true);
  expect(fetched.some((u) => u.endsWith("hadley.pdn"))).toBe(false);
  expect(load).not.toHaveBeenCalled();
  expect((await s.clip("Hello.", "mesm-edwin", {})).type).toBe("audio/wav");
  await withStatus(s, "1.0 s of speech");
  s.prepare!("kale-jack");
  expect(FakeWorker.made[0].gone).toBe(true);
  await expect(s.clip("Hello.", "kale-jack", {})).rejects.toMatchObject({ code: "loading" });
  await withStatus(s, "Ready: kale-tts");
  expect(FakeWorker.made).toHaveLength(2);
  // a clip asked for late with the voice before does not bring its model back
  await expect(s.clip("Hello.", "mesm-edwin", {})).rejects.toMatchObject({ code: "cancelled" });
  expect(FakeWorker.made).toHaveLength(2);
});

test("another voice of the same model is added to it", async () => {
  const s = createDeviceSpeaker();
  s.prepare!("mesm-edwin");
  await until(() => FakeWorker.made.length === 1);
  s.prepare!("mesm-hadley");   // chosen while the first one starts
  await withStatus(s, "Ready: mesm-tts");
  await s.clip("Hello.", "mesm-hadley", {});
  expect(FakeWorker.made).toHaveLength(1);
  expect(FakeWorker.made[0].asked.map((a) => a.voice)).toEqual(["mesm-edwin", "mesm-hadley", "mesm-hadley"]);
});

test("a model chosen while another is still on its way is the one that reads", async () => {
  const s = createDeviceSpeaker();
  s.prepare!("kale-jack");
  s.prepare!("mesm-edwin");
  await withStatus(s, "Ready: mesm-tts");
  await new Promise((r) => setTimeout(r, 20));
  expect(s.status!()).toContain("Ready: mesm-tts");
  expect(FakeWorker.made.filter((w) => !w.gone)).toHaveLength(1);
  expect(FakeWorker.most).toBe(1);   // never two in memory
});

test("a model that could not start does not stand in the way of another", async () => {
  const s = createDeviceSpeaker();
  online = false;
  s.prepare!("kale-jack");
  await withStatus(s, "Could not");
  expect(s.stage!("kale-jack")).toBe("off");
  online = true;
  s.prepare!("mesm-edwin");
  await withStatus(s, "Ready: mesm-tts");
  await s.clip("Hello.", "mesm-edwin", {});
});

test("a question with a word that the voice cannot say is refused, and the model goes on", async () => {
  const s = createDeviceSpeaker();
  s.prepare!("mesm-edwin");
  await withStatus(s, "Ready: mesm-tts");
  FakeWorker.fail = "unread";
  await expect(s.clip("Xqzt.", "mesm-edwin", {})).rejects.toMatchObject({ code: "unread" });
  FakeWorker.fail = "";
  await s.clip("Hello.", "mesm-edwin", {});
  expect(FakeWorker.made).toHaveLength(1);
});

test("the sounds of our own words, with their plurals and without their accents", () => {
  expect(soundsOf("Lorig")).toBe("lˈOɹɪɡ");
  expect(soundsOf("engagers")).toBe("ɛnɡˈAʤəɹz");
  expect(soundsOf("pratyaks\u0323a")).toBe(soundsOf("pratyakṣa"));
  expect(soundsOf("rupa")).toBe(soundsOf("rūpa"));
  expect(soundsOf("table")).toBeNull();
  expect(kaleWords()).toContain("pratyaksa\t");
  expect(kaleWords(toBritish)).toContain("engager\tɛnɡˈeɪdʒə\n");
  expect(kaleWords(toBritish)).toContain("lorig\tlˈəʊɹɪɡ\n");
});

test("a text is cut into sentences, and a long one at a pause", () => {
  expect(sentencesOf("Sound and product. What is the relation?")).toEqual(["Sound and product.", "What is the relation?"]);
  expect(sayable("An eliminative-engaging mind, a non-existent")).toBe("An eliminative engaging mind, a non-existent");
  const long = Array(30).fill("wˈʌn tˈu θɹˈi fˈɔɹ").join(", ");
  expect(pieces(long).length).toBeGreaterThan(1);
  expect(pieces(long).every((p) => p.length <= 500)).toBe(true);
  expect(pieces(long).join(" ")).toBe(long);
});

test("a worker is asked for one clip at a time, and a clip that was to give way is not made twice", async () => {
  const s = createDeviceSpeaker();
  s.prepare!("mesm-edwin");
  await withStatus(s, "Ready: mesm-tts");
  FakeWorker.hold = [];
  const a = s.clip("a", "mesm-edwin", { ahead: true }), b = s.clip("b", "mesm-edwin", { ahead: true }), q = s.clip("now", "mesm-edwin", {});
  const texts = () => FakeWorker.made[0].asked.filter((m) => m.text !== undefined).map((m) => m.text);
  expect(texts()).toEqual(["a"]);
  FakeWorker.hold[0](); await a;
  await until(() => texts().length === 2); FakeWorker.hold[1](); await q;
  await until(() => texts().length === 3); FakeWorker.hold[2](); await b;
  expect(texts()).toEqual(["a", "now", "b"]);
});

test("switched off while it downloads, the download stops and nothing starts", async () => {
  const s = createDeviceSpeaker();
  s.prepare!("mesm-edwin");
  s.rest!();
  expect(s.stage!("mesm-edwin")).toBe("off");
  await new Promise((r) => setTimeout(r, 20));
  expect(s.stage!("mesm-edwin")).toBe("off");
  expect(FakeWorker.made.filter((w) => !w.gone)).toHaveLength(0);
  s.prepare!("mesm-edwin");
  await withStatus(s, "Ready: mesm-tts");
});

test("the first voice of a model fails while another was chosen: that one is tried", async () => {
  const s = createDeviceSpeaker();
  online = false;
  s.prepare!("mesm-edwin");
  await until(() => fetched.length > 0);
  online = true;
  s.prepare!("mesm-hadley");
  await withStatus(s, "Ready: mesm-tts");
  expect(s.stage!("mesm-hadley")).toBe("ready");
});
