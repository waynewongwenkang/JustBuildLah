import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_DECISION_CRITERIA,
  applySingleSliderWeight,
  buildEqualWeights,
  computeOpportunityRankings,
  computeSensitivityAnalysis,
  deriveAiWeightsFromImportance,
  isCellInsufficientEvidence,
  isCellLowConfidence,
  normalizeScoreProbabilities,
  scaleRubricScoreTo100,
  type DecisionCriterionImportanceAssessment,
  type DecisionOpportunityAssessment,
} from './decisionCalculations';

test('normalizeScoreProbabilities handles both dense arrays and keyed objects defensively', () => {
  const fromArray = normalizeScoreProbabilities([0.05, 0.15, 0.3, 0.35, 0.15], 5);
  assert.equal(fromArray.length, 5);
  assert.ok(Math.abs(fromArray.reduce((a, b) => a + b, 0) - 1) < 1e-4);
  assert.equal(fromArray[3], 0.35);

  const fromObject = normalizeScoreProbabilities({ '0': 0, '1': 1, '2': 2, '3': 1, '4': 0 }, 5);
  assert.equal(fromObject.length, 5);
  assert.ok(Math.abs(fromObject[2] - 0.5) < 1e-4);

  const fromEmpty = normalizeScoreProbabilities(null, 5);
  assert.equal(fromEmpty.length, 5);
  assert.ok(Math.abs(fromEmpty[0] - 0.2) < 1e-4);
});

test('deriveAiWeightsFromImportance derives weights strictly from importance expected scores and NEVER from confidence', () => {
  const importance: DecisionCriterionImportanceAssessment[] = [
    {
      criterionId: 'megatrend_alignment',
      label: 'Megatrend & Market Need Alignment',
      expectedScore: 4.0,
      probabilities: [0, 0, 0, 0, 1],
      legend: [],
      confidence: 0.45, // intentionally low confidence, high importance
      isLowConfidence: true,
    },
    {
      criterionId: 'patent_momentum',
      label: 'Patent Trajectory & Technological Momentum',
      expectedScore: 2.0,
      probabilities: [0, 0, 1, 0, 0],
      legend: [],
      confidence: 0.99, // intentionally very high confidence, moderate importance
      isLowConfidence: false,
    },
    {
      criterionId: 'commercial_demand',
      label: 'Documented Commercial Demand Signals',
      expectedScore: 2.0,
      probabilities: [0, 0, 1, 0, 0],
      legend: [],
      confidence: 0.99,
      isLowConfidence: false,
    },
    {
      criterionId: 'adoption_feasibility',
      label: 'Adoption Barriers & Technical Feasibility',
      expectedScore: 1.0,
      probabilities: [0, 1, 0, 0, 0],
      legend: [],
      confidence: 0.99,
      isLowConfidence: false,
    },
    {
      criterionId: 'evidence_maturity',
      label: 'Evidence Completeness & Verification Readiness',
      expectedScore: 1.0,
      probabilities: [0, 1, 0, 0, 0],
      legend: [],
      confidence: 0.99,
      isLowConfidence: false,
    },
  ];

  // Sum of importance scores = 4 + 2 + 2 + 1 + 1 = 10 -> weights must be 0.4, 0.2, 0.2, 0.1, 0.1
  const weights = deriveAiWeightsFromImportance(importance);
  assert.ok(Math.abs(weights.megatrend_alignment - 0.4) < 1e-6);
  assert.ok(Math.abs(weights.patent_momentum - 0.2) < 1e-6);
  assert.ok(Math.abs(weights.evidence_maturity - 0.1) < 1e-6);
  const total = Object.values(weights).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(total - 1) < 1e-6);
});

test('applySingleSliderWeight rescales remaining weights proportionally so vector always sums to 1.0', () => {
  const ids = DEFAULT_DECISION_CRITERIA.map((c) => c.id);
  const equal = buildEqualWeights(ids);
  const updated = applySingleSliderWeight(equal, 'commercial_demand', 0.6, ids);

  assert.ok(Math.abs(updated.commercial_demand - 0.6) < 1e-6);
  assert.ok(Math.abs(updated.megatrend_alignment - 0.1) < 1e-6);
  const total = Object.values(updated).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(total - 1) < 1e-6);
});

