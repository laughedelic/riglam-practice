// The shape of the term data (docs/DATA.md) as the tutor code reads it. `terms[].d`, `d_ru` and `note` and the group
// `notes` exist only in the full data (open file merged with the two course files); the open data lacks them.

export interface Term {
  name: string;
  ch: string;
  wylie?: string;
  /** the name in Tibetan script */
  bo?: string;
  /** the Sanskrit name in Devanagari (`skt` is its transliteration) */
  dev?: string;
  skt?: string;
  ru?: string;
  /** the name in Chinese, traditional characters, then simplified and pinyin */
  zh?: string;
  zhs?: string;
  py?: string;
  parent?: string;
  aliases?: string[];
  /** mutually inclusive terms */
  mi?: string[];
  /** contradictory (mutually exclusive) terms */
  contra?: string[];
  /** terms this one is included in (three possibilities) */
  included_in?: string[];
  /** terms it has four possibilities with */
  overlaps?: string[];
  /** definition, English (course data) */
  d?: string;
  /** definition, Russian (course data) */
  d_ru?: string;
  /** commentary quoting sources (course data) */
  note?: string;
  [extra: string]: unknown;
}

/** A practice category: one Dudra term, or an everyday group. `labels[0]` is its main plural label. */
export interface Cat {
  id: string;
  kind: "dudra" | "everyday";
  /** the Dudra term, for kind "dudra" */
  term?: string;
  labels: string[];
  type: string;
  sense?: boolean;
  /** how a thing of this category is said after "it is" (the syllogism drill); the first is the plain one. None: the drill leaves the category out */
  phrases?: string[];
  /** ids of the categories that everything in this one is also in, stated where the term hierarchy cannot show it (everyday categories) */
  within?: string[];
  /**
   * course terms mutually inclusive with the category's own that some of its labels and phrases (`words`) name: "matter" for form. They share the
   * category and its questions, and each is introduced on its own (src/domain/intro.ts), at its category's stage or at its own (`st`, a later one:
   * ultimate truth at 9 on functional thing at 5)
   */
  named?: { term: string; words: string[]; st?: number }[];
  /** the stage of the learning ladder (0 to 15) at which the category opens; none: from the start */
  st?: number;
  /**
   * a set about one thing that the data spells out ("causes of this clay pot"): a thing is in it (`c`), stated to be outside it (the thing's
   * `out`), and otherwise left open, as a name can leave a quality open (`standing`). Never judged by what is missing from it
   */
  listed?: boolean;
  /** ids of the only categories this one is paired with, each a pair whose relation a source states; none: any (src/domain/universe.ts, judgeable) */
  pairs?: string[];
  /**
   * the record key of the term stop that introduces the category and that its answers grade, for a category about one thing: a named term's
   * ("ft:Cause" for "causes of this clay pot") or a term taught only of one thing ("of:Direct cause"; src/domain/intro.ts)
   */
  stop?: string;
}

/** An everyday or Dudra example with the categories it belongs to. */
export interface Item {
  n: string;
  /** Dudra type: the name of a term */
  t: string;
  /** ids of the categories it belongs to */
  c: string[];
  comp?: boolean;
  body?: boolean;
  /** a non-existent (the horn of a rabbit) */
  ne?: boolean;
  /** cannot follow "Take" in the syllogism drill (said in the second person) */
  nosubject?: boolean;
  /** a thing only the course's terms name (uncomposed space): the syllogism drill leaves it out of the everyday level */
  dudraOnly?: boolean;
  /** the stage of the learning ladder (0 to 15) at which a newcomer knows the thing; none: from the start */
  st?: number;
  /** ids of the everyday categories its name leaves open ("a chair" may be wooden or red): it is never used to show or to refuse them */
  may?: string[];
  /** ids of the categories it is stated to be outside of, where not being listed in one says nothing: a `listed` category, and any everyday category for a `role` thing */
  out?: string[];
  /**
   * a thing named by its part in one case of cause and effect ("the clay which is a cause of this clay pot"): its name says nothing of its color
   * or material, so an everyday category holds it or keeps it out only by statement (`c`, `out`), and it is drawn only for pairs with a `listed` category
   */
  role?: boolean;
  /** the grounds in plain words: for these categories, why the thing is in or outside them ("Nothing comes between it and this clay pot: a direct cause.") */
  why?: [cats: string[], sentence: string][];
  /** what a learner writes for a `role` thing inside its own case, without "the" ("clay", "potter", "shards"): taken for it only in a pair with a category of the case that states it (`matchFor`) */
  short?: string[];
}

export interface DrillData {
  built?: string;
  source?: string;
  terms: Record<string, Term>;
  /** term name -> the names from it up to Existent */
  chains: Record<string, string[]>;
  cats: Cat[];
  items: Item[];
  sense?: string[];
  bodySkip: string[];
  nopair?: string[][];
  /**
   * pairs of category ids whose relation the reference does not settle: a cell of the pair is empty and nothing the reference states (the term
   * hierarchy, a pervasion, an exclusion) backs it. The app neither asks nor grades their relation (src/domain/universe.ts, settled)
   */
  open?: string[][];
  /** the exclusions the reference states in words, each with the pairs of category ids it backs: the reason shown where nothing is both */
  apart?: { why: string; pairs: string[][] }[];
  /** groups of category ids whose things are mistaken for one another (the near misses of the syllogism drill) */
  confusable?: string[][];
  /** short name -> the item it means ("key" -> "a metal key") */
  aliases?: Record<string, string>;
  /** pairs of items to show side by side: an object and the mind that knows it ("the bark of a dog", "hearing a dog bark") */
  contrasts?: [string, string][];
  /** category id -> fine points for the tutor (full data only) */
  notes?: Record<string, string[]>;
  [extra: string]: unknown;
}
