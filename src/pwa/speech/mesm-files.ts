// The files of mesm-tts on Hugging Face, for the page (which downloads them) and the worker (which reads them). A pinned revision, so that a change upstream does not change what the app reads with.
export const MESM = "https://huggingface.co/mesmertech/mesm-tts/resolve/ddaed5ab13f595e2913afa1915325c9ee3c14ed0/";
export const MESM_TOKENIZER = "web/v2/frontend/tokenizer.json", MESM_GOLD = "web/v2/frontend/us_gold.fc.txt", MESM_SILVER = "web/v2/frontend/us_silver.fc.txt";
export const MESM_SHARED = [MESM_TOKENIZER, MESM_GOLD, MESM_SILVER];
/** `gain` (dB) evens out the loudness, `join` is how the voice pauses between sentences: both from its voices.json. The voices that Phonon's list here has too. */
export const MESM_VOICES: Record<string, { name: string; file: string; gain: number; join: { gap_scale: number; lead_keep_s: number } }> = {
  "mesm-edwin": { name: "Edwin (British)", file: "web/voices/edwin.pdn", gain: -1.8, join: { gap_scale: 0.92, lead_keep_s: 0.02 } },
  "mesm-hadley": { name: "Hadley (American)", file: "web/voices/hadley.pdn", gain: 2.2, join: { gap_scale: 0.496, lead_keep_s: 0.02 } },
  "mesm-everly": { name: "Everly (American)", file: "web/voices/everly.pdn", gain: 1.7, join: { gap_scale: 0.741, lead_keep_s: 0.02 } },
  "mesm-bryony": { name: "Bryony (British)", file: "web/voices/bryony.pdn", gain: 0.1, join: { gap_scale: 0.75, lead_keep_s: 0.02 } },
};
