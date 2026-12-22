# HUNT 2.0 — Product launch QA and acceptance gates (22 December 2026)

Owner: ChatGPT (product, UX, personalized content, applications, notifications). This is a **readiness checklist**, not a claim that the tests below already passed. Claude owns radar sources, operational safety, resource guards and infrastructure. No matcher, cron, RLS or database changes in this PR.

## Evidence checked

- PR #287 merged and `v2/docs/HUNT_PROCESSI_E_SICUREZZA_2026-12-22.md`: 20 pg_cron jobs active, 0 failed runs in 7 days, 529.8 MB measured response payloads over 7 days; this is **not the full billed Supabase egress**.
- Radar run described in PR #287: 86/87 sources successful, 6,213 offers; Moncler source outage tracked in issue #285.
- `hunt2-preview/personal-feed.mjs`: city aliases include only "lugano" for Lugano; cityTerms drives local-news personalisation.
- `v2/supabase/functions/hunt-push-notify/notify-plan.mjs`: `cityWords` likewise recognizes Lugano but not Ticino-area municipalities in locality-dependent news/brand alerts. News notification can pick latest global article when none match the user's cities; assess whether this is consistent with the user's "News" preference.
- Technical coordination note in the master document: `hunt-match-refresh/index.ts` uses city text matching; a Lugano user may miss legitimate Stabio/Mendrisio/Bioggio/Coldrerio/Manno/Cadempino roles. **Do not patch this matcher independently of its owner**.

## Release blockers (must pass before inviting external paying users)

### A. Personalisation & coverage

- [ ] Define whether selecting `Lugano` means the municipality alone or the job-search area `Lugano e Ticino`; label the choice clearly in the UI. Never silently widen a person's requested location without an explanation.
- [ ] Introduce one shared, tested locality mapping for both recommendation ranking and notification/news/outreach decisions (not independently maintained alias arrays). Initial test fixture: Lugano, Stabio, Mendrisio, Bioggio, Coldrerio, Manno, Cadempino; confirm geography-based inclusion and exclude unrelated Swiss cities. A route distance is *not* needed for this fixture.
- [ ] Check that an offer outside the selected area does not become a high-priority match only through keyword overlap.
- [ ] Test profile edits and multiple cities: changing preferences should update feed, dossier and alerts without old preference leakage.
- [ ] Confirm "avoid beauty / retail sales" exclusions are consistent between feed, dossier and push; check the Prada Beauty Retail and Performance Intern edge case as a deliberate product decision, not a silently altered matcher rule.

### B. Application workflow — a real user can finish the job

- [ ] Save an official source job and open its dossier.
- [ ] Show source, observed date, actual employer, original role, location, and whether publication date is unknown. Don't call `first_seen` the publication date.
- [ ] Explain CV recommendation based on evidence, without asserting skills/experience the person does not have.
- [ ] Cover letter and outreach message must be specific and editable, and must not invent an HR contact/email or promise hiring.
- [ ] Start an application, record a next step, schedule an interview, add a follow-up, and mark as closed; verify persistence after logout/login and across browsers.
- [ ] Simulate two users: user B must not see user A's CV, saved jobs, dossiers, applications, notifications or browser subscriptions.

### C. Push notifications — consent and noise budget

- [ ] Opt-in/out is respected per category; opt-out stops delivery, not merely rendering.
- [ ] No duplicate job notice on retries; at most 3 notices per run, and applications take precedence per `notify-plan.mjs`.
- [ ] Browser subscription remains bound to the correct user and device, including switching accounts on one phone.
- [ ] Validate locale/time-zone around midnight Europe/Rome and for interviews across DST changes.
- [ ] Do not claim a generic fashion headline is personally local; distinguish generic daily news from genuinely city-relevant news.
- [ ] Verify unsubscribe and account deletion clean up associated push subscriptions and notification logs.

### D. Explainability and trust

- [ ] Clearly separate `official verified source`, `last successfully checked`, `published_at known/unknown`, `first seen` and `possibly stale`.
- [ ] No active job when the official page is known expired; no duplicate cards for the same employer/role/location.
- [ ] Display outages such as Moncler as source coverage gaps rather than pretending all sources are current.
- [ ] Candidature spontanee: show grounded reason to contact; never present guessed personal email as verified.
- [ ] Test small screens and accessible keyboard/screen-reader labels; no overflowing cards, hidden buttons or unreadable text.

### E. Business readiness (separate from functional readiness)

- [ ] Published privacy notice, account deletion, data retention and user support contact validated for the intended market.
- [ ] Check pricing/paywall rights, account/billing flows and cancellation before taking payments. Free tier should remain useful.
- [ ] Validate costs at current and simulated 10x/100x usage. The 529.8 MB is function response measurement only; use actual billing metrics before budgeting.
- [ ] Run a small, consent-based pilot with users who have distinct target countries, seniority levels and city selections; log precision (relevant vs irrelevant recommendations) and completed applications, not just offer count.

## Suggested minimum acceptance metrics (targets, not measured outcomes)

- 0 cross-account data leaks in multi-user testing;
- 0 known expired/duplicate items in a manual 50-item sampled feed;
- 100% of sampled dossiers link to a traceable official job source or clearly disclose when unavailable;
- 0 duplicate push notifications in retry/account-switch scenarios;
- 7 consecutive days with live monitors, measured billed egress, and explained source outages;
- 5 independent test profiles finishing: discover → dossier → save/apply → follow-up.

## Recommended next sequence for ChatGPT

1. Produce and run non-mutating functional tests for notifications and personal feeds, starting with the Lugano/Ticino gap. Coordinate any shared locality matcher adjustment with the matcher owner.
2. Walk through dossier and application flows with 5 fictional test profiles, no real CV/customer data in repo.
3. Fix UX and copy inconsistencies in isolated PRs with CI.
4. Only after these pass, estimate pilot launch readiness and pricing.

**Status on 22 Dec 2026:** functionality exists and the infrastructure is operating; paid launch readiness is **not yet demonstrated**. No invented percentage completion.
