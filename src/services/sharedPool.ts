import { ANCHOR_QUERIES, ROTATION_POOL, type QueryDefinition } from './queryDefinitions';

// Defined here (not in newsdata-api) so this module stays dependency-free:
// api/pool-refresh.ts imports it server-side, where `@/` aliases don't exist.
export interface NewsDataSearchParams {
  query?: string;
  country?: string | string[];
  category?: string | string[];
  language?: string | string[];
  size?: number;
  page?: string;
  domain?: string;
  domainurl?: string;
  prioritydomain?: 'top' | 'medium' | 'low';
  excludedomain?: string;
}

/**
 * Build the list of queries for one shared pool refresh: all anchors plus the
 * whole rotation pool. (A rotation-index scheme existed here, but the slice
 * size equaled the pool size, so it always returned the full pool — the
 * index, its localStorage key, and the wrap-around slice were pure overhead.)
 */
export function buildRefreshQueries(): QueryDefinition[] {
  return [...ANCHOR_QUERIES, ...ROTATION_POOL];
}

/**
 * Convert a QueryDefinition to NewsDataSearchParams.
 * Maps plural fields (countries, languages) to the API's singular params.
 */
export function toSearchParams(def: QueryDefinition): NewsDataSearchParams {
  const params: NewsDataSearchParams = {
    size: def.size ?? 10,
  };

  if (def.countries) {
    params.country = def.countries.length === 1 ? def.countries[0] : def.countries;
  }

  if (def.languages) {
    params.language = def.languages.length === 1 ? def.languages[0] : def.languages;
  } else {
    params.language = 'en';
  }

  if (def.query) params.query = def.query;
  if (def.category) params.category = def.category;
  if (def.prioritydomain) params.prioritydomain = def.prioritydomain;

  return params;
}
