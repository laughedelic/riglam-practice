import { state } from "../state.js";
import { NOT, QCELL, QMINE, qPlain } from "../../ai-shared/debate.ts";
import { american, catByLabel } from "../../ai-shared/lookup.ts";

/* ---------- debate: the four questions ---------- */
// The learner is the defender. The challenger asks four questions about A and B; each is answered Accept or Why?
// (then posit an example). Each question has one counter-example cell of the practice grid:
//   Q1 if it is A, it follows it is not B  -> a thing that is both
//   Q2 if it is A, it follows it is B      -> an A that is not B
//   Q3 if it is B, it follows it is A      -> a B that is not A
//   Q4 if it is not A, it follows it is B  -> a thing that is neither (plain form: a non-existent counts)
// "Accept" is right when that cell has nothing; "Why?" is right when it has something, and then the example is checked.
// The cells and the canonical wording of the four questions ("mine", with the letters A and B: what the tutor card and the
// Review tab use) are in src/ai-shared, where the tutor card is built.
export { QCELL, qPlain };
// How the challenger's statement is worded and answered; which form the class uses is Alexey's pick (see notes/debate-question-form.md).
// The saved data and the tutor card keep the same four questions whatever the wording. "A" and "B" become the pair's own terms,
// and N marks a "not" that the page emphasizes.
const N=NOT;
export const WORDINGS={
  mine:{name:"Statement",lead:"Do you accept that…",acc:"Accept",acm:"\u2713 ",acd:"Accepted",why:"Why?",wyd:"Why?!",ak:"A",wk:"W",q:QMINE},
  cons:{name:"Consequence",lead:"Do you accept that…",acc:"I accept",acm:"\u2713 ",acd:"Accepted",why:"Why?",wyd:"Why?!",ak:"A",wk:"W",q:[["It follows that whatever is ","A"," is necessarily ",N," ","B","."],["It follows that whatever is ","A"," is necessarily ","B","."],["It follows that whatever is ","B"," is necessarily ","A","."],["It follows that whatever is ",N," ","A"," is necessarily ","B","."]]},
  plain:{name:"Plain",lead:"",acc:"Yes",acd:"Yes",why:"No",wyd:"No",ak:"Y",wk:"N",q:[["Is whatever is ","A"," necessarily ",N," ","B","?"],["Is whatever is ","A"," necessarily ","B","?"],["Is whatever is ","B"," necessarily ","A","?"],["Is whatever is ",N," ","A"," necessarily ","B","?"]]}
};
// Each label of the 42 categories in the singular, with its article, so the questions read as a real debate would.
// Keys are American (the data is); a label saved by an older version in the British spelling is looked up through american().
const SING={"functional things":"a functional thing","impermanent things":"an impermanent thing","composed things":"a composed thing","products":"a product","causes":"a cause","effects":"an effect","things that change":"a thing that changes","things that arise from causes":"a thing that arises from causes","momentary things":"a momentary thing","things that disintegrate":"a thing that disintegrates","things able to perform a function":"a thing able to perform a function","manifest phenomena":"a manifest phenomenon","ultimate truths":"an ultimate truth","specifically characterized phenomena":"a specifically characterized phenomenon","existents":"an existent","existent things":"an existent thing","conventional truths":"a conventional truth","generally characterized phenomena":"a generally characterized phenomenon",
"permanent phenomena":"a permanent phenomenon","non-produced phenomena":"a non-produced phenomenon","uncomposed phenomena":"an uncomposed phenomenon","things that do not change moment by moment":"a thing that does not change moment by moment",
"non-functioning phenomena":"a non-functioning phenomenon","established bases":"an established base","objects of knowledge":"an object of knowledge","phenomena":"a phenomenon","objects of comprehension":"an object of comprehension","objects":"an object",
"forms":"a form","physical things":"a physical thing","matter":"matter","things made of atoms":"a thing made of atoms","external forms":"an external form","physical things outside a person's continuum":"a physical thing outside a person's continuum","external matter":"external matter","internal forms":"an internal form","internal matter":"internal matter","sense powers":"a sense power","physical sense powers":"a physical sense power",
"colors":"a color","hues":"a hue","shapes":"a shape","visible forms":"a visible form","objects of eye consciousness":"an object of eye consciousness","sounds":"a sound","things heard by the ear consciousness":"a thing heard by the ear consciousness","smells":"a smell","odors":"an odor","objects of nose consciousness":"an object of nose consciousness","tastes":"a taste","objects of tongue consciousness":"an object of tongue consciousness","tangible objects":"a tangible object","elements":"an element","tangible objects that are elements":"a tangible object that is an element","earth elements":"an earth element","water elements":"a water element","fire elements":"a fire element","wind elements":"a wind element","tangible objects arisen from the elements":"a tangible object arisen from the elements","objects of body consciousness":"an object of body consciousness",
"consciousnesses":"a consciousness","minds":"a mind","awarenesses":"an awareness","knowers":"a knower","sense consciousnesses":"a sense consciousness","sense perceptions":"a sense perception","eye consciousnesses":"an eye consciousness","acts of seeing":"an act of seeing","ear consciousnesses":"an ear consciousness","acts of hearing":"an act of hearing","nose consciousnesses":"a nose consciousness","acts of smelling":"an act of smelling","tongue consciousnesses":"a tongue consciousness","acts of tasting":"an act of tasting","body consciousnesses":"a body consciousness","acts of feeling by touch":"an act of feeling by touch","mental consciousnesses":"a mental consciousness",
"non-associated compositional factors":"a non-associated compositional factor","impermanent things that are neither matter nor mind":"an impermanent thing that is neither matter nor mind","persons":"a person","sentient beings":"a sentient being","hidden phenomena":"a hidden phenomenon","expressive sounds":"an expressive sound","sounds that express a meaning":"a sound that expresses a meaning",
"wooden things":"a wooden thing","metal things":"a metal thing","white things":"a white thing","red things":"a red thing","green things":"a green thing","round things":"a round thing","square things":"a square thing","liquids":"a liquid","food":"food","things you can eat":"a thing you can eat","drinks":"a drink","hot things":"a hot thing","furniture":"furniture","musical instruments":"a musical instrument","plants":"a plant","bodies and body parts":"a body or a body part","animals":"an animal","humans":"a human","emotions":"an emotion","feelings":"a feeling","memories":"a memory","thoughts":"a thought","dreams":"a dream",
/* labels of older prepared pairs */
"permanent things":"a permanent thing","things that are produced":"a thing that is produced","things that exist":"a thing that exists","things that can be known":"a thing that can be known","things that can be heard":"a thing that can be heard","things that have causes":"a thing that has causes","things with color":"a thing with color","hard things":"a hard thing","cold things":"a cold thing","muscles":"a muscle","people":"a person","monks":"a monk","tables":"a table","bodies":"a body","mental factors":"a mental factor","dogs":"a dog","instruments":"an instrument",
/* labels of the everyday categories that are not "<word> things" */
"things made of fabric":"a thing made of fabric","kitchenware":"kitchenware","electric devices":"an electric device","clothes":"a piece of clothing","fruits":"a fruit","birds":"a bird","fish":"a fish","trees":"a tree","women":"a woman","men":"a man","children":"a child","monks and nuns":"a monk or a nun",
"teachers":"a teacher","animals that fly":"an animal that flies","flying animals":"a flying animal","animals that swim":"an animal that swims","swimming animals":"a swimming animal"};
try{ const v=localStorage.getItem("rd-wording"); if(WORDINGS[v]) state.wording=v; }catch(e){}
export const Wd=()=>WORDINGS[state.wording];
// a term of the pair ("A" or "B") in the singular, with its article: "a functional thing"
export const termSing=x=>singular(x==="A"?state.cur.p.a:state.cur.p.b);
// the chip and the first word of its term stay on one line
/** A category label in the singular, with its article ("memories" -> "a memory"). A side of a pair that says its own (ownSing) is called so first, whatever the table says. */
export const singular=lab=>ownSing(lab)||SING[american(lab)]||aboutOne(lab)||negSingular(lab)||lab.replace(/^(\w+) things$/,"a $1 thing");
/**
 * What one thing of a side is called on a pair that brings its own words (`sing`: a challenge's question about phenomena the data does not have, src/domain/challenge.ts),
 * for a label that is a side of it: the pair on screen first, then one kept with an answer, a skipped pair or a favorite, so that Review says it too. "" when no pair says.
 */
