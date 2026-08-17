// Scheduled shared-pool refresh (Vercel cron; see vercel.json "crons").
//
// Runs the full query sweep ONCE server-side and stores trimmed raw results
// in Firestore (sharedPool/{scale}). Clients then download the pool with a
// single CDN-cached request to /api/pool instead of each browser burning ~30
// NewsData requests — the API budget stops scaling with visitor count.
//
// Also evaluates every user's watch rules against the fresh articles and
// writes storyAlerts server-side, so alerts exist even when the user isn't
// looking at the dashboard. If RESEND_API_KEY is set, new alerts are also
// emailed.
//
// Auth: Vercel cron sends `Authorization: Bearer ${CRON_SECRET}` when the
// CRON_SECRET env var is set. Manual triggering with the same header works.

import type { VercelRequest, VercelResponse } from '@vercel/node';
import { FieldValue } from 'firebase-admin/firestore';
import { getAdminAuth, getAdminDb } from './_lib/firebaseAdmin';
import { buildRefreshQueries, toSearchParams, type NewsDataSearchParams } from '../src/services/sharedPool';

const NEWSDATA_BASE = 'https://newsdata.io/api/1/latest';
const BATCH_SIZE = 5;
const MAX_ALERTS_PER_USER_PER_RUN = 5;

type Scale = 'local' | 'regional' | 'national' | 'international';

/** Raw NewsData article trimmed to the fields the client conversion reads. */
interface TrimmedArticle {
  article_id: string;
  title: string;
  link: string;
  description?: string;
  pubDate: string;
  image_url?: string;
  source_id: string;
  source_url?: string;
  language: string;
  country?: string[];
  category?: string[];
  keywords?: string[];
}

interface WatchRule {
  id: string;
  label: string;
  keywords: string[];
  regions: string[];
  active: boolean;
}

function serializeParams(params: NewsDataSearchParams, apiKey: string): string {
  const sp = new URLSearchParams();
  const set = (k: string, v: string | string[] | number | undefined) => {
    if (v === undefined) return;
    sp.set(k, Array.isArray(v) ? v.join(',') : String(v));
  };
  set('q', params.query);
  set('country', params.country);
  set('category', params.category);
  set('language', params.language);
  set('size', params.size ?? 10);
  set('prioritydomain', params.prioritydomain);
  sp.set('apikey', apiKey);
  return sp.toString();
}

function trim(a: Record<string, unknown>): TrimmedArticle | null {
  if (typeof a.article_id !== 'string' || typeof a.title !== 'string' || typeof a.link !== 'string') {
    return null;
  }
  return {
    article_id: a.article_id,
    title: a.title,
    link: a.link,
    description: typeof a.description === 'string' ? a.description.slice(0, 500) : undefined,
    pubDate: typeof a.pubDate === 'string' ? a.pubDate : new Date().toISOString(),
    image_url: typeof a.image_url === 'string' ? a.image_url : undefined,
    source_id: typeof a.source_id === 'string' ? a.source_id : 'unknown',
    source_url: typeof a.source_url === 'string' ? a.source_url : undefined,
    language: typeof a.language === 'string' ? a.language : 'en',
    country: Array.isArray(a.country) ? (a.country as string[]) : undefined,
    category: Array.isArray(a.category) ? (a.category as string[]) : undefined,
    keywords: Array.isArray(a.keywords) ? (a.keywords as string[]).slice(0, 10) : undefined,
  };
}

/** Strip undefined values — Firestore rejects them. */
function compact<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined));
}

// ── Watch-rule evaluation ─────────────────────────────────────────────────────

function ruleMatches(rule: WatchRule, article: TrimmedArticle): boolean {
  if (!rule.active || rule.keywords.length === 0) return false;
  const text = `${article.title} ${article.description ?? ''}`.toLowerCase();
  if (!rule.keywords.some(k => k && text.includes(k.toLowerCase()))) return false;
  if (rule.regions.length > 0) {
    // Server-side heuristic: match region strings against country codes or
    // title text (the client's richer location matching runs on clusters).
    const countries = (article.country ?? []).map(c => c.toLowerCase());
    const matches = rule.regions.some(r => {
      const rl = r.toLowerCase();
      return countries.includes(rl) || text.includes(rl);
    });
    if (!matches) return false;
  }
  return true;
}

async function sendAlertEmail(email: string, alerts: { ruleLabel: string; headline: string; leadArticleId: string }[]): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey || alerts.length === 0) return;
  const from = process.env.RESEND_FROM || 'HeatStory Alerts <alerts@heatstory.app>';
  const appUrl = process.env.APP_URL || 'https://heatstory.app';
  const items = alerts
    .map(a => `<li><strong>${escapeHtml(a.ruleLabel)}</strong>: <a href="${appUrl}/s/${encodeURIComponent(a.leadArticleId)}">${escapeHtml(a.headline)}</a></li>`)
    .join('');
  try {
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from,
        to: [email],
        subject: `HeatStory: ${alerts.length} watched ${alerts.length === 1 ? 'story' : 'stories'} moving`,
        html: `<p>Your watch rules matched new coverage:</p><ul>${items}</ul><p><a href="${appUrl}/app/investigate">Open the dashboard</a></p>`,
      }),
    });
  } catch (err) {
    console.warn('[pool-refresh] alert email failed:', (err as Error).message);
  }
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

