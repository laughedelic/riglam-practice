// The page's shared state. These were module-level variables of the old single script; an ES module cannot assign to a binding it
// imports, so they are properties of one object. The preference reads below fill in what this device saved.

import { normLevels } from "../ai-shared/examples.ts";
import { FIND_RELS } from "../domain/find.ts";
import { OPEN_CAP, normIntro, normPace } from "../domain/intro.ts";
import { normLangs } from "../domain/languages.ts";
import { DEFAULT_STAGES, LADDER, freshRun, fromNineStages, learnerStages, normExRuns, normGuided, normRun, stagesOfLevels } from "../domain/stages.ts";
import { normPerEx } from "../domain/per-exercise.ts";
import { TIME_KEY, TIME_KINDS, defaultTimes, readTime } from "../domain/sprint.ts";

/** @type {import("./types.ts").State} */
export const state = {
  DATA: null,
  CAT: {},
  ITEMIDX: {},
  ALIASIDX: {},
  LABELIDX: {},
  db: null,
  sample: null,
  reports: null, // sends flags to the app's server (platform.reports), when the place has a server for them and this device has the Magic Key
  withdrawLater: null, // keeps the removal of a flag for a later start that has `reports` (platform.withdrawReport)
  account: null, // optional sign-in with a server copy of the documents (platform.account), when the place has one
  acct: {},      // the same for the Account row (src/ui/account.ts)
  xfer: {},      // what the "Your data" row of Options keeps between renders (src/ui/data-transfer.ts)
  tutor: null,   // a question to the app's own server (platform.tutor), when the place has one; `sample` is used first
  known: null,   // what that server learned of examples from earlier checks (platform.known), asked before the tutor (ai/known.js)
  EX: null,      // the course's reference examples this device holds (platform.examples), indexed by name (ai-shared/examples.ts); null when it has none
  stages: [...DEFAULT_STAGES], // the stages of the learning ladder every exercise draws from, any mix, at least one (the practice options, `rd-stages`, "0,1,2"); a new device starts at stage 0 alone
  stageLean: 0,  // the pairs left that lean to three possibilities, after the highest stage went up (`rd-stage-lean`, shell/stages.js)
  stagesKept: false, // the stages came from a device's settings before the ladder and were not changed since (`rd-stages-kept`): every pair weighs the same, as before
  syllogismEveryday: false, // that device had Syllogisms on everyday things (`rd-syllogism-level` "1"), which holds until the stages are changed
  intro: null,   // the course terms this device has met at their stops (`rd-terms`, practice/stops.ts); null until the term data is in
  progressSent: [], // the copies of the progression this page wrote lately (practice/progress.ts)
  resetAsk: "",     // the Reset progression line of the Progression page: "ask" while it asks to confirm, "done" after
  about: null,   // {version, commit, builtAt, latest, branches?}: which build this is (platform.about), shown in Options
  updates: null, // {status, check, apply, subscribe}: updating the installed app in place (platform.updates), shown in Options
  storage: null, // {answering, troubled, probe, useNewStore, subscribe}: where the device's storage stands (platform.storage), said on a pinned line and Settings' Storage page (path/storage.tsx)
  unlock: null,  // {enter, problem, tutor}: takes the Magic Key on Settings' Magic Key page (platform.unlock) while this device has none; `tutor` is whether the server has a tutor waiting for it
  keyHeld: null,   // {enter, forget} while this device has the Magic Key (platform.keyHeld); keyAsk: the Options row is asking whether to forget it
  keyAsk: false,
  keyFrom: null,   // {back, then, why}: the Magic Key page was opened where the key is needed (shell/options.js, openKey): where its way back goes, what to do once a key is taken, what went wrong
  batches: [],
  answers: {},
  gotB: false,
  gotA: false,
  gotS: false,
  tab: "practice",    // the screen: an exercise ("practice" is Relations, "debate" Pervasions, "find" Find a pair) or "review"; the app opens on the exercise used last
  mode: "loading",
  ui: null,
  cur: null,
  trails: {},        // each exercise's one step back, the result Next went on from, and the attempt held while it is back on screen (practice/trail.ts)
  retryQ: [],
  recent: [],
  ahead: null,       // the pair drawn ahead of the Next that shows it, with a natural voice (practice/ahead.ts)
  findAsked: [],   // the relations Find a pair asked for lately, oldest first: the draw of the next one leans away from them (find/flow.js)
  findRel: null,   // the relation Find a pair keeps asking for once the learner has picked one (`rd-findrel`); null: a different one each time
  catsRecent: [],  // the things Categories asked lately, oldest first: the draw passes them over while others remain (categories/flow.js)
  catsAsk: "all",  // Categories asks step 1 all at once ("all") or one category at a time ("one"; the practice options of the exercise, `rd-cats-ask`)
  stageRun: freshRun(), // the run towards an offer of the stages, from the answers of every exercise (`rd-stage-run`, practice/stage-offer.ts)
  exRuns: {},       // each exercise's run of right answers until it warms up, and its right answers in all (`rd-ex-runs`)
  guided: {},       // each exercise's level of guidance on the Path, where the learner picked one (`rd-guided`, practice/guided.ts); none: by its right answers
  instRecent: [],  // the sets of categories Find an instance asked lately, oldest first: the draw passes them over while others remain (instance/flow.ts)
  syllogismRecent: [],    // the ids of the syllogisms drawn lately, oldest first: the draw of the next one leans away from them (syllogism/flow.js)
  syllogismWording: "take", // how a syllogism is said: "take" (the class's) or "formal" (`rd-syllogism-wording`)
  syllogismThesis: false,   // Syllogisms asks the thesis alone first, I accept or Why?, and the reason after Why? (`rd-syllogism-thesis`)
  syllogismCounter: true,   // Syllogisms asks for a counter-example after "there is no pervasion"; off, the result comes at once and offers it (`rd-syllogism-counter` "0")
  negBrackets: true,   // a negated name of more than one word is written with brackets, "non-(wooden things)" (`rd-neg-brackets`; off: "non-wooden things")
  negation: "off",   // the negation track of Relations and Pervasions: "one" negates A or B in about a third of the pairs, "both" both sides in half of those (`rd-negation`)
  carry: null,      // what a result that was not shown left due, for the next result (practice/queue.js, moveOn)
  given: null,      // a question that is given, not drawn, on screen in its exercise or set aside (practice/given.ts)
  givenSprint: false, // Sprint (`blitz`) is as the giver of the question on screen says, not as its exercise's own switch (practice/given.ts)
  daily: null,      // a session of daily practice under way: its plan, how each step went and where it stands (practice/daily.ts)
  chalOn: false,    // the Challenges switch of Experiments (`rd-challenge-on`): off in the real app, on in a Preview (app.js sets it); off, `chals` stays empty
  chalLoad: null,   // reads the challenges the platform holds again, where it has any to give (practice/challenge.ts)
  chals: [],        // the challenges that everyone gets, by their day, each with this device's record of it and which of its questions is on screen or set aside (practice/challenge.ts)
  chalPage: false,  // the challenges' page stands in for Review (path/challenge.tsx); closed by any setTab
  chalOpen: null,   // the id of the challenge open on their page, or null: the latest that waits
  chalOut: [],      // the ids of the done challenges brought back from behind the top of their page, until it is opened anew
  chalFall: null,   // the id of the challenge that is done and falls behind the top, while it goes
  chalLook: null,   // asks the platform to look for another challenge, where it can (practice/challenge.ts)
  dailyDone: null,  // what the device keeps of the sessions done: the day of the last one, how many that day, its categories (`rd-daily`; read when first asked for)
  dailyOptions: null, // what a session of daily practice is made of, as the learner set it: the exercises in the mix and what it draws from (`rd-daily-mix`, `rd-daily-from`; read when first asked for)
  dailySaid: null,   // what the roadmap last said of the size of a session (practice/daily.ts, dailySize): made again while the roadmap is open
  relSession: [],    // the Relations answers checked on this page, oldest first: the run towards the offer of a negation step counts them before the database has handed them back (practice/negations.ts)
  negOfferAt: "",    // when the learner last answered the offer of a negation step (`rd-neg-offer`): only the answers after it count towards the next offer
  pace: OPEN_CAP,    // the most course terms open at once before a new one waits (the Progression page, `rd-pace`; src/domain/intro.ts, PACES)
  debates: {},
  own: "practice",
  favs: {},
  favErr: "",
  retryTag: "Retry",
  nota: "codes",
  optsOpen: false,   // Settings (the device and the account) covers the exercise
  optsPage: null,    // the Path's Settings: the line whose own page is open (path/settings.tsx), or null for the sections
  newsDirect: false, // What's new (or the Storage page) was opened from the roadmap's line or after an update (path/news.tsx): its way back goes where it came from
  newsSince: null,
  newsArrive: false, // What's new opened right after Update: the new items snap onto the path
  pinAt: null,      // the question the exercise's update line was first shown on (path/news.tsx)
  pinGone: false,   // the learner went on past it: the line stays on the roadmap only   // the newest item of What's new shown before the page opened: the ones above it are marked new
  preview: false,    // this is a Preview (staging, a pull request build), not the real app (platform.preview): the Path's Settings show Experiments
  perEx: {},         // Blitz, the tutor and voice: each exercise's own values (practice/per-exercise.ts, `rd-per-ex`)
  perBase: null,     // and the shared ones, for an exercise that has none of its own yet
  expShown: false,   // the real app on a device with the Magic Key: Experiments shown in the Path's Settings after a hold on Version (`rd-exp`, device only)
  sessOpen: false,   // the Practice options of the exercise on screen: a sheet on a phone, a popover on a wide screen
  sessPage: null,    // the option whose own page is open in the Practice options (shell/session.js), or null for the list
  skipAsk: false,    // the dialog that asks before a pair with answers in it is skipped
  menuOpen: false,   // narrow screens: the menu slides over the exercise
  fromRoad: false,   // the Path: Review or Settings was opened from the roadmap, so Back and its own way back go to the roadmap, not to the exercise under it
  navDepth: 0,    // history entries held above the first screen (shell/history.js): the exercise itself on a narrow screen, Review, the chat view, Settings, the options and their pages, the skip question
  navSkip: 0,     // steps back the page took itself, whose popstate is to be ignored
  navQ: false,    // a check of the entries against the state is due after this render
  navBare: false, // the first entry above the first screen was added before anything had touched the page: Chrome skips the first screen's entry on Back then, so a close watcher takes the Back
  navGuard: null, // that close watcher, while it is armed (shell/history.js)
  navEsc: 0,
  leaveAsk: false, // the installed app on the Path: Back on the roadmap has said "Back again to close", and a second Back while it says so leaves the app      // when Escape was last pressed: a close watcher hears it too, and the keys have already closed a level for it
  navBack: false, // the system's Back is closing levels, and the browser has animated the screen away itself (a swipe from the edge): the panels do not move as well (shell/history.js, shell/motion.js)
  motion: false,  // the first screen has been drawn: panels that open or close after it slide (shell/motion.js)
  view: null,     // what stands in front of the exercise in its place: "chat" (Claude's conversation, shell/chat.js), "daily" (the last station of Daily practice, practice/daily.ts), or null
  defLang: "en",  // definitions: "en", or "enru" (English with the Russian definition and the Russian name of each term)
  langs: [],      // the other languages a term's name is shown in, beside English (and Russian, when defLang says so): "bo", "skt", "zh" (domain/languages.ts)
  POOL: null,
  skips: {},
  skipErr: "",
  quorumOffered: false,   // the app's server offers Quorum, the tutor's mode of several models and a judge (platform.quorum): a Preview, with the Magic Key
  quorumOptIn: false,     // the server offers it as an opt-in: off on a device until the device turns it on (a Preview has it on until the device turns it off)
  quorumChoice: null,     // what this device chose in Options (`rd-quorum`): true, false, or null for not yet (then the server's default applies)
  quorum: false,          // Quorum is on for this device: its own choice, else the server's default (setQuorumOffer)
  autoExplain: true,   // a checked answer asks for its explanation by itself (Options); the Explain button is still there for one that was not asked
  learns: false,       // the app's server keeps the examples the tutor checked (platform.shares): the dialog tells the learner, Settings offers the switch
  shareExamples: true, // this device lets it (Settings, `rd-share`): an explain question names the examples the page could not check; off, it names none
  shareTold: false,    // the learner has answered the dialog, or the switch (`rd-share-told`, ai/share-notice.js): until then no question carries the `share` marker
  shareAsk: null,      // the one-time dialog is open: settles when the learner has answered it (ai/share-notice.js)
  flags: {},
  flagErr: "",
  flagPending: 0,
  repliesAt: 0,       // when the server was last asked how the review of the sent flags stands (ai/flag-reports.js)
  repliesBusy: false,
  wording: "mine",
  // display switch (Options): the A/B chips in statements and answers
  showAB: true,
  /* Sprint (called Blitz in the code and in what is stored): a clock for each step of an exercise, switched by the stopwatch in the top bar. `blitz` is the switch of the
  exercise on screen (each exercise keeps its own: practice/per-exercise.ts); `times` are the lengths, by what they time (domain/sprint.ts). A slim bar under the top bar
  fills over the time (when it is full the step moves on) and turns red in the last seconds. */
  blitz: false,
  times: defaultTimes(),
  // reading the questions aloud and answering by voice, with the browser's own speech or, for reading, the natural voices of the app's server (`remote`; shell/voice.js). `on` is the Voice switch in Settings (app.js sets it
  // at the start: the device's choice, else the build's default); `read` and `answer` are in the Practice options, both off until turned on there
  voice: {on:false, muted:false, read:false, answer:"off", confirm:"split", atResult:false, explWait:false, retry:false, snapOn:null, hold:false, press:null, spress:null, chip:null, tried:false, noRead:false, voiceId:"", rate:1, natural:false, speaker:null, local:false, onDevice:null, localWatched:false, sampleDue:false, remote:null, remoteUntil:0, remoteWhy:"", key:"", phase:"idle", live:"", note:"", bad:false, pend:null,began:false,seen:false,held:false, ask3:false, tries:0, blocked:false, clockUi:null, rhold:false, stop:null, tok:null, hooked:false, paused:false, early:false, tapAt:0, hush:false, syncTid:0},
  // the sounds (src/app/sound): the Sounds switch in Settings (`rd-sounds`, on until the device turns it off), and the audio context, its room and the sound playing now
  sounds: true,
  snd: {ctx:null, rig:null, live:null, until:0, keep:0, failed:false, armed:false},
  // How the Path looks (src/app/path/look.ts, the lab's settings this device keeps over the defaults, `rd-look`); a short note at the Path's foot
  hand: "",         // what touched the page last: "touch" (a finger or a pen) or "mouse"; empty before anything has (path/gesture.ts: a knock is for a finger only)
  look: null,
  pathNote: null,
  pathQ: 0,          // the Path's next draw, when one waits for the next frame (path/index.tsx, refreshPath)
  pathSeg: "today",  // the section of Review the Path shows (path/review.tsx)
  pathProg: null,    // the Progression page in place of Review (path/progression.tsx): where it was opened from, the term card over it; closed by any setTab
  pathOpen: {},      // the rows of Review the Path has unfolded, by key
};

