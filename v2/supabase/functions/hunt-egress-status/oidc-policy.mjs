// Who may read the egress-guard status through hunt-egress-status: only the
// scheduled (or manually started) run of .github/workflows/hunt-supabase-guard.yml
// on main of this repository. GitHub signs these claims for every run (OIDC);
// nothing secret is stored in GitHub or in Supabase.
export const ISSUER = "https://token.actions.githubusercontent.com";
export const AUDIENCE = "hunt-egress-status";
export const REPOSITORY = "giuliagrimaldi135-wq/HUNT-";
export const WORKFLOW = ".github/workflows/hunt-supabase-guard.yml";

export function allowedMonitorClaims(c) {
  if (!c || typeof c !== "object") return false;
  if (c.iss !== ISSUER) return false;
  const aud = Array.isArray(c.aud) ? c.aud : [c.aud];
  if (!aud.includes(AUDIENCE)) return false;
  if (c.repository !== REPOSITORY || c.ref !== "refs/heads/main") return false;
  if (c.job_workflow_ref !== `${REPOSITORY}/${WORKFLOW}@refs/heads/main`) return false;
  return c.event_name === "schedule" || c.event_name === "workflow_dispatch";
}

// Only the fields the workflow uses travel back.
export function monitorView(alert) {
  const a = alert && typeof alert === "object" ? alert : {};
  return {
    ok: a.ok === true,
    level: typeof a.level === "string" ? a.level : null,
    alerts: Array.isArray(a.alerts) ? a.alerts.filter(x => typeof x === "string") : [],
    info: Array.isArray(a.info) ? a.info.filter(x => typeof x === "string") : [],
    checked_at: typeof a.checked_at === "string" ? a.checked_at : null,
  };
}
