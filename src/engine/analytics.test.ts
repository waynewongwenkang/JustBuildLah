import test from 'node:test';
import assert from 'node:assert/strict';
import { SYNTHETIC_SEED_STORE } from '../data/seedData';
import {
  computeCAGR,
  computeEffectiveAnalysisPeriod,
  computeTechnologyMomentum,
  computeYoY,
  evaluateConditionalSCurve,
} from './analytics';
import type { PatentDatasetRecord } from '../types/foresight';

test('computeCAGR and computeYoY follow exact P02 formulas and return null on zero denominators or insufficient years', () => {
  const cagr = computeCAGR(80, 920, 14);
  assert.ok(cagr !== null);
  assert.equal(Number(cagr.toFixed(1)), 19.1);

  const yoy = computeYoY(850, 920);
  assert.ok(yoy !== null);
  assert.equal(Number(yoy.toFixed(1)), 8.2);

  assert.equal(computeCAGR(0, 100, 5), null);
  assert.equal(computeCAGR(100, 200, 0), null);
  assert.equal(computeYoY(0, 50), null);
  assert.equal(computeYoY(NaN, 50), null);
});

test('computeTechnologyMomentum produces exact P02 totals, CAGR, and YoY for TC01 and TC02 across 2011-2025', () => {
  const tc01 = computeTechnologyMomentum(
    SYNTHETIC_SEED_STORE.patentDatasets['TC01'],
    2011,
    2025
  );
  assert.equal(tc01.effectiveTotalFamilies, 5605);
  assert.equal(tc01.effectiveCagrPct, 19.1);
  assert.equal(tc01.latestYoyPct, 8.2);
  assert.equal(tc01.status, 'Green');

  const tc02 = computeTechnologyMomentum(
    SYNTHETIC_SEED_STORE.patentDatasets['TC02'],
    2011,
    2025
  );
  assert.equal(tc02.effectiveTotalFamilies, 9880);
  assert.equal(tc02.effectiveCagrPct, 4.4);
  assert.equal(tc02.latestYoyPct, 0.7);
  assert.equal(tc02.status, 'Red');

  // Amber band test: 5% <= CAGR < 10% (TC02 across 2011..2017 is ~8.6%)
  const tc02Amber = computeTechnologyMomentum(
    SYNTHETIC_SEED_STORE.patentDatasets['TC02'],
    2011,
    2017
  );
  assert.equal(tc02Amber.status, 'Amber');

  // Single year range -> unavailable CAGR & YoY -> Grey (never Red)
  const singleYear = computeTechnologyMomentum(
    SYNTHETIC_SEED_STORE.patentDatasets['TC01'],
    2025,
    2025
  );
  assert.equal(singleYear.effectiveTotalFamilies, 920);
  assert.equal(singleYear.effectiveCagrPct, null);
  assert.equal(singleYear.latestYoyPct, null);
  assert.equal(singleYear.status, 'Grey');
});

test('computeEffectiveAnalysisPeriod and momentum exclude materially_incomplete live years to prevent false decline', () => {
  const base = SYNTHETIC_SEED_STORE.patentDatasets['TC01'];
  const liveWithLag: PatentDatasetRecord = {
    ...base,
    series: base.series.map((p) =>
      p.year === 2025
        ? { ...p, familyCount: 40, completeness: 'materially_incomplete' }
        : p
    ),
  };

  const period = computeEffectiveAnalysisPeriod(liveWithLag.series, 2011, 2025);
  assert.equal(period.effectiveEndYear, 2024);
  assert.deepEqual(period.materiallyIncompleteYears, [2025]);

  const analysis = computeTechnologyMomentum(liveWithLag, 2011, 2025);
  assert.equal(analysis.status, 'Green');
  assert.ok((analysis.effectiveCagrPct ?? 0) > 15);
});

test('cumulative chart sums strictly from selected startYear and conditional S-curve withholds extrapolation on synthetic data', () => {
  const subWindow = computeTechnologyMomentum(
    SYNTHETIC_SEED_STORE.patentDatasets['TC01'],
    2020,
    2022
  );
  assert.equal(subWindow.enrichedSeries.length, 3);
  assert.equal(subWindow.enrichedSeries[0].year, 2020);
  assert.equal(subWindow.enrichedSeries[0].cumulativeCount, 410);
  assert.equal(subWindow.enrichedSeries[1].cumulativeCount, 410 + 510);
  assert.equal(subWindow.enrichedSeries[2].cumulativeCount, 410 + 510 + 620);

  assert.equal(subWindow.sCurveValidation.isDefensible, false);

  const sparse = evaluateConditionalSCurve(subWindow.enrichedSeries, 'live');
  assert.equal(sparse.isDefensible, false);
});

test('invalid or inverted date ranges, zero denominators, and missing counts return unavailable (Grey) cleanly', () => {
  const base = SYNTHETIC_SEED_STORE.patentDatasets['TC01'];

  // Inverted range: 2025..2020
  const inverted = computeTechnologyMomentum(base, 2025, 2020);
  assert.equal(inverted.enrichedSeries.length, 0);
  assert.equal(inverted.effectiveCagrPct, null);
  assert.equal(inverted.latestYoyPct, null);
  assert.equal(inverted.status, 'Grey');
  assert.match(inverted.effectivePeriod.periodNote, /Invalid date range/i);

  // NaN range
  const nanRange = computeTechnologyMomentum(base, Number.NaN, 2025);
  assert.equal(nanRange.enrichedSeries.length, 0);
  assert.equal(nanRange.effectiveCagrPct, null);
  assert.equal(nanRange.status, 'Grey');

  // Zero denominator in start year and previous year
  const zeroBaseDataset: PatentDatasetRecord = {
    ...base,
    series: [
      { year: 2020, familyCount: 0, completeness: 'complete' },
      { year: 2021, familyCount: 0, completeness: 'complete' },
      { year: 2022, familyCount: 50, completeness: 'complete' },
    ],
  };
  const zeroRes = computeTechnologyMomentum(zeroBaseDataset, 2020, 2022);
  assert.equal(zeroRes.effectiveTotalFamilies, 50);
  assert.equal(zeroRes.effectiveCagrPct, null);
  assert.equal(zeroRes.latestYoyPct, null);
  assert.equal(zeroRes.status, 'Grey');

  // Missing / non-finite counts
  const nanDataset: PatentDatasetRecord = {
    ...base,
    series: [
      { year: 2020, familyCount: Number.NaN, completeness: 'complete' },
      { year: 2021, familyCount: Number.NaN, completeness: 'complete' },
    ],
  };
  const nanRes = computeTechnologyMomentum(nanDataset, 2020, 2021);
  assert.equal(nanRes.effectiveCagrPct, null);
  assert.equal(nanRes.latestYoyPct, null);
  assert.equal(nanRes.status, 'Grey');
  assert.equal(
    nanRes.enrichedSeries.some((p) => p.includedInAnalyticalPeriod),
    false
  );
});