test('computeOpportunityRankings separates importance weights from performance, computes equal-weight delta, and flags low confidence / missing evidence', () => {
  assert.equal(scaleRubricScoreTo100(3), 75);
  assert.equal(isCellLowConfidence(0.69), true);
  assert.equal(isCellLowConfidence(0.7), false);
  assert.equal(isCellInsufficientEvidence(0.49), true);
  assert.equal(isCellInsufficientEvidence(0.5), false);

  const makeScore = (
    criterionId: string,
    score: number,
    perfConf: number,
    noul: number,
    evConf = 0.85
  ) => ({
    criterionId,
    performanceScore: score,
    scaledScore: scaleRubricScoreTo100(score),
    probabilities: [0, 0, 0.5, 0.5, 0],
    legend: [],
    performanceConfidence: perfConf,
    evidenceNoul: noul,
    evidenceConfidence: evConf,
    isEvidenceInsufficient: isCellInsufficientEvidence(noul),
    isLowConfidence: isCellLowConfidence(perfConf) || isCellLowConfidence(evConf),
  });

  const opps: DecisionOpportunityAssessment[] = [
    {
      opportunityId: 'OP-01',
      opportunityTitle: 'High-demand membrane coatings',
      scoresByCriterion: {
        megatrend_alignment: makeScore('megatrend_alignment', 3.6, 0.88, 0.91),
        patent_momentum: makeScore('patent_momentum', 1.0, 0.55, 0.25), // low conf + insufficient evidence
        commercial_demand: makeScore('commercial_demand', 3.8, 0.92, 0.89),
        adoption_feasibility: makeScore('adoption_feasibility', 2.4, 0.78, 0.72),
        evidence_maturity: makeScore('evidence_maturity', 2.2, 0.75, 0.68),
      },
    },
    {
      opportunityId: 'OP-02',
      opportunityTitle: 'Broad legacy desalination optimization',
      scoresByCriterion: {
        megatrend_alignment: makeScore('megatrend_alignment', 2.6, 0.82, 0.85),
        patent_momentum: makeScore('patent_momentum', 3.6, 0.9, 0.88),
        commercial_demand: makeScore('commercial_demand', 2.4, 0.84, 0.8),
        adoption_feasibility: makeScore('adoption_feasibility', 3.0, 0.81, 0.78),
        evidence_maturity: makeScore('evidence_maturity', 3.0, 0.86, 0.84),
      },
    },
  ];

  // Heavily weight commercial_demand (0.50) and megatrend_alignment (0.30) -> OP-01 beats OP-02 under active weights,
  // even though OP-02 beats OP-01 under equal weights (1/5 each)!
  const activeWeights = {
    megatrend_alignment: 0.3,
    patent_momentum: 0.05,
    commercial_demand: 0.5,
    adoption_feasibility: 0.1,
    evidence_maturity: 0.05,
  };

  const rows = computeOpportunityRankings({
    criteria: DEFAULT_DECISION_CRITERIA,
    opportunityAssessments: opps,
    activeWeightsById: activeWeights,
  });

  assert.equal(rows.length, 2);
  assert.equal(rows[0].opportunityId, 'OP-01');
  assert.equal(rows[0].activeRank, 1);
  assert.equal(rows[0].equalRank, 2);
  assert.equal(rows[0].rankDelta, 1);
  assert.equal(rows[0].insufficientEvidenceCount, 1);
  assert.equal(rows[0].lowConfidenceCount, 1);
  assert.ok(rows[0].formulaSummary.includes('Equal-weight baseline'));

  assert.equal(rows[1].opportunityId, 'OP-02');
  assert.equal(rows[1].activeRank, 2);
  assert.equal(rows[1].equalRank, 1);

  // Sensitivity analysis: ±20% on highest-weighted criterion (commercial_demand = 0.50 -> 0.60 / 0.40)
  const sensitivity = computeSensitivityAnalysis({
    criteria: DEFAULT_DECISION_CRITERIA,
    opportunityAssessments: opps,
    activeWeightsById: activeWeights,
  });
  assert.ok(sensitivity);
  assert.equal(sensitivity.topCriterionId, 'commercial_demand');
  assert.equal(sensitivity.baselineTopOpportunityId, 'OP-01');
  assert.equal(sensitivity.isTopStable, true);
});

test('computeSensitivityAnalysis detects rank flip when top opportunities are closely matched', () => {
  const makeScore = (criterionId: string, score: number) => ({
    criterionId,
    performanceScore: score,
    scaledScore: scaleRubricScoreTo100(score),
    probabilities: [0, 0, 0, 1, 0],
    legend: [],
    performanceConfidence: 0.85,
    evidenceNoul: 0.85,
    evidenceConfidence: 0.85,
    isEvidenceInsufficient: false,
    isLowConfidence: false,
  });

  const opps: DecisionOpportunityAssessment[] = [
    {
      opportunityId: 'OP-A',
      opportunityTitle: 'Option A',
      scoresByCriterion: {
        megatrend_alignment: makeScore('megatrend_alignment', 4.0),
        patent_momentum: makeScore('patent_momentum', 2.0),
        commercial_demand: makeScore('commercial_demand', 2.0),
        adoption_feasibility: makeScore('adoption_feasibility', 2.0),
        evidence_maturity: makeScore('evidence_maturity', 2.0),
      },
    },
    {
      opportunityId: 'OP-B',
      opportunityTitle: 'Option B',
      scoresByCriterion: {
        megatrend_alignment: makeScore('megatrend_alignment', 2.0),
        patent_momentum: makeScore('patent_momentum', 3.4),
        commercial_demand: makeScore('commercial_demand', 3.4),
        adoption_feasibility: makeScore('adoption_feasibility', 3.4),
        evidence_maturity: makeScore('evidence_maturity', 3.4),
      },
    },
  ];

  // With megatrend_alignment at 0.43:
  // OP-A = 0.43*100 + 0.57*50 = 71.5
  // OP-B = 0.43*50 + 0.57*85 = 21.5 + 48.45 = 69.95 -> OP-A leads slightly!
  // At -20% (0.344): OP-A = 34.4 + 32.8 = 67.2, OP-B = 17.2 + 55.76 = 72.96 -> flips to OP-B!
  const weights = {
    megatrend_alignment: 0.43,
    patent_momentum: 0.1425,
    commercial_demand: 0.1425,
    adoption_feasibility: 0.1425,
    evidence_maturity: 0.1425,
  };

  const sensitivity = computeSensitivityAnalysis({
    criteria: DEFAULT_DECISION_CRITERIA,
    opportunityAssessments: opps,
    activeWeightsById: weights,
  });

  assert.ok(sensitivity);
  assert.equal(sensitivity.baselineTopOpportunityId, 'OP-A');
  assert.equal(sensitivity.minusTopOpportunityId, 'OP-B');
  assert.equal(sensitivity.isTopStable, false);
  assert.ok(sensitivity.summaryNote.includes('shifts to OP-B'));
});
