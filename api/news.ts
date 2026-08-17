// NewsData.io proxy — the API key never reaches the client.
//
// Budget enforcement happens HERE, server-side, in Firestore (collection
// `apiUsage`, one doc per UTC day, admin-SDK-only — client rules deny it):
// - global daily cap protects the NewsData free tier across ALL visitors
// - per-uid daily cap bounds authenticated users (personalized fetches, search)
// The client keeps its own localStorage budget as a soft pre-check UX, but
// that is forgeable and is no longer the actual limit.

import type { VercelRequest, VercelResponse } from '@vercel/node';
import { FieldValue } from 'firebase-admin/firestore';
import { getAdminDb, verifyRequestAuth } from './_lib/firebaseAdmin';

const NEWSDATA_BASE = 'https://newsdata.io/api/1/latest';
const ALLOWED_ORIGINS = ['https://heatstory.app', 'http://localhost:8080', 'http://localhost:5173'];

// Leave headroom below the 200/day NewsData free tier
const GLOBAL_DAILY_CAP = 190;
// Generous bound per authenticated user: a paid user's 5 personalized
// fetches cost ~15 requests; searches add a few more.
const PER_USER_DAILY_CAP = 30;

// In-process burst guard — resets per instance; the real limit is Firestore
let instanceRequestCount = 0;
const MAX_INSTANCE_REQUESTS = 500;

function getAllowedOrigin(req: VercelRequest): string {
  const origin = req.headers['origin'] as string | undefined;
  if (origin && ALLOWED_ORIGINS.includes(origin)) return origin;
  return 'https://heatstory.app';
}

type UsageVerdict = 'ok' | 'global_exhausted' | 'user_exhausted';

/**
 * Check caps and count this request in Firestore. Counted before the
 * upstream call so failed upstreams still consume budget (they consumed a
 * NewsData attempt too). Fails OPEN when Firestore is unreachable —
 * availability of the public demo beats strict accounting.
 */
async function checkAndCountUsage(uid: string | null): Promise<UsageVerdict> {
  try {
    const db = getAdminDb();
    const day = new Date().toISOString().slice(0, 10);
    const ref = db.collection('apiUsage').doc(day);

    const snap = await ref.get();
    const data = snap.data() ?? {};
    const total = typeof data.total === 'number' ? data.total : 0;
    if (total >= GLOBAL_DAILY_CAP) return 'global_exhausted';
    if (uid) {
      const users = (data.users ?? {}) as Record<string, number>;
      if ((users[uid] ?? 0) >= PER_USER_DAILY_CAP) return 'user_exhausted';
    }

    await ref.set(
      {
        total: FieldValue.increment(1),
        ...(uid ? { users: { [uid]: FieldValue.increment(1) } } : {}),
      },
      { merge: true },
    );
    return 'ok';
  } catch (err) {
    console.warn('[api/news] usage accounting unavailable, failing open:', (err as Error).message);
    return 'ok';
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Origin', getAllowedOrigin(req));
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    return res.status(200).end();
  }
  if (req.method !== 'GET') return res.status(405).json({ error: 'method_not_allowed' });

  // Soft auth: authenticated users are identified for per-uid budgeting;
  // anonymous requests are allowed (public demo) under the global cap.
  const user = await verifyRequestAuth(req);

  // Burst guard — cheap first line before any Firestore round-trip
  instanceRequestCount++;
  if (instanceRequestCount > MAX_INSTANCE_REQUESTS) {
    console.warn('[api/news] Instance request limit reached');
    return res.status(429).json({ error: 'rate_limit_exceeded' });
  }

  const apiKey = process.env.NEWSDATA_API_KEY;
  if (!apiKey) return res.status(500).json({ error: 'api_key_not_configured' });

  res.setHeader('Access-Control-Allow-Origin', getAllowedOrigin(req));

  const verdict = await checkAndCountUsage(user?.uid ?? null);
  if (verdict === 'global_exhausted') {
    return res.status(429).json({ error: 'daily_budget_exhausted' });
  }
  if (verdict === 'user_exhausted') {
    return res.status(429).json({ error: 'user_daily_limit_reached' });
  }

  // Allowlist the parameters the client legitimately sends — forwarding
  // arbitrary query params would let callers inflate NewsData credit usage
  // (size=50, full_content=1, paid-tier params, ...).
  const ALLOWED_PARAMS = new Set([
    'q', 'country', 'language', 'category', 'size', 'page',
    'domain', 'domainurl', 'prioritydomain', 'excludedomain',
  ]);
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(req.query)) {
    if (typeof v === 'string' && ALLOWED_PARAMS.has(k)) params.set(k, v);
  }
  // Cap article count per request to what the app itself uses
  const size = parseInt(params.get('size') ?? '10', 10);
  params.set('size', String(Number.isFinite(size) ? Math.min(Math.max(size, 1), 10) : 10));
  params.set('apikey', apiKey);

  try {
    const upstream = await fetch(`${NEWSDATA_BASE}?${params.toString()}`);
    const body = await upstream.json();
    return res.status(upstream.status).json(body);
  } catch {
    return res.status(502).json({ error: 'upstream_error' });
  }
}
