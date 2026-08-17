/**
 * Source feeds — Firestore (cross-device) + localStorage (instant load).
 * Stored at users/{uid}.sourceFeeds (nested map, compatible with existing rules).
 * Fetched articles cached separately at ht-feed-articles-{uid} with a 1h TTL.
 */

import { doc, getDoc, setDoc, updateDoc, deleteField } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { authHeader } from '@/lib/authToken';
import { parseRssFeed } from '@/utils/feedParser';
import type { SourceFeed } from '@/types/sourceFeed';
import type { NewsArticle } from '@/types/news';

const FEED_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

// ── CORS-aware fetch ──────────────────────────────────────────────────────────

const RSSHUB_ORIGINS = ['rsshub.app', 'rsshub.', 'rss.'];
const CORS_PROXY     = '/api/proxy?url=';

async function fetchFeedXml(url: string): Promise<string> {
  // RSSHub and Reddit serve with CORS headers — fetch directly.
  // Match on hostname, not substring: a path like /rss.xml must not trigger
  // a direct cross-origin fetch that then fails CORS.
  let hostname = '';
  try { hostname = new URL(url).hostname; } catch { /* fall through to proxy */ }
  const direct =
    hostname.endsWith('rsshub.app') ||
    hostname.startsWith('rsshub.') ||
    hostname.startsWith('rss.') ||
    hostname.endsWith('reddit.com');

  if (direct) {
    const res = await fetch(url, { headers: { Accept: 'application/rss+xml, application/xml, text/xml, */*' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.text();
  }

  // /api/proxy requires auth (feeds are a signed-in feature)
  const res = await fetch(`${CORS_PROXY}${encodeURIComponent(url)}`, {
    headers: { Accept: 'application/rss+xml, application/xml, text/xml, */*', ...(await authHeader()) },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

// ── localStorage helpers ──────────────────────────────────────────────────────

const LS_FEEDS    = (uid: string) => `ht-source-feeds-${uid}`;
const LS_ARTICLES = (uid: string) => `ht-feed-articles-${uid}`;

function lsGet<T>(key: string): T | null {
  try { const r = localStorage.getItem(key); return r ? JSON.parse(r) as T : null; }
  catch { return null; }
}
function lsSet(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* noop */ }
}

// ── Feed CRUD ─────────────────────────────────────────────────────────────────

export function getLocalFeeds(uid: string): SourceFeed[] {
  return lsGet<SourceFeed[]>(LS_FEEDS(uid)) ?? [];
}

export async function loadSourceFeeds(uid: string): Promise<SourceFeed[]> {
  if (!db) return getLocalFeeds(uid);
  try {
    const snap  = await getDoc(doc(db, 'users', uid));
    const map   = snap.data()?.sourceFeeds as Record<string, SourceFeed> | undefined;
    const feeds = map ? Object.values(map) : [];
    lsSet(LS_FEEDS(uid), feeds);
    return feeds;
  } catch {
    return getLocalFeeds(uid);
  }
}

export async function saveSourceFeed(uid: string, feed: SourceFeed): Promise<void> {
  const current = getLocalFeeds(uid);
  lsSet(LS_FEEDS(uid), [...current.filter(f => f.id !== feed.id), feed]);
  if (!db) return;
  try {
    await setDoc(doc(db, 'users', uid), { sourceFeeds: { [feed.id]: feed } }, { merge: true });
  } catch { /* noop */ }
}

export async function removeSourceFeed(uid: string, feedId: string): Promise<void> {
  lsSet(LS_FEEDS(uid), getLocalFeeds(uid).filter(f => f.id !== feedId));
  if (!db) return;
  try {
    await updateDoc(doc(db, 'users', uid), { [`sourceFeeds.${feedId}`]: deleteField() });
  } catch { /* noop */ }
}

// ── Article cache ─────────────────────────────────────────────────────────────

interface ArticleCache {
  fetchedAt: number;
  articles: NewsArticle[];
}

export function getCachedFeedArticles(uid: string): NewsArticle[] {
  const cached = lsGet<ArticleCache>(LS_ARTICLES(uid));
  if (!cached) return [];
  if (Date.now() - cached.fetchedAt > FEED_CACHE_TTL_MS) return [];
  return cached.articles;
}

function setCachedFeedArticles(uid: string, articles: NewsArticle[]) {
  lsSet(LS_ARTICLES(uid), { fetchedAt: Date.now(), articles });
}

// ── Fetch + normalise ─────────────────────────────────────────────────────────

interface FetchResult {
  feedId: string;
  articles: NewsArticle[];
  error?: string;
}

export async function fetchOneFeed(feed: SourceFeed): Promise<FetchResult> {
  try {
    const xml      = await fetchFeedXml(feed.url);
    const articles = parseRssFeed(xml, feed);
    return { feedId: feed.id, articles };
  } catch (err) {
    return { feedId: feed.id, articles: [], error: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * Fetch all active feeds, merge results, update cache.
 * Returns the full merged article list.
 */
export async function fetchAllFeeds(uid: string, feeds: SourceFeed[]): Promise<NewsArticle[]> {
  const active = feeds.filter(f => f.active);
  if (active.length === 0) return [];

  const results = await Promise.allSettled(active.map(fetchOneFeed));

  // For feeds that errored, keep their previously cached articles instead of
  // silently wiping them for the next hour.
  const prev = lsGet<ArticleCache>(LS_ARTICLES(uid));
  const all: NewsArticle[] = [];
  results.forEach((r, i) => {
    const feedId = active[i].id;
    if (r.status === 'fulfilled' && !r.value.error) {
      all.push(...r.value.articles);
    } else {
      if (r.status === 'fulfilled' && r.value.error) {
        console.warn(`[sourceFeeds] Feed "${active[i].label}" failed: ${r.value.error}`);
      }
      all.push(...(prev?.articles.filter(a => a.feedId === feedId) ?? []));
    }
  });

  setCachedFeedArticles(uid, all);
  return all;
}
