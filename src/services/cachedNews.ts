import type { NewsArticle, NewsDataArticle } from '@/types/news';
import { fetchNewsDataArticles, convertNewsDataArticle } from './newsdata-api';
import { inferArticleOrigins, loadCoreGazetteer } from '@/utils/geoInference';
import { analyzeArticleHeat, heatLevelToColor } from '@/utils/topicClustering';
import { indexArticleTopics } from '@/utils/topicIndexer';
import { setCacheData, getCacheData, getCacheMetadata } from '@/utils/cache';
import { buildRefreshQueries, toSearchParams } from './sharedPool';
import {
  incrementUsage,
  canMakeRequest,
  SHARED_POOL_BUDGET,
  incrementUserFetch,
  getUserRemainingFetches,
  USER_DAILY_FETCHES,
  syncUsageToFirestore,
} from './apiBudget';
import { buildPersonalizedQueries } from './personalizedFetch';
import type { UserPreferences } from '@/types/preferences';

export interface CachedNewsConfig {
  localNews: NewsArticle[];
  regionalNews: NewsArticle[];
  nationalNews: NewsArticle[];
  international: NewsArticle[];
  lastUpdated: number;
}

type ArticleScale = 'local' | 'regional' | 'national' | 'international';

const CACHE_KEY_LOCAL = 'local_news';
const CACHE_KEY_REGIONAL = 'regional_news';
const CACHE_KEY_NATIONAL = 'national_news';
const CACHE_KEY_INTERNATIONAL = 'international_news';
const CACHE_KEY_LAST_REFRESH = 'last_background_refresh';
const CACHE_TTL = 4 * 60 * 60 * 1000; // refresh interval: 4 hours
// Data outlives the refresh interval so stale articles can be served while a
// background refresh runs (true stale-while-revalidate). With data TTL ==
// refresh interval, the cache was always already expired by the time
// shouldRefreshCache() fired, making the background path dead code.
const DATA_TTL = 24 * 60 * 60 * 1000; // 24 hours
const BACKGROUND_REFRESH_CHECK_INTERVAL = 5 * 60 * 1000; // 5 minutes

/**
 * Shared processing: geocode, infer origins, assign scale, compute heat colors
 */
async function processArticles(articles: NewsArticle[], scale: ArticleScale): Promise<NewsArticle[]> {
  // Single geo path: dateline → NLP → gazetteer → outlet reach → centroid.
  // (A parallel substring-scan geocoder used to run first and claim most
  // articles with far lower precision — removed.)
  await loadCoreGazetteer();
  let processed = inferArticleOrigins(articles);
  processed = processed.map(a => {
    const topics = indexArticleTopics(a, a.language || 'en');
    return {
      ...a,
      scale,
      primaryTopic: topics.primary || undefined,
      secondaryTopics: topics.secondary.length > 0 ? topics.secondary : undefined,
    };
  });

  const clusters = analyzeArticleHeat(processed, scale);

  const clusterMap = new Map<string, typeof clusters[0]>();
  clusters.forEach(cluster => {
    cluster.articles.forEach(a => clusterMap.set(a.id, cluster));
  });

  return processed.map(article => {
    const cluster = clusterMap.get(article.id);
    return {
      ...article,
      color: cluster ? heatLevelToColor(cluster.heatLevel) : '#6B7280',
      heatLevel: cluster?.heatLevel || 0,
      coverage: cluster?.coverage || 1,
    };
  });
}

/**
 * Fetch the shared pool.
 *
 * Preferred path: one request to /api/pool — the server cron ran the whole
 * query sweep already and the result is CDN-cached, so the NewsData budget
 * no longer scales with visitor count and first load is a single download.
 *
 * Fallback path (pool not populated yet / endpoint unavailable): the legacy
 * client-side sweep of every query, budget-gated as before.
 */
