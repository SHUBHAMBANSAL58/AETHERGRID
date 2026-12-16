import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEnvironmentalContextGraph,
  serializeContextGraphManifest,
  traceContextNodeLineage,
  type EnvironmentalContextGraph,
} from './contextGraph';
import {
  computeTerminatorSolarAngleSummary,
  resolvePlanetShaderUniformDefaults,
} from '../components/globe/PlanetSurfaceShader';
import { resolveEffectiveCosmicPreset } from '../components/backgrounds/cosmicEngine';
import type { EnvironmentBundle } from '../types/aethergrid';

function createMockBundle(): EnvironmentBundle {
  return {
    location: {
      id: 'del',
      name: 'New Delhi',
      country: 'India',
      lat: 28.6139,
      lon: 77.209,
      elevation: 216,
      timezone: 'Asia/Kolkata',
    },
    fetchedAt: '2026-12-15T06:00:00.000Z',
    dataFreshnessMinutes: 4,
    isFallback: false,
    current: {
      time: '2026-12-15T06:00:00Z',
      temperatureC: 21.4,
      apparentTemperatureC: 20.8,
      humidityPct: 48,
      windSpeedKmh: 9.2,
      windDirectionDeg: 295,
      windGustsKmh: 16.0,
      pressureHpa: 1015,
      precipitationMm: 0,
      cloudCoverPct: 18,
      visibilityMeters: 6500,
      uvIndex: 4.5,
      weatherCode: 1,
      weatherLabel: 'Mainly Clear',
      isDay: true,
      source: 'Open-Meteo Forecast API',
    },
    hourly: [
      {
        time: '2026-12-15T06:00',
        temperatureC: 21.4,
        apparentTemperatureC: 20.8,
        humidityPct: 48,
        precipitationProbPct: 5,
        precipitationMm: 0,
        windSpeedKmh: 9.2,
        windDirectionDeg: 295,
        pressureHpa: 1015,
        cloudCoverPct: 18,
        weatherCode: 1,
      },
    ],
    daily: [
      {
        date: '2026-12-15',
        weatherCode: 1,
        weatherLabel: 'Mainly Clear',
        tempMaxC: 24.5,
        tempMinC: 11.2,
        precipitationSumMm: 0,
        precipitationProbMaxPct: 5,
        windSpeedMaxKmh: 14.0,
        uvIndexMax: 5.1,
        sunrise: '2026-12-15T01:36',
        sunset: '2026-12-15T11:54',
      },
    ],
    airQuality: {
      time: '2026-12-15T06:00',
      usAqi: 148,
      aqiCategory: 'Unhealthy for Sensitive Groups',
      aqiAdvisory: 'Sensitive groups should reduce prolonged outdoor exertion.',
      aqiScale: 'US EPA AQI (0-500)',
      pm25: 54.6,
      pm10: 108.4,
      no2: 36.2,
      o3: 44.0,
      so2: 11.8,
      co: null,
      hourly: [
        {
          time: '2026-12-15T06:00',
          usAqi: 148,
          pm25: 54.6,
          pm10: 108.4,
          no2: 36.2,
          o3: 44.0,
        },
      ],
      source: 'Open-Meteo Air Quality API',
    },
    risk: {
      overallScore: 62,
      overallLevel: 'Elevated',
      generatedAt: '2026-12-15T06:00:00.000Z',
      methodologySummary: 'Normalized 5-axis telemetry weighting.',
      disclaimer: 'Advisory decision-support metric only.',
      dimensions: [
        {
          key: 'heat',
          label: 'Thermal Heat',
          score: 28,
          level: 'Low',
          inputsUsed: [],
          method: 'Apparent temperature curve',
          uncertainty: 'Low',
          limitations: 'Station scale',
          source: 'Open-Meteo',
        },
        {
          key: 'cold',
          label: 'Cold Exposure',
          score: 12,
          level: 'Low',
          inputsUsed: [],
          method: 'Minimum thermal threshold',
          uncertainty: 'Low',
          limitations: 'Station scale',
          source: 'Open-Meteo',
        },
        {
          key: 'precipitation',
          label: 'Precipitation',
          score: 5,
          level: 'Low',
          inputsUsed: [],
          method: 'Hourly precip probability',
          uncertainty: 'Moderate',
          limitations: 'Convective uncertainty',
          source: 'Open-Meteo',
        },
        {
          key: 'wind',
          label: 'Wind Hazard',
          score: 14,
          level: 'Low',
          inputsUsed: [],
          method: 'Gust envelope',
          uncertainty: 'Low',
          limitations: '10m reference height',
          source: 'Open-Meteo',
        },
        {
          key: 'air_quality',
          label: 'Air Quality',
          score: 76,
          level: 'High',
          inputsUsed: [],
          method: 'US EPA AQI scaling',
          uncertainty: 'Moderate',
          limitations: 'Model-assimilated chemistry',
          source: 'Open-Meteo Air Quality',
        },
      ],
    },
    sources: {
      weather: 'Open-Meteo Forecast API',
      airQuality: 'Open-Meteo Air Quality API',
      geocoding: 'Open-Meteo Geocoding API',
    },
  };
}

