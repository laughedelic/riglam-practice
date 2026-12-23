// What the term data says about a term or a category, as the small objects the tutor card and the lookup tool return.
import { aboutOneThing } from "./lookup";
import type { DataIndex } from "./lookup";

export type Facts = Record<string, unknown>;

export function termFacts(ix: DataIndex, name: string): Facts | null {
  const t = ix.DATA.terms[name];
  if (!t) return null;
  const f: Facts = { term: t.name, definition: t.d, chapter: t.ch, chain: (ix.DATA.chains[name] || []).join(" > ") };
  if (t.d_ru) f.definition_ru = t.d_ru;
  if (t.mi && t.mi.length) f.mutually_inclusive = t.mi;
  if (t.contra && t.contra.length) f.contradictory = t.contra;
  // three and four possibilities the knowledge base states for this term
  if (t.included_in && t.included_in.length) f.three_possibilities_included_in = t.included_in;
  if (t.overlaps && t.overlaps.length) f.four_possibilities_with = t.overlaps;
  if (t.note) f.kb_note = t.note.replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1");
  if (t.wylie) f.wylie = t.wylie;
  return f;
}

export function catFacts(ix: DataIndex, cid: string, label: string): Facts | null {
  const c = ix.CAT[cid];
  if (!c) return null;
  if (c.kind === "dudra") return Object.assign({ label, type: c.type }, termFacts(ix, c.term ?? ""));
  if (!aboutOneThing(c)) return { label, everyday_category: true, maps_to: c.type };
  // A category about one thing ("causes of this clay pot"): it applies a term to that thing, and holds only what the sources state.
  // Of the term only the definition goes with it: what the term is mutually inclusive with is said of the term with no "of".
  const t = c.stop ? ix.DATA.terms[c.stop.slice(c.stop.indexOf(":") + 1)] : null;
  return {
    label, everyday_category: true, maps_to: c.type,
    about_one_thing: "It holds only the things the sources state of this one thing. Of anything else the question is open: the app does not grade it, and you do not settle it.",
    ...(t ? { applies_the_term: { term: t.name, definition: t.d, ...(t.d_ru ? { definition_ru: t.d_ru } : {}) } } : {}),
  };
}
