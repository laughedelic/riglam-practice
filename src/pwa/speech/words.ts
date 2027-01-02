// Words the small models on this device do not know or say wrong, with their sounds: the terms in Sanskrit and Tibetan, and a few rare English ones from the term names.
// Written without accents. In the International Phonetic Alphabet, American English. A word that no dictionary has and that is not here is read by the device's own voice (mesm-tts) or guessed (kale-tts).
const WORDS: Record<string, string> = {
  cognizer: "kˈɑɡnaɪzəɹ",
  eliminative: "ɪlˈɪmɪnətɪv",
  engager: "ɛnɡˈeɪdʒəɹ",
  fruitional: "fɹuˈɪʃənəl",
  dudra: "dˈudɹə",
  lorig: "lˈoʊɹɪɡ",
  pratyaksa: "pɹətjˈʌkʃə",
  purbuchok: "pˈʊɹbutʃˌoʊk",
  rupa: "ɹˈupə",
  tarig: "tˈɑɹɪɡ",
  zuk: "zˈuk",
};

/** Without its accents, as it may be typed and as kale-tts looks it up. */
const plain = (word: string) => word.normalize("NFD").replace(/\p{M}/gu, "");

/** The sounds of a word in the symbols mesm-tts reads (Kokoro's: one letter for each diphthong), with a plural or a possessive of a word above; null for any other word. */
export function soundsOf(word: string): string | null {
  const w = plain(word.toLowerCase().replace(/’/g, "'"));
  const base = WORDS[w] ? w : w.replace(/'?s$/, "");
  const ipa = WORDS[base];
  if (!ipa) return null;
  const s = ipa.replace(/tʃ/g, "ʧ").replace(/dʒ/g, "ʤ").replace(/oʊ/g, "O").replace(/eɪ/g, "A").replace(/aɪ/g, "I");
  return base === w ? s : s + (/[ptkfθ]$/.test(s) ? "s" : "z");
}

/** The same words as lines of kale-tts's own list of corrections (word, tab, sounds). `accent` turns the sounds into another accent's. */
export function kaleWords(accent = (ipa: string, word: string): string => ipa): string {
  return Object.entries(WORDS).map(([w, ipa]) => [w, accent(ipa, w)].join("\t")).join("\n") + "\n";
}
