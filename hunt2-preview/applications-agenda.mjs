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
  const m = app?.metadata?.step;
  if (STEP_LABEL[m]) return m;
  const s = String(app?.status || "");
  if (s === "interview") return "first_interview";
  if (s === "offer") return "offer";
  if (s === "rejected" || s === "closed") return "outcome";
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
// What to suggest now: thank-you right after an interview, follow-ups later.
export function suggestedMessage(app, now = Date.now()) {
  const step = stepOf(app), DAYms = 86400000;
  const at = Date.parse(app?.metadata?.step_at || app?.next_action_at || "");
  if (isInterviewStep(step) && Number.isFinite(at) && at <= now) {
    const age = (now - at) / DAYms;
    if (age <= 2 && !app?.metadata?.thanked) return "thank_you";
    if (age >= 6) return "follow_up_interview";
  }
  if (step === "applied" && app?.applied_at && (now - Date.parse(app.applied_at)) / DAYms >= FOLLOW_UP_DAYS) return "follow_up_application";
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

// One agenda item per application with a dated next step.
export function agendaItems(apps = [], now = Date.now()) {
  const out = [];
  for (const app of apps || []) {
    if (!valid(app.next_action_at) || stageOf(app) === "closed") continue;
    const at = Date.parse(app.next_action_at);
    out.push({
      app,
      at: app.next_action_at,
      kind: app.metadata?.next_action_kind || "other",
      overdue: at < now - DAY / 24,
      soon: at >= now && at - now <= 7 * DAY,
    });
  }
  return out.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

// Every dated moment: sending, next step, and past history.
export function calendarEvents(apps = []) {
  const out = [];
  for (const app of apps || []) {
    if (valid(app.applied_at)) out.push({ app, at: app.applied_at, kind: "sent" });
    if (valid(app.next_action_at) && stageOf(app) !== "closed") out.push({ app, at: app.next_action_at, kind: app.metadata?.next_action_kind || "other" });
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
  const escape = (v) => String(v || "").replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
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
