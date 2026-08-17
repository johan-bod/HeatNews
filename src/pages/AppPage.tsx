import { useEffect, useState, useCallback, useMemo, useRef, lazy, Suspense } from 'react';
import Navbar from '../components/Navbar';
import NewsDemo from '../components/NewsDemo';
import Footer from '../components/Footer';
import MapSection from '../components/MapSection';
import ErrorBoundary from '@/components/ErrorBoundary';
import { NewsFilters, type NewsFiltersType } from '../components/NewsFilters';
import { NewsSearch, type SearchParams } from '../components/NewsSearch';
import { getCachedNews, refreshNewsCache, initializeBackgroundRefresh, fetchPersonalizedNews, getCachedPersonalizedNews } from '@/services/cachedNews';
import { getUserRemainingFetches, USER_DAILY_FETCHES, loadUsageFromFirestore, onRemoteBudgetUpdate } from '@/services/apiBudget';
import RefreshIndicator from '@/components/RefreshIndicator';
import SoftGate from '@/components/SoftGate';
import GlobeLegend from '@/components/GlobeLegend';
import PersonalizeCTA from '@/components/PersonalizeCTA';
import { useAuth } from '@/contexts/AuthContext';
import { LoginButton } from '@/components/LoginButton';
import useSubscription from '@/hooks/useSubscription';
import { searchAndFilterNews } from '@/services/newsdata-api';
import { geocodeArticles } from '@/utils/geocoding';
import { analyzeArticleHeat, heatLevelToColor } from '@/utils/topicClustering';
import type { StoryCluster } from '@/utils/topicClustering';
import { useClusteringWorker } from '@/hooks/useClusteringWorker';
import { indexArticleTopics } from '@/utils/topicIndexer';
import type { NewsArticle } from '@/types/news';
import { RefreshCw, AlertTriangle, Flame, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { usePreferences } from '@/hooks/usePreferences';
import { useSourceFeeds } from '@/hooks/useSourceFeeds';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { toast } from '@/components/ui/sonner';
import { useLocation } from 'react-router-dom';
import type { Topic } from '@/data/keywords/taxonomy';
import type { PreferenceLocation } from '@/types/preferences';
import { getStoryIdFromSearch } from '@/utils/shareStory';

const OnboardingModal = lazy(() => import('@/components/onboarding/OnboardingModal'));
const GuideTour = lazy(() => import('@/components/GuideTour'));

type ArticleScale = 'local' | 'regional' | 'national' | 'international';
type ScaleFilter = 'all' | ArticleScale;

// KNOWN ISSUE (L18): runs on main thread — can cause brief jank on large sets.
// Long-term fix: route through useClusteringWorker (same pattern as initial load).
function processFilteredArticles(
  articles: NewsArticle[],
  scale: ScaleFilter
): NewsArticle[] {
  let processed = geocodeArticles(articles);
  const scaleValue: ArticleScale = scale === 'all' ? 'international' : scale;

  // Always assign a scale — articles without one are dropped by the globe's
  // altitude filter, so "all"-scope search results would render nowhere.
  processed = processed.map(a => ({ ...a, scale: scaleValue }));

  // Run topic indexer
  processed = processed.map(a => {
    const topics = indexArticleTopics(a, a.language || 'en');
    return {
      ...a,
      primaryTopic: topics.primary || undefined,
      secondaryTopics: topics.secondary.length > 0 ? topics.secondary : undefined,
    };
  });

  const clusters = analyzeArticleHeat(processed, scaleValue);
  const clusterMap = new Map<string, StoryCluster>();
  clusters.forEach(cluster => {
    cluster.articles.forEach(a => clusterMap.set(a.id, cluster));
  });

  return processed.map(article => {
    const cluster = clusterMap.get(article.id);
    return {
      ...article,
      color: cluster ? heatLevelToColor(cluster.heatLevel) : '#94A3B8',
      heatLevel: cluster?.heatLevel || 0,
      coverage: cluster?.coverage || 1,
    };
  });
}

function combineArticles(config: Awaited<ReturnType<typeof getCachedNews>>): NewsArticle[] {
  return [
    ...config.localNews,
    ...config.regionalNews,
    ...config.nationalNews,
    ...config.international,
  ];
}

const Index = () => {
  useDocumentTitle('Live Map — HeatStory');
  const location = useLocation();

  // Show success toast when returning from Stripe checkout
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('checkout') === 'success') {
      toast.success('Welcome to Pro! Your subscription is now active.', { duration: 6000 });
      // Clean the URL without triggering a navigation
      window.history.replaceState({}, '', '/app');
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [allArticles, setAllArticles] = useState<NewsArticle[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [currentFilters, setCurrentFilters] = useState<NewsFiltersType | null>(null);
  const [currentSearch, setCurrentSearch] = useState<SearchParams | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [selectedScale, setSelectedScale] = useState<ScaleFilter>('national');
  const [globeFlyTo, setGlobeFlyTo] = useState<((lat: number, lng: number, alt?: number) => void) | null>(null);
  const [globeFlyToResults, setGlobeFlyToResults] = useState<((articles: NewsArticle[]) => void) | null>(null);
  const baseArticlesRef = useRef<NewsArticle[]>([]);
  // Sequencing guard: a slow search resolving after a newer one must not
  // overwrite the newer results.
  const searchSeqRef = useRef(0);
  const [searchResultIds, setSearchResultIds] = useState<Set<string> | null>(null);
  const { preferences, needsOnboarding, setTopics, setLocations, completeOnboarding, updatePreferences } = usePreferences();
  const [showPreferences, setShowPreferences] = useState(false);
  const { user } = useAuth();
  const subscription = useSubscription();
  const dailyFetchQuota = subscription.isPaid ? 5 : USER_DAILY_FETCHES;
  const { feedArticles } = useSourceFeeds(subscription.isPaid);
  const [personalizedArticles, setPersonalizedArticles] = useState<NewsArticle[]>([]);
  const [remainingFetches, setRemainingFetches] = useState(0);
  const [showSoftGate, setShowSoftGate] = useState(false);
  const [isPersonalizing, setIsPersonalizing] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  // Shared-story deep link (/app?story=<id>) — captured once on mount
  const [deepLinkStoryId, setDeepLinkStoryId] = useState<string | null>(
    () => getStoryIdFromSearch(window.location.search)
  );

  const clearDeepLink = useCallback(() => {
    setDeepLinkStoryId(null);
    const params = new URLSearchParams(window.location.search);
    if (params.has('story')) {
      params.delete('story');
      const qs = params.toString();
      window.history.replaceState({}, '', qs ? `/app?${qs}` : '/app');
    }
  }, []);


  // Merge shared pool + personalized + primary source feeds, deduplicate by id
  const mergedArticles = useMemo(() => {
    const merged = [...allArticles, ...personalizedArticles, ...feedArticles];
    const seen = new Set<string>();
    return merged.filter(a => {
      if (seen.has(a.id)) return false;
      seen.add(a.id);
      return true;
    });
  }, [allArticles, personalizedArticles, feedArticles]);

  const { clusters, heatById, isClustering, runClustering } = useClusteringWorker();
  useEffect(() => {
    runClustering(mergedArticles);
  }, [mergedArticles, runClustering]);

  // Apply the worker's heat overlay immutably — worker results are structured
  // clones, so mutating them never reaches these rendered article objects.
  const heatedArticles = useMemo(() => {
    if (heatById.size === 0) return mergedArticles;
    return mergedArticles.map(a => {
      const heat = heatById.get(a.id);
      return heat ? { ...a, heatLevel: heat.heatLevel, color: heat.color } : a;
    });
  }, [mergedArticles, heatById]);

  const articles = useMemo(() => {
    if (selectedScale === 'all') return heatedArticles;
    // Primary source articles have scale='international' — always include them
    return heatedArticles.filter(a => a.scale === selectedScale || a.sourceType === 'primary_source');
  }, [heatedArticles, selectedScale]);

  // Validate the deep link once articles are in: clear it (with a heads-up)
  // if the story has rotated out of the shared pool or has no coordinates.
  useEffect(() => {
    if (!deepLinkStoryId || isLoading) return;
    const target = mergedArticles.find(a => a.id === deepLinkStoryId);
    if (mergedArticles.length > 0 && (!target || !target.coordinates)) {
      toast.info('That shared story is no longer in the live feed — showing the latest stories instead.');
      clearDeepLink();
    }
  }, [deepLinkStoryId, isLoading, mergedArticles, clearDeepLink]);

  const loadNews = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);
      const newsConfig = await getCachedNews();
      const combined = combineArticles(newsConfig);
      baseArticlesRef.current = combined;
      setAllArticles(combined);
      setLastUpdated(new Date(newsConfig.lastUpdated));
    } catch (err) {
      console.error('Failed to load news:', err);
      setError(err as Error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const cleanup = initializeBackgroundRefresh();
    const handleCacheRefresh = () => {
      setSearchResultIds(null); // clear stale search dimming after refresh
      loadNews();
    };
    window.addEventListener('cacheRefreshed', handleCacheRefresh);
    return () => {
      cleanup();
      window.removeEventListener('cacheRefreshed', handleCacheRefresh);
    };
  }, [loadNews]);

  useEffect(() => {
    loadNews();
  }, [loadNews]);

  // Load personalized cache + sync usage on sign-in
  useEffect(() => {
    if (!user) {
      setPersonalizedArticles([]);
      setRemainingFetches(0);
      return;
    }
    setPersonalizedArticles(getCachedPersonalizedNews(user.uid));
    setRemainingFetches(getUserRemainingFetches(user.uid, dailyFetchQuota));
    loadUsageFromFirestore(user.uid).then(() => {
      setRemainingFetches(getUserRemainingFetches(user.uid, dailyFetchQuota));
    });

    const unsubBudget = onRemoteBudgetUpdate(() => {
      setRemainingFetches(getUserRemainingFetches(user.uid, dailyFetchQuota));
    });
    return () => unsubBudget();
  }, [user, dailyFetchQuota]);

  const handleRefresh = useCallback(async () => {
    try {
      setIsRefreshing(true);
      setError(null);
      const newsConfig = await refreshNewsCache();
      const combined = combineArticles(newsConfig);
      baseArticlesRef.current = combined;
      setAllArticles(combined);
      setLastUpdated(new Date(newsConfig.lastUpdated));
    } catch (err) {
      console.error('Failed to refresh news:', err);
      setError(err as Error);
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  const handleFilterChange = useCallback(async (filters: NewsFiltersType) => {
    const seq = ++searchSeqRef.current;
    try {
      setIsSearching(true);
      setError(null);
      setCurrentFilters(filters);
      setSelectedScale(filters.scale);

      const filteredArticles = await searchAndFilterNews({
        countries: filters.countries,
        languages: filters.languages,
        categories: filters.categories,
        scale: filters.scale,
        prioritydomain: filters.prioritydomain,
        size: 10,
      });
      if (seq !== searchSeqRef.current) return; // superseded by a newer request

      const processed = processFilteredArticles(filteredArticles, filters.scale);

      if (processed.length === 0) {
        setError(new Error('No articles found for these filters'));
        setSearchResultIds(null);
        return;
      }

      const resultIds = new Set(processed.map(a => a.id));
      setSearchResultIds(resultIds);

      // Merge new results into base articles
      const merged = [...baseArticlesRef.current];
      for (const article of processed) {
        if (!merged.find(a => a.id === article.id)) {
          merged.push(article);
        }
      }
      setAllArticles(merged);
      setLastUpdated(new Date());

      if (globeFlyToResults) globeFlyToResults(processed);
    } catch (err) {
      console.error('Failed to filter news:', err);
      setError(err as Error);
    } finally {
      setIsSearching(false);
    }
  }, [globeFlyToResults]);

  const handleSearch = useCallback(async (search: SearchParams) => {
    const seq = ++searchSeqRef.current;
    try {
      setIsSearching(true);
      setError(null);
      setCurrentSearch(search);
      setSelectedScale(search.scale);

      const searchedArticles = await searchAndFilterNews({
        query: search.query,
        scale: search.scale,
        size: 10,
      });
      if (seq !== searchSeqRef.current) return; // superseded by a newer request

      const processed = processFilteredArticles(searchedArticles, search.scale);

      if (processed.length === 0) {
        setError(new Error(`No articles found for "${search.query}"`));
        setSearchResultIds(null);
        return;
      }

      const resultIds = new Set(processed.map(a => a.id));
      setSearchResultIds(resultIds);

      // Merge new results into base articles
      const merged = [...baseArticlesRef.current];
      for (const article of processed) {
        if (!merged.find(a => a.id === article.id)) {
          merged.push(article);
        }
      }
      setAllArticles(merged);
      setLastUpdated(new Date());

      if (globeFlyToResults) globeFlyToResults(processed);
    } catch (err) {
      console.error('Failed to search news:', err);
      setError(err as Error);
    } finally {
      setIsSearching(false);
    }
  }, [globeFlyToResults]);

  // Stable identity is load-bearing: an inline prop here re-fires GlobeView's
  // [onFlyToReady] effect every render, which stores fresh closures via
  // setGlobeFlyTo → re-render → new inline prop → infinite render churn.
  const handleFlyToReady = useCallback(
    (fn: (lat: number, lng: number, alt?: number) => void, fnResults?: (articles: NewsArticle[]) => void) => {
      setGlobeFlyTo(() => fn);
      if (fnResults) setGlobeFlyToResults(() => fnResults);
    },
    []
  );

  const handleArticleLocate = useCallback((lat: number, lng: number) => {
    // Scroll to globe first, then fly
    const globeEl = document.getElementById('globe-section');
    if (globeEl) {
      globeEl.scrollIntoView({ behavior: 'smooth' });
    }
    // Small delay to let scroll finish before flying
    setTimeout(() => {
      if (globeFlyTo) globeFlyTo(lat, lng);
    }, 400);
  }, [globeFlyTo]);

  const handleClearFilters = useCallback(() => {
    setCurrentFilters(null);
    setCurrentSearch(null);
    setSelectedScale('national');
    setSearchResultIds(null);
    setAllArticles(baseArticlesRef.current);
    if (globeFlyTo) globeFlyTo(46.5, 2.5, 0.8);
  }, [globeFlyTo]);

  const handlePersonalizedRefresh = useCallback(async () => {
    if (!user) return;
    if (remainingFetches <= 0) {
      setShowSoftGate(true);
      return;
    }
    try {
      setIsPersonalizing(true);
      const newArticles = await fetchPersonalizedNews(user.uid, preferences, dailyFetchQuota);
      setPersonalizedArticles(newArticles);
      setRemainingFetches(getUserRemainingFetches(user.uid, dailyFetchQuota));
    } catch (error) {
      if ((error as Error).message.includes('limit reached')) {
        setShowSoftGate(true);
      } else {
        setError(error as Error);
      }
    } finally {
      setIsPersonalizing(false);
    }
  }, [user, remainingFetches, preferences, dailyFetchQuota]);

  const handleOnboardingComplete = useCallback(async (topics: Topic[], locations: PreferenceLocation[]) => {
    await updatePreferences({
      topics,
      locations,
      onboardingComplete: true,
    });
    setShowPreferences(false);
  }, [updatePreferences]);

  const handleOnboardingSkip = useCallback(async () => {
    await completeOnboarding();
    setShowPreferences(false);
  }, [completeOnboarding]);

  const handleOpenPreferences = useCallback(() => {
    setShowPreferences(true);
  }, []);

  // Full-page loading screen on initial load
  if ((isLoading || (isClustering && clusters.length === 0)) && allArticles.length === 0) {
    return (
      <div className="min-h-screen bg-background noise-bg relative flex flex-col">
        <Navbar />
        <div className="flex-1 flex flex-col items-center justify-center gap-4">
          <div className="relative">
            <Flame className="w-10 h-10 text-amber-500 animate-pulse-warm" />
            <div className="absolute inset-0 bg-amber-500/20 blur-xl rounded-full" />
          </div>
          <p className="font-body text-sm text-navy-700/40">Fetching today's stories...</p>
        </div>
      </div>
    );
  }

  if (!isLoading && error && allArticles.length === 0) {
    return (
      <div className="min-h-screen bg-[#0a0a0f] flex flex-col">
        <Navbar />
        <div className="flex-1 flex flex-col items-center justify-center gap-6 px-6 text-center">
          <AlertTriangle className="w-10 h-10 text-amber-500/60" />
          <div>
            <h2 className="font-display text-xl font-semibold text-ivory-100 mb-2">
              Couldn't load stories
            </h2>
            <p className="font-body text-sm text-ivory-200/50 max-w-sm">
              {error.message.includes('401') || error.message.includes('403')
                ? 'API key issue — check your NewsData.io credentials.'
                : error.message.includes('429')
                ? 'API rate limit reached. Stories will refresh automatically soon.'
                : 'Network error. Check your connection and try again.'}
            </p>
          </div>
          <button
            onClick={loadNews}
            className="flex items-center gap-2 bg-amber-500 hover:bg-amber-400 text-[#0a0a0f] font-semibold px-6 py-2.5 rounded-lg transition-colors text-sm"
          >
            <RefreshCw className="w-4 h-4" />
            Try again
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background noise-bg relative">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-[100] focus:bg-amber-500 focus:text-navy-900 focus:px-4 focus:py-2 focus:rounded-lg font-body text-sm">Skip to content</a>
      <Navbar onOpenPreferences={preferences.onboardingComplete ? handleOpenPreferences : undefined} />

      <main id="main-content">
      {/* Demo mode banner — shown to unauthenticated visitors */}
      {!user && (
        <div className="w-full bg-amber-500/10 border-b border-amber-500/20">
          <div className="max-w-4xl mx-auto px-6 py-2.5 flex items-center justify-between gap-4 flex-wrap">
            <p className="font-body text-xs text-amber-200/80">
              <span className="font-semibold text-amber-300">Live demo</span>
              {' '}— you're viewing the shared real-time feed.
              Sign in to personalize your feed, save stories, and set alerts.
            </p>
            <LoginButton redirectTo="/app" />
          </div>
        </div>
      )}

      {/* Search & Filters — dark band above globe */}
      <div className="w-full bg-navy-900 border-b border-ivory-200/5">
        <div className="max-w-4xl mx-auto px-4 py-3 sm:px-6 sm:py-4 space-y-3">

          {/* Mobile: icon toggle + active query label (hidden on sm+) */}
          <div className="flex items-center gap-2 sm:hidden">
            <button
              onClick={() => setSearchOpen(o => !o)}
              aria-label="Toggle search"
              aria-expanded={searchOpen}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-ivory-200/10 text-ivory-200/60 hover:text-amber-400 hover:bg-ivory-200/15 transition-colors text-xs font-body"
            >
              <Search className="w-4 h-4" />
              {searchOpen ? 'Close' : 'Search'}
            </button>
            {currentSearch?.query && (
              <span className="text-[11px] text-amber-400/80 font-body truncate max-w-[180px]">
                "{currentSearch.query}"
              </span>
            )}
            {currentSearch?.query && (
              <button
                onClick={handleClearFilters}
                className="ml-auto text-[11px] text-ivory-200/40 hover:text-ivory-200/70 font-body"
              >
                Clear
              </button>
            )}
          </div>

          {/* Mobile: expandable search panel */}
          {searchOpen && (
            <div className="sm:hidden">
              <NewsSearch
                onSearch={(p) => { handleSearch(p); setSearchOpen(false); }}
                onClear={handleClearFilters}
                isSearching={isSearching}
                currentSearch={currentSearch || undefined}
              />
            </div>
          )}

          {/* Desktop: always-visible full search + filters */}
          <div className="hidden sm:block space-y-3">
            <NewsSearch
              onSearch={handleSearch}
              onClear={handleClearFilters}
              isSearching={isSearching}
              currentSearch={currentSearch || undefined}
            />
            <NewsFilters
              onFilterChange={handleFilterChange}
              onClear={handleClearFilters}
              currentFilters={currentFilters || undefined}
            />
          </div>

          {/* Mobile: always-visible filters */}
          <div className="sm:hidden">
            <NewsFilters
              onFilterChange={handleFilterChange}
              onClear={handleClearFilters}
              currentFilters={currentFilters || undefined}
            />
          </div>

        </div>
      </div>

      {/* Globe — full width, dark background */}
      <ErrorBoundary>
        <MapSection
          articles={heatedArticles}
          clusters={clusters}
          onFlyToReady={handleFlyToReady}
          preferenceLocations={preferences.locations}
          searchResultIds={searchResultIds}
          selectedScale={selectedScale}
          focusArticleId={deepLinkStoryId}
          onFocusHandled={clearDeepLink}
        />
      </ErrorBoundary>
      <GlobeLegend />

      {/* Refresh controls — inline below globe legend */}
      <div className="w-full bg-navy-900 border-b border-ivory-200/5">
        <div className="max-w-4xl mx-auto px-6 py-3 flex items-center justify-center gap-4 flex-wrap">
          <Button
            onClick={handleRefresh}
            disabled={isRefreshing}
            variant="outline"
            size="sm"
            className="bg-transparent text-ivory-200/60 hover:text-amber-400 border-ivory-200/10 hover:border-amber-500/30 font-body text-xs"
          >
            <RefreshCw className={`w-3 h-3 mr-1.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            {isRefreshing ? 'Refreshing...' : 'Refresh'}
          </Button>
          <RefreshIndicator
            remaining={remainingFetches}
            total={dailyFetchQuota}
            onRefresh={handlePersonalizedRefresh}
            isRefreshing={isPersonalizing}
            isSignedIn={!!user}
          />
          {lastUpdated && !isLoading && (
            <span className="font-body text-[10px] text-ivory-200/25">
              Updated {lastUpdated.toLocaleTimeString()}
            </span>
          )}
        </div>
      </div>

      {/* Personalize CTA — shown to anonymous or non-onboarded users */}
      <PersonalizeCTA
        hasCompletedOnboarding={preferences.onboardingComplete}
        onOpenPreferences={handleOpenPreferences}
      />

      <NewsDemo articles={articles} isLoading={isLoading} selectedScale={selectedScale} onArticleLocate={handleArticleLocate} clusters={clusters} />

      {/* Soft gate */}
      {showSoftGate && (
        <SoftGate onDismiss={() => setShowSoftGate(false)} />
      )}

      </main>
      <Footer />

      {/* Error toast */}
      {error && (
        <div className="fixed bottom-4 right-4 bg-red-600 text-white px-5 py-3 rounded-lg shadow-lg z-50 max-w-sm">
          <p className="font-body text-sm">
            <strong>Failed to load news.</strong>
            <br />
            <span className="text-red-100 text-xs">{error.message}</span>
            <br />
            <button onClick={handleRefresh} className="underline mt-1.5 text-xs hover:text-red-100">
              Try again
            </button>
          </p>
        </div>
      )}

      {/* Onboarding / Preferences modal */}
      <Suspense fallback={null}>
        {(needsOnboarding || showPreferences) && (
          <OnboardingModal
            onComplete={handleOnboardingComplete}
            onSkip={handleOnboardingSkip}
            initialTopics={preferences.topics}
            initialLocations={preferences.locations}
          />
        )}
      </Suspense>

      {/* First-use guide tour — fires once after onboarding is done */}
      <Suspense fallback={null}>
        {!needsOnboarding && !isLoading && <GuideTour isReady={!isLoading && clusters.length > 0} />}
      </Suspense>
    </div>
  );
};

export default Index;
