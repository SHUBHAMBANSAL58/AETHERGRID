import React, { useEffect, useRef, useState } from 'react';
import { MapPin, Search, X } from 'lucide-react';
import type { GeoLocation } from '../../types/aethergrid';

export function LocationSearch({
  currentLocation,
  recentLocations = [],
  onSelectLocation,
}: {
  currentLocation: GeoLocation;
  recentLocations?: GeoLocation[];
  onSelectLocation: (loc: GeoLocation) => void;
}) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GeoLocation[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [sourceNote, setSourceNote] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/geocode?q=${encodeURIComponent(query.trim())}`, {
          signal: controller.signal,
        });
        if (res.ok) {
          const data = await res.json();
          setResults(data.results ?? []);
          setSourceNote(data.source ?? '');
          setActiveIdx(0);
        }
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setResults([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, 180);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [query, open]);

  const selectResult = (loc: GeoLocation) => {
    onSelectLocation(loc);
    setOpen(false);
    setQuery('');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open || results.length === 0) {
      if (e.key === 'Escape') setOpen(false);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((prev) => (prev + 1) % results.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((prev) => (prev - 1 + results.length) % results.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      selectResult(results[activeIdx] ?? results[0]);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <div ref={containerRef} className="relative w-full max-w-sm">
      <div className="relative flex items-center">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
        <input
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls="ag-location-listbox"
          aria-label="Search city or coordinates"
          value={query}
          onFocus={() => setOpen(true)}
          onKeyDown={handleKeyDown}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          placeholder="Search city..."
          className="w-full pl-9 pr-8 py-1.5 text-sm rounded-xl border ag-hairline bg-slate-100/80 dark:bg-slate-900/90 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-500/50"
        />
        {query && (
          <button
            type="button"
            aria-label="Clear search query"
            onClick={() => setQuery('')}
            className="absolute right-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {open && (
        <div className="absolute left-0 right-0 mt-1.5 z-50 rounded-2xl border ag-surface-elevated shadow-xl overflow-hidden">
          <div className="px-3 py-2 border-b ag-hairline text-[11px] font-mono text-slate-500 dark:text-slate-400 flex items-center justify-between">
            <span>{loading ? 'Searching geocoder...' : query.trim() ? 'Matching locations' : 'Reference global cities'}</span>
            {sourceNote && <span className="truncate ml-2">{sourceNote}</span>}
          </div>
          {!query.trim() && recentLocations.length > 0 && (
            <div className="px-3 py-2 border-b ag-hairline bg-slate-100/50 dark:bg-slate-900/50">
              <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 mb-1.5">
                Recently Viewed
              </div>
              <div className="flex flex-wrap gap-1.5">
                {recentLocations.map((loc) => (
                  <button
                    key={`recent-${loc.id}-${loc.lat}-${loc.lon}`}
                    type="button"
                    onClick={() => selectResult(loc)}
                    className="px-2 py-1 text-xs rounded-lg border ag-hairline bg-white/80 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:border-cyan-500/50 whitespace-nowrap"
                  >
                    {loc.name}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div
            id="ag-location-listbox"
            role="listbox"
            className="max-h-72 overflow-y-auto divide-y divide-slate-200/60 dark:divide-slate-800/70"
          >
            {results.length === 0 && !loading ? (
              <div className="px-3 py-4 text-xs text-slate-500 dark:text-slate-400">
                No matching locations found. Try another city name.
              </div>
            ) : (
              results.map((loc, idx) => (
                <button
                  key={`${loc.id}-${loc.lat}-${loc.lon}`}
                  type="button"
                  role="option"
                  aria-selected={idx === activeIdx}
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() => selectResult(loc)}
                  className={`w-full px-3 py-2.5 text-left transition-colors flex items-center justify-between gap-3 ${
                    idx === activeIdx
                      ? 'bg-cyan-500/12'
                      : 'hover:bg-slate-100/70 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <MapPin className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {loc.name}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {[loc.admin1, loc.country].filter(Boolean).join(', ')}
                      </div>
                    </div>
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                    {loc.lat.toFixed(2)}, {loc.lon.toFixed(2)}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
