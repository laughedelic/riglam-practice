// Settings on the Path (the Design Lab's "Settings and options", round 3): full width, in sections of lines (path/lines.tsx), and a page of its own for a
// line that needs one. General: the languages and the theme. Data: the Magic Key, the account, sharing the examples, export and import. Experiments,
// shown only in a Preview, or in the real app on a device with the Magic Key after a hold on Version: voice, the lab's settings. About: the version
// and updates (with What's new), what the app is and how to reach its author, and the licenses (path/about.tsx); what it does with your data is on Your data. What each does is shell/options.js's and the shared rows of src/ui's, which the Path builds in its own classes.
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { state } from "../state.js";
import { accountControls } from "../../ui/account";
import { dataTransferControls } from "../../ui/data-transfer";
import { MAGIC_KEY_ABOUT, MAGIC_KEY_NOTE } from "../../ui/magic-key-note.ts";
import { setShare } from "../ai/share-notice.js";
import { canAsk } from "../core/ask.js";
import { el } from "../core/dom.js";
import { aboutInfo, keyNote, shareNote, toggleOpts } from "../shell/options.js";
import { render } from "../shell/render.js";
import { setLang } from "../shell/session.js";
import { LANGS, NAME_LANGS } from "../../domain/languages.ts";
import { languagesOn } from "./terms.tsx";
import { setSounds } from "../sound/play.ts";
import { challengesAvailable, setChallengesOn } from "../practice/challenge.ts";
import { naturalAvailable, naturalNote, naturalOn, setNatural, setOn as setVoiceOn, voiceAvailable, voiceNote, voiceOn } from "../shell/voice.js";
import { DEFAULT_LOOK, currentLook, lookLine, pastedLook, setLook, storedLook } from "./look.ts";
import { localAvailable, localNote, localOn, setLocal } from "../shell/voice.js";
import { TopBar, pathNote } from "./shell.tsx";
import { Group, Intro, Line } from "./lines.tsx";
import { Bridge, Words, NOFILL } from "./ui.tsx";
import { NewsPage, openNews, unseen, updateNow } from "./news.tsx";
import { StorageNote, dataLine, storageStuck } from "./storage.tsx";
import { AboutPage, LicensesPage, PrivacyGroup } from "./about.tsx";

/** The pages of Settings, by the names of their lines. */
const TITLES: Record<string, string> = { langs: "Languages", key: "Magic Key", acct: "Account", share: "Sharing examples", xfer: "Your data", lab: "The lab's settings", ver: "Version and updates", about: "About Riglam Practice", lic: "Licenses" };
const open = (id: string) => { state.optsPage = id; render(); const b = document.querySelector<HTMLElement>("#path .ptb .tstn"); if (b) b.focus({ preventScroll: true }); };
const back = () => { state.optsPage = null; render(); };
/** Version and updates opens through What's new's own door: what this device had not seen is marked new on the page, and counts as seen from now on. */
const showVersion = () => { openNews(false); const b = document.querySelector<HTMLElement>("#path .ptb .tstn"); if (b) b.focus({ preventScroll: true }); };
// how long Version is held to show Experiments
const HOLD_MS = 1500;

// the shared rows of src/ui (the account, your data) build their nodes with the classes of src/ui; the Path's are put in their place
const PCLS: Record<string, string> = { btn: "pbtn", "btn ghost": "pbtn", onote: "pnoteline", "onote bad": "pnoteline bad", xfer: "pxfer", xferbox: "pxbox", xsum: "pxsum", acct: "pacct", acwho: "pacwho", acname: "pacname" };
const pel = (tag: string, props?: Record<string, any> | null, ...kids: any[]) => {
  const p = props ? { ...props } : props;
  if (p && typeof p.class === "string") p.class = PCLS[p.class] ?? p.class;
  if (p && tag === "input" && (p.type === "text" || !p.type)) p.class = "pfield";
  return el(tag, p, ...kids);
};
const SHORT: Record<string, string> = { ru: "RU", bo: "BO", skt: "SA", zh: "ZH" };
const langsLine = () => ["EN", ...LANGS.filter(({ id }) => languagesOn().includes(id)).map(({ id }) => SHORT[id])].join(" · ");
const acctShown = () => !!(state.account && state.db && state.account.view().available);
const keyShown = () => !!(state.unlock || state.keyHeld);
const shareShown = () => canAsk() && !!state.learns;
const expOn = () => state.preview || state.expShown;

