// Applications as an agenda: stages, next steps, a month calendar and phone
// calendar files (.ics). Pure functions; the page only renders their output.

export const STAGES = [
  ["preparing", "Da preparare"],
  ["applied", "Inviata"],
  ["follow_up", "Da sollecitare"],
  ["interview", "Colloquio"],
  ["offer", "Offerta"],
  ["closed", "Chiusa"],
];
export const STAGE_LABEL = Object.fromEntries(STAGES);
export const ACTIONS = [
  ["follow_up", "Sollecito"],
  ["interview", "Colloquio"],
  ["deadline", "Scadenza"],
  ["other", "Promemoria"],
];
export const ACTION_LABEL = Object.fromEntries(ACTIONS);
export const FOLLOW_UP_DAYS = 12;

// The real path of a selection. The database keeps a coarse status; the exact
// step lives in metadata.step.
export const STEPS = [
  ["applied", "Candidatura inviata"],
  ["first_interview", "Primo colloquio"],
  ["second_interview", "Secondo colloquio"],
  ["assessment", "Prova o case study"],
  ["final_interview", "Colloquio finale"],
  ["offer", "Offerta"],
  ["outcome", "Esito"],
];
export const STEP_LABEL = Object.fromEntries(STEPS);
const INTERVIEWS = new Set(["first_interview", "second_interview", "assessment", "final_interview"]);
export const isInterviewStep = (step) => INTERVIEWS.has(step);
export function stepOf(app) {
  const s = String(app?.status || "");
  // The persisted selection outcome is authoritative. Older records may retain
  // metadata.step="interview" after the status has already been closed.
  if (s === "rejected" || s === "closed") return "outcome";
  const m = app?.metadata?.step;
  if (STEP_LABEL[m]) return m;
  if (s === "interview") return "first_interview";
  if (s === "offer") return "offer";
  return "applied";
}
export function statusForStep(step, outcome = "") {
  if (isInterviewStep(step)) return "interview";
  if (step === "offer") return "offer";
  if (step === "outcome") return outcome === "rejected" ? "rejected" : "closed";
  return "applied";
}
// Only what the person chose: old automatic "preparing" rows stay hidden.
export function visibleInAgenda(app) {
  return app?.status !== "preparing" || app?.metadata?.user_selected === true;
}
// Suggest a message only when due. A sent follow-up must not reappear
// immediately on refresh: the UI schedules its next reminder seven days later.
export function suggestedMessage(app, now = Date.now()) {
  const step = stepOf(app), DAYms = 86400000;
  const at = Date.parse(app?.metadata?.step_at || app?.next_action_at || "");
  const history = Array.isArray(app?.metadata?.history) ? app.metadata.history : [];
  const recentFollowUp = history.filter(h =>
    (h.sent === "follow_up_interview" || h.sent === "follow_up_application") &&
    Number.isFinite(Date.parse(h.at || "")) && Date.parse(h.at) <= now
  ).reduce((latest, h) => Math.max(latest, Date.parse(h.at)), -Infinity);
  const next = Date.parse(app?.next_action_at || "");
  const followUpReady = !Number.isFinite(recentFollowUp) ||
    (Number.isFinite(next) && next > recentFollowUp
      ? now >= next
      : now - recentFollowUp >= 7 * DAYms);
  if (isInterviewStep(step) && Number.isFinite(at) && at <= now) {
    const age = (now - at) / DAYms;
    if (age <= 2 && !app?.metadata?.thanked) return "thank_you";
    if (age >= 6 && followUpReady) return "follow_up_interview";
  }
  if (step === "applied" && app?.applied_at && (now - Date.parse(app.applied_at)) / DAYms >= FOLLOW_UP_DAYS && followUpReady) return "follow_up_application";
  return null;
}

const DAY = 86400000;
const valid = (iso) => Number.isFinite(Date.parse(iso || ""));

// Database status -> stage shown (rejected and closed are both "Chiusa").
export function stageOf(app) {
  const s = String(app?.status || "");
  if (s === "rejected" || s === "closed") return "closed";
  return STAGE_LABEL[s] ? s : "applied";
}

