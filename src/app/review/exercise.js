import { state } from "../state.js";
import { REL, lcRel, refOf } from "../core/rel.js";
import { QCELL } from "../debate/text.js";
import { advance } from "../practice/queue.js";
import { goneWhy, stillAsked } from "../practice/universe.js";
import { render, top0 } from "../shell/render.js";
import { switchTo } from "../shell/tabs.js";

/* ---------- a stored answer as it was checked: the relation, the four cells and Claude's explanation ---------- */
// Shown under a mistake and under a flag in Review (path/stored.tsx), so the exercise can be read again without practicing it.
const VERDICT={ok:"Right.",bad:"Wrong.",cmp:"Not checked.",open:"Not checked.",part:"Partly right."};
// a cell the relation leaves empty has no reference; any other cell without one is an older pair that did not keep it
const emptyBy=(p,c)=>!!REL[p.relation]&&REL[p.relation].empty.includes(c);
// what a stored answer says of one case: the example (or that it was left unanswered, or that nothing goes there), the verdict, the reference or
// why there is none, and who checked it
export function storedCase(doc,p,c){
  const x=(doc.cells&&doc.cells[c])||{text:""}, debate=doc.mode==="debate", i=QCELL.indexOf(c);
  const q=debate&&doc.qs?doc.qs.find(y=>y.c===c):null;
  const text=String(x.text||"").trim(), ref=refOf(p,c), why=p.why&&p.why[c], v=(q&&q.verdict)||x.verdict||"";
  // a blank cell that the learner did not mark empty, in a relation that does not leave it empty, and that has an example to give, was left unanswered (time ran out):
  // the grader calls that Missing, and it is not the claim that nothing goes there
  // (a pair of the learner's own has no reference, so a cell left blank that the relation asked for leaves possible is "wrong" in the stored verdict)
  const mine=doc.chosen&&REL[doc.chosen], left=!debate&&!text&&!x.none&&!(mine&&mine.empty.includes(c))&&(!!ref||(!!p.own&&v==="bad"));
  const none=x.none||(q&&q.say==="accept")||(!text&&!left);
  const note=ref?"Reference: "+ref+".":why||(v==="open"?"Empty by the relation asked for.":doc.relOpen?"":emptyBy(p,c)?"Nothing goes here.":"No reference was kept.");
  return {text,none:!!none,marked:!!x.none,left,accepted:!!(debate&&q&&q.say==="accept"),q:debate?i+1:0,v,verdict:VERDICT[v]||"",ref,note,by:(q&&q.by)||x.by};
}
export const storedPair=doc=>doc.pair||/** @type {import("../types.ts").Pair} */({a:doc.a,b:doc.b,relation:doc.key,ex:{},why:{}});
// what a note of Claude's is read against in Review: the stored pair and the questions the learner accepted, not the exercise on screen
export const noteContext=(doc,p=storedPair(doc))=>({p,accepted:f=>{ const q=doc.mode==="debate"&&doc.qs?doc.qs.find(y=>y.c===f.cell):null; return !!q&&q.say!=="why"; }});
// what a stored answer says after its relation when the pair is no longer asked as it was (practice/universe.js, goneWhy)
const GONE_THEN={open:" That was the answer then: the reference no longer settles this pair.", renamed:" That was the answer then: the app no longer uses one of these names."};
// what a stored answer says of the relation: its lead ("Relation right: ") and the rest
export function storedRel(doc){
  const key=REL[doc.key], mine=doc.chosen&&REL[doc.chosen];
  // Find a pair: the relation was given, and the question is whether the named pair has it
  const asked=doc.mode==="find"?mine||REL[doc.key]:null;
  // the relation of the pair has since been left open, or a category has lost the name the pair says; in Find a pair that is read off the stored pair, which says whether it
  // was the learner's own (never judged by the reference)
  const gone=GONE_THEN[goneWhy(doc.mode==="find"?storedPair(doc):doc)]||"";
  return doc.mode==="find"?["Asked for: ",lcRel(asked?asked.name:doc.chosen)+". "+(doc.correct?"The pair has it.":doc.relOpen?"Claude had not judged the pair.":key&&doc.key!==doc.chosen?"The pair is "+lcRel(key.name)+".":"The pair does not have it.")+(doc.relOpen?"":gone)]
    :doc.correct?["Relation right: ",lcRel(key?key.name:doc.key)+"."+gone]
    :["Relation: ",(key?key.name:doc.key)+". "+(mine?"You chose "+lcRel(mine.name)+".":"Time ran out before you chose.")+gone];
}
// Practice a stored pair again, as Retry does for mistakes. The tab is switched first: coming from the Debate tab that may draw a pair itself, which would use up the queue.
export function practiceAgain(p,tag){ if(!stillAsked(p)) return; switchTo("practice",true); state.retryQ=[p]; state.retryTag=tag; advance(); render(); top0(); }
