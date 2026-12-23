// Which phone notifications one person should receive now. Pure function, no
// network: the Edge Function reads the data, this decides, the function sends.
// Rules: only what the person chose in Profilo; never the same notification
// twice (keys in notification_log); at most 3 per run; candidature first.

// The same rules as the app (one source): sectors and kinds of work the person
// chose to avoid in «Conosciamoci» never reach the phone either.
import { avoidedSector, avoidedByTraits } from "../../../../hunt2-preview/member-preferences.mjs";
import { localityTerms, placeInText, normalizePlace } from "../../../../hunt2-preview/locality.mjs";

export const KINDS = ["applications", "jobs", "news", "brands"];
const DAY = 86400000, HOUR = 3600000, CLOCK_SKEW = 5 * 60000;
const INTERVIEW = new Set(["first_interview", "second_interview", "assessment", "final_interview"]);
const STEP_LABEL = { first_interview: "Primo colloquio", second_interview: "Secondo colloquio", assessment: "Prova pratica", final_interview: "Colloquio finale" };

export function romeDay(ms) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));
}
const romeTime = (ms) => new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", hour: "2-digit", minute: "2-digit" }).format(new Date(ms));
// Compare local calendar dates rather than assuming a 30-hour window means tomorrow.
export const romeCalendarDaysApart = (before, after) => Math.round((Date.parse(romeDay(after)) - Date.parse(romeDay(before))) / DAY);
const relativeDay = (before, after) => ({0:"oggi",1:"domani",2:"dopodomani"}[romeCalendarDaysApart(before,after)] || "alla data indicata");
export const wants = (prefs = {}, kind) => prefs?.[kind] !== false;

// Shared aliases, including an explicit opt-in Lugano/Ticino area.
export const cityWords = localityTerms;

function applicationNotices(apps, now) {
  const out = [];
  for (const a of apps || []) {
    const m = a.metadata || {}, who = [a.brand, a.role].filter(Boolean).join(" · ") || "la tua candidatura";
    const stepAt = Date.parse(m.step_at || ""), next = Date.parse(a.next_action_at || "");
    if (m.step === "outcome") continue;
    if (INTERVIEW.has(m.step) && Number.isFinite(stepAt) && stepAt > now && stepAt - now <= 30 * HOUR) {
      const when = relativeDay(now,stepAt);
      out.push({ key: "int:" + a.id + ":" + m.step_at, kind: "applications", urgency: 0, dueAt: stepAt, title: (STEP_LABEL[m.step] || "Colloquio") + " " + when + " alle " + romeTime(stepAt),
        body: who + ". Rileggi il dossier e prepara due domande da fare tu.", view: "applications" });
    } else if (INTERVIEW.has(m.step) && Number.isFinite(stepAt) && stepAt <= now && now - stepAt <= 2 * DAY && !m.thanked) {
      out.push({ key: "ty:" + a.id + ":" + m.step_at, kind: "applications", urgency: 2, dueAt: stepAt, title: "Manda il ringraziamento",
        body: "Dopo il colloquio per " + who + ": il messaggio è già pronto in Candidature.", view: "applications" });
    } else if (m.step === "offer" && m.next_action_kind === "deadline" && Number.isFinite(next) && next > now && next - now <= 30 * HOUR) {
      out.push({ key: "offer:" + a.id + ":" + a.next_action_at, kind: "applications", urgency: 1, dueAt: next, title: "Rispondi all’offerta entro " + relativeDay(now,next), body: who + ".", view: "applications" });
    } else if (m.next_action_kind === "follow_up" && Number.isFinite(next) && next <= now && (!m.step || m.step === "applied")) {
      out.push({ key: "fu:" + a.id + ":" + a.next_action_at, kind: "applications", urgency: 3, dueAt: next, title: "È il momento del sollecito",
        body: "Nessuna risposta da " + (a.brand || "l’azienda") + ": in Candidature trovi il messaggio già scritto.", view: "applications" });
    }
  }
  // Keep imminent interviews ahead of overdue follow-ups even when DB rows are ordered by application creation date.
  return out.sort((a,b) => a.urgency-b.urgency || (a.urgency === 0 || a.urgency === 1 ? a.dueAt-b.dueAt : b.dueAt-a.dueAt))
    .map(({urgency,dueAt,...notice}) => notice);
}

export function planNotifications({ apps = [], matches = [], news = [], brands = [], prefs = {}, cities = [], avoidSectors = [], avoidTraits = [], sent = new Set(), now = Date.now(), max = 3 } = {}) {
  const day = romeDay(now), out = [];
  const fresh = (n) => !sent.has(n.key);
  if (wants(prefs, "applications")) out.push(...applicationNotices(apps, now).filter(fresh));

  // New offers for you: once a day, the best matches never notified before.
  if (wants(prefs, "jobs") && !sent.has("jobs:" + day)) {
    const top = (matches || []).filter((m) => m.match_score >= 70 && !sent.has("job:" + m.job_id)
        && !avoidedSector({ canonical_title: m.title }, m.brand, avoidSectors) && !avoidedByTraits({ canonical_title: m.title }, avoidTraits))
      .sort((a, b) => b.priority_score - a.priority_score || b.match_score - a.match_score).slice(0, 3);
    if (top.length) out.push({ key: "jobs:" + day, kind: "jobs", extraKeys: top.map((m) => "job:" + m.job_id),
      title: top.length === 1 ? "Una nuova offerta per te" : top.length + " nuove offerte per te",
      body: top.map((m) => [m.brand, m.title].filter(Boolean).join(" · ")).join("; "), view: "opportunities" });
  }

  // Fashion News: once a day, a fresh headline about the person's cities if there is one.
  if (wants(prefs, "news") && !sent.has("news:" + day)) {
    const words = cityWords(cities);
    const recent = (news || []).filter((n) => {
      const age = now - Date.parse(n.published_at);
      return n.title && Number.isFinite(age) && age >= -CLOCK_SKEW && age <= 30 * HOUR && !sent.has("newsitem:" + n.id);
    })
      .sort((a, b) => Date.parse(b.published_at) - Date.parse(a.published_at));
    const local = recent.find((n) => placeInText(n.title, words));
    const pick = local || recent[0];
    if (pick) out.push({ key: "news:" + day, kind: "news", extraKeys: ["newsitem:" + pick.id], title: local ? "Fashion News dalle tue città" : "Fashion News di oggi", body: String(pick.title).slice(0, 140), view: "radar" });
  }

  // Brand da contattare: a new commercial move in one of the person's cities.
  if (wants(prefs, "brands")) {
    const words = cityWords(cities);
    for (const b of brands || []) {
      const last = Math.max(...(b.signals || []).map((s) => Date.parse(s.date))
        .filter((at) => Number.isFinite(at) && at <= now), -Infinity);
      const inCity = (b.cities || []).some((c) => words.includes(normalizePlace(c)) || cityWords([c]).some((w) => words.includes(w)));
      if (!inCity || !(now - last <= 4 * DAY) || sent.has("brand:" + b.key) || avoidedSector({}, b.brand, avoidSectors)) continue;
      const signal = (b.signals || []).find((s) => Date.parse(s.date) === last);
      out.push({ key: "brand:" + b.key, kind: "brands", title: "Un brand da contattare: " + b.brand, body: (signal?.description || "Un nuovo sviluppo commerciale") + " Apri HUNT per capire perché scrivergli.", view: "outreach" });
      break;
    }
  }
  return out.slice(0, max);
}