// A follow-up 12 days after sending, at 10:00 local time.
export function suggestedFollowUp(appliedIso, days = FOLLOW_UP_DAYS) {
  const d = new Date(valid(appliedIso) ? appliedIso : Date.now());
  d.setDate(d.getDate() + days);
  d.setHours(10, 0, 0, 0);
  return d.toISOString();
}

// What to save when the person marks a position as sent.
export function appliedPayload(nowIso = new Date().toISOString(), existingMeta = {}) {
  return {
    status: "applied",
    applied_at: nowIso,
    next_action_at: suggestedFollowUp(nowIso),
    metadata: { ...existingMeta, next_action_kind: "follow_up", history: [...(existingMeta.history || []), { at: nowIso, status: "applied" }] },
  };
}

// Read the next real action. Older application records sometimes keep their
// interview date only in metadata.step_at (without next_action_at). Never
// re-introduce an action explicitly marked done by the person.
export function nextAgendaAction(app = {}) {
  if (stageOf(app) === "closed") return null;
  const saved = app.next_action_at;
  if (valid(saved)) return {at:saved,kind:app.metadata?.next_action_kind || (isInterviewStep(stepOf(app)) ? "interview" : "other")};
  if (isInterviewStep(stepOf(app)) && valid(app.metadata?.step_at)) {
    const markedDone=(app.metadata?.history || []).some(h=>h.done==="interview" && Date.parse(h.at || "") >= Date.parse(app.metadata.step_at));
    if (!markedDone) return {at:app.metadata.step_at,kind:"interview"};
  }
  return null;
}

// One agenda item per application with a dated next step.
export function agendaItems(apps = [], now = Date.now()) {
  const out = [];
  for (const app of apps || []) {
    const next=nextAgendaAction(app);
    if (!next) continue;
    const at=Date.parse(next.at);
    out.push({
      app,at:next.at,kind:next.kind,
      overdue:at < now - DAY / 24,
      soon:at >= now && at - now <= 7 * DAY,
    });
  }
  return out.sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));
}

// Every dated moment: sending and the next step.
export function calendarEvents(apps = []) {
  const out = [];
  for (const app of apps || []) {
    if (valid(app.applied_at)) out.push({app,at:app.applied_at,kind:"sent"});
    const next=nextAgendaAction(app);
    if (next) out.push({app,at:next.at,kind:next.kind});
  }
  return out;
}

const localKey = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");

// Month grid starting on Monday: weeks x 7 days, each with its events.
export function monthGrid(year, month, events = []) {
  const first = new Date(year, month, 1);
  const offset = (first.getDay() + 6) % 7;
  const start = new Date(year, month, 1 - offset);
  const byDay = new Map();
  for (const e of events) {
    const k = localKey(new Date(e.at));
    if (!byDay.has(k)) byDay.set(k, []);
    byDay.get(k).push(e);
  }
  const weeks = [];
  for (let w = 0; w < 6; w++) {
    const days = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + w * 7 + i);
      days.push({ key: localKey(d), day: d.getDate(), inMonth: d.getMonth() === month, events: byDay.get(localKey(d)) || [] });
    }
    if (w >= 4 && !days.some((d) => d.inMonth)) break;
    weeks.push(days);
  }
  return weeks;
}
export const dayKey = localKey;

// Phone/computer calendar file for one step (RFC 5545, 30-minute slot).
export function icsFor({ title, at, description = "", url = "" }, nowIso = new Date().toISOString()) {
  const stamp = (iso) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const escape = (v) => String(v || "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
  const end = new Date(Date.parse(at) + 30 * 60000).toISOString();
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//HUNT//Agenda candidature//IT", "CALSCALE:GREGORIAN", "BEGIN:VEVENT",
    "UID:" + stamp(at) + "-" + Math.abs(hash(title + at)) + "@hunt",
    "DTSTAMP:" + stamp(nowIso), "DTSTART:" + stamp(at), "DTEND:" + stamp(end),
    "SUMMARY:" + escape(title), description ? "DESCRIPTION:" + escape(description) : null, url ? "URL:" + escape(url) : null,
    "BEGIN:VALARM", "TRIGGER:-PT60M", "ACTION:DISPLAY", "DESCRIPTION:" + escape(title), "END:VALARM",
    "END:VEVENT", "END:VCALENDAR",
  ].filter(Boolean).join("\r\n") + "\r\n";
}
function hash(s) { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return h; }

