// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { buildRefreshQueries, toSearchParams } from '@/services/sharedPool';
import { ANCHOR_QUERIES, ROTATION_POOL } from '@/services/queryDefinitions';

describe('buildRefreshQueries', () => {
  it('returns all anchor + rotation queries', () => {
    const queries = buildRefreshQueries();
    expect(queries).toHaveLength(ANCHOR_QUERIES.length + ROTATION_POOL.length);
  });

  it('anchors come first, in order', () => {
    const queries = buildRefreshQueries();
    const anchorIds = queries.slice(0, ANCHOR_QUERIES.length).map(q => q.id);
    expect(anchorIds).toEqual(ANCHOR_QUERIES.map(q => q.id));
  });

  it('covers every rotation query in a single refresh', () => {
    const queries = buildRefreshQueries();
    const ids = new Set(queries.map(q => q.id));
    for (const q of ROTATION_POOL) {
      expect(ids.has(q.id)).toBe(true);
    }
  });

  it('has no duplicate query ids', () => {
    const queries = buildRefreshQueries();
    const ids = queries.map(q => q.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('toSearchParams', () => {
  it('maps countries to country param', () => {
    const result = toSearchParams({
      id: 'test', label: 'Test', scale: 'national',
      countries: ['fr', 'de'],
      languages: ['fr', 'en'],
    });
    expect(result.country).toEqual(['fr', 'de']);
    expect(result.language).toEqual(['fr', 'en']);
  });

  it('defaults language to en when languages omitted', () => {
    const result = toSearchParams({
      id: 'test', label: 'Test', scale: 'national',
    });
    expect(result.language).toBe('en');
  });

  it('defaults size to 10', () => {
    const result = toSearchParams({
      id: 'test', label: 'Test', scale: 'national',
    });
    expect(result.size).toBe(10);
  });

  it('passes through query, category, prioritydomain', () => {
    const result = toSearchParams({
      id: 'test', label: 'Test', scale: 'local',
      query: 'Paris OR Lyon',
      category: 'top',
      prioritydomain: 'top',
    });
    expect(result.query).toBe('Paris OR Lyon');
    expect(result.category).toBe('top');
    expect(result.prioritydomain).toBe('top');
  });

  it('respects custom size', () => {
    const result = toSearchParams({
      id: 'test', label: 'Test', scale: 'national',
      size: 5,
    });
    expect(result.size).toBe(5);
  });
});
