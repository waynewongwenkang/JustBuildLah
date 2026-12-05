import test from 'node:test';
import assert from 'node:assert/strict';
import { CURATED_DOMAIN_BLUEPRINTS, sanitizeClassificationCodes } from '../src/data/classificationMappings';
import {
  buildClusterAnnualPatentQuery,
  classifyPriorityYearCompleteness,
  mapBigQueryRowsToSeries,
} from './patentQuery';

test('sanitizeClassificationCodes accepts official CPC/IPC prefixes and rejects invented codes', () => {
  const result = sanitizeClassificationCodes([
    'B01D67/',
    'c02f 1/44',
    'H01M10/0562',
    'Z99Z99/99',
    'DROP TABLE publications',
    'B01D67/',
  ]);

  assert.deepEqual(result.valid, ['B01D67/', 'C02F1/44', 'H01M10/0562']);
  assert.deepEqual(result.rejected, ['Z99Z99/99', 'DROP TABLE publications']);
});

test('buildClusterAnnualPatentQuery generates deterministic parameterized SQL deduplicating family_id', () => {
  const membraneMapping = CURATED_DOMAIN_BLUEPRINTS[0].clusters[0];
  const built = buildClusterAnnualPatentQuery(membraneMapping, 2011, 2025);

  assert.match(built.query, /SELECT DISTINCT p\.family_id/);
  assert.match(built.query, /MIN\(p\.priority_date\) AS earliest_priority_date/);
  assert.match(built.query, /WHERE priority_year BETWEEN @startYear AND @endYear/);
  assert.equal(built.params.startYear, 2011);
  assert.equal(built.params.endYear, 2025);
  assert.ok(typeof built.params.cpcRegex === 'string' && built.params.cpcRegex.includes('B01D67'));
  assert.ok(typeof built.params.includeKeywordRegex === 'string');
  assert.ok(typeof built.params.excludeKeywordRegex === 'string');
});

test('classifyPriorityYearCompleteness flags publication lag without zero-filling missing years', () => {
  assert.equal(classifyPriorityYearCompleteness(2023, 2026).completeness, 'complete');
  assert.equal(classifyPriorityYearCompleteness(2024, 2026).completeness, 'potentially_incomplete');
  assert.equal(classifyPriorityYearCompleteness(2025, 2026).completeness, 'materially_incomplete');

  const series = mapBigQueryRowsToSeries(
    [
      { priority_year: 2021, patent_family_count: 140 },
      { priority_year: 2023, patent_family_count: 180 },
      { priority_year: 2025, patent_family_count: 20 },
    ],
    2026
  );

  // Missing year 2022 and 2024 must NOT be fabricated as 0
  assert.equal(series.length, 3);
  assert.deepEqual(
    series.map((s) => s.year),
    [2021, 2023, 2025]
  );
  assert.equal(series[2].completeness, 'materially_incomplete');
});
