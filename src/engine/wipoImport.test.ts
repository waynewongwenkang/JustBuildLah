import test from 'node:test';
import assert from 'node:assert/strict';
import { parseWipoDatasetBuffer } from './wipoImport';

test('parseWipoDatasetBuffer parses wide CSV, discloses non-family unit, and avoids fabricating missing years', () => {
  const sampleCsv = [
    'Technology Field,2020,2021,2022,2023,2024',
    'Environmental technology (patent applications),1200,1350,,1610,1400',
    'Chemical engineering (patent applications),950,980,1040,1110,1020',
  ].join('\n');

  const parsed = parseWipoDatasetBuffer(sampleCsv, 'wipo-applications.csv');

  assert.equal(parsed.measurementUnit, 'applications');
  assert.match(parsed.unitWarning, /NOT deduplicated patent families/);
  assert.equal(parsed.technologyGranularity, 'broad_field_only');
  assert.match(parsed.granularityWarning, /Unavailable/);
  assert.equal(parsed.fields.length, 2);

  // Empty 2022 cell must NOT be filled with 0
  const envField = parsed.fields[0];
  assert.deepEqual(
    envField.series.map((p) => p.year),
    [2020, 2021, 2023, 2024]
  );
  assert.equal(envField.series[3].completeness, 'potentially_incomplete');
});

test('parseWipoDatasetBuffer rejects unreadable or missing-year CSV', () => {
  assert.throws(
    () => parseWipoDatasetBuffer('Name,Description\nAlpha,Beta', 'bad.csv'),
    /Could not locate year columns/
  );
});
