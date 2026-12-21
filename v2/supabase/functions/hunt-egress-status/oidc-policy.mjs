// Who may read the egress-guard status through hunt-egress-status: only a
// scheduled (or manually started) run of .github/workflows/hunt-supabase-guard.yml
// on main of this repository. GitHub signs these claims for every run (OIDC);
// nothing secret is stored in GitHub or in Supabase.
//
// Claims (GitHub OIDC reference):
//   workflow_ref      ref path of the workflow that runs (our own file): the
//                     identity we check;
//   job_workflow_ref  ref path of the workflow file the job comes from; for a
//                     normal job it is the same file, for a reusable workflow it
//                     is the called file. If present it must also be ours, so no
//                     reusable workflow from elsewhere can borrow the identity.
//   repository_id / repository_owner_id: numeric, stay the same if a repository
//                     with the same name is created again by someone else.
export const ISSUER = "https://token.actions.githubusercontent.com";
export const AUDIENCE = "hunt-egress-status";
export const REPOSITORY = "giuliagrimaldi135-wq/HUNT-";
export const REPOSITORY_ID = "1442108359";
export const REPOSITORY_OWNER_ID = "351166990";
export const WORKFLOW = ".github/workflows/hunt-supabase-guard.yml";
export const WORKFLOW_REF = `${REPOSITORY}/${WORKFLOW}@refs/heads/main`;

export function monitorDecision(c) {
  if (!c || typeof c !== "object") return "no_claims";
  if (c.iss !== ISSUER) return "issuer";
  const aud = Array.isArray(c.aud) ? c.aud : [c.aud];
  if (!aud.includes(AUDIENCE)) return "audience";
  if (c.repository !== REPOSITORY) return "repository";
  if (String(c.repository_id) !== REPOSITORY_ID || String(c.repository_owner_id) !== REPOSITORY_OWNER_ID) return "repository_id";
  if (c.ref !== "refs/heads/main") return "ref";
  if (c.workflow_ref !== WORKFLOW_REF) return "workflow_ref";
  if (c.job_workflow_ref !== undefined && c.job_workflow_ref !== WORKFLOW_REF) return "job_workflow_ref";
  if (c.event_name !== "schedule" && c.event_name !== "workflow_dispatch") return "event";
  return "ok";
}
export const allowedMonitorClaims = c => monitorDecision(c) === "ok";

// Claims that identify the run and are safe to log (no token, no signature).
export function loggableClaims(c) {
  const a = c && typeof c === "object" ? c : {};
  const pick = ["iss", "aud", "repository", "repository_id", "repository_owner_id", "ref", "workflow_ref",
    "job_workflow_ref", "event_name", "run_id", "run_attempt", "runner_environment"];
  return Object.fromEntries(pick.filter(k => a[k] !== undefined).map(k => [k, a[k]]));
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
