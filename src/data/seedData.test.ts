import test from 'node:test';
import assert from 'node:assert/strict';
import { SYNTHETIC_SEED_STORE } from './seedData';
import { SOURCE_REGISTER, SOURCE_REGISTER_DISCLAIMER } from './sourceRegister';

test('seedData parses all megatrends, needs, domains, and clusters with valid join keys', () => {
  assert.equal(SYNTHETIC_SEED_STORE.megatrends.length, 2);
  assert.equal(SYNTHETIC_SEED_STORE.marketNeeds.length, 3);
  assert.equal(SYNTHETIC_SEED_STORE.domains.length, 3);
  assert.equal(SYNTHETIC_SEED_STORE.clusters.length, 6);

  for (const cluster of SYNTHETIC_SEED_STORE.clusters) {
    const domain = SYNTHETIC_SEED_STORE.domains.find((d) => d.id === cluster.domainId);
    assert.ok(domain, `Missing domain ${cluster.domainId} for cluster ${cluster.id}`);
    assert.equal(cluster.sourceMode, 'synthetic');
    assert.ok(cluster.sourceId);
  }
});

test('seedData parses 15-year (2011-2025) patent arrays for all 6 clusters with completeness flags', () => {
  const clusterIds = ['TC01', 'TC02', 'TC03', 'TC04', 'TC05', 'TC06'];
  for (const id of clusterIds) {
    const dataset = SYNTHETIC_SEED_STORE.patentDatasets[id];
    assert.ok(dataset, `Missing patent dataset for ${id}`);
    assert.equal(dataset.series.length, 15);
    assert.equal(dataset.series[0].year, 2011);
    assert.equal(dataset.series[14].year, 2025);
    assert.equal(dataset.dateBasis, 'earliest_priority_year');
    assert.equal(dataset.series[13].completeness, 'potentially_incomplete');
    assert.equal(dataset.series[14].completeness, 'potentially_incomplete');
  }
  assert.equal(SYNTHETIC_SEED_STORE.patentDatasets['TC01'].series[0].familyCount, 80);
  assert.equal(SYNTHETIC_SEED_STORE.patentDatasets['TC06'].series[14].familyCount, 1050);
});

test('seedData links commercial evidence CE01-CE13 and opportunities OP01-OP07 cleanly', () => {
  assert.equal(SYNTHETIC_SEED_STORE.commercialEvidence.length, 13);
  assert.equal(SYNTHETIC_SEED_STORE.researchOpportunities.length, 7);

  const ceIds = new Set(SYNTHETIC_SEED_STORE.commercialEvidence.map((ce) => ce.id));
  for (const op of SYNTHETIC_SEED_STORE.researchOpportunities) {
    assert.ok(op.evidenceIds.length > 0, `Opportunity ${op.id} should have evidenceIds`);
    for (const eid of op.evidenceIds) {
      assert.ok(ceIds.has(eid), `Opportunity ${op.id} references unknown evidence ${eid}`);
    }
  }
});

test('SOURCE_REGISTER explicitly flags planned URLs are not evidence for synthetic claims', () => {
  assert.ok(SOURCE_REGISTER.length >= 7);
  assert.ok(SOURCE_REGISTER_DISCLAIMER.includes('NOT evidence'));
  for (const entry of SOURCE_REGISTER) {
    assert.equal(entry.isEvidenceForSyntheticClaims, false);
  }
});
