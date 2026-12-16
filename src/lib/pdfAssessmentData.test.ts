import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { EnvironmentBundle, HistoricalResponse } from '../types/aethergrid';
import {
  DEFAULT_PDF_SECTIONS,
  buildExecutiveAssessmentModel,
  countActivePdfSections,
  createDefaultPdfExportOptions,
  sanitizeOperatorNotes,
} from './pdfAssessmentData';

function makeSampleBundle(name = 'New Delhi', tempC: number | null = 34.2, usAqi: number | null = 142): EnvironmentBundle {
  return {
    location: { id: name.toLowerCase(), name, country: 'India', lat: 28.6139, lon: 77.209 },
    fetchedAt: '2026-06-15T08:30:00Z',
    dataFreshnessMinutes: 0,
    isFallback: false,
    current: {
      time: '2026-06-15T08:30',
      temperatureC: tempC,
      apparentTemperatureC: tempC !== null ? tempC + 2 : null,
      humidityPct: 48,
      windSpeedKmh: 16.5,
      windDirectionDeg: 280,
      windGustsKmh: 26,
      pressureHpa: 1004,
      precipitationMm: 0.4,
      cloudCoverPct: 24,
      visibilityMeters: 8000,
      uvIndex: 7.5,
      weatherCode: 2,
      weatherLabel: 'Partly cloudy',
      isDay: true,
      source: 'Open-Meteo Forecast',
    },
    hourly: [],
    daily: [
      {
        date: '2026-06-15',
        weatherCode: 2,
        weatherLabel: 'Partly cloudy',
        tempMaxC: 37.5,
        tempMinC: 27.1,
        precipitationSumMm: 1.2,
        precipitationProbMaxPct: 20,
        windSpeedMaxKmh: 19,
        uvIndexMax: 9,
        sunrise: '05:23',
        sunset: '19:21',
      },
      {
        date: '2026-06-16',
        weatherCode: 0,
        weatherLabel: 'Clear sky',
        tempMaxC: 38.9,
        tempMinC: 28.0,
        precipitationSumMm: 0,
        precipitationProbMaxPct: 5,
        windSpeedMaxKmh: 14,
        uvIndexMax: 10,
        sunrise: '05:23',
        sunset: '19:21',
      },
    ],
    airQuality: {
      time: '2026-06-15T08:00',
      usAqi,
      aqiCategory: 'Unhealthy for Sensitive Groups',
      aqiAdvisory: 'Limit prolonged outdoor exertion',
      aqiScale: 'US EPA AQI (0-500)',
      pm25: 52.3,
      pm10: 94.0,
      no2: 31.2,
      o3: 68.4,
      so2: 12.1,
      co: 410,
      hourly: [
        { time: '2026-06-15T08:00', usAqi: 142, pm25: 52.3, pm10: 94, no2: 31.2, o3: 68.4 },
      ],
      source: 'Open-Meteo Air Quality',
    },
    risk: {
      overallScore: 64,
      overallLevel: 'Elevated',
      generatedAt: '2026-06-15T08:30:00Z',
      methodologySummary: 'Weighted linear index across verified dimensions.',
      disclaimer: 'Not a replacement for official emergency alerts.',
      dimensions: [
        {
          key: 'heat',
          label: 'Thermal Heat Stress',
          score: 76,
          level: 'Elevated',
          inputsUsed: [{ name: 'Temp', value: '34.2', unit: 'C' }],
          method: 'Apparent temp normalization',
          uncertainty: '±1.5 C',
          limitations: 'Urban island variance',
          source: 'Open-Meteo',
        },
        {
          key: 'air_quality',
          label: 'Particulate & Ozone Exposure',
          score: 68,
          level: 'Elevated',
          inputsUsed: [{ name: 'US AQI', value: '142', unit: 'idx' }],
          method: 'US EPA AQI scaling',
          uncertainty: '±12 AQI',
          limitations: 'Regional grid cell',
          source: 'Open-Meteo Air Quality',
        },
      ],
    },
    sources: {
      weather: 'Open-Meteo Forecast',
      airQuality: 'Open-Meteo Air Quality',
      geocoding: 'Open-Meteo Geocoding',
    },
  };
}

