import { useState, useMemo } from 'react';
import { ChevronLeft, ChevronRight, Flame, RefreshCw, ExternalLink, Sparkles, X } from 'lucide-react';
import type { NewsArticle } from '@/types/news';
import type { StoryCluster } from '@/utils/topicClustering';
import { Button } from '@/components/ui/button';
import RefreshIndicator from '@/components/RefreshIndicator';

interface StoriesSidebarProps {
  clusters: StoryCluster[];
  isLoading: boolean;
  isClustering: boolean;
  onArticleFocus: (article: NewsArticle) => void;
  onOpenInvestigate: (article: NewsArticle, cluster: StoryCluster) => void;
  lastUpdated: Date | null;
  isRefreshing: boolean;
  onRefresh: () => void;
  remainingFetches: number;
  dailyFetchQuota: number;
  onPersonalizedRefresh: () => void;
  isPersonalizing: boolean;
  isSignedIn: boolean;
  hasCompletedOnboarding: boolean;
  onOpenPreferences: () => void;
}

export default function StoriesSidebar({
  clusters,
  isLoading,
  isClustering,
  onArticleFocus,
  onOpenInvestigate,
  lastUpdated,
  isRefreshing,
  onRefresh,
  remainingFetches,
  dailyFetchQuota,
  onPersonalizedRefresh,
  isPersonalizing,
  isSignedIn,
  hasCompletedOnboarding,
  onOpenPreferences,
}: StoriesSidebarProps) {
  const [isOpen, setIsOpen] = useState(true);
  const [isMobileSheetOpen, setIsMobileSheetOpen] = useState(false);

  const showSkeletons = (isLoading || isClustering) && clusters.length === 0;

  const top10Clusters = useMemo(
    () => [...clusters].sort((a, b) => b.heatLevel - a.heatLevel).slice(0, 10),
    [clusters]
  );

  return (
    <>
      {/* Desktop sidebar */}
      <div
        className={`hidden md:flex absolute left-0 top-0 bottom-0 w-80 z-20 flex-col bg-navy-900/92 backdrop-blur-sm border-r border-ivory-200/10 transition-transform duration-200 ${
          isOpen ? 'translate-x-0' : '-translate-x-[calc(100%-2rem)]'
        }`}
      >
        {/* Toggle button */}
        <button
          onClick={() => setIsOpen(o => !o)}
          className="absolute right-0 top-1/2 -translate-y-1/2 w-8 h-16 bg-navy-900/80 backdrop-blur-sm border border-l-0 border-ivory-200/10 rounded-r-lg flex items-center justify-center cursor-pointer text-ivory-200/40 hover:text-ivory-200/70 transition-colors"
          aria-label={isOpen ? 'Collapse sidebar' : 'Expand sidebar'}
        >
          {isOpen ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
        </button>

        {/* Header */}
        <div className="flex items-center gap-2 px-4 py-3 border-b border-ivory-200/10 flex-shrink-0">
          <Flame className="w-4 h-4 text-amber-500" />
          <span className="font-display text-sm font-semibold text-ivory-100">Top Stories</span>
          <span className="ml-auto font-body text-[10px] text-ivory-200/30">{clusters.length} stories</span>
        </div>

        {/* Card list */}
        <div className="flex-1 overflow-y-auto px-3 py-3 space-y-1.5 scrollbar-thin min-h-0">
          {showSkeletons ? (
            Array.from({ length: 10 }).map((_, i) => (
              <div key={i} className="animate-pulse flex gap-3 p-2.5 rounded-lg bg-navy-800/40">
                <div className="w-3.5 h-3.5 rounded-full bg-ivory-200/10 flex-shrink-0 mt-0.5" />
                <div className="flex-1 space-y-1.5">
                  <div className="h-3 bg-ivory-200/10 rounded w-full" />
                  <div className="h-3 bg-ivory-200/10 rounded w-2/3" />
                  <div className="h-2.5 bg-ivory-200/10 rounded w-1/2 mt-1" />
                </div>
              </div>
            ))
          ) : (
            top10Clusters.map((cluster, idx) => {
              const leadArticle = cluster.articles[0];
              if (!leadArticle) return null;
              return (
                <div
                  key={leadArticle.id + idx}
                  onClick={() => onArticleFocus(leadArticle)}
                  className="group flex items-start gap-2.5 p-2.5 rounded-lg hover:bg-navy-800/60 cursor-pointer transition-colors border border-transparent hover:border-ivory-200/10"
                >
                  <Flame
                    className="w-3.5 h-3.5 flex-shrink-0 mt-0.5"
                    style={{ color: leadArticle.color || '#94A3B8' }}
                  />
                  <div className="flex-1 min-w-0">
                    <p className="font-display text-xs font-semibold text-ivory-100 line-clamp-2 leading-snug">
                      {leadArticle.title}
                    </p>
                    <p className="font-body text-[10px] text-ivory-200/40 mt-0.5">
                      {leadArticle.source.name}
                      {' · '}
                      {leadArticle.heatLevel || 0}% heat
                    </p>
                    {cluster.articles.length >= 2 ? (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenInvestigate(leadArticle, cluster);
                        }}
                        className="mt-1 font-body text-[10px] text-amber-400/70 hover:text-amber-400 transition-colors"
                      >
                        Investigate →
                      </button>
                    ) : (
                      <a
                        href={leadArticle.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={e => e.stopPropagation()}
                        className="mt-1 flex items-center gap-1 font-body text-[10px] text-ivory-200/40 hover:text-amber-400 transition-colors"
                      >
                        <ExternalLink className="w-2.5 h-2.5" />
                        Read
                      </a>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-ivory-200/10 px-3 py-2.5 space-y-2 flex-shrink-0">
          {/* Legend row */}
          <div className="flex items-center gap-3 text-[10px] text-ivory-200/30 font-body">
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[#94A3B8]" />
              Cold
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[#FCD34D]" />
              Trending
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[#F87171]" />
              Urgent
            </span>
          </div>

          {/* Refresh row */}
          <div className="flex items-center gap-2 flex-wrap">
            <Button
              onClick={onRefresh}
              disabled={isRefreshing}
              variant="outline"
              size="sm"
              className="bg-transparent text-ivory-200/50 hover:text-amber-400 border-ivory-200/10 hover:border-amber-500/30 font-body text-[10px] h-7 px-2"
            >
              <RefreshCw className={`w-3 h-3 mr-1 ${isRefreshing ? 'animate-spin' : ''}`} />
              {isRefreshing ? 'Refreshing...' : 'Refresh'}
            </Button>
            <RefreshIndicator
              remaining={remainingFetches}
              total={dailyFetchQuota}
              onRefresh={onPersonalizedRefresh}
              isRefreshing={isPersonalizing}
              isSignedIn={isSignedIn}
            />
          </div>

          {/* Bottom row */}
          <div className="flex items-center">
            {lastUpdated && (
              <span className="font-body text-[9px] text-ivory-200/20">
                {lastUpdated.toLocaleTimeString()}
              </span>
            )}
            {isSignedIn && hasCompletedOnboarding && (
              <button
                onClick={onOpenPreferences}
                className="ml-auto flex items-center gap-1 font-body text-[10px] text-ivory-200/30 hover:text-amber-400 transition-colors"
              >
                <Sparkles className="w-3 h-3" />
                Personalize
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Mobile pill button */}
      <button
        className="md:hidden fixed bottom-6 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 bg-navy-900/90 backdrop-blur-md border border-amber-500/20 rounded-full px-4 py-2 font-body text-xs text-ivory-100 shadow-lg"
        onClick={() => setIsMobileSheetOpen(true)}
      >
        <Flame className="w-3.5 h-3.5 text-amber-500" />
        {clusters.length > 0 ? `${clusters.length} stories` : 'Stories'}
      </button>

      {/* Mobile bottom sheet */}
      {isMobileSheetOpen && (
        <div className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-navy-900/97 backdrop-blur-md rounded-t-2xl border-t border-ivory-200/10">
          <button
            className="absolute top-4 right-4 text-ivory-200/40"
            onClick={() => setIsMobileSheetOpen(false)}
          >
            <X className="w-4 h-4" />
          </button>
          {/* Drag handle */}
          <div className="flex justify-center pt-3 pb-2">
            <div className="w-10 h-1 bg-ivory-200/20 rounded-full" />
          </div>
          {/* Horizontal scroll cards */}
          <div className="flex gap-3 overflow-x-auto px-4 pb-6 pt-1">
            {showSkeletons
              ? Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="flex-shrink-0 w-56 p-3 bg-navy-800/60 rounded-xl border border-ivory-200/10 animate-pulse">
                    <div className="h-3 bg-ivory-200/10 rounded w-full mb-2" />
                    <div className="h-3 bg-ivory-200/10 rounded w-2/3" />
                  </div>
                ))
              : top10Clusters.map((cluster, idx) => {
                  const leadArticle = cluster.articles[0];
                  if (!leadArticle) return null;
                  return (
                    <div
                      key={leadArticle.id + idx}
                      className="flex-shrink-0 w-56 p-3 bg-navy-800/60 rounded-xl border border-ivory-200/10 cursor-pointer"
                      onClick={() => {
                        onArticleFocus(leadArticle);
                        setIsMobileSheetOpen(false);
                      }}
                    >
                      <p className="font-display text-xs font-semibold text-ivory-100 line-clamp-3 leading-snug mb-1.5">
                        {leadArticle.title}
                      </p>
                      <p className="font-body text-[10px] text-ivory-200/40">
                        {leadArticle.source.name} · {leadArticle.heatLevel || 0}% heat
                      </p>
                    </div>
                  );
                })}
          </div>
        </div>
      )}
    </>
  );
}
