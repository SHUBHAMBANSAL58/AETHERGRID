import React, { useEffect, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  InfoWindow,
  Map,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { Bot, ExternalLink, Globe, MapPin, Navigation, Search, Wind } from 'lucide-react';
import type { EnvironmentBundle, GeoLocation, GroundingCitation, ModuleId } from '../../types/aethergrid';
import { haversineDistanceKm } from '../../lib/analytics';
import { GLOBAL_MONITORING_CITIES } from '../globe/earthData';
import { Equirectangular2DMap } from '../globe/Equirectangular2DMap';
import { apiCallAiEndpoint } from '../../lib/apiClient';
import { ErrorBanner, Panel, SectionHeader } from '../ui/Primitives';

const MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';

interface AirQualityApiResult {
  dateTime?: string;
  regionCode?: string;
  indexes?: {
    code?: string;
    displayName?: string;
    aqi?: number;
    aqiDisplay?: string;
    category?: string;
    dominantPollutant?: string;
  }[];
  pollutants?: {
    code?: string;
    displayName?: string;
    fullName?: string;
    concentration?: { value?: number; units?: string };
  }[];
  healthRecommendations?: Record<string, string>;
}

function ImperativePlaceSearch({
  onSelectPlace,
}: {
  onSelectPlace: (loc: { name: string; lat: number; lon: number }) => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const placesLib = useMapsLibrary('places');
  const map = useMap();
  const callbackRef = useRef(onSelectPlace);
  callbackRef.current = onSelectPlace;

  useEffect(() => {
    const container = hostRef.current;
    if (!placesLib || !container) return;

    const PlacesCtor = (placesLib as unknown as { PlaceAutocompleteElement?: new () => HTMLElement }).PlaceAutocompleteElement;
    if (!PlacesCtor) return;

    const el = new PlacesCtor();
    el.setAttribute('aria-label', 'Search places with Google Maps');
    el.style.width = '100%';
    container.innerHTML = '';
    container.appendChild(el);

    const handleSelect = async (ev: Event) => {
      try {
        const placePrediction = (ev as unknown as { placePrediction?: { toPlace: () => { fetchFields: (o: { fields: string[] }) => Promise<void>; location?: { lat: () => number; lng: () => number }; displayName?: string } } }).placePrediction;
        if (!placePrediction) return;
        const place = placePrediction.toPlace();
        await place.fetchFields({ fields: ['displayName', 'location', 'formattedAddress'] });
        if (place.location) {
          const lat = place.location.lat();
          const lon = place.location.lng();
          const name = place.displayName || `${lat.toFixed(2)}, ${lon.toFixed(2)}`;
          map?.panTo({ lat, lng: lon });
          map?.setZoom(12);
          callbackRef.current({ name, lat, lon });
        }
      } catch {
        // ignore autocomplete prediction errors
      }
    };

    el.addEventListener('gmp-select', handleSelect);
    return () => {
      el.removeEventListener('gmp-select', handleSelect);
      if (container.contains(el)) {
        container.removeChild(el);
      }
    };
  }, [placesLib, map]);

  return (
    <div
      ref={hostRef}
      className="min-h-[42px] rounded-xl border ag-hairline bg-white/95 dark:bg-slate-900/95 px-2 py-1 text-slate-900"
    />
  );
}

function MapViewportSync({ lat, lon }: { lat: number; lon: number }) {
  const map = useMap();
  useEffect(() => {
    if (!map) return;
    map.panTo({ lat, lng: lon });
  }, [map, lat, lon]);
  return null;
}

export function MapsAndGroundingModule({
  currentLocation,
  savedLocations,
  bundle,
  onSelectLocation,
  onNavigateModule,
  onAskCopilot,
  quotaExceeded,
}: {
  currentLocation: GeoLocation;
  savedLocations: GeoLocation[];
  bundle: EnvironmentBundle | null;
  onSelectLocation: (loc: GeoLocation) => void;
  onNavigateModule?: (m: ModuleId) => void;
  onAskCopilot?: (prompt: string) => void;
  quotaExceeded: boolean;
}) {
  const [selectedMarker, setSelectedMarker] = useState<GeoLocation | null>(currentLocation);
  const [hoveredFallbackCity, setHoveredFallbackCity] = useState<GeoLocation | null>(null);
  const [infoOpen, setInfoOpen] = useState(true);
  const [gmpAirQuality, setGmpAirQuality] = useState<AirQualityApiResult | null>(null);
  const [gmpAqLoading, setGmpAqLoading] = useState(false);
  const [gmpAqError, setGmpAqError] = useState<string | null>(null);

  const [groundingMode, setGroundingMode] = useState<'maps' | 'search'>('maps');
  const [groundingQuery, setGroundingQuery] = useState(
    `What air quality monitoring stations, green parks, or urban climate centers are near ${currentLocation.name}?`
  );
  const [groundingLoading, setGroundingLoading] = useState(false);
  const [groundingError, setGroundingError] = useState<string | null>(null);
  const [groundingAnswer, setGroundingAnswer] = useState<string | null>(null);
  const [groundingCitations, setGroundingCitations] = useState<GroundingCitation[]>([]);

  useEffect(() => {
    setSelectedMarker(currentLocation);
    setGroundingQuery((prev) => {
      if (
        !prev.trim() ||
        prev.startsWith('What air quality monitoring stations, green parks, or urban climate centers are near ') ||
        prev.startsWith('Find air quality monitoring stations, environmental labs, or large green parks near ') ||
        prev.startsWith('Latest verified climate, heatwave, or air quality news for ')
      ) {
        return groundingMode === 'maps'
          ? `What air quality monitoring stations, green parks, or urban climate centers are near ${currentLocation.name}?`
          : `Latest verified climate, heatwave, or air quality news for ${currentLocation.name}, ${currentLocation.country}.`;
      }
      return prev;
    });
  }, [currentLocation, groundingMode]);

  const handleFetchGmpAirQuality = async () => {
    if (!MAPS_API_KEY) {
      setGmpAqError('Google Maps API key is not configured.');
      return;
    }
    setGmpAqLoading(true);
    setGmpAqError(null);
    try {
      const res = await fetch(`https://airquality.googleapis.com/v1/currentConditions:lookup?key=${encodeURIComponent(MAPS_API_KEY)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          location: {
            latitude: currentLocation.lat,
            longitude: currentLocation.lon,
          },
          extraComputations: ['HEALTH_RECOMMENDATIONS', 'DOMINANT_POLLUTANT_CONCENTRATION', 'POLLUTANT_CONCENTRATION'],
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data?.error?.message || `HTTP ${res.status}`;
        if (res.status === 429 || data?.error?.status === 'RESOURCE_EXHAUSTED') {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        throw new Error(msg);
      }
      setGmpAirQuality(data as AirQualityApiResult);
    } catch (err) {
      setGmpAqError(err instanceof Error ? err.message : 'Google Maps Air Quality request failed.');
    } finally {
      setGmpAqLoading(false);
    }
  };

  const handleUseBrowserGeo = () => {
    if (!navigator.geolocation) {
      setGroundingError('Geolocation is unavailable in this browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        onSelectLocation({
          id: `geo_${Date.now()}`,
          name: 'Local Browser Position',
          country: 'GPS',
          lat: Number(pos.coords.latitude.toFixed(4)),
          lon: Number(pos.coords.longitude.toFixed(4)),
        });
      },
      (err) => {
        setGroundingError(`Geolocation unavailable: ${err.message}`);
      },
      { timeout: 8000 }
    );
  };

  const handleRunGrounding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!groundingQuery.trim() || groundingLoading) return;
    setGroundingLoading(true);
    setGroundingError(null);
    try {
      const data = await apiCallAiEndpoint<{ answer?: string; citations?: GroundingCitation[] }>('/api/ai/grounding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: groundingMode,
          query: groundingQuery,
          lat: currentLocation.lat,
          lon: currentLocation.lon,
        }),
      });
      setGroundingAnswer(data.answer || '');
      setGroundingCitations(Array.isArray(data.citations) ? data.citations : []);
    } catch (err) {
      setGroundingError(err instanceof Error ? err.message : 'Grounding request failed.');
    } finally {
      setGroundingLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Geospatial Grounding & Places"
        title={`Google Maps & Grounding — ${currentLocation.name}`}
        subtitle="Interactive Maps JavaScript Explorer, Place Autocomplete, Google Air Quality API, and Gemini Search & Maps Grounding with verified citations"
        action={
          <div className="flex flex-wrap items-center gap-2">
            {onNavigateModule && (
              <button
                type="button"
                onClick={() => onNavigateModule('planetary-explorer')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border ag-hairline hover:border-cyan-500/50 transition-colors"
              >
                <Globe className="w-3.5 h-3.5 text-cyan-500" />
                Inspect in 3D Globe
              </button>
            )}
            {onAskCopilot && (
              <button
                type="button"
                onClick={() =>
                  onAskCopilot(
                    `Summarize geospatial grounding, nearby environmental monitoring infrastructure, and live AQI/weather risks for ${currentLocation.name}, ${currentLocation.country}.`
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border ag-hairline text-violet-700 dark:text-violet-300 hover:border-violet-500/50 transition-colors"
              >
                <Bot className="w-3.5 h-3.5" />
                Ask Copilot
              </button>
            )}
            <button
              type="button"
              onClick={handleUseBrowserGeo}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border ag-hairline hover:border-cyan-500/50 transition-colors"
            >
              <Navigation className="w-3.5 h-3.5 text-cyan-500" />
              Use My Coordinates
            </button>
            <button
              type="button"
              onClick={handleFetchGmpAirQuality}
              disabled={gmpAqLoading || !MAPS_API_KEY}
              title={!MAPS_API_KEY ? 'Requires VITE_GOOGLE_MAPS_API_KEY in environment' : 'Fetch Google Air Quality API current conditions'}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-cyan-600 hover:bg-cyan-700 disabled:opacity-50 text-white transition-colors"
            >
              <Wind className="w-3.5 h-3.5" />
              {gmpAqLoading ? 'Querying GMP AQI...' : 'Lookup Google Air Quality'}
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Panel className="lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <MapPin className="w-4 h-4 text-cyan-500" />
              Interactive Station Map
            </h3>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
              {currentLocation.lat.toFixed(4)}°, {currentLocation.lon.toFixed(4)}°
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5" aria-label="Quick focus stations">
            {GLOBAL_MONITORING_CITIES.slice(0, 6).map((city) => {
              const active =
                Math.abs(city.lat - currentLocation.lat) < 0.2 &&
                Math.abs(city.lon - currentLocation.lon) < 0.2;
              const dist = active
                ? null
                : haversineDistanceKm(currentLocation.lat, currentLocation.lon, city.lat, city.lon);
              return (
                <button
                  key={city.id}
                  type="button"
                  onClick={() => onSelectLocation(city)}
                  className={`px-2 py-1 rounded-lg border text-[11px] font-mono tabular-nums transition-colors whitespace-nowrap ${
                    active
                      ? 'border-cyan-500 bg-cyan-500/12 text-cyan-700 dark:text-cyan-300 font-semibold'
                      : 'ag-hairline text-slate-600 dark:text-slate-300 hover:border-cyan-500/45'
                  }`}
                >
                  {city.name}
                  {dist !== null ? ` · ${dist.toLocaleString()}km` : ''}
                </button>
              );
            })}
          </div>

          {!MAPS_API_KEY || quotaExceeded ? (
            quotaExceeded ? (
              <div
                role="alert"
                className="rounded-2xl border border-amber-300 dark:border-amber-800/70 bg-amber-50/90 dark:bg-amber-950/35 p-4 text-sm text-amber-900 dark:text-amber-200 space-y-1.5"
              >
                <div className="font-semibold">Google Maps Platform Quota Reached</div>
                <p>
                  Google Maps Platform quota reached. If you are the app owner, visit{' '}
                  <a
                    href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline font-semibold"
                  >
                    maps developer site
                  </a>{' '}
                  for instructions to update your account.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/8 px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <p className="leading-relaxed text-slate-600 dark:text-slate-300">
                    Showing built-in <span className="font-semibold text-slate-900 dark:text-slate-100">2D Global Station Map</span>. To unlock Google Maps tiles, Place Autocomplete, and Google Air Quality lookup, add{' '}
                    <code className="font-mono text-cyan-700 dark:text-cyan-300">VITE_GOOGLE_MAPS_API_KEY</code>{' '}
                    in your host&apos;s Environment Variables (e.g. Vercel Project Settings → Environment Variables) and redeploy.
                  </p>
                </div>
                <div className="relative h-[380px] w-full rounded-xl overflow-hidden border ag-hairline bg-[#060D1A]">
                  <Equirectangular2DMap
                    compact
                    cities={GLOBAL_MONITORING_CITIES}
                    currentLocation={currentLocation}
                    hoveredCity={hoveredFallbackCity}
                    onHoverCity={setHoveredFallbackCity}
                    onSelectLocation={onSelectLocation}
                  />
                  <div className="pointer-events-none absolute top-3 left-3 rounded-lg border border-cyan-500/30 bg-slate-950/80 px-2.5 py-1.5 text-[11px] font-mono text-slate-200">
                    {hoveredFallbackCity
                      ? `${hoveredFallbackCity.name}, ${hoveredFallbackCity.country} · ${hoveredFallbackCity.lat.toFixed(2)}°, ${hoveredFallbackCity.lon.toFixed(2)}°`
                      : `${currentLocation.name} · ${currentLocation.lat.toFixed(3)}°, ${currentLocation.lon.toFixed(3)}° · Click any station pin`}
                  </div>
                </div>
              </div>
            )
          ) : (
            <APIProvider apiKey={MAPS_API_KEY} language="en">
              <div className="space-y-3">
                <ImperativePlaceSearch
                  onSelectPlace={(p) => {
                    onSelectLocation({
                      id: `gmp_${Date.now()}`,
                      name: p.name,
                      country: 'Google Places',
                      lat: p.lat,
                      lon: p.lon,
                    });
                  }}
                />
                <div className="h-[400px] w-full rounded-xl overflow-hidden border ag-hairline">
                  <Map
                    mapId="DEMO_MAP_ID"
                    internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                    defaultCenter={{ lat: currentLocation.lat, lng: currentLocation.lon }}
                    defaultZoom={11}
                    gestureHandling="greedy"
                    disableDefaultUI={false}
                    style={{ width: '100%', height: '100%' }}
                  >
                    <MapViewportSync lat={currentLocation.lat} lon={currentLocation.lon} />
                    <AdvancedMarker
                      position={{ lat: currentLocation.lat, lng: currentLocation.lon }}
                      title={currentLocation.name}
                      onClick={() => {
                        setSelectedMarker(currentLocation);
                        setInfoOpen(true);
                      }}
                    >
                      <Pin background="#06b6d4" borderColor="#0f172a" glyphColor="#ffffff" />
                    </AdvancedMarker>

                    {savedLocations
                      .filter(
                        (loc) =>
                          Math.abs(loc.lat - currentLocation.lat) > 0.05 ||
                          Math.abs(loc.lon - currentLocation.lon) > 0.05
                      )
                      .map((loc) => (
                        <AdvancedMarker
                          key={loc.id}
                          position={{ lat: loc.lat, lng: loc.lon }}
                          title={loc.name}
                          onClick={() => {
                            setSelectedMarker(loc);
                            setInfoOpen(true);
                          }}
                        >
                          <Pin background="#64748b" borderColor="#0f172a" glyphColor="#ffffff" />
                        </AdvancedMarker>
                      ))}

                    {infoOpen && selectedMarker && (
                      <InfoWindow
                        position={{ lat: selectedMarker.lat, lng: selectedMarker.lon }}
                        onCloseClick={() => setInfoOpen(false)}
                      >
                        <div className="text-xs text-slate-900 space-y-1 min-w-[180px] max-w-[260px] pr-2 pb-0.5 leading-snug">
                          <div className="font-semibold">{selectedMarker.name}</div>
                          <div className="font-mono text-[11px] text-slate-600">
                            {selectedMarker.lat.toFixed(3)}°, {selectedMarker.lon.toFixed(3)}°
                          </div>
                          {bundle && selectedMarker.name === currentLocation.name && (
                            <div className="text-[11px] whitespace-normal">
                              Temp: {bundle.current.temperatureC ?? '—'}°C · US AQI: {bundle.airQuality.usAqi ?? '—'}
                            </div>
                          )}
                          {selectedMarker.name !== currentLocation.name && (
                            <button
                              type="button"
                              onClick={() => onSelectLocation(selectedMarker)}
                              className="text-[11px] font-medium text-cyan-700 underline"
                            >
                              Focus Observatory Here
                            </button>
                          )}
                        </div>
                      </InfoWindow>
                    )}
                  </Map>
                </div>
              </div>
            </APIProvider>
          )}

          {gmpAqError && <ErrorBanner title="Google Maps Air Quality API" message={gmpAqError} />}
          {gmpAirQuality && (
            <div className="p-3.5 rounded-xl border ag-hairline ag-surface-1 space-y-3 text-xs">
              <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center justify-between">
                <span>Google Maps Air Quality API Live Snapshot</span>
                <span className="font-mono text-[11px] text-slate-500">{gmpAirQuality.regionCode}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {(gmpAirQuality.indexes ?? []).map((idx, i) => (
                  <div key={`${idx.code}_${i}`} className="p-2 rounded-lg border ag-hairline">
                    <div className="font-medium">{idx.displayName || idx.code}</div>
                    <div className="font-mono text-cyan-600 dark:text-cyan-400">
                      AQI {idx.aqiDisplay ?? idx.aqi ?? '—'} · {idx.category}
                    </div>
                    {idx.dominantPollutant && (
                      <div className="text-[11px] text-slate-500">Dominant: {idx.dominantPollutant}</div>
                    )}
                  </div>
                ))}
              </div>
              {Array.isArray(gmpAirQuality.pollutants) && gmpAirQuality.pollutants.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {gmpAirQuality.pollutants.slice(0, 6).map((pol, i) => (
                    <span
                      key={`${pol.code}_${i}`}
                      className="px-2 py-1 rounded border ag-hairline font-mono text-[11px] text-slate-700 dark:text-slate-300"
                    >
                      {pol.displayName || pol.code}: {pol.concentration?.value ?? '—'} {pol.concentration?.units ?? ''}
                    </span>
                  ))}
                </div>
              )}
              {gmpAirQuality.healthRecommendations?.generalPopulation && (
                <div className="text-[11px] text-slate-600 dark:text-slate-300 border-t ag-hairline pt-2">
                  <span className="font-semibold">Guidance:</span> {gmpAirQuality.healthRecommendations.generalPopulation}
                </div>
              )}
            </div>
          )}
        </Panel>

        <Panel className="lg:col-span-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Globe className="w-4 h-4 text-cyan-500" />
              Gemini Search & Maps Grounding
            </h3>
            <div className="inline-flex rounded-lg border ag-hairline p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setGroundingMode('maps')}
                className={`px-2.5 py-1 rounded-md transition-colors ${
                  groundingMode === 'maps'
                    ? 'bg-cyan-600 text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Maps Grounding
              </button>
              <button
                type="button"
                onClick={() => setGroundingMode('search')}
                className={`px-2.5 py-1 rounded-md transition-colors ${
                  groundingMode === 'search'
                    ? 'bg-cyan-600 text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Search Grounding
              </button>
            </div>
          </div>

          <form onSubmit={handleRunGrounding} className="space-y-2.5">
            <textarea
              rows={3}
              aria-label="Gemini Search or Maps Grounding query"
              value={groundingQuery}
              onChange={(e) => setGroundingQuery(e.target.value)}
              placeholder={
                groundingMode === 'maps'
                  ? `Ask about nearby monitoring sites, parks, or shelters near ${currentLocation.name}...`
                  : `Search live web reports about recent weather or air quality events in ${currentLocation.name}...`
              }
              className="w-full px-3 py-2 text-sm rounded-xl border ag-hairline ag-surface-1 focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setGroundingMode('maps');
                  setGroundingQuery(`Find air quality monitoring stations, environmental labs, or large green parks near ${currentLocation.name}.`);
                }}
                className="text-[11px] px-2 py-1 rounded border ag-hairline text-slate-600 dark:text-slate-300 hover:border-cyan-500/50"
              >
                Nearby Stations & Parks
              </button>
              <button
                type="button"
                onClick={() => {
                  setGroundingMode('search');
                  setGroundingQuery(`Latest verified climate, heatwave, or air quality news for ${currentLocation.name}, ${currentLocation.country}.`);
                }}
                className="text-[11px] px-2 py-1 rounded border ag-hairline text-slate-600 dark:text-slate-300 hover:border-cyan-500/50"
              >
                Latest Climate News
              </button>
            </div>
            <button
              type="submit"
              disabled={groundingLoading || !groundingQuery.trim()}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium rounded-xl bg-cyan-600 hover:bg-cyan-700 disabled:opacity-50 text-white transition-colors"
            >
              <Search className="w-4 h-4" />
              {groundingLoading
                ? 'Running Grounded Query...'
                : groundingMode === 'maps'
                ? 'Run Google Maps Grounding'
                : 'Run Google Search Grounding'}
            </button>
          </form>

          {groundingError && <ErrorBanner title="Grounding Error" message={groundingError} />}

          {groundingAnswer && (
            <div className="space-y-3 pt-2 border-t ag-hairline">
              <div className="text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed max-h-60 overflow-y-auto">
                {groundingAnswer}
              </div>
              {groundingCitations.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-cyan-600 dark:text-cyan-400">
                    Grounded Sources ({groundingCitations.length})
                  </div>
                  <div className="space-y-1.5 max-h-48 overflow-y-auto">
                    {groundingCitations
                      .filter((c) => /^https?:\/\//i.test(c.uri))
                      .map((c, idx) => (
                      <div key={`${c.uri}_${idx}`} className="p-2 rounded-lg border ag-hairline text-xs space-y-1">
                        <a
                          href={c.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-medium text-cyan-600 dark:text-cyan-400 hover:underline inline-flex items-center gap-1"
                        >
                          <span>{c.title}</span>
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                        {c.reviewSnippets && c.reviewSnippets.length > 0 && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 italic">
                            “{c.reviewSnippets[0].slice(0, 180)}”
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