try{ const v=localStorage.getItem("rd-ex"); if(v==="debate"||v==="find"||v==="categories"||v==="instance"||v==="syllogism") state.tab=state.own=v; }catch(e){}
try{ const v=localStorage.getItem("rd-notation"); if(v==="sets"||v==="logic") state.nota=v; }catch(e){}
try{ if(localStorage.getItem("rd-deflang")==="enru") state.defLang="enru"; }catch(e){}   // an earlier "off" (words only) is now the codes
try{ state.langs=normLangs(localStorage.getItem("rd-langs")); }catch(e){}
// the setting was stored as "rd-lab" while Quorum was a lab of the page: a device that turned it off keeps it off
try{ let q=localStorage.getItem("rd-quorum"); if(q===null){ q=localStorage.getItem("rd-lab"); if(q!==null){ localStorage.setItem("rd-quorum",q); localStorage.removeItem("rd-lab"); } } state.quorumChoice=q===null?null:q!=="0"; }catch(e){}
try{ state.autoExplain=localStorage.getItem("rd-autoexplain")!=="0"; }catch(e){}
try{ state.shareExamples=localStorage.getItem("rd-share")!=="0"; state.shareTold=localStorage.getItem("rd-share-told")==="1"; }catch(e){}
try{ state.sounds=localStorage.getItem("rd-sounds")!=="0"; }catch(e){}
try{ state.perEx=normPerEx(localStorage.getItem("rd-per-ex")); }catch(e){}
try{ state.expShown=localStorage.getItem("rd-exp")==="1"; }catch(e){}
try{ const v=localStorage.getItem("rd-findrel"); if(FIND_RELS.includes(/** @type {any} */(v))) state.findRel=/** @type {any} */(v); }catch(e){}
try{ const v=localStorage.getItem("rd-negation"); if(v==="one"||v==="both") state.negation=v; state.negOfferAt=localStorage.getItem("rd-neg-offer")||""; }catch(e){}
try{ state.negBrackets=localStorage.getItem("rd-neg-brackets")!=="0"; }catch(e){}
try{ state.pace=normPace(localStorage.getItem("rd-pace")); }catch(e){}
try{ if(localStorage.getItem("rd-cats-ask")==="one") state.catsAsk="one"; }catch(e){}
try{ state.stageRun=normRun(localStorage.getItem("rd-stage-run")); state.exRuns=normExRuns(localStorage.getItem("rd-ex-runs")); state.guided=normGuided(localStorage.getItem("rd-guided")); }catch(e){}
// the course terms met at their stops, part of the progression (practice/progress.ts); without a record the terms are met one at a time from the start
try{ const t=localStorage.getItem("rd-terms"); if(t!==null) state.intro=normIntro(t); }catch(e){}
// A device used before the ladder keeps what it had: its levels of the reference examples (also ones an import brings), or level 1, their default, become
// the stages up to that level's (level 1 is the ladder's last stage), so its pairs and things stay as they were. `rd-ladder` marks a device that has started with the
// ladder, so that its own settings later do not make it look like an old one; a new device writes no stages until it chooses, and an import can bring them.
// It also says which numbering the stages kept here are in (domain/stages.ts, LADDER): "1" is the ladder of nine stages, whose stages 7 to 12 are 10 to 15
// now that causes and effects are stages 7 to 9. Such a device's stages are renumbered once, here. (An import renumbers an old file's, store/transfer.ts.)
try{
  let v=localStorage.getItem("rd-stages");
  if(v!==null&&localStorage.getItem("rd-ladder")==="1"){ v=fromNineStages(v).join(","); localStorage.setItem("rd-stages",v); }
  if(v!==null) state.stages=learnerStages(v);     // a step of depth left on without the ladder's last stage goes (domain/stages.ts)
  else {
    const old=localStorage.getItem("rd-exlevels");
    const before=old!==null||(localStorage.getItem("rd-ladder")===null&&Object.keys(localStorage).some(k=>k.startsWith("rd-")));
    if(before){ state.stages=stagesOfLevels(old!==null?normLevels(old):[1]); localStorage.setItem("rd-stages",state.stages.join(",")); localStorage.setItem("rd-stages-kept","1"); }
  }
  localStorage.setItem("rd-ladder",String(LADDER));
  state.stageLean=Math.max(0,+(localStorage.getItem("rd-stage-lean")||0)||0);
  state.stagesKept=localStorage.getItem("rd-stages-kept")==="1";
  state.syllogismEveryday=localStorage.getItem("rd-syllogism-level")==="1";
}catch(e){}
try{ if(localStorage.getItem("rd-syllogism-wording")==="formal") state.syllogismWording="formal"; }catch(e){}
try{ state.syllogismThesis=localStorage.getItem("rd-syllogism-thesis")==="1"; state.syllogismCounter=localStorage.getItem("rd-syllogism-counter")!=="0"; }catch(e){}
try{ if(localStorage.getItem("rd-ab")==="0") state.showAB=false; }catch(e){}
try{
  state.blitz=localStorage.getItem("rd-blitz")==="1";
  for(const k of TIME_KINDS) state.times[k]=readTime(k,localStorage.getItem(TIME_KEY[k]));
}catch(e){}
try{
  const v=state.voice, a=localStorage.getItem("rd-voice-answer"), r=+localStorage.getItem("rd-voice-rate");
  v.read=localStorage.getItem("rd-voice-read")==="1"; if(a==="tap"||a==="auto") v.answer=a;
  const c=localStorage.getItem("rd-voice-confirm"); v.confirm=c==="auto"?"auto":c==="tap"||c==="wait"?"wait":"split";
  v.tried=localStorage.getItem("rd-voice-tried")==="1";
  v.atResult=localStorage.getItem("rd-voice-result")==="1";
  v.voiceId=localStorage.getItem("rd-voice-name")||""; if(r>=0.5&&r<=2) v.rate=r;
}catch(e){}
