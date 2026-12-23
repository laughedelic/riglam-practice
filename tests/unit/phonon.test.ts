// The voice on this device (src/pwa/phonon.ts), with a stand-in for the download and for the phonon-tts package.
import { beforeEach, expect, test, vi } from "vitest";

const synthWav = vi.fn();
vi.mock("phonon-tts", () => ({ PhononTTS: { load: async () => ({ synthWav }) } }));
import { createDeviceSpeaker } from "../../src/pwa/phonon";

let online = true;
beforeEach(() => {
  online = true;
  synthWav.mockReset();
  vi.stubGlobal("caches", { open: async () => ({ match: async () => undefined, put: async () => {} }) });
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
