// How a text is cut up for mesm-tts (after its pv.mjs).
import { soundsOf } from "./words";

/** The model says one sentence at a time. */
export const sentencesOf = (text: string): string[] => text.replace(/\s+/g, " ").trim().split(/(?<=[.!?…]["”’')\]]*)\s+(?=[A-Z"“(\d])/).filter(Boolean);

/** A compound with one of our own words ("eliminative-engaging") is said as separate words, since the dictionary is asked for the whole compound. */
export const sayable = (text: string): string => text.normalize("NFC").replace(/[\p{L}\p{M}'’]+(?:-[\p{L}\p{M}'’]+)+/gu, (c) => (c.split("-").some((w) => soundsOf(w)) ? c.replaceAll("-", " ") : c));

/** Sounds longer than the model takes at once are cut at the last pause before the limit, else between words. */
export function pieces(sounds: string, max = 500): string[] {
  const out: string[] = [];
  let s = sounds;
  while (s.length > max) {
    const head = s.slice(0, max), pause = Math.max(...[", ", "; ", ": ", "— "].map((p) => head.lastIndexOf(p)));
    const cut = pause > max / 3 ? pause + 1 : head.lastIndexOf(" ") > 0 ? head.lastIndexOf(" ") : max;
    out.push(s.slice(0, cut).trim());
    s = s.slice(cut).trim();
  }
  return s ? [...out, s] : out;
}
