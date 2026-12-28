// Identità di un'offerta tra scanner diversi. Copia identica in
// hunt-radar-import, hunt-source-discovery e hunt-successfactors-public
// (verificato da job-identity.test.mjs). La regola è la stessa di
// public.hunt_canonical_apply_url (migrazioni 20261221120000 e 20261229100000): stessi casi in
// v2/supabase/tests/job_url_merge/canonical_cases.json.
const TRACKING = /^(utm_[a-z_]+|gclid|fbclid|mc_cid|mc_eid)(=|$)/i;
const ACTIVE = new Set(["active_verified", "active_likely", "evergreen_possible"]);
export const RADAR_RUNNER = "hunt-radar-import-v1";

// Cambia solo ciò che non distingue due offerte: schema e dominio in minuscolo,
// barre finali, frammento, parametri di tracciamento, ordine dei parametri;
// per SmartRecruiters anche titolo e parametri dopo il numero dell'annuncio.
// Percorso e altri parametri (JobID, id, gh_jid...) restano come sono.
export function canonicalApplyUrl(url) {
  if (url == null) return null;
  const s = String(url).replace(/^ +| +$/g, "");
  const m = s.match(/^([a-zA-Z][a-zA-Z0-9+.-]*):\/\/([^/?#]+)([^?#]*)(\?[^#]*)?/);
  if (!m) return s;
  // SmartRecruiters: lo stesso annuncio arriva come /<azienda>/<numero> e come
  // /<azienda>/<numero>-<titolo>?oga=true. Contano solo azienda e numero.
  if (/^https?$/i.test(m[1]) && m[2].toLowerCase() === "jobs.smartrecruiters.com") {
    const sr = (m[3] || "").match(/^\/([^/]+)\/([0-9]+)(-[^/]*)?\/*$/);
    if (sr) return "https://jobs.smartrecruiters.com/" + sr[1] + "/" + sr[2];
  }
  const params = (m[4] || "").slice(1).split("&").filter(x => x !== "" && !TRACKING.test(x)).sort();
  return m[1].toLowerCase() + "://" + m[2].toLowerCase() + (m[3] || "").replace(/\/+$/, "") +
    (params.length ? "?" + params.join("&") : "");
}

// Colonne minime per riconoscere un'offerta già presente (niente metadata interi).
export const IDENTITY_COLUMNS =
  "id,company_id,state,canonical_apply_url,discovered_by:metadata->>discovered_by,merged_into:metadata->>merged_into";

// Tra le righe con lo stesso link normalizzato sceglie quella su cui scrivere:
// prima una non unita e attiva (meglio se del radar), poi una non unita,
// altrimenti il sopravvissuto indicato da merged_into.
export function pickExistingJob(rows) {
  const list = (rows || []).filter(Boolean);
  if (!list.length) return null;
  const live = list.filter(r => !r.merged_into);
  const rank = r => (ACTIVE.has(r.state) ? 0 : 2) + (r.discovered_by === RADAR_RUNNER ? 0 : 1);
  if (live.length) return [...live].sort((a, b) => rank(a) - rank(b) || String(a.id).localeCompare(String(b.id)))[0];
  return { id: list[0].merged_into, merged_into: null, redirected_from: list[0].id };
}

// Il radar gestisce da solo le proprie righe (azienda, date, stato): gli altri
// scanner su quelle righe registrano solo l'avvistamento.
export function ownedByRadar(row) {
  return row?.discovered_by === RADAR_RUNNER;
}

export function groupByCanonical(rows) {
  const out = new Map();
  for (const r of rows || []) {
    const k = r.canonical_apply_url;
    if (!k) continue;
    if (!out.has(k)) out.set(k, []);
    out.get(k).push(r);
  }
  return out;
}
