# Audit Backlog (updated 2026-08-17, roadmap session)

## Shipped since the last update

- **Server-side shared pool**: cron `/api/pool-refresh` + public `/api/pool`;
  API budget no longer scales with visitors. Requires `CRON_SECRET` env var
  in Vercel — set it or the cron 401s and clients keep using the fallback sweep.
- **Server-evaluated watch-rule alerts** (+ optional Resend email).
- **Story share pages** `/s/:id` with real OG metadata.
- **CI** (GitHub Actions: typecheck, lint, test, build).
- **Legal**: /privacy, /terms, footer links, in-app GDPR account deletion.

## Still open (product-level)

- **Mobile-first layout** — the globe's tap-to-activate model is a workaround;
  phone users need a list-first view.
- **Freshness beyond 4 h** — hourly refresh needs a paid NewsData tier
  (24 × 30 queries > 200/day free cap) or server-side RSS ingestion.
- **Analytics / error tracking** — still blind in production (Plausible +
  Sentry were the planned picks; both need accounts/keys).
- **Alert email domain** — Resend requires a verified sending domain for
  `RESEND_FROM`; until configured, alerts are in-app only.


Three audit passes ran on 2026-08-17 (security, logic, complexity-vs-purpose).
Everything critical/high plus most medium items has been fixed — see the
commit history on `claude/app-review-development-1cjkxh`. This file tracks
what is deliberately still open.

## Resolved this session (highlights)

- Server-side API budgeting: `/api/news` now enforces a global daily cap and
  a per-uid cap in Firestore (`apiUsage/{day}`, admin-SDK-only). The client
  localStorage budget remains as soft pre-check UX only.
- All payment/translate/proxy endpoints authenticate via Firebase ID tokens;
  proxy SSRF hardened; Stripe webhook persistence fixed.
- Single geo pipeline with a working, committed compact gazetteer
  (was: two conflicting geocoders and a 404'ing data file + 60 MB dead asset).
- One clustering pass (worker) with an immutable heat overlay.
- Dead code purge: ~2,400 lines, 2 npm deps, no-op rotation machinery.
- Hook races fixed (usePreferences, useHeatSnapshot, useArticleTranslation,
  useTranslationPreference, useSubscription); WebGL teardown; cache eviction
  by oldest-on-quota; local-midnight quota reset; personalized query dedupe.
- Report-only CSP shipping in `vercel.json`.

## Still open (deliberate)

1. **Enforce the CSP.** The `Content-Security-Policy-Report-Only` header in
   `vercel.json` lists the origins the code uses (Firebase, Google fonts,
   unpkg world-atlas, OSM tiles, RSSHub/Reddit). After a deploy, watch the
   browser console for violations during sign-in/checkout/globe/feeds, then
   rename the header to `Content-Security-Policy`.
2. **Admin custom claims.** Admin gating is still client-side
   (`VITE_ADMIN_EMAILS` in the bundle). Blast radius is currently just cache
   management, but any future privileged action needs a Firebase custom
   claim checked server-side.
3. **users/{uid}.usage remains client-writable.** Now that `/api/news`
   enforces real caps server-side, forging it only skews the client's own
   quota display. Left as-is; remove the field if the display stops using it.
4. **Cluster term-set growth** (`topicClustering.ts`): clusters get harder to
   join as they absorb articles (order-dependent). An overlap-coefficient
   or centroid comparison would be more stable — needs product-level tuning,
   not a blind swap.
5. **Unknown outlets default to `niche` tier**, so coverage-gap analysis
   flags clusters of unregistered outlets. Consider an `unknown` tier
   excluded from the gap signal; changes gap semantics, so decide with
   product eyes on real data.
6. **Two heat color scales** (list vs globe) — deliberate: the globe uses a
   brighter palette for dark-background readability.
7. **French bounding box** in `personalizedFetch` tags near-border non-French
   cities as `fr`. Cosmetic for query building; fix if location prefs gain
   non-French coverage.
8. **media-outlets.ts / keyword dictionaries** (~2,700 lines of curated
   data): consumers use a subset of fields, but this is editorial content —
   trim only alongside a deliberate re-curation.
9. **Investigate pages recluster from cache** instead of sharing the
   worker's clusters (redundant compute on a low-traffic page). A shared
   cluster store would remove ~40 lines and one localStorage re-read.
