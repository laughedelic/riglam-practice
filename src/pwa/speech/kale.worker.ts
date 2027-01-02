// Runs kale-tts (see kale.ts) with onnxruntime-web.
import * as ort from "onnxruntime-web/wasm";
import { KaleTTS } from "../../vendor/kale-tts/js/kale-tts.mjs";
import { toBritish } from "../../vendor/kale-tts/frontend/words/enGb.js";
import { kept } from "./files";
import { KALE, KALE_CORRECTIONS, KALE_VOICES } from "./kale-files";
import { toWav } from "./wav";
import { kaleWords } from "./words";
import { answerWith } from "./worker-engine";

// Its code fetches its files by address: here each comes from what was downloaded, and its list of corrections comes with our words
self.fetch = async (input) => {
  const url = String(input), res = await kept(url);
  return url.endsWith("/" + KALE_CORRECTIONS) ? new Response((await res.text()).replace(/\n*$/, "\n") + kaleWords(url.includes("/en-gb/") ? toBritish : undefined)) : res;
};

let model: Promise<KaleTTS> | null = null;
answerWith(async (ask) => {
  model ??= (async () => {
    ort.env.wasm.numThreads = 1; // more need a cross-origin isolated page, which this app is not
    ort.env.wasm.wasmBinary = await (await kept(ask.own!.wasm)).arrayBuffer();
    return (await KaleTTS.load(KALE, { ort, frontend: KALE + "frontend/", graph: "int8", executionProviders: ["wasm"] } as Parameters<typeof KaleTTS.load>[1])) as KaleTTS;
  })();
  const tts = await model, voice = KALE_VOICES[ask.voice].file;
  if (ask.text === undefined) { await tts.preload(voice); return; }
  const { audio, sampleRate } = await tts.speak(ask.text, { voice });
  return toWav(audio, sampleRate);
});
