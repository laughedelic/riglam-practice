// The examples on the Path, for Relations and Find a pair: one case at a time, the pair and its relation folded into a strip above, and while
// the keyboard is up a heading with the pair. The cases are the attempt's (`state.ui.cells`), the ones the relation leaves possible.
import type { ComponentChildren } from "preact";
import { useContext, useEffect, useRef } from "preact/hooks";
import { state } from "../state.js";
import { cellLabel } from "../core/rel.js";
import { guidance } from "../practice/guided.ts";
import { fillable, filled, mayBeEmpty, missedCase, settled } from "../practice/screen.js";
import { render } from "../shell/render.js";
import type { CellId, RelKey } from "../../ai-shared/relations.ts";
import type { Pull } from "./gesture.ts";
import type { ScanPlan } from "./scan.tsx";
import { refreshPath, renderPath } from "./index.tsx";
import { openThen } from "./relayout.ts";
import { ThreadOver } from "./daily.tsx";
import { CASE, PairNode, SkipMark, Star, caseQ, pairOf, u0 } from "./parts.tsx";
import { Scroll } from "./scroll.tsx";
import { Foot, PreStation, PullCtx, SkipSide, Station, VoiceField, pathNote } from "./shell.tsx";
import { D, Gap, Head, Icon, Knob, St, Sx, nofillInput } from "./ui.tsx";

/** The open case, the next one after it that is still empty (going round; a case whose time ran out under Sprint is done, with nothing, and is not opened again), and whether it is the last to write. */
function cursor() {
  const u = u0(), order = fillable() as CellId[], ready = order.every((c) => settled(c));
  const ci = u.pall ? -1 : Math.max(0, Math.min(u.ci || 0, order.length - 1)), c = ci >= 0 ? order[ci] : null;
  const rest = ci >= 0 ? [...order.slice(ci + 1), ...order.slice(0, ci)] : order, nextC = rest.find((x) => !settled(x)) || null;
  return { order, ready, ci, c, nextC, last: !nextC };
}
/** Whether every case asked for has an example (or says that nothing exists, or its time ran out). */
export const examplesReady = () => cursor().ready;
const focusField = () => { const i = document.getElementById("cin") as HTMLInputElement | null; if (i) { i.focus({ preventScroll: true }); const n = i.value.length; try { i.setSelectionRange(n, n); } catch { /* not a text field */ } } };
const blur = () => { const a = document.activeElement as HTMLElement | null; if (a && a.blur) a.blur(); };
/** Enter on a case: this one is written, the next empty one opens. After the last the Check is the next step and is taken at once from the foot: while the keyboard is up
 *  it goes first, the page opens with the Check at its foot (relayout.ts), and the Check is taken there once it stands still. */
function commit(pull: Pull) {
  const u = u0(), k = cursor();
  if (!k.c) return;
  if (!filled(k.c)) { pathNote(mayBeEmpty(k.c) ? "Write an example first, or say nothing exists" : "Write an example first"); return; }
  if (k.nextC) { u.ci = k.order.indexOf(k.nextC); u.pall = false; render(); focusField(); return; }
  const root = pull.root, main = root && root.querySelector<HTMLElement>(".main");
  if (root && main && root.classList.contains("kbup")) {
    pull.hold = true;      // the keyboard's layout stays until the page opens: the field is let go then
    openThen(root, main, () => { root.classList.remove("kbup"); pull.hold = false; blur(); if (pull.after) pull.after(); }, () => pull.take());
    return;
  }
  renderPath();     // draw the Check the last example makes ready first: the draw after its input waits for the next frame, and an Enter in the same frame would find no Check to take
  pull.take(); blur();
}
function openCase(i: number) { const u = u0(); u.ci = i; u.pall = false; render(); focusField(); }
function nothing(c: CellId, pull: Pull) { if (!mayBeEmpty(c)) return; const x = u0().cells[c]; x.t = ""; x.none = true; render(); commit(pull); }

/** The strip under the top bar: the pair with its relation, folded; pull it anywhere (or tap it) to look back at `full`, the steps done. While it is
 *  unfolded, a touch anywhere outside it folds it again, and a pull down on it goes one step back to the pair before (back.tsx). A question of a session of
 *  Daily practice has the session's row at its top, folded or not (path/daily.tsx). */
