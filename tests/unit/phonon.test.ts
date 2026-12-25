// The voice on this device (src/pwa/phonon.ts), with a stand-in for the download and for the phonon-tts package.
import { beforeEach, expect, test, vi } from "vitest";

const synthWav = vi.fn(), dispose = vi.fn(), load = vi.fn(async () => ({ synthWav, dispose }));
vi.mock("phonon-tts", () => ({ PhononTTS: { load: () => load() } }));
import { createDeviceSpeaker } from "../../src/pwa/phonon";

let online = true;
let kept: string[] = [];
beforeEach(() => {
  online = true;
  kept = [];
  load.mockClear();
  synthWav.mockReset();
  vi.stubGlobal("caches", { open: async (name: string) => ({ match: async () => undefined, put: async (u: string) => void kept.push(name + " " + u) }) });
  vi.stubGlobal("location", { href: "https://app.test/" });
  vi.stubGlobal("fetch", async () => { if (!online) throw new Error("Failed to fetch"); return new Response("x"); });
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