/** The Languages page: English always, and a switch for each other language; the ones that are names only are experimental. */
function LanguagesPage() {
  const on = languagesOn();
  return <>
    <Intro>Shown beside a term when you meet it and in its definition. The definitions are in English and, for most terms, Russian.</Intro>
    <Line title="English" sub="The terms and their definitions. Always shown." />
    {LANGS.map(({ id, name, note }) => <Line title={name} tag={NAME_LANGS.includes(id) ? "experimental" : undefined} sub={note[0]!.toUpperCase() + note.slice(1) + "."}
      sw={{ on: on.includes(id), toggle: () => setLang(id, !on.includes(id)) }} />)}
  </>;
}
/** The field the Magic Key is typed in, on its page (platform `enter` checks it): Unlock takes it. `said`: what went wrong with a key before the page opened.
 *  With `focus` the field takes the focus as it appears, in the tap that opened it, so that a phone's keyboard comes up with it (an iPhone shows it only then). */
function KeyForm({ enter, label, cancel, said = "", focus = false }: { enter: (text: string) => Promise<string | null>; label: string; cancel?: () => void; said?: string; focus?: boolean }) {
  const [text, setText] = useState(""), [why, setWhy] = useState(said), [busy, setBusy] = useState(false), field = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => { if (focus) field.current?.focus({ preventScroll: true }); }, []);
  const go = async (e: Event) => {
    e.preventDefault(); if (busy) return;
    setBusy(true); setWhy("");
    const no = await enter(text);
    setBusy(false); if (no) setWhy(no); else setText("");
  };
  return <form class="pkeyform" onSubmit={(e) => void go(e)}>
    <input ref={field} class="pfield" type="text" aria-label={label} placeholder="the phrase or the link" {...NOFILL} value={text} onInput={(e) => { setText((e.currentTarget as HTMLInputElement).value); setWhy(""); }} />
    <span class="olctl"><button type="submit" class="pbtn" disabled={busy}>{busy ? "Checking…" : "Unlock"}</button>{cancel ? <button type="button" class="pbtn quiet" onClick={cancel}>Cancel</button> : null}</span>
    {why ? <p class="pnoteline bad" role="alert">{why}</p> : null}
  </form>;
}
/** The Magic Key: what it is and the field to enter it, or, while the device has it, another one or forget it after a question; why it has its name under a fold.
 *  Opened where the key is needed (shell/options.js, openKey), a key taken here closes Settings, back to where it was opened, and goes on with what needed it. */
