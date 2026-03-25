import { lazy, Suspense, useState, useEffect, forwardRef } from 'react';
import type { NewsArticle } from '@/types/news';
import type { PreferenceLocation } from '@/types/preferences';
import type { StoryCluster } from '@/utils/topicClustering';
import { isWebGLAvailable } from '@/utils/globeUtils';
import { Flame } from 'lucide-react';
import type { GlobeViewHandle } from './globe/GlobeView';

const GlobeView = lazy(() => import('./globe/GlobeView'));
const GlobeFallback = lazy(() => import('./globe/GlobeFallback'));

interface MapSectionProps {
  articles: NewsArticle[];
  clusters: StoryCluster[];
  onFlyToReady?: (flyTo: (lat: number, lng: number, alt?: number) => void, flyToResults?: (articles: NewsArticle[]) => void) => void;
  preferenceLocations?: PreferenceLocation[];
  searchResultIds?: Set<string> | null;
  selectedScale?: string;
}

const GlobeLoading = () => (
  <div className="w-full h-full flex items-center justify-center bg-navy-900">
    <div className="flex flex-col items-center gap-3">
      <Flame className="w-8 h-8 text-amber-500 animate-pulse-warm" />
      <p className="font-body text-sm text-ivory-200/40">Loading globe...</p>
    </div>
  </div>
);

const MapSection = forwardRef<GlobeViewHandle, MapSectionProps>(function MapSection(
  { articles, clusters, onFlyToReady, preferenceLocations, searchResultIds, selectedScale },
  ref
) {
  const [hasWebGL, setHasWebGL] = useState<boolean | null>(null);

  useEffect(() => {
    setHasWebGL(isWebGLAvailable());
  }, []);

  if (hasWebGL === null) {
    return <GlobeLoading />;
  }

  return (
    <section id="globe-section" className="w-full h-full bg-navy-900 py-0">
      <Suspense fallback={<GlobeLoading />}>
        {hasWebGL ? (
          <GlobeView
            ref={ref}
            articles={articles}
            clusters={clusters}
            onFlyToReady={onFlyToReady}
            preferenceLocations={preferenceLocations}
            searchResultIds={searchResultIds}
            selectedScale={selectedScale}
          />
        ) : (
          <GlobeFallback articles={articles} />
        )}
      </Suspense>
    </section>
  );
});

export default MapSection;
