// The Magic Key at the Worker (worker/magic.ts): GET /api/course, and the allowance of wrong guesses per caller and hour.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../../worker/app";
import { GUESSES_PER_HOUR } from "../../worker/magic";
import { HEADER } from "../../src/ai/protocol";
import { makeProof, newDeviceId } from "../../src/ai/proof";
import { testMagicKey } from "../support/magic-key";
import { NOW, ask, json, seedCourse, setup } from "./support";

type Setup = Awaited<ReturnType<typeof setup>>;

const ROWS = { definitions: JSON.stringify({ Form: { d: "a definition" } }), notes: JSON.stringify({ terms: {} }) };
const app = () => createApp({ kit: async () => null, now: () => NOW });
const from = (ip: string) => ({ "cf-connecting-ip": ip });
const right = (s: Setup, ip = "10.0.0.1") => ({ [HEADER.device]: s.device, [HEADER.proof]: s.proof, ...from(ip) });
async function wrong(ip = "10.0.0.1") {
  const device = newDeviceId();
  return { [HEADER.device]: device, [HEADER.proof]: await makeProof(testMagicKey(), device), ...from(ip) };
}
const course = async (s: Setup, headers: Record<string, string>, have?: string) => app().request(have ? `/api/course?have=${have}` : "/api/course", { headers }, s.env);
const used = (s: Setup) => s.db.sql<{ who: string; n: number }>("SELECT who, n FROM guesses").map((r) => r.n);

beforeEach(() => void vi.spyOn(console, "error").mockImplementation(() => {}));
afterEach(() => vi.restoreAllMocks());

describe("a secret that is not words", () => {
  it("is treated as unset: no proof is accepted, not even one made with the same text", async () => {
    const s = await setup();
    await seedCourse(s.env.DB!, ROWS);
    const odd = "Ab3dEfGhIjKlMnOpQrStUvWxYz0123456789_-AbCdE";
    const env = { ...s.env, RIGLAM_DATA_KEY: odd } as typeof s.env;
    const device = newDeviceId();
    const res = await app().request("/api/course", { headers: { [HEADER.device]: device, [HEADER.proof]: await makeProof(odd, device), ...from("10.0.0.1") } }, env);
    expect(res.status).toBe(401);
    expect((await json(res)).error.code).toBe("not_granted");
  });
});

describe("GET /api/course", () => {
  it.each([["text that is not JSON", "{\"Form\": "], ["JSON that is not an object", "[1, 2]"], ["null", "null"]])("answers 503 when the stored definitions are %s, not a broken 200", async (_name, body) => {
    const s = await setup();
    await seedCourse(s.env.DB!, { definitions: body, notes: ROWS.notes });
    const res = await course(s, right(s));
    expect(res.status).toBe(503);
    expect((await json(res)).error.code).toBe("unavailable");
  });

  it("gives the definitions to a proof that fits, and says when the copy a device kept is current", async () => {
    const s = await setup();
    await seedCourse(s.env.DB!, ROWS);
    const res = await course(s, right(s));
    expect(res.status).toBe(200);
    const body = await json(res);
    expect(body).toEqual({ version: "2026-10-13T09:00:00.000Z", definitions: { Form: { d: "a definition" } } });
    expect(JSON.stringify(body)).not.toContain("terms");
    expect(await json(await course(s, right(s), body.version))).toEqual({ version: body.version, unchanged: true });
  });

  it("refuses a proof made with another key, says when the server has no course data, and counts the wrong one", async () => {
    const s = await setup();
    const refused = await course(s, await wrong());
    expect(refused.status).toBe(401);
    expect((await json(refused)).error.code).toBe("not_granted");
    expect(used(s)).toEqual([1]);
    const empty = await course(s, right(s));
    expect(empty.status).toBe(503);
    expect(used(s), "a proof that fits gives its guess back: still the one wrong guess").toEqual([1]);
  });
});

