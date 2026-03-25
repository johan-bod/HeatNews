import { useState } from 'react';
import { Search, Loader2, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

export interface SearchParams {
  query: string;
  scale: 'all' | 'local' | 'regional' | 'national' | 'international';
}

interface NewsSearchProps {
  onSearch: (params: SearchParams) => void;
  onClear: () => void;
  isSearching?: boolean;
  currentSearch?: SearchParams;
  dark?: boolean;
}

const SCALES = [
  { id: 'all', name: 'All', description: 'All scales' },
  { id: 'local', name: 'Local', description: 'City news' },
  { id: 'regional', name: 'Regional', description: 'Regional news' },
  { id: 'national', name: 'National', description: 'Country news' },
  { id: 'international', name: 'Global', description: 'World news' },
];

const SUGGESTED_SEARCHES = [
  'climate change',
  'elections',
  'technology',
  'healthcare',
  'economy',
  'education',
  'sports',
  'entertainment',
];

export function NewsSearch({
  onSearch,
  onClear,
  isSearching = false,
  currentSearch,
  dark = false,
}: NewsSearchProps) {
  const [query, setQuery] = useState(currentSearch?.query || '');
  const [scale, setScale] = useState<string>(currentSearch?.scale || 'all');

  const handleSearch = () => {
    if (!query.trim()) return;
    onSearch({
      query: query.trim(),
      scale: scale as SearchParams['scale'],
    });
  };

  const handleClear = () => {
    setQuery('');
    setScale('all');
    onClear();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleSearch();
  };

  const handleSuggestedSearch = (suggestion: string) => {
    setQuery(suggestion);
  };

  const isSearchActive = currentSearch && currentSearch.query;

  const d = dark;

  return (
    <div className={d ? 'rounded-lg p-3' : 'bg-ivory-50/80 border border-amber-200/30 rounded-lg p-5'}>
      {!d && (
        <>
          <h3 className="font-display text-lg font-bold text-navy-800 mb-1">Search News</h3>
          <p className="font-body text-xs text-navy-700/40 mb-4">Search topics across different geographic scales</p>
        </>
      )}

      {/* Search Input */}
      <div className="flex gap-2 mb-3">
        <div className="flex-1 relative">
          <Search className={`absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 ${d ? 'text-ivory-200/40' : 'text-navy-700/30'}`} />
          <Input
            type="text"
            placeholder="Search topics..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            className={`pl-10 pr-9 font-body text-sm ${
              d
                ? 'bg-navy-800/60 border-ivory-200/20 text-ivory-100 placeholder:text-ivory-200/30 focus:border-amber-400/60 focus:ring-amber-400/20'
                : 'bg-white border-amber-200/40 focus:border-amber-400 focus:ring-amber-400/20 placeholder:text-navy-700/25'
            }`}
            disabled={isSearching}
          />
          {query && (
            <button
              onClick={() => setQuery('')}
              className={`absolute right-3 top-1/2 -translate-y-1/2 ${d ? 'text-ivory-200/40 hover:text-ivory-200/70' : 'text-navy-700/30 hover:text-navy-700/60'}`}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <Button
          onClick={handleSearch}
          disabled={!query.trim() || isSearching}
          className="bg-amber-600 hover:bg-amber-700 text-white font-body text-sm px-4"
        >
          {isSearching ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Search'}
        </Button>

        {isSearchActive && (
          <Button
            onClick={handleClear}
            variant="outline"
            className={`font-body text-sm ${d ? 'border-ivory-200/20 text-ivory-200/50 hover:bg-navy-700/40 hover:text-ivory-100' : 'border-amber-200/40 hover:bg-amber-50'}`}
          >
            Clear
          </Button>
        )}
      </div>

      {/* Scale Filter */}
      <div className="flex gap-1 mb-3 flex-wrap">
        {SCALES.map((s) => (
          <button
            key={s.id}
            onClick={() => setScale(s.id)}
            className={`px-2.5 py-1 rounded-md font-body text-xs transition-all ${
              scale === s.id
                ? 'bg-amber-600 text-white'
                : d
                  ? 'bg-navy-800/60 border border-ivory-200/15 text-ivory-200/50 hover:border-ivory-200/30 hover:text-ivory-200/80'
                  : 'bg-white border border-amber-200/40 text-navy-700/50 hover:border-amber-300 hover:text-navy-700/70'
            }`}
            title={s.description}
          >
            {s.name}
          </button>
        ))}
      </div>

      {/* Suggested Searches */}
      {!isSearchActive && (
        <div className="flex flex-wrap gap-1">
          {SUGGESTED_SEARCHES.map((suggestion) => (
            <Badge
              key={suggestion}
              variant="outline"
              className={`cursor-pointer transition-colors font-body text-[11px] ${
                d
                  ? 'border-ivory-200/15 text-ivory-200/40 hover:bg-navy-700/40 hover:border-ivory-200/30 hover:text-ivory-200/70'
                  : 'border-amber-200/30 text-navy-700/40 hover:bg-amber-50 hover:border-amber-300 hover:text-amber-700'
              }`}
              onClick={() => handleSuggestedSearch(suggestion)}
            >
              {suggestion}
            </Badge>
          ))}
        </div>
      )}

      {/* Active Search */}
      {isSearchActive && (
        <div className={`mt-2 p-2.5 rounded-lg border ${d ? 'bg-amber-500/10 border-amber-500/20' : 'bg-amber-50/80 border-amber-200/30'}`}>
          <div className="flex items-center justify-between">
            <p className={`font-body text-[11px] ${d ? 'text-amber-400/80' : 'text-amber-700/70'}`}>
              "{currentSearch.query}"
              {currentSearch.scale !== 'all' && (
                <> &middot; <span className="capitalize">{currentSearch.scale}</span></>
              )}
            </p>
            <Button
              onClick={handleClear}
              size="sm"
              variant="ghost"
              className={`h-6 w-6 p-0 ${d ? 'text-amber-400/70 hover:text-amber-400 hover:bg-navy-700/40' : 'text-amber-700 hover:text-amber-900 hover:bg-amber-100'}`}
            >
              <X className="w-3 h-3" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
