// Conservative multilingual extraction: mandatory languages only, not a claim
// about proficiency or a substitute for reading the employer's full posting.
const normalize=value=>String(value??"").normalize("NFD").replace(/\p{M}/gu,"").replace(/ß/g,"ss").toLowerCase();
const NAMES={
 italian:"italian(?:o|a|i|e|os|as)?|italien(?:ne|nes|s)?|italienisch(?:e[snmr]?)?(?:kenntnisse)?",
 english:"english|ingles(?:e|i|a|as|es)?|anglais(?:e|es)?|englisch(?:e[snmr]?)?(?:kenntnisse)?",
 french:"french|frances(?:e|i|a|as|es)?|francais(?:e|es)?|franzosisch(?:e[snmr]?)?(?:kenntnisse)?",
 german:"german|tedesc(?:o|a|hi|he)|deutsch(?:e[snmr]?)?(?:kenntnisse)?|allemand(?:e|es|s)?|aleman(?:a|es|as)?",
 spanish:"spanish|spagnol(?:o|a|i|e)|espanol(?:a|es|as)?|espagnol(?:e|es|s)?|spanisch(?:e[snmr]?)?(?:kenntnisse)?",
 chinese:"chinese|mandarin|cines(?:e|i)|chinois(?:e|es)?|chinesisch(?:e[snmr]?)?(?:kenntnisse)?|chino(?:s|a|as)?",
 arabic:"arabic|arab(?:o|a|i|e)|arabe(?:s)?|arabisch(?:e[snmr]?)?(?:kenntnisse)?",
 russian:"russian|russ(?:o|a|i|e)|russe(?:s)?|russisch(?:e[snmr]?)?(?:kenntnisse)?",
 portuguese:"portuguese|portogh(?:ese|esi)|portug(?:ais|aise|aises|ues|uesa|ueses|uesas)|portugiesisch(?:e[snmr]?)?(?:kenntnisse)?",
 japanese:"japanese|giappones(?:e|i)|japonais(?:e|es)?|japones(?:a|es|as)?|japanisch(?:e[snmr]?)?(?:kenntnisse)?"
};
const LABELS=Object.keys(NAMES);
const NAME="\\b(?:"+Object.values(NAMES).join("|")+")\\b";
const CONNECT="\\s*(?:,\\s*(?:and|e|et|und|y|or|o|ou|oder)?\\s*|[-–]?\\s*\\b(?:and|e|et|und|y|or|o|ou|oder)\\b\\s*|[/&+])\\s*";
const ARTICLE="(?:(?:of(?: the)?|the|del|della|dello|dei|degli|delle|di|de(?: la| los| las)?|du|des|der|den|von|el|la)\\s+|(?:dell|de l|l|d)['’]\\s*)?";
// matchAll clones a global regex, so these module-scoped expressions retain
// their initial lastIndex and do not need compiling inside every clause.
const ANY_NAME=new RegExp(NAME);
const GROUPS=new RegExp(NAME+"(?:"+CONNECT+ARTICLE+NAME+")*","g");
const NAMES_RE=new RegExp(NAME,"g");
const TYPE_RE=new Map(LABELS.map(k=>[k,new RegExp("^(?:"+NAMES[k]+")$")]));
const types=phrase=>[...phrase.matchAll(NAMES_RE)].map(m=>LABELS.find(k=>TYPE_RE.get(k).test(m[0]))).filter(Boolean);
const ALTERNATIVE=/\b(?:or|o|ou|oder)\b|\//;
const SPLIT=/[,;]|\b(?:and|e|et|und|y|but|ma|mais|aber|pero|while|mentre|jedoch|cependant|sin embargo)\b/;
const NEGATIVE=/\b(?:not\s+(?:required|mandatory|essential|necessary)|(?:do|does)\s+not\s+require|no\s+(?:need\s+for|knowledge\s+of|fluency\s+in|command\s+of|proficiency\s+in)|non\s+(?:e\s+)?(?:richiest[oaie]|obbligator\w*|necessari\w*)|(?:pas|non)\s+(?:requis\w*|obligatoire\w*|necessaire\w*)|nicht\s+(?:erforderlich|notwendig|zwingend|vorausgesetzt)|kein\w*\s+(?:voraussetzung|erfordernis)|no\s+(?:es\s+)?(?:requerid\w*|obligatori\w*|necesari\w*)|no\s+se\s+requiere)\b/;
const OPTIONAL=/\b(?:plus|prefer(?:red|able|ably|ibil\w*|it\w*)?|preferred|desirab\w*|nice\s+to\s+have|advantage|asset|facoltativ\w*|gradit\w*|apprezzat\w*|titolo\s+preferenziale|un\s+vantaggio|apprecie\w*|souhaitable\w*|atout|optionnel\w*|von\s+vorteil|wunschenswert\w*|idealerweise|optional\w*|valorable\w*|deseable\w*|se\s+valorara|ventaja)\b/;
// Explicit obligation / proficiency, not a bare mention of a language.
const HARD=/\b(?:required|mandatory|essential|compulsory|needed|a\s+must|must\s+(?:have|be|speak|possess)|require(?:s|d)|richiest[oaie]|obbligator\w*|necessari\w*|indispensab\w*|requis(?:e|es|s)?|obligatoire\w*|exig\w*|erforderlich\w*|vorausgesetzt|zwingend\w*|voraussetzung\w*|requerid\w*|obligatori\w*|imprescindibl\w*|se\s+requiere|requisito\s+indispensable)\b/;
const LEVEL=/\b(?:fluent\w*|fluency|fluen(?:te|ti|za|cia)|native(?:\s+speaker)?|mother\s+tongue|madrelingua|excellent\s+(?:command|knowledge|proficiency)|good\s+(?:command|knowledge)|professional\s+(?:working\s+)?proficiency|excellent\s+(?:verbal\s+and\s+written|written\s+and\s+verbal)\s+communication\s+skills|proficien\w*|ottim\w*\s+conoscenza|buon\w*\s+conoscenza|padronanza|maitrise|courant\w*|bilingue\w*|excellente?\s+connaissance|tres\s+bonne\s+connaissance|tres\s+bonnes\s+competences\s+linguistiques|fundiert\w*|fliessend\w*|verhandlungssicher\w*|sehr\s+gut\w*|gut\w*\s+kenntnisse|dominio|nivel\s+avanzado|buen\w*\s+conocimiento|excelente\s+(?:dominio|conocimiento)|[abc][12])\b/;
const contextBefore=(text,hasPrevious)=>hasPrevious?(text.slice(-100).split(SPLIT).at(-1)||""):text.slice(-100);
const contextAfter=(text,hasNext)=>hasNext?(text.slice(0,100).split(SPLIT)[0]||""):text.slice(0,100).split(/[,;]/)[0];
// A qualification must attach to the language: "Italian fashion house seeks
// fluent English" must never turn the nationality of the brand into a requirement.
const LINK=new Set("in of the a an language languages skills skill business speaker speakers speaking written spoken oral and or at is are be being as for with to proficiency level command knowledge conoscenza competenze required languages known della del dell dello dei degli delle di lingua lingue l d e un una una buona ottima scritto scritta parlato parlata sia de du des la le les en et un une niveau langue langues est sont oral ecrit orale escrito hablada hablado tanto como y el los las idioma idiomas es son im ist sind auf der den und kenntnisse sprache sprachen m w d".split(" "));
function closeGap(gap){
 const words=gap.match(/[a-z0-9]+/g)||[];
 return words.length<=9&&words.every(w=>LINK.has(w));
}
const ATTACH_RE=new Map([[HARD,new RegExp(HARD.source,"g")],[LEVEL,new RegExp(LEVEL.source,"g")]]);
function attached(text,pattern,side){
 const matches=[...text.matchAll(ATTACH_RE.get(pattern))];
 return matches.some(m=>closeGap(side==="before"?text.slice(m.index+m[0].length):text.slice(0,m.index)));
}
export function requiredLanguages(description){
 const found=new Set();
 // Do not carry "required" or "preferred" between unrelated bullets/sentences.
 const normalized=normalize(description);
 if(!ANY_NAME.test(normalized))return [];
 for(const clause of normalized.split(/[.!?;\n\r•]+/)){
   const list=[...clause.matchAll(GROUPS)];
   for(let i=0;i<list.length;i++){
     const g=list[i],start=g.index,end=start+g[0].length;
     if(ALTERNATIVE.test(g[0]))continue; // either language may suffice
     const prev=list[i-1],next=list[i+1];
     const before=contextBefore(clause.slice(prev?prev.index+prev[0].length:0,start),Boolean(prev));
     const after=contextAfter(clause.slice(end,next?next.index:undefined),Boolean(next));
     const optionalBefore=NEGATIVE.test(before)||OPTIONAL.test(before)||/\b(?:no|without|senza|sans|kein\w*)\s*$/.test(before);
     const optionalAfter=NEGATIVE.test(after)||OPTIONAL.test(after);
     const requiredBefore=[HARD,LEVEL].some(re=>attached(before,re,"before"));
     const requiredAfter=[HARD,LEVEL].some(re=>attached(after,re,"after"));
     if(optionalBefore||optionalAfter){
       // A comma can separate independent qualifications: "fluent Italian
       // and English, French desirable". Do not promote the optional tail.
       // With no explicit independent marker, leave the group unclassified.
       const comma=optionalAfter?g[0].lastIndexOf(","):g[0].indexOf(",");
       if(comma>=0&&!optionalBefore&&optionalAfter&&requiredBefore){
         for(const lang of types(g[0].slice(0,comma)))found.add(lang);
       }else if(comma>=0&&optionalBefore&&!optionalAfter&&requiredAfter){
         for(const lang of types(g[0].slice(comma+1)))found.add(lang);
       }
       continue;
     }
     // An explicit language-level statement inside the job description is
     // treated as a requirement, unless optional/negated.
     if(!requiredBefore&&!requiredAfter)continue;
     for(const lang of types(g[0]))found.add(lang);
   }
 }
 // Stable order keeps analysis digests and database writes deterministic.
 return LABELS.filter(l=>found.has(l));
}

const NOT_SPOKEN=/\b(?:no\s+(?:knowledge|experience)|not\s+spoken|do\s+not\s+speak|cannot\s+speak|non\s+(?:parlo|conosco|possiedo)|nessuna\s+conoscenza|je\s+ne\s+parle\s+pas|no\s+hablo|spreche\s+kein\w*|none|aucun\w*|nessun\w*)\b/;
export function documentedLanguages(values){
 const found=new Set();
 for(const entry of Array.isArray(values)?values:[]){
   const text=normalize(typeof entry==="string"?entry:[entry?.name,entry?.language,entry?.level].filter(Boolean).join(" "));
   for(const clause of text.split(/[;\n\r]+/)){
     if(NOT_SPOKEN.test(clause)||new RegExp("^\\s*(?:no|without|senza|sans|kein\\w*)\\s+"+NAME).test(clause))continue;
     for(const lang of types(clause))found.add(lang);
   }
 }
 return [...found];
}
