import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyManualWeightOverride,
  compareAiVsEqualWeights,
  computeWeightedPerformanceScore,
  createDefaultDecisionScaffold,
  normaliseWeights,
  runSensitivityAnalysis,
} from './decision';

test('normaliseWeights always sums to 1.0 and handles zero totals cleanly', () => {
  const scaffold = createDefaultDecisionScaffold();
  const skewed = scaffold.criteria.map((c, idx) => ({
    ...c,
    importanceWeight: idx === 0 ? 3 : 1,
  }));
  const norm = normaliseWeights(skewed);
  const sum = norm.reduce((acc, c) => acc + c.importanceWeight, 0);
  assert.ok(Math.abs(sum - 1) < 1e-5);
  assert.ok(Math.abs(norm[0].importanceWeight - 0.5) < 1e-5);

  const zeros = scaffold.criteria.map((c) => ({ ...c, importanceWeight: 0 }));
  const fallback = normaliseWeights(zeros);
  assert.ok(Math.abs(fallback[0].importanceWeight - 0.25) < 1e-5);
});

test('decision scaffold decouples criterion weights from performance and computes AI vs equal comparison', () => {
  const scaffold = createDefaultDecisionScaffold();
  assert.equal(scaffold.isEnabled, false);
  for (const c of scaffold.criteria) {
    assert.equal(c.technologyPerformanceScore, null);
  }

  const aiWeighted = applyManualWeightOverride(scaffold.criteria, 'momentum', 0.55);
  const performance = {
    megatrend: 0.9,
    momentum: 0.4,
    demand: 0.8,
    ip: 0.8,
  };

  const comparison = compareAiVsEqualWeights(aiWeighted, performance);
  assert.ok(comparison.equalWeightedScore !== null);
  assert.ok(comparison.aiWeightedScore !== null);
  assert.ok((comparison.scoreDelta ?? 0) < 0);

  const sensitivity = runSensitivityAnalysis(aiWeighted, performance, 0.1);
  assert.equal(sensitivity.length, 4);
  const direct = computeWeightedPerformanceScore(aiWeighted, performance);
  assert.equal(direct, comparison.aiWeightedScore);
});
