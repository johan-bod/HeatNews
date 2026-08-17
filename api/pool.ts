// Public read endpoint for the server-refreshed shared pool.
//
// One CDN-cached request replaces the ~30 NewsData queries every browser used
// to run itself. Returns trimmed raw NewsData articles per scale; the client
// converts and processes them exactly as it did its own fetches.

import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getAdminDb } from './_lib/firebaseAdmin';

const ALLOWED_ORIGINS = ['https://heatstory.app', 'http://localhost:8080', 'http://localhost:5173'];
const SCALES = ['local', 'regional', 'national', 'international'] as const;

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const origin = req.headers['origin'] as string | undefined;
  res.setHeader(
    'Access-Control-Allow-Origin',
    origin && ALLOWED_ORIGINS.includes(origin) ? origin : 'https://heatstory.app',
  );
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'GET') return res.status(405).json({ error: 'method_not_allowed' });

  try {
    const db = getAdminDb();
    const snaps = await db.getAll(...SCALES.map(s => db.collection('sharedPool').doc(s)));

    const results: Record<string, unknown[]> = {};
    let updatedAt = 0;
    let total = 0;
    snaps.forEach((snap, i) => {
      const data = snap.data();
      const list = Array.isArray(data?.results) ? (data!.results as unknown[]) : [];
      results[SCALES[i]] = list;
      total += list.length;
      if (typeof data?.updatedAt === 'number') updatedAt = Math.max(updatedAt, data.updatedAt);
    });

    if (total === 0) {
      // Cron hasn't populated the pool yet — clients fall back to their own sweep
      res.setHeader('Cache-Control', 'public, s-maxage=60');
      return res.status(404).json({ error: 'pool_not_ready' });
    }

    // CDN caches for 5 min; stale served while revalidating for an hour
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');
    return res.status(200).json({ updatedAt, results });
  } catch (err) {
    console.error('[api/pool] read failed:', err);
    return res.status(500).json({ error: 'pool_unavailable' });
  }
}