async function evaluateWatchRules(db: FirebaseFirestore.Firestore, fresh: TrimmedArticle[]): Promise<number> {
  let alertsWritten = 0;
  const usersSnap = await db.collection('users').limit(1000).get();

  for (const userDoc of usersSnap.docs) {
    const data = userDoc.data();
    const rulesMap = data.watchRules as Record<string, WatchRule> | undefined;
    if (!rulesMap) continue;
    const rules = Object.values(rulesMap).filter(r => r.active);
    if (rules.length === 0) continue;

    const existingAlerts = (data.storyAlerts ?? {}) as Record<string, { dedupeKey?: string }>;
    const existingKeys = new Set(Object.values(existingAlerts).map(a => a.dedupeKey));

    const newAlerts: Record<string, unknown> = {};
    const emailItems: { ruleLabel: string; headline: string; leadArticleId: string }[] = [];

    outer: for (const rule of rules) {
      for (const article of fresh) {
        if (Object.keys(newAlerts).length >= MAX_ALERTS_PER_USER_PER_RUN) break outer;
        if (!ruleMatches(rule, article)) continue;
        const dedupeKey = `${article.article_id}::${rule.id}`;
        if (existingKeys.has(dedupeKey)) continue;
        existingKeys.add(dedupeKey);
        const id = `srv-${dedupeKey.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
        newAlerts[id] = {
          id,
          dedupeKey,
          ruleId: rule.id,
          ruleLabel: rule.label,
          triggeredAt: Date.now(),
          headline: article.title,
          leadArticleId: article.article_id,
          heatLevel: 0, // server pass runs before clustering; dashboard shows live heat
          read: false,
        };
        emailItems.push({ ruleLabel: rule.label, headline: article.title, leadArticleId: article.article_id });
        break; // one alert per rule per run keeps noise down
      }
    }

    if (Object.keys(newAlerts).length === 0) continue;
    try {
      await userDoc.ref.set({ storyAlerts: newAlerts }, { merge: true });
      alertsWritten += Object.keys(newAlerts).length;
      const email = (await getAdminAuth().getUser(userDoc.id).catch(() => null))?.email;
      if (email) await sendAlertEmail(email, emailItems);
    } catch (err) {
      console.warn(`[pool-refresh] alert write failed for ${userDoc.id}:`, (err as Error).message);
    }
  }
  return alertsWritten;
}

// ── Handler ───────────────────────────────────────────────────────────────────

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers['authorization'];
  if (!secret || auth !== `Bearer ${secret}`) {
    return res.status(401).json({ error: 'unauthorized' });
  }

  const apiKey = process.env.NEWSDATA_API_KEY;
  if (!apiKey) return res.status(500).json({ error: 'api_key_not_configured' });

  const db = getAdminDb();
  const queries = buildRefreshQueries();
  const raw: Record<Scale, TrimmedArticle[]> = { local: [], regional: [], national: [], international: [] };
  let succeeded = 0;

  for (let i = 0; i < queries.length; i += BATCH_SIZE) {
    const batch = queries.slice(i, i + BATCH_SIZE);
    const results = await Promise.allSettled(
      batch.map(async q => {
        const url = `${NEWSDATA_BASE}?${serializeParams(toSearchParams(q), apiKey)}`;
        const upstream = await fetch(url, { signal: AbortSignal.timeout(9000) });
        if (!upstream.ok) throw new Error(`upstream ${upstream.status}`);
        const body = (await upstream.json()) as { status: string; results?: Record<string, unknown>[] };
        if (body.status !== 'success' || !Array.isArray(body.results)) throw new Error('bad payload');
        return { scale: q.scale, articles: body.results.map(trim).filter((a): a is TrimmedArticle => a !== null) };
      }),
    );
    for (const r of results) {
      if (r.status === 'fulfilled') {
        succeeded++;
        raw[r.value.scale].push(...r.value.articles);
      } else {
        console.warn('[pool-refresh] query failed:', r.reason?.message ?? r.reason);
      }
    }
  }

  // Count the sweep against the shared budget (same ledger /api/news uses)
  const day = new Date().toISOString().slice(0, 10);
  await db.collection('apiUsage').doc(day)
    .set({ total: FieldValue.increment(queries.length), pool: FieldValue.increment(queries.length) }, { merge: true })
    .catch(err => console.warn('[pool-refresh] usage accounting failed:', err.message));

  const total = Object.values(raw).reduce((s, list) => s + list.length, 0);
  if (total === 0) {
    // Keep the previous pool — an empty overwrite would blank the app for everyone
    return res.status(502).json({ error: 'all_queries_failed', succeeded });
  }

  const updatedAt = Date.now();
  for (const scale of Object.keys(raw) as Scale[]) {
    // Dedupe within scale by article_id
    const seen = new Set<string>();
    const deduped = raw[scale].filter(a => (seen.has(a.article_id) ? false : (seen.add(a.article_id), true)));
    await db.collection('sharedPool').doc(scale).set({
      updatedAt,
      results: deduped.map(a => compact(a as unknown as Record<string, unknown>)),
    });
  }
  await db.collection('sharedPool').doc('meta').set({
    updatedAt,
    counts: Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, v.length])),
    queriesSucceeded: succeeded,
    queriesTotal: queries.length,
  });

  const freshAll = Object.values(raw).flat();
  const alertsWritten = await evaluateWatchRules(db, freshAll).catch(err => {
    console.warn('[pool-refresh] watch-rule evaluation failed:', err.message);
    return 0;
  });

  return res.status(200).json({ ok: true, updatedAt, total, queriesSucceeded: succeeded, alertsWritten });
}