// Each application as a diary: every step done, with its date, oldest first.
export function timelineOf(app = {}) {
  const out = [];
  const seen = new Set();
  const push = (at, label, detail = "") => {
    if (!Number.isFinite(Date.parse(at || ""))) return;
    const key = label + "|" + String(at).slice(0, 10);
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ at, label, detail });
  };
  if (app.applied_at) push(app.applied_at, "Candidatura inviata");
  for (const h of app.metadata?.history || []) {
    if (h.sent === "thank_you") push(h.at, "Ringraziamento inviato");
    else if (h.sent) push(h.at, "Sollecito inviato");
    else if (h.step && h.step !== "applied" && h.step_at) push(h.step_at, STEP_LABEL[h.step] || "Colloquio", app.metadata?.contact_name ? "con " + app.metadata.contact_name : "");
    else if (h.outcome) push(h.at, { accepted: "Offerta accettata", declined: "Offerta rifiutata", rejected: "Esito negativo", withdrawn: "Ritiro dalla selezione" }[h.outcome] || "Selezione conclusa");
  }
  return out.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

// The one thing to do now, in plain words, and the button that does it.
export function nowStep(app = {}, now = Date.now()) {
  const DAYms = 86400000, step = stepOf(app);
  const at = Date.parse(app.metadata?.step_at || "");
  const short = (ms) => new Date(ms).toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" });
  if (app.status === "preparing") return { text: "Prepara CV e messaggio dal dossier e invia la candidatura.", action: "sent", label: "L’ho inviata" };
  if (step === "outcome") return { text: "Selezione conclusa. Tieni gli appunti: ti serviranno per le prossime.", action: null };
  if (step === "offer") return { text: "Hai un’offerta: valuta con calma e rispondi entro la scadenza.", action: "outcome", label: "Segna la tua decisione" };
  if (isInterviewStep(step)) {
    if (Number.isFinite(at) && at > now) return { text: "Il tuo " + (STEP_LABEL[step] || "colloquio").toLowerCase() + " è " + short(at) + ". Rileggi dossier e annuncio, e prepara due domande da fare tu.", action: "ics", label: "Aggiungi al calendario" };
    const msg = suggestedMessage(app, now);
    if (msg === "thank_you") return { text: "Colloquio fatto: oggi o domani manda due righe di ringraziamento. Ti ho preparato il messaggio.", action: "message", kind: "thank_you", label: "Scrivi il ringraziamento" };
    if (msg === "follow_up_interview") return { text: "Nessuna risposta dopo il colloquio: è il momento di un sollecito gentile.", action: "message", kind: "follow_up_interview", label: "Scrivi il sollecito" };
    const when = Number.isFinite(at) ? at + 6 * DAYms : null;
    return { text: "Aspetta l’esito." + (when ? " Se non ti scrivono, " + short(when) + " ti preparo il sollecito." : ""), action: "outcome", label: "Com’è andata?" };
  }
  // Sent, waiting.
  const msg = suggestedMessage(app, now);
  if (msg === "follow_up_application") return { text: "Sono passati più di 12 giorni dall’invio: è il momento di un sollecito gentile.", action: "message", kind: "follow_up_application", label: "Scrivi il sollecito" };
  const sentFollow = (app.metadata?.history || []).some((h) => h.sent && h.sent !== "thank_you");
  const next = Date.parse(app.next_action_at || "");
  return { text: sentFollow ? "Sollecito inviato: aspetta la risposta." + (Number.isFinite(next) ? " " + short(next).charAt(0).toUpperCase() + short(next).slice(1) + " ti ricordo di riprovare." : "")
    : "Candidatura inviata: aspetta la risposta." + (Number.isFinite(next) ? " Se non ti scrivono, " + short(next) + " ti preparo il sollecito." : ""), action: "next", label: "Ho un colloquio" };
}

