// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { buildStoryShareUrl, getStoryIdFromSearch } from '@/utils/shareStory';

describe('buildStoryShareUrl', () => {
  it('builds an /app?story= link on the given origin', () => {
    expect(buildStoryShareUrl('abc123', 'https://heatnews.app')).toBe(
      'https://heatnews.app/app?story=abc123',
    );
  });

  it('URL-encodes ids with special characters', () => {
    expect(buildStoryShareUrl('id with spaces&=', 'https://x.test')).toBe(
      'https://x.test/app?story=id%20with%20spaces%26%3D',
    );
  });

  it('defaults to window.location.origin', () => {
    const url = buildStoryShareUrl('abc');
    expect(url).toBe(`${window.location.origin}/app?story=abc`);
  });
});

describe('getStoryIdFromSearch', () => {
  it('extracts the story id', () => {
    expect(getStoryIdFromSearch('?story=abc123')).toBe('abc123');
  });

  it('decodes percent-encoded ids', () => {
    expect(getStoryIdFromSearch('?story=id%20with%20spaces%26%3D')).toBe('id with spaces&=');
  });

  it('returns null when absent or empty', () => {
    expect(getStoryIdFromSearch('')).toBeNull();
    expect(getStoryIdFromSearch('?checkout=success')).toBeNull();
    expect(getStoryIdFromSearch('?story=')).toBeNull();
    expect(getStoryIdFromSearch('?story=%20%20')).toBeNull();
  });

  it('coexists with other params', () => {
    expect(getStoryIdFromSearch('?checkout=success&story=xyz')).toBe('xyz');
  });
});
