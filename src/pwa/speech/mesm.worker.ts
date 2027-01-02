// Runs mesm-tts (see mesm.ts): words to sounds with its dictionary, sounds to samples with its WebAssembly.
import { createEngine, relaxedSimdSupported } from "../../vendor/mesm-tts/pdn.mjs";
import { joinParts, normJoin } from "../../vendor/mesm-tts/flow.mjs";
import { g2p, parseLexicon, useFullLexicon } from "../../vendor/mesm-tts/misaki_lite.mjs";
import { loadTokenizer, tokenize } from "../../vendor/mesm-tts/tokenizer.mjs";
import { setUnknown } from "../../vendor/mesm-tts/unknown.mjs";
import { kept } from "./files";
import { MESM, MESM_GOLD, MESM_SILVER, MESM_TOKENIZER, MESM_VOICES } from "./mesm-files";
import { pieces, sentencesOf, sayable } from "./mesm-text";
import { soundsOf } from "./words";
import { toWav } from "./wav";
import { answerWith } from "./worker-engine";

const RATE = 24000;
/** The voice in memory. Each is a model of its own, so the one chosen next takes its place (and is back from its kept file in a moment). */
let loaded: { voice: string; engine: { synth(ids: Int32Array): Float32Array } } | null = null;
let shared: Promise<unknown> | null = null;
let own: Record<string, string> = {};

setUnknown((word: string) => {
  const s = soundsOf(word);
  if (!s) throw Object.assign(new Error("a word it does not know: " + word), { code: "unread" });
  return s;
});
const text = async (f: string) => (await kept(MESM + f)).text();
const bytes = async (url: string) => new Uint8Array(await (await kept(url)).arrayBuffer());
const dictionary = () => (shared ??= Promise.all([text(MESM_TOKENIZER), text(MESM_GOLD), text(MESM_SILVER)]).then(([t, gold, silver]) => {
  loadTokenizer(JSON.parse(t));
  useFullLexicon(parseLexicon(gold), parseLexicon(silver));
}));
async function start(voice: string) {
  const relaxed = relaxedSimdSupported();
  const [model, wasm] = await Promise.all([bytes(MESM + MESM_VOICES[voice].file), bytes(relaxed ? own.relaxed : own.wasm), dictionary()]);
  return createEngine(model, { wasm, relaxed, warmup: true });
}

answerWith(async (ask) => {
  if (ask.own) own = ask.own;
  if (loaded?.voice !== ask.voice) { loaded = null; loaded = { voice: ask.voice, engine: await start(ask.voice) }; }
  const { engine } = loaded;
  if (ask.text === undefined) return;
  const { gain, join } = MESM_VOICES[ask.voice];
  const parts: Float32Array[] = [];
  for (const s of sentencesOf(sayable(ask.text))) for (const p of pieces(await g2p(s))) parts.push(engine.synth(tokenize(p)));
  const samples = joinParts(parts, normJoin(join)) as Float32Array, g = 10 ** (gain / 20);
  // louder or softer, with the peaks rounded off rather than cut
  for (let i = 0; i < samples.length; i++) { const x = samples[i] * g, a = Math.abs(x); samples[i] = a > 0.9 ? Math.sign(x) * (0.9 + 0.1 * Math.tanh((a - 0.9) / 0.1)) : x; }
  return toWav(samples, RATE);
});
