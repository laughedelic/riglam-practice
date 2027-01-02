// In place of mesm-tts's espeak_chain.mjs (eSpeak NG, GPL, 1.3 MB): what the front end does with a word its lexicon does not have is set by the app.
let read = (word) => { throw new Error("unknown word: " + word); };
export function setUnknown(f) { read = f; }   // f: (word) => its sounds in the lexicon's symbols, or throws
export async function textToPhonemes(word) { return read(word); }
