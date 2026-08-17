import { useCallback, useSyncExternalStore } from 'react';

const PREF_KEY = 'ht-trans-pref';

/**
 * Detect a sensible default from the browser language.
 * French speakers → prefer originals (false).
 * Everyone else   → prefer English translations (true).
 */
function detectDefault(): boolean {
  try {
    const lang = (navigator.languages?.[0] ?? navigator.language ?? 'en').toLowerCase();
    return !lang.startsWith('fr');
  } catch {
    return true;
  }
}

// ── Tiny external store so every hook instance shares one value ───────────────
// (Per-instance useState meant toggling one article card left every other
// mounted card showing the old setting.)

let current: boolean = (() => {
  try {
    const stored = localStorage.getItem(PREF_KEY);
    if (stored !== null) return stored === 'en';
  } catch { /* localStorage unavailable */ }
  const defaultVal = detectDefault();
  try { localStorage.setItem(PREF_KEY, defaultVal ? 'en' : 'original'); } catch { /* noop */ }
  return defaultVal;
})();

const listeners = new Set<() => void>();

function setPreference(v: boolean) {
  current = v;
  try { localStorage.setItem(PREF_KEY, v ? 'en' : 'original'); } catch { /* noop */ }
  for (const l of listeners) l();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const getSnapshot = () => current;

/**
 * Global, persisted translation preference.
 * Returns whether to show English translations (true) or originals (false).
 *
 * First visit: auto-detected from navigator.language.
 * Subsequent visits: restored from localStorage.
 * Changing the preference updates every mounted consumer instantly.
 */
export function useTranslationPreference(): {
  showTranslations: boolean;
  toggle: () => void;
  setShowTranslations: (v: boolean) => void;
} {
  const showTranslations = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  const setShowTranslations = useCallback((v: boolean) => setPreference(v), []);
  const toggle = useCallback(() => setPreference(!current), []);

  return { showTranslations, toggle, setShowTranslations };
}
