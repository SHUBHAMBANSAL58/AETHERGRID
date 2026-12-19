import React from 'react';
import type { GeoLocation } from '../../types/aethergrid';
import {
  SMOKE_PLUME_CORRIDORS,
  THERMAL_ANOMALY_CLUSTERS,
} from '../../lib/globeOverlays';
import { CONTINENT_POLYGONS } from './earthData';

export function Equirectangular2DMap({
  cities,
  currentLocation,
  hoveredCity,
  waypoints = [],
  showThermalOverlay = false,
  showSmokeOverlay = false,
  onHoverCity,
  onSelectLocation,
  compact = false,
}: {
  cities: GeoLocation[];
  currentLocation: GeoLocation;
  hoveredCity: GeoLocation | null;
  waypoints?: GeoLocation[];
  showThermalOverlay?: boolean;
  showSmokeOverlay?: boolean;
  onHoverCity: (city: GeoLocation | null) => void;
  onSelectLocation: (loc: GeoLocation) => void;
  compact?: boolean;
}) {
  const w = 1000;
  const h = 500;
  const xFor = (lon: number) => ((lon + 180) / 360) * w;
  const yFor = (lat: number) => ((90 - lat) / 180) * h;

  return (
    <div className={`w-full h-full flex items-center justify-center bg-[#060D1A] ${compact ? 'p-3 pt-11' : 'pt-20 pb-16 px-4'}`}>
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="w-full h-full max-h-[460px]"
        role="img"
        aria-label="2D Equirectangular Planetary Map Fallback"
      >
        <rect x={0} y={0} width={w} height={h} fill="#071526" />
        {[-120, -60, 0, 60, 120].map((lon) => (
          <line
            key={`lon-${lon}`}
            x1={xFor(lon)}
            y1={0}
            x2={xFor(lon)}
            y2={h}
            stroke="rgba(148,163,184,0.14)"
            strokeWidth={1}
          />
        ))}
        {[-60, -30, 0, 30, 60].map((lat) => (
          <line
            key={`lat-${lat}`}
            x1={0}
            y1={yFor(lat)}
            x2={w}
            y2={yFor(lat)}
            stroke="rgba(148,163,184,0.14)"
            strokeWidth={1}
          />
        ))}
        {CONTINENT_POLYGONS.map((poly, idx) => (
          <polygon
            key={idx}
            points={poly.map(([lon, lat]) => `${xFor(lon).toFixed(1)},${yFor(lat).toFixed(1)}`).join(' ')}
            fill="#193542"
            stroke="rgba(56,189,248,0.45)"
            strokeWidth={1}
          />
        ))}
        {showSmokeOverlay &&
          SMOKE_PLUME_CORRIDORS.map((plume) => (
            <polyline
              key={plume.id}
              points={plume.points
                .map(([lon, lat]) => `${xFor(lon).toFixed(1)},${yFor(lat).toFixed(1)}`)
                .join(' ')}
              fill="none"
              stroke="rgba(203, 213, 225, 0.52)"
              strokeWidth={plume.widthDeg * 3.4}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
        {showThermalOverlay &&
          THERMAL_ANOMALY_CLUSTERS.map((cluster) => {
            const tx = xFor(cluster.lon);
            const ty = yFor(cluster.lat);
            return (
              <g key={cluster.id}>
                <circle cx={tx} cy={ty} r={14} fill="rgba(239, 68, 68, 0.28)" />
                <circle cx={tx} cy={ty} r={5.5} fill="#fb923c" stroke="#fff7ed" strokeWidth={1} />
              </g>
            );
          })}
        {waypoints.length >= 3 && (
          <polygon
            points={waypoints.map((pt) => `${xFor(pt.lon).toFixed(1)},${yFor(pt.lat).toFixed(1)}`).join(' ')}
            fill="rgba(245, 158, 11, 0.16)"
            stroke="#f59e0b"
            strokeWidth={1.6}
          />
        )}
        {waypoints.length === 2 && (
          <polyline
            points={waypoints.map((pt) => `${xFor(pt.lon).toFixed(1)},${yFor(pt.lat).toFixed(1)}`).join(' ')}
            fill="none"
            stroke="#f59e0b"
            strokeWidth={1.8}
          />
        )}
        {hoveredCity && (
          <line
            x1={xFor(currentLocation.lon)}
            y1={yFor(currentLocation.lat)}
            x2={xFor(hoveredCity.lon)}
            y2={yFor(hoveredCity.lat)}
            stroke="#fbbf24"
            strokeWidth={1.6}
            strokeDasharray="5 4"
          />
        )}
        {cities.map((city) => {
          const isSelected = Math.abs(city.lat - currentLocation.lat) < 0.2 && Math.abs(city.lon - currentLocation.lon) < 0.2;
          const cx = xFor(city.lon);
          const cy = yFor(city.lat);
          return (
            <g
              key={city.id}
              role="button"
              tabIndex={0}
              aria-label={`Select ${city.name}, ${city.country} (${city.lat.toFixed(2)}, ${city.lon.toFixed(2)})`}
              onMouseEnter={() => onHoverCity(city)}
              onMouseLeave={() => onHoverCity(null)}
              onFocus={() => onHoverCity(city)}
              onBlur={() => onHoverCity(null)}
              onClick={() => onSelectLocation(city)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectLocation(city);
                }
              }}
              style={{ cursor: 'pointer', outline: 'none' }}
            >
              <circle
                cx={cx}
                cy={cy}
                r={isSelected ? 7 : 4.5}
                fill={isSelected ? '#f59e0b' : '#22d3ee'}
                stroke="#ffffff"
                strokeWidth={1.2}
              />
              <text
                x={cx + 9}
                y={cy + 3}
                fill={isSelected ? '#fbbf24' : '#cbd5e1'}
                fontSize={11}
                fontFamily="JetBrains Mono, monospace"
              >
                {city.name}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
