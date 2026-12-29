// Preferences-only exploration is not a CV match. These checks deliberately
// exclude senior/management roles even if the source incorrectly tagged entry_level.
// Roles that need years of experience, whatever level the source wrote
// ("Store Operations Business Process Owner" was stored as entry_level, 15/12/2026).
export function requiresSeniorExperience(title="",level="",description=""){
 const t=String(title).toLowerCase();
 const intern=/\b(internship|intern|stage|stagiaire|stagista|tirocinio|tirocinante|graduate trainee|trainee|apprendist\w*|praktikum|praktikant(?:in)?|practicas|beca)\b/i.test(t);
 // A title explicitly marked Senior is never early-career, even when an
 // upstream feed also says internship (e.g. an erroneous 'Senior Intern').
 if(/\b(?:senior|sr\.?)\b/i.test(t))return true;
 if(/\b(senior|sr\.?|principal|director|direttore|head of|chief|vice president|vp|lead|leader|manager|responsabile|owner|expert|esperto|supervisor|business partner|people partner|hr partner|talent partner|staff engineer|architect|controller|consultant|coordinatore|coordinator)\b/i.test(t)&&!intern)return true;
 if(!intern&&/\b(?:hr|human resources|talent acquisition|people)\b.{0,45}\bpartner\b/.test(t))return true;
 if(["manager","senior_manager","head_director","mid_level"].includes(String(level)))return true;
 // Years asked in the posting: 2 or more is not for a first job.
 return !intern&&minYearsAsked(description)>=2;
}
export function minYearsAsked(text=""){
 const s=String(text||"").slice(0,8000).toLowerCase();
 let best=0;
 const res=[/(?:at least|minimum(?: of)?|min\.?)\s*(\d{1,2})\s*\+?\s*years?/g,/(\d{1,2})\s*\+?\s*(?:-\s*\d{1,2}\s*)?years?(?:'|’)?\s+(?:of\s+)?(?:relevant\s+|proven\s+|professional\s+|previous\s+|solid\s+)?(?:work\s+)?experience/g,
  /(?:almeno|minimo|min\.?)\s*(\d{1,2})\s*ann[oi]/g,/(\d{1,2})\s*\+?\s*(?:-\s*\d{1,2}\s*)?ann[oi]\s+(?:di\s+)?(?:esperienza|maturat|nel ruolo)/g,
  /esperienza\s+(?:pregressa\s+|maturata\s+|consolidata\s+)?(?:di\s+)?(?:almeno\s+)?(\d{1,2})\s*ann[oi]/g];
 for(const re of res)for(const m of s.matchAll(re)){const n=Number(m[1]);if(n>best&&n<=20)best=n}
 return best;
}
export function safeWithoutCvJob(job,primaryRoles=[],userSeniority="entry_level"){
 if(!job||!Array.isArray(primaryRoles)||!primaryRoles.includes(job.role_family))return false;
 if(requiresSeniorExperience(job.canonical_title,job.seniority,job.description)||minYearsAsked(job.description)>=2)return false;
 const years=Number(job.metadata?.hard_requirements?.min_years_experience);
 if(job.metadata?.hard_requirements?.min_years_experience!==null &&
    job.metadata?.hard_requirements?.min_years_experience!==undefined &&
    Number.isFinite(years)&&years>=2)return false;
 const level=String(job.seniority||"");
 if(!["internship","trainee","assistant","entry_level","junior"].includes(level))return false;
 if(userSeniority==="internship"&&level==="junior"&&
   !/\b(junior|assistant|trainee|graduate)\b/i.test(job.canonical_title||""))return false;
 if(String(job.description||"").trim().length<250)return false;
 return /^https:\/\/[^/\s]+/i.test(String(job.primary_apply_url||""));
}
// A short description is NOT a CV match. Within the existing, bounded
// exploration query we may still show an explicitly early-career official
// vacancy as preliminary, never an unknown-level "entry_level" placeholder.
export function safePreliminaryJob(job,primaryRoles=[]){
 if(!job||!Array.isArray(primaryRoles)||!primaryRoles.includes(job.role_family))return false;
 const title=String(job.canonical_title||"");
 if(String(job.description||"").trim().length>=250)return false;
 if(!/\b(?:internship|intern|stagiaire|stage|stagista|tirocinio|tirocinante|trainee|apprentice|apprendist\w*|praktikum|praktikant(?:in)?|practicas|beca|junior|jr|assistant|assistente)\b/i.test(title))return false;
 if(requiresSeniorExperience(title,job.seniority,job.description)||minYearsAsked(job.description)>=2)return false;
 if(/\b(?:visual|visuel) merchandis|merchandis(?:ing|er)? visuel/i.test(title)&&job.role_family!=="Visual Merchandising")return false;
 if(/\b(?:staff engineer|people partner|hr partner|talent partner)\b/i.test(title))return false;
 const years=job.metadata?.hard_requirements?.min_years_experience;
 if(years!=null&&Number.isFinite(Number(years))&&Number(years)>=2)return false;
 return /^https:\/\/[^/\s]+/i.test(String(job.primary_apply_url||""));
}

// Only the new evidence-based version gets a bounded ranking adjustment;
// user preferences, learned feedback and freshness keep their existing weight.
export function evidenceRankBoost(row={}){
 const score=Number(row.match_score);
 if(row.noCv||row.exploratory||row.model_version!=="cv-evidence-v3"||row.match_score==null||!Number.isFinite(score))return 0;
 return Math.max(0,Math.min(6,(score-70)/5));
}

// Career goals are user-declared. Curated global brand leads are not personally
// relevant unless the area is explicitly in the member's professional targets.
export const areaKeys={
 "Merchandising":/\bmerchandis(?:e|ing)?\b/i,
 "Buying":/\bbuy(?:er|ing)?\b/i,
 "Planning & Allocation":/\b(planning|allocation)\b/i,
 "Retail & Retail Operations":/\bretail\b|\bstore operations\b/i,
 "E-commerce & Digital":/\be-?commerce\b|\bdigital\b/i,
 "Product Management & Development":/\bproduct\b|\bprodotto\b/i,
 "Production & Sourcing":/\bproduction\b|\bsourcing\b|\bmanufacturing\b/i,
 "Wholesale & Commercial":/\bwholesale\b|\bcommercial\b/i,
 "Marketing & Brand":/\bmarketing\b|\bbrand management\b/i,
 "PR, Communications & Events":/\b(pr|communication|events?|press)\b/i,
 "CRM & Clienteling":/\bcrm\b|\bclienteling\b/i,
 "Visual Merchandising":/\bvisual merchandis/i,
 "Supply Chain & Logistics":/\b(supply chain|logistic)\b/i,
 "Design & Creative":/\b(design|creative)\b/i,
 "Data & Analytics":/\b(data|analytics|business intelligence)\b/i,
 "Strategy & Project Management":/\b(strategy|project management)\b/i,
 "HR & Talent":/\b(hr|human resources|people operations|talent|recruiting)\b/i,
 "Finance & Legal":/\b(finance|legal|accounting)\b/i,
 "Sustainability":/\b(sustainab|esg)\b/i,
 "Technology":/\b(technology|software|engineering)\b/i
};
export function outreachLeadForTargets(lead,primaryRoles=[]){
 if(!lead||!primaryRoles?.length)return false;
 const area=String(lead.area||"");
 if(!area||/^(da valutare|general|unknown)/i.test(area))return false;
 return primaryRoles.some(role=>areaKeys[role]?.test(area)===true);
}
export function filterOutreachForMember(leads=[],primaryRoles=[]){
 return (Array.isArray(leads)?leads:[]).filter(lead=>outreachLeadForTargets(lead,primaryRoles));
}

// Store-floor selling roles (beauty advisor, sales associate, client advisor,
// cashier, stockroom…). "Retail" in HUNT means head-office retail work
// (retail merchandising, planning, operations), so these are not recommended
// unless the person explicitly chose in-store sales.
const STORE_FLOOR = /\b(beauty advisor|beauty consultant|make[- ]?up artist|sales (associate|assistant|advisor|consultant|specialist|ambassador)|client (advisor|adviser|associate|consultant)|style advisor|fashion advisor|product advisor|vendeur|vendeuse|conseill[eè]re? de vente|conseiller|addett[oa] (alle )?vendit|commess[oa]|cassier|cashier|stock(room)? (associate|assistant)|stockroom|magazziniere|keyholder|key holder|team (member|leader)|shop assistant|store assistant|retail assistant|visual merchandiser associate|personal shopper|welcomist|runner|(assistant |deputy )?store manager|department manager|boutique manager|floor manager|responsabile (di )?(negozio|punto vendita)|store director)\b/i;
export function isStoreFloorRole(title = "") {
  return STORE_FLOOR.test(String(title));
}
export function wantsStoreFloor(personalization = {}, roles = []) {
  return (roles || []).some((r) => /vendita in negozio|store sales/i.test(String(r)));
}