// "Cosa è successo?": the ready answers for each step, so the person only taps.
// Each choice maps to an existing action: do (sent/message/ics/details) or
// outcome (a next step, which asks its date, or a final result).
const NEXT_INTERVIEW = { first_interview: "second_interview", second_interview: "final_interview", assessment: "final_interview" };
export function quickChoices(app = {}, now = Date.now()) {
  const step = stepOf(app), at = Date.parse(app.metadata?.step_at || "");
  if (app.status === "preparing") return [{ label: "Ho inviato la candidatura", do: "sent", primary: true }];
  if (step === "outcome") return [];
  if (step === "offer") return [{ label: "Ho accettato", outcome: "accepted", primary: true }, { label: "Ho rifiutato", outcome: "declined" }];
  if (isInterviewStep(step)) {
    if (Number.isFinite(at) && at > now) return [
      { label: "Aggiungi al calendario del telefono", do: "ics", primary: true },
      { label: "Prendi appunti per il colloquio", do: "details" },
    ];
    const out = [];
    if (!app.metadata?.thanked) out.push({ label: "Scrivi il ringraziamento", do: "message", kind: "thank_you", primary: true });
    if (NEXT_INTERVIEW[step]) out.push({ label: "Mi hanno chiamato per un altro colloquio", outcome: NEXT_INTERVIEW[step] });
    out.push({ label: "Ho ricevuto un’offerta", outcome: "offer" }, { label: "Mi hanno detto di no", outcome: "rejected" });
    if (app.metadata?.thanked) out.push({ label: "Nessuna risposta: scrivi un sollecito", do: "message", kind: "follow_up_interview" });
    return out;
  }
  return [
    { label: "Mi hanno chiamato per un colloquio", outcome: "first_interview", primary: true },
    { label: "Mi hanno detto di no", outcome: "rejected" },
    { label: "Nessuna risposta: scrivi un sollecito", do: "message", kind: "follow_up_application" },
  ];
}

// A candidatura added by hand (applied outside HUNT): no job row, brand and role in metadata.
export function manualApplication({ brand = "", role = "", city = "", appliedDay = "" } = {}, nowIso = new Date().toISOString()) {
  const b = String(brand).trim(), r = String(role).trim();
  if (!b || !r) return { error: "Scrivi il brand e il ruolo." };
  let sent = nowIso;
  if (appliedDay) {
    // The HTML date input normally restricts future dates, but the saved data
    // must also be protected from invalid dates and programmatic submissions.
    if (!/^\d{4}-\d{2}-\d{2}$/.test(appliedDay)) return { error: "Inserisci una data di invio valida." };
    const local = new Date(appliedDay + "T09:00:00");
    const localDay = Number.isFinite(local.getTime())
      ? local.getFullYear() + "-" + String(local.getMonth() + 1).padStart(2, "0") + "-" + String(local.getDate()).padStart(2, "0")
      : "";
    if (localDay !== appliedDay) return { error: "La data di invio non esiste." };
    const today = new Date(nowIso);
    if (!Number.isFinite(today.getTime())) return { error: "Data corrente non disponibile. Riprova." };
    const todayKey = today.getFullYear() + "-" + String(today.getMonth() + 1).padStart(2, "0") + "-" + String(today.getDate()).padStart(2, "0");
    if (appliedDay > todayKey) return { error: "La data di invio non può essere nel futuro." };
    sent = local.toISOString();
  }
  const base = appliedPayload(sent, { user_selected: true, manual: true, brand: b, role: r, city: String(city).trim(), step: "applied" });
  return { row: { ...base, job_id: null } };
}
