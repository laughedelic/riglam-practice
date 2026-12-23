// Find an instance: Claude's check and explanation. The same flow as ai/tutor.js `ask` and syllogism/tutor.js: the card (src/ai-shared/instance.ts) and the request are
// built from the term data, the standing instructions are the server's (or, in the artifact, put first by the page), and the answer streams into the turn. A thing the data
// could not place in every category (the result is open, "Not checked") is judged: Claude's lines end in a verdict for each category, which settles the rows the data left
// open and the answer's grade (src/domain/instance.ts, applyInstanceVerdict), and the kept answer says so (`by: "claude"`). An answer the data settled is only explained.
// There is no pair, no Quorum and no examples for the server to keep.
import { state } from "../state.js";
import { $ } from "../core/dom.js";
import { ERR_OFF, canAsk } from "../core/ask.js";
import { errCopy } from "../ai/tutor.js";
import { persist } from "../practice/answers.js";
import { refreshPath } from "../path/index.tsx";
import { render } from "../shell/render.js";
import { instanceAsk, instanceBody, instanceCard, instanceCats } from "../../ai-shared/instance.ts";
import type { InstanceAnswerView } from "../../ai-shared/instance.ts";
import type { DataIndex } from "../../ai-shared/lookup.ts";
import { tutorTools } from "../../ai-shared/tools.ts";
import { applyInstanceVerdict } from "../../domain/instance.ts";
import type { InstanceQuestion, InstanceResult } from "../../domain/instance.ts";
import { topStage } from "../../domain/stages.ts";
import { answered } from "../sound/play.ts";

const TIER = "default";
const ix = () => state as unknown as DataIndex;

/** What the card reads of the answer on screen. */
export function instanceView(u: any): InstanceAnswerView {
  const ir = u.ir as InstanceResult;
  return {
    said: u.none ? null : String(u.said || "").trim(), v: ir.v, thing: ir.thing, from: ir.from,
    rows: ir.rows.map((r) => ({ label: r.label, answer: r.answer, reason: r.reason, why: r.why })), ...(u.ranOut ? { timeout: true } : {}), stage: topStage(state.stages),
  };
}

/** Claude's verdict on an open answer, read from its lines: the result, the screen and the kept answer take it. Whether anything changed. */
function applyCheck(u: any, q: InstanceQuestion, text: string): boolean {
  const next = applyInstanceVerdict(q, u.ir as InstanceResult, text, ix());
  if (!next) return false;
  u.ir = next;
  const doc = u.doc;
  if (doc) {
    doc.grade = next.v === "open" ? "pend" : next.v; doc.by = "claude"; doc.verifiedAt = new Date().toISOString();
    doc.rows = next.rows.map((r) => ({ cat: r.cat, answer: r.answer, ...(r.by ? { by: r.by } : {}) }));
  }
  return true;
}

/** Claude's turn for the checked set on screen: `kind` "explain" asks for the check or the explanation, anything else is the learner's own question `text`. */
export async function askInstance(text: string | null, kind?: string, byItself?: boolean): Promise<void> {
  const U = state.ui as any, q = state.cur && (state.cur as any).iq as InstanceQuestion | undefined;     // the set this question belongs to, even if you switch tabs meanwhile
  if (!canAsk() || !U || !U.inst || !U.checked || U.gave || !U.ir || !q || U.ctl) return;
  const direct = !!state.sample;                         // the host's own model call, or else the app's server
  const view = instanceView(U);
  const body = kind === "explain" ? instanceAsk(view) : String(text || "");
  if (!U.chat) U.chat = [{ role: "user", content: (direct ? instanceCard(ix(), q, view) : instanceBody(ix(), q, view)) + "\n\n" + body, hidden: true, asked: kind ? undefined : text }];
  else U.chat.push({ role: "user", content: body, hidden: !!kind });
  if (kind === "explain") U.explained = true;
  U.chat.push({ role: "assistant", content: "", pending: true, kind });
  U.chatErr = ""; const ctl = U.ctl = new AbortController(); render();
  const turns = U.chat.filter((t: any) => !t.pending).map((t: any) => ({ role: t.role, content: t.content }));
  const slot = U.chat[U.chat.length - 1];
  const onText = ({ text: t }: { text: string }) => { slot.content = t; if (U === state.ui) refreshPath(); };
  const opts: any = { signal: ctl.signal, modelTier: TIER, cache: false, onText };
  if (state.DATA) opts.tools = tutorTools(ix(), state.EX);
  try {
    let r: { text: string; truncated?: boolean };
    if (direct) {
      try { r = await state.sample!(turns, opts); }
      catch (e: any) { if (e && e.code === "tools_unavailable") { delete opts.tools; r = await state.sample!(turns, opts); } else throw e; }
    } else r = await state.tutor!({ kind: kind === "explain" ? "explain" : "chat", cats: instanceCats(q), turns }, { signal: ctl.signal, onText });
    slot.content = r.text + (r.truncated ? "\n(Cut short.)" : ""); delete slot.pending;
    if (kind === "explain") {
      if (U.doc) { U.doc.explain = String(r.text || "").slice(0, 3000); U.doc.updatedAt = new Date().toISOString(); }
      applyCheck(U, q, r.text);
      persist(U, U.doc && U.doc.by ? "The verification" : "Your answer");
    }
    if (U === state.ui) answered();                      // its sound (src/app/sound)
  } catch (e: any) {
    if (e && e.text) { slot.content = e.text; delete slot.pending; } else U.chat.pop();
    if (kind === "explain") U.explained = false;
    if (U.chat.length === 1) U.chat = null;
    U.chatErr = errCopy(e, "set");
    if (e && ERR_OFF.includes(e.code)) { state.sample = null; state.tutor = null; }
  }
  U.ctl = null;
  if (U === state.ui) { render(); if (byItself) return; const i = $("ask-in") as HTMLInputElement | null; if (i && !("ontouchstart" in window)) i.focus(); }
}
