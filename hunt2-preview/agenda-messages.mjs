// Messages to send during a selection: thank-you after an interview and polite
// follow-ups. Natural Italian, gender-neutral, built only from the agenda data
// (role, company, dates, contact name written by the person). Fully editable.

const day = (iso) => new Date(iso).toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" });
const short = (iso) => new Date(iso).toLocaleDateString("it-IT", { day: "numeric", month: "long" });
const greet = (contact) => (contact ? "Gentile " + contact + "," : "Buongiorno,");
const sign = (name) => "Un cordiale saluto,\n" + (name || "");

export const INTERVIEW_LABEL = {
  first_interview: "primo colloquio",
  second_interview: "secondo colloquio",
  assessment: "prova pratica",
  final_interview: "colloquio finale",
};

export function thankYouMessage({ role, company, interviewAt, step = "first_interview", contact = "", name = "" }, now = Date.now()) {
  const what = INTERVIEW_LABEL[step] || "colloquio";
  const interviewMs = Date.parse(interviewAt || "");
  // A 36-hour rolling window incorrectly calls yesterday (or a future interview)
  // "oggi". Compare actual local calendar days and never infer a date if invalid.
  const isToday = Number.isFinite(interviewMs) && interviewMs <= now &&
    new Date(interviewMs).toDateString() === new Date(now).toDateString();
  const when = Number.isFinite(interviewMs) ? " " + (isToday ? "oggi" : "il " + short(interviewAt)) : "";
  return {
    subject: "Grazie per il " + what + " — " + role,
    body: [
      greet(contact),
      "grazie per il tempo che mi avete dedicato" + when + " durante il " + what + " per il ruolo di " + role + ". È stato prezioso capire meglio come lavora il team e quali sono le priorità della posizione: il confronto mi ha confermato quanto mi piacerebbe contribuire al lavoro di " + company + ".",
      "Resto a disposizione per qualsiasi informazione o documento utile ai prossimi passi della selezione.",
      sign(name),
    ].join("\n\n"),
  };
}

export function followUpAfterApplication({ role, company, appliedAt, contact = "", name = "" }) {
  return {
    subject: "Candidatura " + role + " — aggiornamento",
    body: [
      greet(contact),
      (appliedAt ? "il " + short(appliedAt) + " ho inviato" : "ho inviato di recente") + " la mia candidatura per il ruolo di " + role + " e volevo chiedervi se ci sono aggiornamenti sulla selezione.",
      "La posizione continua a interessarmi molto: mi farebbe piacere raccontarvi in un breve colloquio come potrei essere utile al team di " + company + ". Se serve, posso inviarvi altre informazioni sul mio percorso.",
      "Grazie per l’attenzione.\n\n" + sign(name),
    ].join("\n\n"),
  };
}

export function followUpAfterInterview({ role, company, interviewAt, step = "first_interview", contact = "", name = "" }) {
  const what = INTERVIEW_LABEL[step] || "colloquio";
  return {
    subject: "Selezione " + role + " — prossimi passi",
    body: [
      greet(contact),
      "a qualche giorno dal " + what + (interviewAt ? " di " + day(interviewAt) : "") + " per il ruolo di " + role + ", volevo chiedervi se ci sono novità sui prossimi passi.",
      "Il confronto con voi mi ha lasciato un’ottima impressione e la posizione resta per me di grande interesse. Resto a disposizione per qualsiasi approfondimento.",
      "Grazie ancora.\n\n" + sign(name),
    ].join("\n\n"),
  };
}

export function mailtoLink({ subject, body }, to = "") {
  return "mailto:" + encodeURIComponent(to) + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
}
