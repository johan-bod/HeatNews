# Audit Backlog — remaining findings (2026-08-17)

Two deep audits (security + logic) ran on 2026-08-17. Critical and
high-priority findings were fixed in the same session (see commits
`904e176` and `7b70c6b`). This file tracks what remains, ordered by value.

## Security / infrastructure

1. **Server-side quota enforcement.** The per-user daily fetch quota and the
   200/day API budget live in client `localStorage` (`src/services/apiBudget.ts`)
   and a client-writable `users/{uid}.usage` field (`firestore.rules` allows
   it). Anyone can reset their own counter, and `/api/news` performs no
   shared-state rate limiting (the in-process counter resets per Lambda
   instance). Proper fix: move quota counting into `/api/news` keyed on the
   verified uid, backed by Vercel KV/Upstash, and deny client writes to `usage`.
2. **Admin gating via custom claims.** `VITE_ADMIN_EMAILS` ships the admin
   roster in the public bundle and gating is client-side only
   (`src/contexts/AuthContext.tsx`, `ProtectedRoute`). Blast radius is currently
   low (the admin panel's Firestore reads are denied by rules), but any future
   privileged action needs a Firebase custom claim (`admin: true`) checked in
   rules / API endpoints.
3. **Content-Security-Policy.** `vercel.json` now sets nosniff/frame/referrer
   headers, but a real CSP still needs to be authored and tested against the
   Firebase/Google/Stripe origins the app uses.

## Logic / correctness (medium)

4. **Feed cache merge.** `fetchAllFeeds` overwrites the article cache even when
   some feeds errored, losing good articles for an hour; per-feed errors are
   silently discarded (`src/services/sourceFeeds.ts`).
5. **Translation preference isn't global.** `useTranslationPreference` keeps
   per-instance state; toggling one card doesn't update others. Lift to
   `useSyncExternalStore` over the localStorage key.
6. **Stale translation on row reuse.** `useArticleTranslation` doesn't reset
   cached state when `article.id` changes on a reused component instance.
7. **usePreferences race.** Sequential `setTopics` + `setLocations` lose the
   first write (closure over stale state); loads have no cancellation on fast
   user switch.
8. **useHeatSnapshot user switching.** Snapshot loaded once per mount, so
   anon→signed-in compares against the wrong baseline.
9. **useSubscription initial state.** Reports "free" while auth is resolving;
   should consume `loading` from `useAuth`.
10. **Globe WebGL teardown.** Cleanup pauses animation and removes the canvas
    but doesn't dispose the THREE renderer or remove the controls `change`
    listener; repeated remounts can exhaust WebGL contexts.
11. **Geocoding false positives.** Bare `includes()` matching over 564 location
    keys (`pau`→"Paul", `gap`→"gaps", `nice`, `male`, ...). Needs word-boundary
    matching and a minimum key length.
12. **geoInference confidence labels inverted** when the country-constrained
    lookup fails (`src/utils/geoInference.ts` fallback branch).
13. **Duplicate gazetteer fetches** — memoize the in-flight promise, not just
    the resolved map.
14. **Personalized queries can duplicate** when topics collapse to one API
    category; quota is charged for near-identical requests.
15. **UTC day boundary** for user-facing daily quotas (resets 4pm PST).
16. **localStorage quota fallback** only evicts *expired* entries; on quota
    pressure nothing frees and writes silently drop. Evict by oldest timestamp.
17. **Budget read-modify-write races** across tabs / concurrent requests
    undercount usage (both API budget and translation budget).

## Logic / cosmetic (low)

18. Two different heat→color scales (`topicClustering.heatLevelToColor` vs
    `globeUtils`) — same story, different color in list vs globe.
19. Cluster term-set growth makes clusters order-dependent and progressively
    harder to join (use overlap coefficient or centroid).
20. Unknown domains default to `niche` tier, so coverage-gap analysis fires for
    every cluster of unregistered outlets; `NO_GAP` is a shared mutable object.
21. French bounding box in `personalizedFetch` claims neighboring countries.
22. `getArticleColor` is O(n²) where the cluster is already known.
23. Fast-refresh lint warnings: shared constants exported from component files.
