// Treat title and explicit experience requirements as evidence. Source/default
// "entry_level" alone is not proof that a vacancy is suitable for a first job.
const normalize = value => String(value || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const EARLY = new Set(["internship","trainee","entry_level","assistant","junior"]);
const INTERNSHIP = /\b(internship|intern|stagiaire|stage|stagista|tirocinio|tirocinante|praktikum|praktikant(?:in)?|practicas|beca)\b/;
const TRAINEE = /\b(trainee|graduate(?: programme| program)|apprendist\w*|apprentice)\b/;
const SENIOR = /\b(senior|sr\.?|principal|director|direttore|head of|chief|vice president|vp|staff engineer)\b/;
const MANAGEMENT = /\b(manager|management lead|lead|leader|supervisor|owner|business partner|people partner|hr partner|talent partner|responsabile|expert|esperto)\b/;

export function seniorityOverrideFromTitle(title){
  const t = normalize(title);
  if(INTERNSHIP.test(t) || TRAINEE.test(t)) return null;
  if(SENIOR.test(t)) return "senior_manager";
  // A management role is not junior just because its title says "assistant"
  // (Assistant Manager is distinct from a Merchandising Assistant).
  if(MANAGEMENT.test(t)||/\b(?:hr|human resources|talent acquisition|people)\b.{0,45}\bpartner\b/.test(t)) return "manager";
  return null;
}

const WORD_YEARS = {
  one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,
  un:1,due:2,tre:3,quattro:4,cinque:5,sei:6,sette:7,otto:8,nove:9,dieci:10,
  deux:2,trois:3,quatre:4,cinq:5,dos:2,tres:3,cuatro:4,cinco:5
};
// Require words that actually refer to experience (not a degree duration,
// company age, the length of an internship, or a date). Ranges use the lower
// endpoint. Optional/nice-to-have qualifications are not hard requirements.
const numberWords=Object.keys(WORD_YEARS).join("|");
const unit="(?:years?|ann[oi]|ans?|anos?|jahr(?:e|en)?)";
// Keep the lower endpoint of textual ranges, also when the first endpoint
// is a word (e.g. "two to four years"). Normalize only around year units.
const wordBeforeUnit=new RegExp("\\b(?:"+numberWords+")\\b(?=\\s*(?:(?:-|to|a|bis)\\s*(?:\\d{1,2}|"+numberWords+")\\s*)?"+unit+"\\b)","g");
const rangeBeforeUnit=new RegExp("\\b(\\d{1,2})\\s*(?:to|a|bis)\\s*(\\d{1,2})(?=\\s*"+unit+"\\b)","g");
const ANY_YEAR_UNIT=new RegExp("\\b"+unit+"\\b");
// Months are an explicit duration only when the phrase refers to prior
// experience, not a contract, internship duration, notice period or degree.
const monthsUnit="(?:months?|mes[ei]|meses|mois|monat(?:e|en)?)";
const monthWords={...WORD_YEARS,eleven:11,twelve:12,eighteen:18,undici:11,dodici:12,onze:11,douze:12,once:11,doce:12};
const monthWordNames=Object.keys(monthWords).join("|");
const wordBeforeMonth=new RegExp("\\b(?:"+monthWordNames+")\\b(?=\\s*(?:(?:-|to|a|bis)\\s*(?:\\d{1,3}|"+monthWordNames+")\\s*)?"+monthsUnit+"\\b)","g");
const rangeBeforeMonth=new RegExp("\\b(\\d{1,3})\\s*(?:to|a|bis)\\s*(\\d{1,3})(?=\\s*"+monthsUnit+"\\b)","g");
const ANY_MONTH_UNIT=new RegExp("\\b"+monthsUnit+"\\b");
const YEAR_PATTERNS = [
  /\b(\d{1,2})\s*(?:-\s*\d{1,2}\s*)?\+?\s*years?(?:['’])?\s+(?:of\s+)?(?:(?:relevant|professional|previous|proven|work|hands-on|practical|solid|buying|merchandising|retail|sales|planning|fashion|industry)\s+)*experience\b/g,
  // An explicit number of years OF role-specific experience is meaningful
  // even for roles outside a fixed vocabulary (accounting, product development,
  // etc.). A bounded phrase avoids crossing clauses, degree or study duration,
  // alternatives and negations; optional wording is still checked below.
  /\b(\d{1,2})\s*(?:-\s*\d{1,2}\s*)?\+?\s*years?(?:\s+of\s+|['’]\s+)(?:(?!(?:and|or|without|no|not|education|degree|study|studies|school|training|preferred|optional)\b)[a-z][a-z-]*\s+){1,5}experience\b/g,
  /\b(\d{1,2})\s*(?:-\s*\d{1,2}\s*)?\+?\s*ann[oi]\s+(?:di\s+)?(?:esperienza|maturat[ia]\s+nel ruolo)\b/g,
  /\b(\d{1,2})\s*(?:-\s*\d{1,2}\s*)?\+?\s*ans?\s+(?:d['’]\s*)?experience\b/g,
  /\bexperience\s+(?:(?:confirmee|professionnelle|significative|pertinente)\s+)?(?:de\s+)?\(?\s*(\d{1,2})\s*(?:(?:-|a)\s*\d{1,2}\s*)?\+?\s*ans?\b/g,
  /\b(\d{1,2})\s*(?:-\s*\d{1,2}\s*)?\+?\s*anos?\s+de\s+experiencia\b/g,
  /\b(\d{1,2})\s*(?:-\s*\d{1,2}\s*)?\+?\s*jahr(?:e|en)?\s+berufserfahrung\b/g,
  /\b(?:at least|minimum(?: of)?|min)\s+(\d{1,2})\s*(?:-\s*\d{1,2}\s*)?\+?\s*years?\s+in\s+(?:a |an |the )?(?:similar|comparable|relevant|related|professional)\s+(?:role|position|field)\b/g,
  /\b(?:experience|esperienza|experiencia|berufserfahrung)\s+(?:pregressa\s+|maturata\s+|professionale\s+)?(?:di\s+|de\s+|d['’]\s*)?(?:at least\s+|minimum\s+|almeno\s+|minimo\s+|mindestens\s+)?(\d{1,2})\s*(?:-\s*\d{1,2}\s*)?\+?\s*(?:years?|ann[oi]|ans?|anos?|jahr(?:e|en)?)\b/g
];
const MONTH_PATTERNS = [
  /\b(\d{1,3})\s*(?:-\s*\d{1,3}\s*)?\+?\s*months?(?:['’])?\s+(?:of\s+)?(?:(?!(?:and|or|without|no|not|education|degree|study|studies|school|training|preferred|optional)\b)[a-z][a-z-]*\s+){0,5}experience\b/g,
  /\b(\d{1,3})\s*(?:-\s*\d{1,3}\s*)?\+?\s*mesi?\s+(?:di\s+)?(?:esperienza|maturat[ia]\s+nel ruolo)\b/g,
  /\b(\d{1,3})\s*(?:-\s*\d{1,3}\s*)?\+?\s*mois\s+(?:d['’]\s*)?experience\b/g,
  /\bexperience\s+(?:(?:confirmee|professionnelle|significative|pertinente)\s+)?(?:de\s+)?\(?\s*(\d{1,3})\s*(?:(?:-|a)\s*\d{1,3}\s*)?\+?\s*mois\b/g,
  /\b(\d{1,3})\s*(?:-\s*\d{1,3}\s*)?\+?\s*mes(?:es)?\s+de\s+experiencia\b/g,
  /\b(\d{1,3})\s*(?:-\s*\d{1,3}\s*)?\+?\s*monat(?:e|en)?\s+berufserfahrung\b/g,
  /\b(?:at least|minimum(?: of)?|min)\s+(\d{1,3})\s*(?:-\s*\d{1,3}\s*)?\+?\s*months?\s+in\s+(?:a |an |the )?(?:similar|comparable|relevant|related|professional)\s+(?:role|position|field)\b/g,
  /\b(?:experience|esperienza|experiencia|berufserfahrung)\s+(?:pregressa\s+|maturata\s+|professionale\s+)?(?:di\s+|de\s+|d['’]\s*)?(?:at least\s+|minimum\s+|almeno\s+|minimo\s+|mindestens\s+)?(\d{1,3})\s*(?:-\s*\d{1,3}\s*)?\+?\s*(?:months?|mesi|mes(?:es)?|mois|monat(?:e|en)?)\b/g
];
export function extractRequiredYears(description){
  const normalized=normalize(description);
  const hasYears=ANY_YEAR_UNIT.test(normalized),hasMonths=ANY_MONTH_UNIT.test(normalized);
  if(!hasYears&&!hasMonths)return null;
  let t = normalized.replace(/[–—]/g,"-").replace(/&(?:#xa0|#160|nbsp);/g," ");
  if(hasYears)t=t.replace(wordBeforeUnit,word=>String(WORD_YEARS[word])).replace(rangeBeforeUnit,"$1-$2");
  if(hasMonths)t=t.replace(wordBeforeMonth,word=>String(monthWords[word])).replace(rangeBeforeMonth,"$1-$2");
  let highest = null;
  const groups=[];
  if(hasYears)groups.push([YEAR_PATTERNS,1]);
  if(hasMonths)groups.push([MONTH_PATTERNS,12]);
  for(const clause of t.split(/[\n;.!?•]+/)){
    for(const [patterns,divisor] of groups)for(const pattern of patterns){
      for(const match of clause.matchAll(pattern)){
        // Optional wording applies to its own nearby qualification. It must not
        // discard a separate explicit requirement elsewhere in the same paragraph.
        const before=clause.slice(Math.max(0,match.index-45),match.index);
        const after=clause.slice(match.index+match[0].length,match.index+match[0].length+80);
        if(/\b(?:preferred|nice.to.have|desirable|preferibilmente|preferenziale|gradita|souhaite[e]?|deseable)\s*(?:qualifications?|experience)?\s*[:,-]?\s*$/.test(before))continue;
        if(/^\s*(?:(?:in|with|on|within|of|dans|en)\s+[\w -]{1,35}\s*)?(?:,?\s*(?:is|are|would be|considered|constitue)\s+)?(?:preferred|a plus|nice.to.have|desirable|an advantage|preferenziale|gradita|souhaite[e]?|un atout|deseable|von vorteil)\b/.test(after))continue;
        if(/\b(?:no|not)\s+(?:minimum|requirement(?: of)?|at least)\s*$/.test(before)||/^\s*(?:(?:is|are)\s+)?(?:not\s+(?:required|mandatory|necessary)|optional)\b/.test(after))continue;
        const n = Number(match[1])/divisor;
        if(n <= 30) highest = highest === null ? n : Math.max(highest,n);
      }
    }
  }
  return highest;
}

export function assessSeniority(title, description, previousLevel=null){
  const t = normalize(title);
  const minYears = extractRequiredYears(description);
  const override = seniorityOverrideFromTitle(title);
  let titleLevel = override;
  if(!titleLevel){
    if(INTERNSHIP.test(t)) titleLevel = "internship";
    else if(TRAINEE.test(t) || /^graduate\b/.test(t)) titleLevel = "trainee";
    else if(/\bassistant\b|\bassistente\b/.test(t)) titleLevel = "assistant";
    else if(/\b(junior|jr\.?)\b/.test(t)) titleLevel = "junior";
    else if(/\bentry.level\b/.test(t)) titleLevel = "entry_level";
  }
  // Strong requirements win over misleading "assistant" or "junior" titles.
  // Never downgrade an explicitly senior/management title.
  let level = titleLevel || "entry_level"; // DB-compatible placeholder, not a factual level
  if(!override){
    if(minYears !== null && minYears >= 7) level = "senior_manager";
    else if(minYears !== null && minYears >= 5) level = "manager";
    else if(minYears !== null && minYears >= 3) level = "mid_level";
    else if(!titleLevel && minYears !== null && minYears >= 2) level = "junior";
  }
  // An ambiguous title and incomplete requirements must not silently downgrade
  // a previously classified experienced role. An explicit internship/trainee/
  // junior title can supersede a stale source classification.
  if(!titleLevel&&["manager","senior_manager","head_director","mid_level"].includes(previousLevel)&&
    !["manager","senior_manager","head_director","mid_level"].includes(level))level=previousLevel;
  return {level, minYears, levelKnown: titleLevel !== null || minYears !== null};
}

// Align server recommendations (also used for notifications) with the app's
// early-career safety gate: management/mid-level roles and roles explicitly
// demanding 2+ years should not enter the early-career recommendation feed.
export function isEarlyCareerMismatch(userLevel, assessment){
  return EARLY.has(userLevel || "entry_level") &&
    (["manager","senior_manager","head_director","mid_level"].includes(assessment.level) ||
     (assessment.minYears !== null && assessment.minYears >= 2));
}
