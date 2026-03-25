import { useState, useEffect, useRef } from 'react';
import { Search, X } from 'lucide-react';
import { NewsSearch, type SearchParams } from '@/components/NewsSearch';
import { NewsFilters, type NewsFiltersType } from '@/components/NewsFilters';

interface GlobeSearchOverlayProps {
  onSearch: (params: SearchParams) => void;
  onFilterChange: (filters: NewsFiltersType) => void;
  onClear: () => void;
  isSearching: boolean;
  currentSearch?: SearchParams;
  currentFilters?: NewsFiltersType;
}

export default function GlobeSearchOverlay({
  onSearch,
  onFilterChange,
  onClear,
  isSearching,
  currentSearch,
  currentFilters,
}: GlobeSearchOverlayProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isExpanded) return;
    const handleMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsExpanded(false);
      }
    };
    document.addEventListener('mousedown', handleMouseDown);
    return () => document.removeEventListener('mousedown', handleMouseDown);
  }, [isExpanded]);

  const filterCount =
    (currentFilters?.countries?.length || 0) +
    (currentFilters?.languages?.length || 0);

  return (
    <div ref={containerRef} className="absolute top-4 right-4 z-20">
      {/* Collapsed pill */}
      <button
        onClick={() => setIsExpanded(true)}
        className={`flex items-center gap-2 bg-navy-900/80 backdrop-blur-md border border-ivory-200/15 rounded-full px-3 py-2 font-body text-xs text-ivory-200/60 hover:text-ivory-200/90 hover:border-ivory-200/30 transition-all shadow-lg ${
          isExpanded ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
        aria-label="Open search and filters"
      >
        {currentSearch?.query ? (
          <>
            <span className="w-2 h-2 rounded-full bg-amber-500 flex-shrink-0" />
            <span className="max-w-[100px] truncate text-ivory-100">{currentSearch.query}</span>
            <button
              onClick={(e) => {
                e.stopPropagation();
                onClear();
              }}
              className="text-ivory-200/40 hover:text-red-400"
              aria-label="Clear search"
            >
              <X className="w-3 h-3" />
            </button>
          </>
        ) : (
          <>
            <Search className="w-3.5 h-3.5" />
            <span>Search</span>
          </>
        )}
        {filterCount > 0 && (
          <span className="w-4 h-4 rounded-full bg-amber-500 text-[9px] text-navy-900 font-bold flex items-center justify-center">
            {filterCount}
          </span>
        )}
      </button>

      {/* Expanded panel */}
      <div
        className={`absolute top-0 right-0 transition-all duration-200 origin-top-right ${
          isExpanded
            ? 'opacity-100 scale-100 pointer-events-auto'
            : 'opacity-0 scale-95 pointer-events-none'
        }`}
      >
        <div className="bg-navy-900/97 backdrop-blur-md border border-ivory-200/15 rounded-2xl p-4 w-80 max-w-[calc(100vw-2rem)] shadow-2xl">
          {/* Header */}
          <div className="flex items-center justify-between mb-3">
            <span className="font-display text-sm font-semibold text-ivory-100">Search &amp; Filter</span>
            <button
              onClick={() => setIsExpanded(false)}
              className="text-ivory-200/40 hover:text-ivory-200/70"
              aria-label="Close search panel"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <NewsSearch
            onSearch={(p) => {
              onSearch(p);
              setIsExpanded(false);
            }}
            onClear={onClear}
            isSearching={isSearching}
            currentSearch={currentSearch}
            dark
          />

          <div className="mt-3">
            <NewsFilters
              onFilterChange={onFilterChange}
              onClear={onClear}
              currentFilters={currentFilters}
              dark
            />
          </div>
        </div>
      </div>
    </div>
  );
}