function ownSing(lab){
  const of=p=>p&&Array.isArray(p.sing)?(p.a===lab?p.sing[0]:p.b===lab?p.sing[1]:"")||"":"";
  const cur=of(state.cur&&state.cur.p); if(cur) return cur;
  for(const kept of [state.debates,state.answers,state.skips,state.favs]) for(const k in kept){ const s=of(kept[k]&&kept[k].pair); if(s) return s; }
  return "";
}
// a category about one thing ("causes of this clay pot") is said in the singular as the data has it ("a cause of this clay pot"): its names follow the thing, so no table holds them
function aboutOne(lab){
  const c=state.LABELIDX?state.CAT[catByLabel(state,lab)||""]:null;
  return c&&c.listed&&c.labels.includes(american(lab))&&c.phrases&&c.phrases[0]||"";
}
// a negated label ("non-products", "non-(wooden things)", "non-wooden things", the negation track) in the singular: "a non-product", "a non-(wooden thing)", "a non-wooden thing", "non-food"
function negSingular(lab){
  const m=/^non-\((.+)\)$/.exec(lab)||/^non-(.+)$/.exec(lab); if(!m) return "";
  const s=singular(m[1]), a=/^an? /.exec(s), core=a?s.slice(a[0].length):s;
  if(!a&&/\s/.test(m[1])&&!/^non-\(/.test(lab)) return "";                // a label of the data that starts with "non-" and is not a negation of one
  return (a?"a ":"")+"non-"+(/^non-\(/.test(lab)?"("+core+")":core);
}
