// The files of kale-tts on Hugging Face, for the page (which downloads them) and the worker (which reads them). A pinned revision, so that a change upstream does not change what the app reads with.
export const KALE = "https://huggingface.co/KaleComputer/kale-tts-1-tiny/resolve/ceb608294c99428dafb093b4a12613415b215720/";
/** Four of its ten voices, the plain ones (the others are characters). `file`: the voice's id there. */
export const KALE_VOICES: Record<string, { name: string; file: string; british?: boolean }> = {
  "kale-jack": { name: "Jack (British)", file: "d13", british: true },
  "kale-amy": { name: "Amy (British)", file: "d03", british: true },
  "kale-simone": { name: "Simone (American)", file: "f06" },
  "kale-owen": { name: "Owen (American)", file: "m3" },
};
/** The model's own list of corrections, to which the worker adds ours (words.ts). */
export const KALE_CORRECTIONS = "override.public.tsv";
export function kaleFiles(voice: string): string[] {
  const { file, british } = KALE_VOICES[voice], words = "frontend/words/" + (british ? "en-gb/" : "");
  return ["voices.json", "tokenizer.json", "ettin-tokenizer.json", "kale-tts-1-tiny.onnx", `voices/${file}.bin`, `voices/${file}.extra.bin`,
    ...["g2p.bin", "lexicon.tsv", KALE_CORRECTIONS, "terms.tsv"].map((f) => words + f)];
}
