// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { EDITORIAL_BEATS, type QueryDefinition } from '@/services/queryDefinitions';

describe('EDITORIAL_BEATS', () => {
  it('has exactly 16 beats', () => {
    expect(EDITORIAL_BEATS).toHaveLength(16);
  });

  it('all beats have required fields: id, label, description, beatCategory, scale', () => {
    for (const q of EDITORIAL_BEATS) {
      expect(q.id).toBeTruthy();
      expect(q.label).toBeTruthy();
      expect(q.description).toBeTruthy();
      expect(['global-signal', 'europe-france', 'thematic', 'wire']).toContain(q.beatCategory);
      expect(['local', 'regional', 'national', 'international']).toContain(q.scale);
    }
  });

  it('has no duplicate IDs', () => {
    const ids = EDITORIAL_BEATS.map(q => q.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('all IDs start with beat-', () => {
    for (const q of EDITORIAL_BEATS) {
      expect(q.id).toMatch(/^beat-/);
    }
  });

  it('has 8 global-signal beats', () => {
    const count = EDITORIAL_BEATS.filter(q => q.beatCategory === 'global-signal').length;
    expect(count).toBe(8);
  });

  it('has 4 europe-france beats', () => {
    const count = EDITORIAL_BEATS.filter(q => q.beatCategory === 'europe-france').length;
    expect(count).toBe(4);
  });

  it('has 2 thematic beats', () => {
    const count = EDITORIAL_BEATS.filter(q => q.beatCategory === 'thematic').length;
    expect(count).toBe(2);
  });

  it('has 2 wire beats', () => {
    const count = EDITORIAL_BEATS.filter(q => q.beatCategory === 'wire').length;
    expect(count).toBe(2);
  });

  it('all beats use size 15', () => {
    for (const q of EDITORIAL_BEATS) {
      expect(q.size).toBe(15);
    }
  });

  it('global-signal beats target international scale', () => {
    const globalBeats = EDITORIAL_BEATS.filter(q => q.beatCategory === 'global-signal');
    for (const q of globalBeats) {
      expect(q.scale).toBe('international');
    }
  });

  it('majority of beats use prioritydomain top', () => {
    const withPriority = EDITORIAL_BEATS.filter(q => q.prioritydomain === 'top');
    expect(withPriority.length).toBeGreaterThanOrEqual(12);
  });

  it('languages arrays are non-empty when present', () => {
    for (const q of EDITORIAL_BEATS) {
      if (q.languages !== undefined) {
        expect(Array.isArray(q.languages)).toBe(true);
        expect(q.languages.length).toBeGreaterThan(0);
      }
    }
  });

  it('countries arrays are non-empty when present', () => {
    for (const q of EDITORIAL_BEATS) {
      if (q.countries !== undefined) {
        expect(Array.isArray(q.countries)).toBe(true);
        expect(q.countries.length).toBeGreaterThan(0);
      }
    }
  });

  it('europe-france beats include French and francophone coverage', () => {
    const euFr = EDITORIAL_BEATS.filter(q => q.beatCategory === 'europe-france');
    const hasFrench = euFr.some(q => q.languages?.includes('fr'));
    expect(hasFrench).toBe(true);
  });

  it('global-signal beats are English-language', () => {
    const global = EDITORIAL_BEATS.filter(q => q.beatCategory === 'global-signal');
    for (const q of global) {
      expect(q.languages).toContain('en');
    }
  });
});
