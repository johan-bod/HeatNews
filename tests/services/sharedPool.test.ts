// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { buildRefreshQueries, toSearchParams } from '@/services/sharedPool';
import { EDITORIAL_BEATS } from '@/services/queryDefinitions';

describe('buildRefreshQueries', () => {
  it('returns all 16 editorial beats', () => {
    const queries = buildRefreshQueries();
    expect(queries).toHaveLength(16);
  });

  it('matches EDITORIAL_BEATS exactly', () => {
    const queries = buildRefreshQueries();
    expect(queries.map(q => q.id)).toEqual(EDITORIAL_BEATS.map(q => q.id));
  });

  it('returns a new array each call (no shared reference mutation)', () => {
    const a = buildRefreshQueries();
    const b = buildRefreshQueries();
    expect(a).not.toBe(b);
    expect(a).toEqual(b);
  });
});

describe('toSearchParams', () => {
  it('maps multiple countries to country array', () => {
    const result = toSearchParams({
      id: 'test', label: 'Test', description: 'Test', beatCategory: 'wire',
      scale: 'national',
      countries: ['fr', 'de'],
      languages: ['fr', 'en'],
    });
    expect(result.country).toEqual(['fr', 'de']);
    expect(result.language).toEqual(['fr', 'en']);
  });

  it('maps single country to string (not array)', () => {
    const result = toSearchParams({
      id: 'test', label: 'Test', description: 'Test', beatCategory: 'wire',
      scale: 'national',
      countries: ['fr'],
      languages: ['fr'],
    });
    expect(result.country).toBe('fr');
    expect(result.language).toBe('fr');
  });

  it('defaults language to en when languages omitted', () => {
    const result = toSearchParams({
      id: 'test', label: 'Test', description: 'Test', beatCategory: 'wire',
      scale: 'national',
    });
    expect(result.language).toBe('en');
  });

  it('defaults size to 15', () => {
    const result = toSearchParams({
      id: 'test', label: 'Test', description: 'Test', beatCategory: 'wire',
      scale: 'national',
    });
    expect(result.size).toBe(15);
  });

  it('passes through query, category, prioritydomain', () => {
    const result = toSearchParams({
      id: 'test', label: 'Test', description: 'Test', beatCategory: 'global-signal',
      scale: 'international',
      query: 'conflict OR ceasefire',
      category: 'world',
      prioritydomain: 'top',
    });
    expect(result.query).toBe('conflict OR ceasefire');
    expect(result.category).toBe('world');
    expect(result.prioritydomain).toBe('top');
  });

  it('respects custom size', () => {
    const result = toSearchParams({
      id: 'test', label: 'Test', description: 'Test', beatCategory: 'wire',
      scale: 'national',
      size: 5,
    });
    expect(result.size).toBe(5);
  });

  it('omits country param when countries not set', () => {
    const result = toSearchParams({
      id: 'test', label: 'Test', description: 'Test', beatCategory: 'global-signal',
      scale: 'international',
      languages: ['en'],
    });
    expect(result.country).toBeUndefined();
  });
});