describe("GET /api/course/examples", () => {
  const DEVICE = JSON.stringify({ format: "riglam-examples-device", version: 2, sources: {}, items: [{ n: "a vemo", cls: ["Form"], lv: 1, s: [] }] });
  const put = (s: Setup, kind: string, body: string, at = "2026-10-14T09:00:00.000Z") =>
    s.env.DB!.prepare("INSERT OR REPLACE INTO course_data (kind, body, updated_at) VALUES (?1, ?2, ?3)").bind(kind, body, at).run();
  const examples = async (s: Setup, headers: Record<string, string>, have?: string) => app().request(have ? `/api/course/examples?have=${have}` : "/api/course/examples", { headers }, s.env);

  it("gives the device part to a proof that fits with its own version, says when a kept copy is current, and never sends the server's part", async () => {
    const s = await setup();
    await seedCourse(s.env.DB!, ROWS);
    await put(s, "examples", JSON.stringify({ items: [{ n: "SERVER-ONLY" }] }));
    await put(s, "examples_device", DEVICE);
    const res = await examples(s, right(s));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = await json(res);
    expect(body).toEqual({ version: "2026-10-14T09:00:00.000Z", examples: JSON.parse(DEVICE) });
    expect(await json(await examples(s, right(s), body.version))).toEqual({ version: body.version, unchanged: true });
    expect(await json(await course(s, right(s))), "the definitions keep their own version").toMatchObject({ version: "2026-10-13T09:00:00.000Z" });
  });

  it("answers 503 while the server has no examples, or a row that is not a JSON object, and refuses a proof made with another key", async () => {
    const s = await setup();
    await seedCourse(s.env.DB!, ROWS);
    const none = await examples(s, right(s));
    expect(none.status).toBe(503);
    expect((await json(none)).error.code).toBe("unavailable");
    await put(s, "examples_device", "[1, 2]");
    expect((await examples(s, right(s))).status).toBe(503);
    await put(s, "examples_device", DEVICE, "2026-10-15T09:00:00.000Z");
    const refused = await examples(s, await wrong());
    expect(refused.status).toBe(401);
    expect(JSON.stringify(await json(refused))).not.toContain("vemo");
    expect(used(s)).toEqual([1]);
  });
});

describe("GET /api/course/challenge", () => {
  const WRITTEN = JSON.stringify({ id: "2026-11-07-colors", date: "2026-11-07", title: "Colors and shapes", items: [{ exercise: "practice", a: "col", b: "shape" }] });
  const put = (s: Setup, body: string, at = "2026-11-07T18:00:00.000Z") =>
    s.env.DB!.prepare("INSERT OR REPLACE INTO course_data (kind, body, updated_at) VALUES ('challenge', ?1, ?2)").bind(body, at).run();
  const challenge = async (s: Setup, headers: Record<string, string>, have?: string) => app().request(have ? `/api/course/challenge?have=${have}` : "/api/course/challenge", { headers }, s.env);

  it("gives the challenge to a proof that fits with its version, says when a kept copy is current, and gives the next one in its place", async () => {
    const s = await setup();
    await put(s, WRITTEN);
    const res = await challenge(s, right(s));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = await json(res);
    expect(body).toEqual({ version: "2026-11-07T18:00:00.000Z", challenge: JSON.parse(WRITTEN) });
    expect(await json(await challenge(s, right(s), body.version))).toEqual({ version: body.version, unchanged: true });
    const next = WRITTEN.replace("2026-11-07-colors", "2026-11-14-sounds");
    await put(s, next, "2026-11-14T18:00:00.000Z");
    expect(await json(await challenge(s, right(s), body.version))).toEqual({ version: "2026-11-14T18:00:00.000Z", challenge: JSON.parse(next) });
  });

  it("says that there is none, which is not the same as a database that cannot be read, and refuses a proof made with another key", async () => {
    const s = await setup();
    const none = await challenge(s, right(s));
    expect(none.status).toBe(200);
    expect(await json(none)).toEqual({ version: "none", challenge: null });
    expect(await json(await challenge(s, right(s), "none"))).toEqual({ version: "none", unchanged: true });
    expect(await json(await challenge(s, right(s), "2026-11-07T18:00:00.000Z")), "a device that kept one is told it is gone").toEqual({ version: "none", challenge: null });
    await put(s, "[1, 2]");
    const malformed = await challenge(s, right(s));
    expect(malformed.status, "a row written wrong is not \"none\": the device keeps what it has").toBe(503);
    expect((await json(malformed)).error.code).toBe("unavailable");
    await put(s, WRITTEN);
    const refused = await challenge(s, await wrong());
    expect(refused.status).toBe(401);
    expect(JSON.stringify(await json(refused))).not.toContain("Colors");
    const down = await app().request("/api/course/challenge", { headers: right(s) }, { ...s.env, DB: undefined });
    expect(down.status).toBe(503);
    expect((await json(down)).error.code).toBe("unavailable");
    // a database that lets the key be checked but fails on the row: the route's own answer, not the gate's
    const db = s.env.DB!;
    const failing = new Proxy(db, {
      get(t, k) {
        if (k === "prepare") return (sql: string) => { if (sql.includes("course_data")) throw new Error("D1 is down"); return t.prepare(sql); };
        const v = Reflect.get(t, k); return typeof v === "function" ? v.bind(t) : v;
      },
    });
    const read = await app().request("/api/course/challenge", { headers: right(s) }, { ...s.env, DB: failing });
    expect(read.status, "the proof was checked").toBe(503);
    expect((await json(read)).error).toMatchObject({ code: "unavailable", message: expect.stringMatching(/cannot be read/) });
  });
});