test('traceContextNodeLineage resolves full upstream and downstream chain without missing links', () => {
  const graph = buildEnvironmentalContextGraph({ bundle: createMockBundle() });
  const riskTrace = traceContextNodeLineage(graph, 'meas-risk');

  assert.equal(riskTrace.focusNodeId, 'meas-risk');
  assert.ok(riskTrace.upstreamNodeIds.includes('loc-active'));
  assert.ok(riskTrace.upstreamNodeIds.includes('prov-openmeteo-met'));
  assert.ok(riskTrace.upstreamNodeIds.includes('prov-openmeteo-aqi'));
  assert.ok(riskTrace.downstreamNodeIds.includes('ops-alerts'));
  assert.ok(riskTrace.pathEdgeIds.includes('e10'));
  assert.ok(riskTrace.orderedChainLabels.includes('Explainable Risk'));

  const missingTrace = traceContextNodeLineage(graph, 'non-existent-node');
  assert.equal(missingTrace.connectedNodeIds.length, 0);
  assert.equal(missingTrace.pathEdgeIds.length, 0);
});

test('traceContextNodeLineage handles cyclic synthetic graphs safely without infinite loops', () => {
  const cyclicGraph: EnvironmentalContextGraph = {
    locationName: 'Test Station',
    generatedAt: '2026-12-15T06:00:00.000Z',
    nodes: [
      {
        id: 'n1',
        kind: 'location',
        label: 'Node 1',
        sublabel: 'A',
        status: 'verified',
        x: 0,
        y: 0,
        units: 'u',
        period: 'p',
        completenessPct: 100,
        missingFields: [],
        details: [],
      },
      {
        id: 'n2',
        kind: 'provider',
        label: 'Node 2',
        sublabel: 'B',
        status: 'verified',
        x: 10,
        y: 10,
        units: 'u',
        period: 'p',
        completenessPct: 100,
        missingFields: [],
        details: [],
      },
    ],
    edges: [
      { id: 'c1', from: 'n1', to: 'n2', relation: 'feeds', status: 'active' },
      { id: 'c2', from: 'n2', to: 'n1', relation: 'validates', status: 'active' },
    ],
    warnings: [],
    overallCompletenessPct: 100,
    verifiedNodeCount: 2,
    missingFieldCount: 0,
  };

  const trace = traceContextNodeLineage(cyclicGraph, 'n1');
  assert.ok(trace.connectedNodeIds.includes('n1'));
  assert.ok(trace.connectedNodeIds.includes('n2'));
  assert.equal(trace.pathEdgeIds.length, 2);
});

test('serializeContextGraphManifest preserves null fields and summary schema', () => {
  const graph = buildEnvironmentalContextGraph({ bundle: createMockBundle() });
  const parsed = JSON.parse(serializeContextGraphManifest(graph));
  assert.equal(parsed.schema, 'aethergrid.context_graph.v1');
  assert.equal(parsed.locationName, 'New Delhi');
  assert.equal(parsed.summary.missingFieldCount, 1);
  assert.ok(Array.isArray(parsed.nodes));
  assert.ok(Array.isArray(parsed.edges));
});

test('PlanetSurfaceShader defaults and terminator angle classifier produce valid bounded outputs', () => {
  const night = resolvePlanetShaderUniformDefaults('night');
  const terrain = resolvePlanetShaderUniformDefaults('terrain');
  assert.ok(night.uTerminatorWarmth > terrain.uTerminatorWarmth);
  assert.ok(night.emissiveIntensity > terrain.emissiveIntensity);

  // Point sun directly along +Y pole (north pole in daylight, south pole in nightside, equator on terminator)
  const north = computeTerminatorSolarAngleSummary({ x: 0, y: 1, z: 0 }, 85, 0);
  const south = computeTerminatorSolarAngleSummary({ x: 0, y: 1, z: 0 }, -85, 0);
  const eq = computeTerminatorSolarAngleSummary({ x: 0, y: 1, z: 0 }, 0, 0);

  assert.equal(north.zone, 'daylight');
  assert.equal(south.zone, 'nightside');
  assert.equal(eq.zone, 'twilight_terminator');
  assert.ok(eq.twilightIntensity > 0.9);
});

test('resolveEffectiveCosmicPreset selects focus when experienceMode is focus', () => {
  assert.equal(resolveEffectiveCosmicPreset('auto', 'command-center', 'focus'), 'focus');
  assert.equal(resolveEffectiveCosmicPreset('aurora', 'command-center', 'focus'), 'aurora');
});
