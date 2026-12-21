// Treat title and explicit experience requirements as evidence. Source/default
// "entry_level" alone is not proof that a vacancy is suitable for a first job.
const normalize = value => String(value || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const EARLY = new Set(["internship","trainee","entry_level","assistant","junior"]);
const INTERNSHIP = /\b(internship|intern|stagiaire|stage|stagista|tirocinio|tirocinante|praktikum|praktikant(?:in)?|practicas|beca)\b/;
const TRAINEE = /\b(trainee|graduate(?: programme| program)|apprendist\w*|apprentice)\b/;
const SENIOR = /\b(senior|sr\.?|principal|director|direttore|head of|chief|vice president|vp)\b/;
const MANAGEMENT = /\b(manager|management lead|lead|leader|supervisor|owner|business partner|responsabile|expert|esperto)\b/;

export function seniorityOverrideFromTitle(title){
  const t = normalize(title);
  if(INTERNSHIP.test(t) || TRAINEE.test(t)) return null;
  if(SENIOR.test(t)) return "senior_manager";
  // A management role is not junior just because its title says "assistant"
  // (Assistant Manager is distinct from a Merchandising Assistant).
  if(MANAGEMENT.test(t)) return "manager";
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
export function extractRequiredYears(description){
  const t = normalize(description).replace(/[–—]/g,"-")
    .replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|un|due|tre|quattro|cinque|sei|sette|otto|nove|dieci|deux|trois|quatre|cinq|dos|tres|cuatro|cinco)\b(?=\s+(?:years?|ann[oi]|ans?|anos?))/g, word => String(WORD_YEARS[word]));
  const patterns = [
    /\b(\d{1,2})\s*(?:-\s*\d{1,2}\s*)?\+?\s*years?(?:['’])?\s+(?:of\s+)?(?:(?:relevant|professional|previous|proven|work|hands-on|practical|solid|buying|merchandising|retail|sales|planning|fashion|industry)\s+)*experience\b/g,
    /\b(\d{1,2})\s*(?:-\s*\d{1,2}\s*)?\+?\s*ann[oi]\s+(?:di\s+)?(?:esperienza|maturat[ia]\s+nel ruolo)\b/g,
    /\b(\d{1,2})\s*(?:-\s*\d{1,2}\s*)?\+?\s*ans?\s+(?:d['’]\s*)?experience\b/g,
    /\b(\d{1,2})\s*(?:-\s*\d{1,2}\s*)?\+?\s*anos?\s+de\s+experiencia\b/g,
    /\b(\d{1,2})\s*(?:-\s*\d{1,2}\s*)?\+?\s*jahr(?:e|en)?\s+berufserfahrung\b/g,
    /\b(?:at least|minimum(?: of)?|min)\s+(\d{1,2})\s*(?:-\s*\d{1,2}\s*)?\+?\s*years?\s+in\s+(?:a |an |the )?(?:similar|comparable|relevant|related|professional)\s+(?:role|position|field)\b/g,
    /\b(?:experience|esperienza|experiencia|berufserfahrung)\s+(?:pregressa\s+|maturata\s+|professionale\s+)?(?:di\s+|de\s+|d['’]\s*)?(?:at least\s+|minimum\s+|almeno\s+|minimo\s+|mindestens\s+)?(\d{1,2})\s*(?:-\s*\d{1,2}\s*)?\+?\s*(?:years?|ann[oi]|ans?|anos?|jahr(?:e|en)?)\b/g
  ];
  let highest = null;
  for(const clause of t.split(/[\n;.!?]+/)){
    if(/\b(preferred|a plus|nice.to.have|desirable|advantage|preferibilmente|preferenziale|gradita|souhaite[e]?|un atout|deseable|von vorteil)\b/.test(clause)) continue;
    for(const pattern of patterns){
      for(const match of clause.matchAll(pattern)){
        const n = Number(match[1]);
        if(n <= 30) highest = highest === null ? n : Math.max(highest,n);
      }
    }
  }
  return highest;
}

export function assessSeniority(title, description){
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