function Strip({ rel, full }: { rel: RelKey; full: ComponentChildren }) {
  const u = u0(), g = useRef<{ y0: number; moved: boolean } | null>(null), box = useRef<HTMLDivElement>(null), open = !!u.pstrip;
  const set = (o: boolean) => { u.pstrip = o; refreshPath(); };
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node)) set(false); };
    document.addEventListener("pointerdown", away, true);
    return () => document.removeEventListener("pointerdown", away, true);
  }, [open]);
  return <div class={"pstrip" + (open ? " open" : "")} ref={box}
    onPointerDown={(e) => { const c = (e.target as Element).closest("button"); if (c && !c.classList.contains("knob")) return; g.current = { y0: e.clientY, moved: false }; }}
    onPointerMove={(e) => {
      const s = g.current; if (!s) return; const d = e.clientY - s.y0;
      if (!s.moved && Math.abs(d) > 6) { s.moved = true; try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* gone */ } }
      if (d > 14 && !u.pstrip) { set(true); s.y0 = e.clientY; } else if (d < -14 && u.pstrip) { set(false); s.y0 = e.clientY; }
    }}
    onPointerUp={(e) => { const s = g.current; g.current = null; if (s && !s.moved && !(e.target as Element).closest(".knob")) set(!u.pstrip); }} onPointerCancel={() => { g.current = null; }}>
    <ThreadOver strip />
    <div class="fold2 compact"><div><Sx cls="walked"><PairNode rel={rel} right={<><Star /><SkipMark /></>} /></Sx></div></div>
    <div class="fold2 full"><div>{full}</div></div>
    <span class="pullr"><span class="gtip">{open ? "slide up to return" : "pull to look back"}</span><Knob label={open ? "Fold the earlier steps" : "Open the earlier steps"} onClick={() => set(!u.pstrip)} /></span>
  </div>;
}
/** The pair's two stops, small, for the strip unfolded, with the question they were asked under. */
export function StripPair({ q }: { q: string }) {
  const p = pairOf();
  return <Sx cls="walked"><Gap h={4} />
    <St d={<span class="ab">A</span>} cls="pairst sm"><span class="tn">{p.a}</span></St>
    <St d={<span class="ab">B</span>} cls="pairst sm"><span class="tn">{p.b}</span><p class="pq">{q}</p></St></Sx>;
}
/** The heading while the keyboard is up: the pair node, larger; with examples tucked above, it pulls down to show them. Over the pair, a session's row (path/daily.tsx). */
function KHead({ rel, title }: { rel: RelKey; title: string }) {
  const g = useRef<number | null>(null);
  const above = () => { const sc = document.querySelector<HTMLElement>("#path .pscroll"); if (sc) sc.scrollTo({ top: 0, behavior: "smooth" }); };
  return <div class="khead"
    onPointerDown={(e) => { if ((e.currentTarget as HTMLElement).classList.contains("hasabove")) g.current = e.clientY; }}
    onPointerMove={(e) => { if (g.current === null) return; if (e.clientY - g.current > 12) { g.current = null; above(); } }}
    onPointerUp={() => { g.current = null; }} onPointerCancel={() => { g.current = null; }}>
    <ThreadOver /><PairNode rel={rel} right={<span class="pnx">{title}</span>} />
    <span class="pullr kpull"><span class="gtip kabt" /><button type="button" class="knob" aria-label="Show the examples written above" onMouseDown={(e) => e.preventDefault()} onClick={above}><span class="mk"><Icon n="chev" /></span></button></span>
  </div>;
}

/**
 * The step of the examples: `title` the exercise, `step` its number, `rel` the relation the cases come from, `full` what the strip shows
 * unfolded, `check` the check of the answer, `scan` what the Check marks as it slides up to the result (scan.tsx; Relations).
 */