async function fetchSharedPool(): Promise<{
  local: NewsArticle[];
  regional: NewsArticle[];
  national: NewsArticle[];
  international: NewsArticle[];
}> {
  const result = {
    local: [] as NewsArticle[],
    regional: [] as NewsArticle[],
    national: [] as NewsArticle[],
    international: [] as NewsArticle[],
  };

  // ── Preferred: server-refreshed pool ──────────────────────────────────────
  try {
    const res = await fetch('/api/pool');
    if (res.ok) {
      const pool = (await res.json()) as {
        updatedAt: number;
        results: Record<ArticleScale, NewsDataArticle[]>;
      };
      const rawTotal = Object.values(pool.results ?? {}).reduce((s, r) => s + (r?.length ?? 0), 0);
      if (rawTotal > 0) {
        for (const scale of Object.keys(result) as ArticleScale[]) {
          const converted = (pool.results[scale] ?? [])
            .map(convertNewsDataArticle)
            .filter((a): a is NewsArticle => a !== null);
          result[scale] = await processArticles(converted, scale);
        }
        return result;
      }
    }
  } catch {
    // fall through to the legacy sweep
  }

  // ── Fallback: legacy client-side sweep ────────────────────────────────────
  if (!canMakeRequest(SHARED_POOL_BUDGET)) {
    console.warn('API budget insufficient for shared pool refresh');
    return result;
  }

  const queries = buildRefreshQueries();

  // Accumulate RAW articles per scale first, then run heat analysis once per
  // scale. Processing per-query (~10 articles at a time) meant the clustering
  // never saw cross-source convergence — the core heat signal.
  const raw: Record<ArticleScale, NewsArticle[]> = {
    local: [], regional: [], national: [], international: [],
  };

  // Execute in small batches (5 concurrent) to avoid rate limits
  const BATCH_SIZE = 5;
  for (let i = 0; i < queries.length; i += BATCH_SIZE) {
    const batch = queries.slice(i, i + BATCH_SIZE);
    const batchResults = await Promise.allSettled(
      batch.map(async (q) => {
        try {
          const params = toSearchParams(q);
          const response = await fetchNewsDataArticles(params);
          incrementUsage(1);
          return { scale: q.scale, articles: response.results.map(convertNewsDataArticle).filter((a): a is NewsArticle => a !== null) };
        } catch (error) {
          console.warn(`Shared pool query failed (${q.id}):`, error);
          return { scale: q.scale, articles: [] };
        }
      })
    );

    for (const r of batchResults) {
      if (r.status === 'fulfilled') {
        raw[r.value.scale].push(...r.value.articles);
      }
    }
  }

  for (const scale of Object.keys(raw) as ArticleScale[]) {
    result[scale] = await processArticles(raw[scale], scale);
  }

  return result;
}

function shouldRefreshCache(): boolean {
  const lastRefresh = getCacheData<number>(CACHE_KEY_LAST_REFRESH);
  if (!lastRefresh) return true;
  return Date.now() - lastRefresh >= CACHE_TTL;
}

export async function getCachedNews(
  forceRefresh: boolean = false
): Promise<CachedNewsConfig> {
  if (!forceRefresh) {
    const cachedLocal = getCacheData<NewsArticle[]>(CACHE_KEY_LOCAL);
    const cachedRegional = getCacheData<NewsArticle[]>(CACHE_KEY_REGIONAL);
    const cachedNational = getCacheData<NewsArticle[]>(CACHE_KEY_NATIONAL);
    const cachedInternational = getCacheData<NewsArticle[]>(CACHE_KEY_INTERNATIONAL);

    if (cachedLocal && cachedRegional && cachedNational && cachedInternational) {
      if (shouldRefreshCache()) {
        refreshCacheInBackground();
      }

      const metadata = getCacheMetadata(CACHE_KEY_LAST_REFRESH);
      return {
        localNews: cachedLocal,
        regionalNews: cachedRegional,
        nationalNews: cachedNational,
        international: cachedInternational,
        lastUpdated: metadata?.timestamp || Date.now(),
      };
    }
  }

  return await fetchAndCacheNews();
}

// Deduplicates concurrent refreshes: the 5-minute interval, a second tab's
// getCachedNews, and a manual refresh would otherwise each start their own
// 30-request sweep.
let fetchInFlight: Promise<CachedNewsConfig> | null = null;

function fetchAndCacheNews(): Promise<CachedNewsConfig> {
  if (fetchInFlight) return fetchInFlight;
  fetchInFlight = doFetchAndCacheNews().finally(() => {
    fetchInFlight = null;
  });
  return fetchInFlight;
}

