import type { NewsDataSearchParams } from './newsdata-api';
import { EDITORIAL_BEATS, type QueryDefinition } from './queryDefinitions';

export type { QueryDefinition };

/**
 * Return all active editorial beats for a refresh cycle.
 * No rotation — all beats run every refresh to maintain consistent signal coverage.
 */
export function buildRefreshQueries(): QueryDefinition[] {
  return [...EDITORIAL_BEATS];
}

/**
 * Convert a QueryDefinition to NewsDataSearchParams.
 * Maps plural fields (countries, languages) to the API's singular params.
 */
export function toSearchParams(def: QueryDefinition): NewsDataSearchParams {
  const params: NewsDataSearchParams = {
    size: def.size ?? 15,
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