describe("the allowance of wrong guesses", () => {
  const spend = async (s: Setup, ip: string, times: number) => {
    for (let i = 0; i < times; i++) expect((await course(s, await wrong(ip))).status).toBe(401);
  };

  it("lets a caller try 30 times an hour, then answers 429 with the time, even to a proof that fits", async () => {
    const s = await setup();
    await seedCourse(s.env.DB!, ROWS);
    await spend(s, "10.0.0.1", GUESSES_PER_HOUR);
    const blocked = await course(s, right(s, "10.0.0.1"));
    expect(blocked.status).toBe(429);
    expect((await json(blocked)).error).toMatchObject({ code: "rate_limited", scope: "caller", resetsAt: "2026-10-13T11:00:00.000Z" });
    expect(used(s)).toEqual([GUESSES_PER_HOUR]);
    expect((await course(s, right(s, "10.0.0.2"))).status, "another caller is not held by it").toBe(200);
  });

  it("holds requests that arrive together to the same limit", async () => {
    const s = await setup();
    const sent = await Promise.all(Array.from({ length: GUESSES_PER_HOUR + 10 }, async () => (await course(s, await wrong())).status));
    expect(sent.filter((x) => x === 401)).toHaveLength(GUESSES_PER_HOUR);
    expect(sent.filter((x) => x === 429)).toHaveLength(10);
    expect(used(s)).toEqual([GUESSES_PER_HOUR]);
  });

  it("is not used up by proofs that fit", async () => {
    const s = await setup();
    await seedCourse(s.env.DB!, ROWS);
    const sent = await Promise.all(Array.from({ length: 20 }, () => course(s, right(s)).then((r) => r.status)));
    expect(sent.every((x) => x === 200)).toBe(true);
    expect(used(s), "a caller who never guesses wrong leaves no row behind").toEqual([]);
    await spend(s, "10.0.0.1", GUESSES_PER_HOUR);
  });

  it("answers the tutor route the same way: a wait for the caller, not a verdict on the key", async () => {
    const s = await setup();
    await spend(s, "10.0.0.1", GUESSES_PER_HOUR);
    const res = await app().request("/api/tutor", { method: "POST", headers: { "content-type": "application/json", ...right(s, "10.0.0.1") }, body: ask() }, s.env);
    expect(res.status).toBe(429);
    expect((await json(res)).error).toMatchObject({ code: "rate_limited", scope: "caller", resetsAt: "2026-10-13T11:00:00.000Z" });
    expect(Number(res.headers.get("retry-after"))).toBe(3600);
    const other = await app().request("/api/tutor", { method: "POST", headers: { "content-type": "application/json", ...(await wrong("10.0.0.3")) }, body: ask() }, s.env);
    expect(other.status, "a wrong key from a caller with allowance left is still a refusal").toBe(401);
  });
  it("does not look at a proof when its guess cannot be counted, so a failing counter is no way to test keys", async () => {
    const s = await setup();
    await seedCourse(s.env.DB!, ROWS);
    const real = s.env.DB!;
    const failing = (sql: string) => /INSERT INTO guesses/.test(sql);
    const db = new Proxy(real, {
      get: (target, prop) => (prop === "prepare" ? (sql: string) => (failing(sql) ? { bind: () => ({ run: () => Promise.reject(new Error("d1 is down")) }) } : target.prepare(sql)) : Reflect.get(target, prop)),
    });
    const broken = { ...s.env, DB: db } as typeof s.env;
    for (const headers of [right(s), await wrong()]) {
      const res = await app().request("/api/course", { headers }, broken);
      expect(res.status, "the same answer to a proof that fits and one that does not").toBe(503);
      expect((await json(res)).error.code).toBe("unavailable");
      expect(Number(res.headers.get("retry-after"))).toBeGreaterThan(0);
    }
    const tutor = await app().request("/api/tutor", { method: "POST", headers: { "content-type": "application/json", ...right(s) }, body: ask() }, broken);
    expect(tutor.status).toBe(503);
    expect(used(s)).toEqual([]);
  });

  it("does not look at a proof when there is no database to count in either (a missing binding is no way to test keys)", async () => {
    const s = await setup();
    const bare = { ...s.env, DB: undefined } as typeof s.env;
    for (const headers of [right(s), await wrong()]) {
      const res = await app().request("/api/course", { headers }, bare);
      expect(res.status, "the same answer to a proof that fits and one that does not").toBe(503);
      expect((await json(res)).error.code).toBe("unavailable");
    }
    const tutor = await app().request("/api/tutor", { method: "POST", headers: { "content-type": "application/json", ...(await wrong()) }, body: ask() }, bare);
    expect(tutor.status).toBe(503);
  });

  it("gives every guess back when valid proofs arrive together and their statements interleave", async () => {
    const s = await setup();
    await seedCourse(s.env.DB!, ROWS);
    const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
    type Step = { bind: (...v: unknown[]) => Step; run: () => Promise<unknown>; all: () => Promise<unknown>; first: () => Promise<unknown>; runNow: () => unknown };
    const slow = (step: Step): Step => ({
      bind: (...v) => slow(step.bind(...v)),
      run: async () => (await tick(), step.run()),
      all: async () => (await tick(), step.all()),
      first: async () => (await tick(), step.first()),
      runNow: () => step.runNow(),
    });
    const real = s.env.DB!;
    const db = new Proxy(real, {
      get: (target, prop) => {
        if (prop === "prepare") return (sql: string) => slow(target.prepare(sql) as unknown as Step);
        if (prop === "batch") return async (list: unknown[]) => (await tick(), target.batch(list as never));
        return Reflect.get(target, prop);
      },
    });
    const slowEnv = { ...s.env, DB: db } as typeof s.env;
    const sent = await Promise.all([1, 2, 3].map(async () => (await app().request("/api/course", { headers: right(s) }, slowEnv)).status));
    expect(sent).toEqual([200, 200, 200]);
    expect(used(s), "each proof gave its own guess back, none was lost to another's refund").toEqual([]);
  });

  it("also clears the rows of hours that are over when a proof fits, not only when one is wrong", async () => {
    const s = await setup();
    await seedCourse(s.env.DB!, ROWS);
    s.db.sql("INSERT INTO guesses (hour, who, n) VALUES ('2026-10-13T05', 'old-caller', 3), ('2026-10-13T10', 'other-caller', 2)");
    expect((await course(s, right(s))).status).toBe(200);
    expect(s.db.sql<{ hour: string; who: string }>("SELECT hour, who FROM guesses ORDER BY who")).toEqual([{ hour: "2026-10-13T10", who: "other-caller" }]);
  });

  it("removes the row of a caller whose only guess was given back, but keeps the wrong guesses of one who made some", async () => {
    const s = await setup();
    await seedCourse(s.env.DB!, ROWS);
    expect((await course(s, right(s))).status).toBe(200);
    expect(used(s)).toEqual([]);
    expect((await course(s, await wrong())).status).toBe(401);
    expect((await course(s, right(s))).status).toBe(200);
    expect(used(s)).toEqual([1]);
  });
});