async function doFetchAndCacheNews(): Promise<CachedNewsConfig> {
  const pool = await fetchSharedPool();

  const total =
    pool.local.length + pool.regional.length + pool.national.length + pool.international.length;
  if (total === 0) {
    // Every query failed or the budget was exhausted. Do NOT cache the empty
    // result — that would poison the app with a zero-story "success" for the
    // whole refresh interval with no error state and no retry.
    throw new Error('News fetch failed — no articles returned (network or API budget issue)');
  }

  const now = Date.now();
  const cacheOpts = (region: string, scale: ArticleScale) => ({
    region,
    scale,
    ttl: DATA_TTL,
  });

  setCacheData(CACHE_KEY_LOCAL, pool.local, cacheOpts('France - Cities', 'local'));
  setCacheData(CACHE_KEY_REGIONAL, pool.regional, cacheOpts('France - Regions', 'regional'));
  setCacheData(CACHE_KEY_NATIONAL, pool.national, cacheOpts('Europe - Countries', 'national'));
  setCacheData(CACHE_KEY_INTERNATIONAL, pool.international, cacheOpts('World', 'international'));
  setCacheData(CACHE_KEY_LAST_REFRESH, now, cacheOpts('System', 'international'));

  return {
    localNews: pool.local,
    regionalNews: pool.regional,
    nationalNews: pool.national,
    international: pool.international,
    lastUpdated: now,
  };
}

async function refreshCacheInBackground(): Promise<void> {
  try {
    await fetchAndCacheNews();
    window.dispatchEvent(new CustomEvent('cacheRefreshed'));
  } catch (error) {
    console.error('Background cache refresh failed:', error);
  }
}

export async function refreshNewsCache(): Promise<CachedNewsConfig> {
  return getCachedNews(true);
}

/**
 * Execute a personalized fetch for a signed-in user.
 * Uses their preference topics + locations to build targeted queries.
 * Results are cached separately and merged with shared pool.
 */
export async function fetchPersonalizedNews(
  uid: string,
  preferences: UserPreferences,
  quota: number = USER_DAILY_FETCHES
): Promise<NewsArticle[]> {
  // Distinguish the user's own quota from global pool exhaustion — showing an
  // upgrade prompt when the shared budget is empty would sell an upgrade that
  // cannot help.
  if (getUserRemainingFetches(uid, quota) <= 0) {
    throw new Error('Daily personalized fetch limit reached');
  }
  if (!canMakeRequest(1)) {
    throw new Error('Shared news budget exhausted for today — please try again later');
  }

  const queries = buildPersonalizedQueries(preferences);
  if (queries.length === 0) return [];

  const articles: NewsArticle[] = [];
  let successCount = 0;

  for (const params of queries) {
    try {
      const response = await fetchNewsDataArticles(params);
      incrementUsage(1);
      successCount++;
      articles.push(...response.results.map(convertNewsDataArticle).filter((a): a is NewsArticle => a !== null));
    } catch (error) {
      console.warn('Personalized fetch query failed:', error);
    }
  }

  // Only charge the user's daily fetch when at least one query actually ran
  if (successCount === 0) {
    throw new Error('Personalized fetch failed — network or API issue');
  }
  incrementUserFetch(uid);
  syncUsageToFirestore(uid).catch(console.warn); // fire-and-forget

  // Process and cache
  const processed = await processArticles(articles, 'international');
  setCacheData(`personalized_news_${uid}`, processed, {
    region: 'Personalized',
    scale: 'international',
    ttl: CACHE_TTL,
  });

  return processed;
}

/**
 * Get cached personalized articles (if any).
 */
export function getCachedPersonalizedNews(uid: string): NewsArticle[] {
  return getCacheData<NewsArticle[]>(`personalized_news_${uid}`) || [];
}

let refreshIntervalId: ReturnType<typeof setInterval> | null = null;

export function initializeBackgroundRefresh(): () => void {
  if (refreshIntervalId) {
    clearInterval(refreshIntervalId);
  }

  refreshIntervalId = setInterval(() => {
    if (shouldRefreshCache()) {
      refreshCacheInBackground();
    }
  }, BACKGROUND_REFRESH_CHECK_INTERVAL);

  return () => {
    if (refreshIntervalId) {
      clearInterval(refreshIntervalId);
      refreshIntervalId = null;
    }
  };
}