describe('pdfAssessmentData executive model builder', () => {
  it('constructs structured executive KPIs, outlook chart series, risk bars, and table rows', () => {
    const bundle = makeSampleBundle();
    const model = buildExecutiveAssessmentModel('weather', bundle);
    assert.equal(model.locationLabel, 'New Delhi, India');
    assert.equal(model.kpis.length, 4);
    assert.equal(model.outlookSeries.length, 2);
    assert.equal(model.riskBars.length, 2);
    assert.equal(model.pollutantBars.length, 5);
    assert.equal(model.table.rows.length, 2);
    assert.match(model.narrative, /34\.2 C/);
    assert.match(model.narrative, /US EPA AQI 142/);

    const fullModel = buildExecutiveAssessmentModel('full_bundle', bundle);
    assert.match(fullModel.title, /Telemetry Bundle & Risk Dossier/);
    assert.equal(fullModel.riskBars.length, 2);
  });

  it('preserves null values honestly instead of fabricating telemetry', () => {
    const sparse = makeSampleBundle('Reykjavik', null, null);
    const model = buildExecutiveAssessmentModel('air_quality', sparse);
    assert.equal(model.kpis[0].value, 'Unavailable');
    assert.equal(model.kpis[1].value, 'Unavailable');
    assert.equal(model.pollutantBars[0].value, null);
  });

  it('builds historical and multi-city comparison tables accurately', () => {
    const delhi = makeSampleBundle('New Delhi', 34.2, 142);
    const zurich = makeSampleBundle('Zurich', 19.4, 28);
    const compModel = buildExecutiveAssessmentModel('comparison', delhi, null, [delhi, zurich]);
    assert.equal(compModel.comparisonRows.length, 2);
    assert.equal(compModel.table.rows.length, 2);
    assert.match(compModel.narrative, /warmest station is New Delhi/i);

    const history: HistoricalResponse = {
      location: delhi.location,
      startDate: '2026-05-01',
      endDate: '2026-05-02',
      fetchedAt: '2026-06-15T08:30:00Z',
      isFallback: false,
      source: 'Open-Meteo ERA5 Archive',
      temporalNote: 'Completed days',
      days: [
        { date: '2026-05-01', tempMeanC: 31, tempMaxC: 38, tempMinC: 24, precipitationMm: 0, windMaxKmh: 12 },
        { date: '2026-05-02', tempMeanC: 32, tempMaxC: 39, tempMinC: 25, precipitationMm: 2.5, windMaxKmh: 18 },
      ],
      summary: {
        meanTempC: 31.5,
        maxTempC: 39,
        minTempC: 24,
        totalPrecipMm: 2.5,
        rainyDays: 1,
        observationCount: 2,
      },
    };
    const histModel = buildExecutiveAssessmentModel('historical', delhi, history);
    assert.equal(histModel.outlookSeries.length, 2);
    assert.equal(histModel.table.rows.length, 2);
    assert.match(histModel.narrative, /2\.5 mm cumulative precipitation/);
  });

  it('converts temperature and wind units, sanitizes operator notes, and counts sections cleanly', () => {
    const bundle = makeSampleBundle('Tokyo', 25.0, 48);
    const customModel = buildExecutiveAssessmentModel('weather', bundle, null, undefined, {
      tempUnit: 'F',
      windUnit: 'mph',
      customTitle: 'Tokyo Morning Operations Briefing',
      operatorNotes: '  Line 1\n\n\n\nLine 2  ',
    });

    assert.equal(customModel.title, 'Tokyo Morning Operations Briefing');
    assert.equal(customModel.tempUnit, 'F');
    assert.equal(customModel.windUnit, 'mph');
    assert.match(customModel.kpis[0].value, /77\.0 F/);
    assert.match(customModel.kpis[2].value, /mph/);
    assert.equal(customModel.operatorNotes, 'Line 1\n\nLine 2');
    assert.equal(sanitizeOperatorNotes('   \n\n  '), '');

    const defaults = createDefaultPdfExportOptions('risk', 'F', 'ms');
    assert.equal(defaults.orientation, 'portrait');
    assert.equal(countActivePdfSections(DEFAULT_PDF_SECTIONS), 8);
    assert.equal(
      countActivePdfSections({ ...DEFAULT_PDF_SECTIONS, outlookChart: false, pollutantChart: false }),
      6
    );
  });
});