function KeyPage() {
  const held = !!state.keyHeld, k = state.keyHeld!, [another, setAnother] = useState(false);
  if (!held && !state.unlock) return null;
  const enter = held ? k.enter : state.unlock!.enter, asking = !held || another;
  // opened at the start to say what went wrong with a key, the field waits for a tap: with no tap the phone's keyboard would not come up, and the page would make room for it
  const said = !held && state.keyFrom ? state.keyFrom.why : "";
  const taken = () => { const from = state.keyFrom; if (!from) { setAnother(false); return; } toggleOpts(false); pathNote("Unlocked"); if (from.then) from.then(); };
  const field = <KeyForm enter={async (t) => { const no = await enter(t); if (!no) taken(); return no; }} label={held ? "Another Magic Key or link" : "Magic Key or link"}
    cancel={held ? () => setAnother(false) : undefined} said={said} focus={!said} />;
  return <>
    {asking ? <><Intro>{MAGIC_KEY_ABOUT[0]}</Intro><p class="sintro shint">{MAGIC_KEY_ABOUT[1]}</p></> : <Intro>{keyNote(true)}</Intro>}
    <div class="ol"><span class="olsw" /><span class="oltx"><span class="olbody">
      {asking ? field
        : <span class="olctl">{state.keyAsk ? <><button type="button" class="pbtn" onClick={() => k.forget()}>Forget the key</button><button type="button" class="pbtn quiet" onClick={() => { state.keyAsk = false; render(); }}>Keep it</button></>
          : <><button type="button" class="pbtn" onClick={() => setAnother(true)}>Enter another key</button><button type="button" class="pbtn quiet" onClick={() => { state.keyAsk = true; render(); }}>Forget the key</button></>}</span>}
      <details class="pkeyfun"><summary>Why “Magic Key”?</summary><span class="pkeynote">{MAGIC_KEY_NOTE.map((t: string) => <p>{t}</p>)}</span></details>
    </span></span><span /></div>
  </>;
}
/** The lab's settings: the Path Lab's picks this device uses, pasted from the lab, back to the defaults, or copied out. */
function LabPage() {
  const look = currentLook(), [opened, setOpened] = useState(false), [text, setText] = useState(""), [bad, setBad] = useState(false);
  const line = lookLine(look), own = labOwn();
  const keepMode = () => { const m = storedLook().mode; return { mode: m === undefined ? null : m }; };
  const use = () => {
    const ch = pastedLook(text); if (!ch) { setBad(true); return; }
    setLook({ ...ch, ...keepMode() }, true); setBad(false); setText(""); setOpened(false); render(); pathNote("The lab's settings are in use");
  };
  const copy = () => { try { void navigator.clipboard.writeText(line).then(() => pathNote("Copied"), () => pathNote("Could not copy")); } catch { pathNote("Could not copy"); } };
  return <>
    <Intro>{own ? "This device uses its own: colors, fonts and switches as set in the Path Lab." : "The defaults: the picks made in the Path Lab."}</Intro>
    <div class="ol"><span class="olsw" /><span class="oltx"><span class="olbody">
      <span class="olctl">
        <button type="button" class="pbtn" aria-expanded={opened ? "true" : "false"} onClick={() => setOpened(!opened)}>Paste from the lab</button>
        {own ? <button type="button" class="pbtn" onClick={() => { setLook(keepMode(), true); render(); pathNote("Back to the defaults"); }}>Back to the defaults</button> : null}
        {own ? <button type="button" class="pbtn" onClick={copy}>Copy this device's</button> : null}
      </span>
      {opened ? <span class="olctl">
        <textarea class="ptext" aria-label="The line from the lab's Copy settings" placeholder="Paste the line from Copy settings in the Path Lab" {...NOFILL} value={text} onInput={(e) => { setText((e.currentTarget as HTMLTextAreaElement).value); setBad(false); }} />
        {bad ? <p class="pnoteline bad">That is not a line from the lab's Copy settings.</p> : null}
        <button type="button" class="pbtn" onClick={use}>Use these</button>
      </span> : null}
    </span></span><span /></div>
  </>;
}
const labOwn = () => { const line = lookLine(currentLook()); return line !== "{}" && line !== JSON.stringify({ mode: currentLook().mode }); };
/** A page whose one line holds controls the shared rows of src/ui build. */
const Holder = ({ intro, children }: { intro?: string; children?: preact.ComponentChildren }) => <>
  {intro ? <Intro>{intro}</Intro> : null}
  <div class="ol"><span class="olsw" /><span class="oltx"><span class="olbody">{children}</span></span><span /></div>
</>;
/** Version and updates: which build this is, where the update stands and its one step, then what a newer version brings and What's new (path/news.tsx). */
function VersionPage() {
  const a = state.about; if (!a) return <NewsPage />;
  const i = aboutInfo(a), u = state.updates!;
  return <>
    <Holder intro={i.line}>
      <span class="pver">{i.from ? <p class="pnoteline">{i.from}</p> : null}<p class={"pnoteline" + (i.bad ? " bad" : "")} role="status">{i.status}{i.act === "update" ? " Updating reloads the app; your answers stay." : ""}</p></span>
      <span class="olctl">{i.act === "update" ? <button type="button" class="pbtn" onClick={updateNow}>Update now</button> : i.act === "check" ? <button type="button" class="pbtn" onClick={() => u.check()}>Check for updates</button> : null}</span>
    </Holder>
    <NewsPage />
  </>;
}
function Page({ id }: { id: string }) {
  if (id === "langs") return <LanguagesPage />;
  if (id === "key") return <KeyPage />;
  if (id === "acct") return <Holder><Bridge own cls="phost" fill={() => accountControls(state.account!, pel, render, state.acct)} /></Holder>;
  if (id === "share") return <><Intro>{shareNote()}</Intro>
    <Line title="Sharing examples" sw={{ on: state.shareExamples, toggle: () => { setShare(!state.shareExamples); render(); } }} sub={state.shareExamples ? "on" : "off"} /></>;
  if (id === "xfer") {
    // while the storage does not answer what the page reads is only what memory holds: a backup made now would be empty, so Export and import wait
    const note = StorageNote();
    if (storageStuck()) return <>{note}<PrivacyGroup /></>;
    return <>{note}
      <Group name="Export and import"><Holder intro="Saves everything this device keeps (answers, debates, favorites, skipped pairs and these settings) in one file, as a backup or to move to another device. Importing adds what is missing and never deletes anything.">
        <Bridge own cls="phost" fill={() => dataTransferControls(state.db!, pel, render, state.xfer)} /></Holder></Group>
      <PrivacyGroup /></>;
  }
  if (id === "lab") return <LabPage />;
  if (id === "ver") return <VersionPage />;
  if (id === "about") return <AboutPage />;
  if (id === "lic") return <LicensesPage />;
  return null;
}

/** What Version and updates says in its line: the version, where the update stands, and how many changes this device has not seen. */
function verLine() {
  const a = state.about; if (!a) return "";
  const st = state.updates ? state.updates.status() : null;
  const where = st === "ready" ? "update ready" : st === "downloading" ? "downloading an update" : st === "checking" ? "checking" : st === "current" ? "up to date" : st === "unknown" ? "could not check" : a.latest === "newer" ? "a newer version is out" : a.latest === "current" ? "up to date" : "";
  const n = unseen().length;
  return [a.version, where, n ? n + (n === 1 ? " new change" : " new changes") : ""].filter(Boolean).join(" · ");
}
/** What Account says in its line: who is signed in, and where the server copy stands. */
function acctLine(v: ReturnType<NonNullable<typeof state.account>["view"]>) {
  if (!v.person) return "not signed in";
  const { busy, pending, last, error } = v.sync;
  const at = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const where = busy || v.busy === "sync" ? "syncing" : error === "offline" ? "no connection" : error ? "not synced now" : pending ? "changes waiting" : last ? "synced " + at(last) : "not synced yet";
  return "signed in as " + v.person.name + " · " + where;
}
/** The sections. In the real app, on a device with the Magic Key, holding the Version line shows Experiments, and the tap that ends the hold opens nothing. */
function Sections() {
  const hold = useRef(0), held = useRef(false), acct = acctShown() ? state.account!.view() : null, u = state.updates;
  const canHold = !state.preview && !state.expShown && !!state.keyHeld;
  const press = canHold ? {
    onPointerDown: () => { held.current = false; clearTimeout(hold.current); hold.current = window.setTimeout(() => { held.current = true; state.expShown = true; try { localStorage.setItem("rd-exp", "1"); } catch { /* storage blocked */ } render(); pathNote("Experiments are shown"); }, HOLD_MS); },
    onPointerUp: () => clearTimeout(hold.current), onPointerLeave: () => clearTimeout(hold.current), onPointerCancel: () => clearTimeout(hold.current),
    onClickCapture: (e: Event) => { if (held.current) { e.stopPropagation(); held.current = false; } },
  } : {};
  const look = currentLook();
  return <>
    <Group name="General">
      <Line title="Languages" sub={langsLine()} go={() => open("langs")} />
      <Line title="Theme"><Words label="Theme" items={[["system", "System"], ["light", "Light"], ["dark", "Dark"]]} cur={look.mode} on={(v) => { setLook({ mode: v === DEFAULT_LOOK.mode ? null : v }); render(); }} /></Line>
      <Line title="Sounds" sub="A short sound for results, new terms and stages, and Claude's answers" sw={{ on: state.sounds, toggle: () => { setSounds(!state.sounds); render(); } }} />
    </Group>
    {keyShown() || acct || shareShown() || state.db ? <Group name="Data">
      {keyShown() ? <Line title="Magic Key" icon={state.keyHeld ? "unlocked" : "locked"} sub={state.keyHeld ? "entered on this device" : "not on this device yet"} go={() => open("key")} /> : null}
      {acct ? <Line title="Account" sub={acctLine(acct)} go={() => open("acct")}
        act={acct.person ? { label: "Sync now", busy: acct.busy === "sync", run: () => { void state.account!.syncNow(); } } : undefined} /> : null}
      {shareShown() ? <Line title={"Sharing examples: " + (state.shareExamples ? "on" : "off")} sub="Your examples will help other learners" go={() => open("share")} /> : null}
      {state.db ? <Line title="Your data" sub={dataLine()} go={() => open("xfer")} /> : null}
    </Group> : null}
    {expOn() ? <Group name="Experiments" tag={state.preview ? "only in previews" : "shown on this device"} note="Not settled yet; not shown in the released app.">
      {voiceAvailable() ? <Line title="Answer by voice" sub={voiceNote()} sw={{ on: voiceOn(), toggle: () => setVoiceOn(!voiceOn()) }} /> : null}
      {localAvailable() ? <Line title="Voice on this device" sub={localNote()} sw={{ on: localOn(), toggle: () => setLocal(!localOn()) }} /> : null}
      {naturalAvailable() ? <Line title="Natural voices" sub={naturalNote()} sw={{ on: naturalOn(), toggle: () => setNatural(!naturalOn()) }} /> : null}
      {challengesAvailable() ? <Line title="Challenges" sub="Tasks that everyone gets, from a class or a practice session, with their own stop on the roadmap" sw={{ on: state.chalOn, toggle: () => setChallengesOn(!state.chalOn) }} /> : null}
      <Line title="The lab's settings" sub={labOwn() ? "this device's own" : "the defaults"} go={() => open("lab")} />
    </Group> : null}
    {state.about ? <Group name="About">
      <div {...press}><Line title="Version and updates" sub={verLine()} go={showVersion}
        act={u ? { label: "Check for updates", busy: u.status() === "checking", run: () => u.check() } : undefined} /></div>
      <Line title="About Riglam Practice" sub="A personal project; feedback and source code" go={() => open("about")} />
      <Line title="Licenses" sub="The code, the fonts, the definitions" go={() => open("lic")} />
    </Group> : null}
  </>;
}
/** The way back from the Magic Key page opened where the key is needed (shell/options.js, openKey). */
const KEY_BACK = { road: "Back to the roadmap", review: "Back to Review", exercise: "Back to the exercise" } as const;
export function SettingsPage() {
  const page = state.optsPage && TITLES[state.optsPage] ? state.optsPage : null, from = state.keyFrom;
  // a page opens at its top, and the way back finds Settings where it was left (About is at the bottom: a page opened from it would otherwise start scrolled past its first lines)
  const mem = useRef({ page: null as string | null, y: 0 });
  useLayoutEffect(() => {
    const pg = document.querySelector<HTMLElement>("#path .ppage.sfull"), m = mem.current;
    if (pg && m.page !== page) pg.scrollTop = page ? 0 : m.y;
    m.page = page;
  });
  // the top bar's chevron is the way back: from a page to Settings, from Settings (or the Magic Key page opened where the key is needed, or What's new opened from its line) to where it was opened from
  const up = page && !from && !((page === "ver" || page === "xfer") && state.newsDirect) ? { label: "Back to Settings", go: back } : { label: from ? KEY_BACK[from.back] : state.fromRoad ? "Back to the roadmap" : "Back to the exercise", go: () => toggleOpts(false) };
  return <>
    <TopBar title={page ? TITLES[page]! : "Settings"} back={up} />
    <div class="ppage sfull" onScroll={(e) => { if (!page) mem.current.y = (e.currentTarget as HTMLElement).scrollTop; }}>
      {page ? <Page id={page} />
        : <Sections />}
      <div style={{ height: "30px" }} />
    </div>
  </>;
}