export function ExamplesStep({ kb, title, step, rel, full, check, scan }: { kb: boolean; title: string; step: number; rel: RelKey; full: ComponentChildren; check: () => void; scan?: () => ScanPlan }) {
  const u = u0(), p = pairOf(), k = cursor(), pull = useContext(PullCtx), spell = guidance(state.tab) === "detailed";     // each case in a full sentence at Detailed guidance, else by its name (practice/guided.ts)
  const checkHint = "your " + (state.ui!.find ? "pair" : "relation") + " and " + (k.order.length === 1 ? "one example" : k.order.length + " examples");
  const takeCheck = () => { u.pall = true; blur(); check(); };
  const rows = k.order.map((c, i) => {
    const x = u.cells[c];
    if (i === k.ci) return <St d={<D cls="sub now" />} cls="sb now"><span class="lab">{CASE[c]}</span>{spell ? <p class="qq">{caseQ(c, p)}</p> : null}
      <div class="fieldrow"><input class="pfield" id="cin" value={x.t} placeholder="write an example" {...nofillInput()} enterKeyHint={k.last ? "done" : "next"} aria-label={cellLabel(c, p)}
        onInput={(e) => { x.t = (e.currentTarget as HTMLInputElement).value; if (x.none) x.none = false; refreshPath(); }}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); commit(pull); } }} /></div>
      {mayBeEmpty(c) ? <p class="help"><button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => nothing(c, pull)}>nothing exists</button></p> : null}</St>;
    // a case whose time ran out stands answered with nothing: it does not open again (it would be answered with no clock)
    if (missedCase(c)) return <St d={<D cls="sub yours" />} cls="sb done"><span class="lab">{CASE[c]}</span>
      <span class={"pans" + (filled(c) ? "" : " nil")}>{!filled(c) ? "time ran out" : x.none ? "nothing exists" : x.t.trim()}</span></St>;
    // a written case opens again with a tap; the field keeps the focus meanwhile, so the keyboard stays up and nothing moves under the finger
    if (filled(c)) return <button type="button" class="sbb" onMouseDown={(e) => e.preventDefault()} onClick={() => openCase(i)} aria-label={CASE[c] + ": " + (x.none ? "nothing exists" : x.t) + ". Change it"}>
      <St d={<D cls="sub yours" />} cls="sb done"><span class="lab">{CASE[c]}</span><span class={"pans" + (x.none ? " nil" : "")}>{x.none ? "nothing exists" : x.t.trim()}</span></St></button>;
    // a case ahead is taken up with a tap too (out of order is fine: Next goes to the next one still empty); with the keyboard up the tap keeps it up, and the field moves
    return <button type="button" class="sbb later" onMouseDown={(e) => e.preventDefault()} onClick={() => openCase(i)} aria-label={CASE[c] + ": not written yet. Write it now"}>
      <St d={<D cls="sub" />} cls="sb later"><span class="lab">{CASE[c]}</span>{spell ? <p class="qq">{caseQ(c, p)}</p> : null}</St></button>;
  });
  // each case draws the piece of line from its own diamond to the next one: yellow and solid where the case is written, yellow and dotted where it is not (the path
  // ahead is blocked by it); the trail ahead is dotted until every case is written, then solid and gray (06-path-line.css). The classes say what the piece needs:
  // the case's own state (`kw` written, `ko` open, `kl` later) and the next one's (`nxkw`, `nxko`, `nxkl`), for where the keyboard layout puts the diamonds.
  const kinds = k.order.map((c, i) => (i === k.ci ? "ko" : settled(c) ? "kw" : "kl")), last = k.order.length - 1;
  const lined = rows.map((row, i) => <Sx cls={"er " + (settled(k.order[i]) ? "cur " : "gap ") + kinds[i] + (i < last ? " nx" + kinds[i + 1] : " last")}>{row}{i === last ? <Gap h={6} /> : null}</Sx>);
  return <>
    <KHead rel={rel} title={title} /><Strip rel={rel} full={full} />
    <Scroll dim={!!u.pstrip}>
      <Sx cls={"cur first eh nx" + kinds[0]}><div class="ksp" style={{ height: "16px" }} /><Head d={<D cls="sec now" />} h={step + " Examples"} sub={k.order.length === 1 ? "one case" : "one for each case"} /></Sx>
      {lined}
      <Sx cls="ptail xtail" />
    </Scroll>
    <VoiceField kb={kb} />
    {kb ? null : <Foot aux={k.ready ? null : <SkipSide />}>
      {k.ready ? <Station kind="chk" name="Check" hint={checkHint} act={takeCheck} scan={scan} />
        : <PreStation name="Result" hint="write each example first" />}
    </Foot>}
  </>;
}
