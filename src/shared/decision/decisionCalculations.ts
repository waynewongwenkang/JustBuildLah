/**
 * P06 — Experimental F07: Pure Deterministic Decision Calculation Layer.
 *
 * Strict separation of responsibilities:
 * - Gemini Decision 1 produces calibrated closed-set probabilities/expected scores
 *   with ZERO output tokens. It never writes explanations and never computes weights.
 * - This module performs 100% deterministic TypeScript arithmetic:
 *     1. Normalises AI weights strictly from Criterion Importance expected scores
 *        (NEVER from confidence scores).
 *     2. Strictly separates Criterion Importance Weight (w_i) from Opportunity
 *        Performance Score (p_ij scaled 0..100 from 0..4).
 *     3. Computes Active / Manual Weighted Priority Index vs. Equal-Weight Baseline (1/N).
 *     4. Flags cells where evidenceSufficient (noul < 0.50) OR confidence < 0.70.
 *     5. Runs ±20% Sensitivity Analysis on the highest-weighted criterion.
 *     6. Produces transparent, deterministic mathematical explanations.
 */

export const LOW_CONFIDENCE_THRESHOLD = 0.7;
export const EVIDENCE_SUFFICIENCY_THRESHOLD = 0.5;
export const DEFAULT_SENSITIVITY_PERTURBATION = 0.2;

export const IMPORTANCE_RUBRIC_LEVELS: readonly string[] = [
  'Negligible importance: minimal strategic relevance to prioritising R&D directions in this technology cluster.',
  'Low importance: secondary consideration with limited influence on pre-disclosure research prioritisation.',
  'Moderate importance: meaningful signal that informs prioritisation alongside stronger drivers.',
  'High importance: major decision driver that strongly differentiates competing R&D directions in this cluster.',
  'Critical importance: decisive primary driver essential for prioritising pre-disclosure research in this cluster.',
] as const;

export const PERFORMANCE_RUBRIC_LEVELS: readonly string[] = [
  'Very weak (0): severe gaps, contradictory signals, or negligible alignment on this criterion.',
  'Weak (1): limited supporting evidence or substantial unresolved hurdles on this criterion.',
  'Moderate (2): mixed or partial signals with notable caveats or trade-offs on this criterion.',
  'Strong (3): credible, multi-point supporting signals with manageable caveats on this criterion.',
  'Very strong (4): compelling, well-evidenced alignment across supplied context on this criterion.',
] as const;

export interface DecisionCriterionDefinition {
  id: string;
  label: string;
  shortLabel: string;
  description: string;
}

export const DEFAULT_DECISION_CRITERIA: readonly DecisionCriterionDefinition[] = [
  {
    id: 'megatrend_alignment',
    label: 'Megatrend & Market Need Alignment',
    shortLabel: 'Megatrend',
    description:
      'Alignment with documented structural megatrends and concrete emerging market needs.',
  },
  {
    id: 'patent_momentum',
    label: 'Patent Trajectory & Technological Momentum',
    shortLabel: 'Patent momentum',
    description:
      'Strength and consistency of historical patent family trajectory and technical activity.',
  },
  {
    id: 'commercial_demand',
    label: 'Documented Commercial Demand Signals',
    shortLabel: 'Commercial demand',
    description:
      'Direct documented industrial demand, procurement drivers, and regulatory pull.',
  },
  {
    id: 'adoption_feasibility',
    label: 'Adoption Barriers & Technical Feasibility',
    shortLabel: 'Feasibility',
    description:
      'Manageability of known commercialisation barriers, cost friction, and technical limitations.',
  },
  {
    id: 'evidence_maturity',
    label: 'Evidence Completeness & Verification Readiness',
    shortLabel: 'Evidence maturity',
    description:
      'Completeness of retrieved upstream evidence and clarity of remaining verification gaps.',
  },
] as const;

export interface DecisionCriterionImportanceAssessment {
  criterionId: string;
  label: string;
  expectedScore: number; // 0..4
  probabilities: number[]; // length 5, summing to ~1
  legend: string[];
  confidence: number; // 0..1 — NEVER used as a weight
  isLowConfidence: boolean;
}

export interface DecisionOpportunityCriterionScore {
  criterionId: string;
  performanceScore: number; // 0..4 expected value from rubric
  scaledScore: number; // 0..100
  probabilities: number[]; // length 5
  legend: string[];
  performanceConfidence: number; // 0..1
  evidenceNoul: number; // 0.01..0.99 P(sufficient evidence)
  evidenceConfidence: number; // 0..1
  isEvidenceInsufficient: boolean; // evidenceNoul < 0.50
  isLowConfidence: boolean; // performanceConfidence < 0.70 || evidenceConfidence < 0.70
}

export interface DecisionOpportunityAssessment {
  opportunityId: string;
  opportunityTitle: string;
  scoresByCriterion: Record<string, DecisionOpportunityCriterionScore>;
}

export interface DecisionApiUsageTelemetry {
  model: string;
  totalInputTokens: number;
  totalOutputTokens: number;
  latencyMs: number;
  importanceCallLatencyMs: number;
  performanceCallLatencyMs: number;
  cached: boolean;
  retrievedAt: string;
}

export interface DecisionAssessmentPayload {
  available: true;
  clusterId: string;
  clusterName: string;
  domainName: string;
  dataMode: 'live' | 'synthetic';
  criteria: DecisionCriterionDefinition[];
  importanceAssessments: DecisionCriterionImportanceAssessment[];
  opportunityAssessments: DecisionOpportunityAssessment[];
  telemetry: DecisionApiUsageTelemetry;
}

export interface DecisionUnavailablePayload {
  available: false;
  model: string;
  error: string;
}

export type DecisionAssessApiResponse =
  | DecisionAssessmentPayload
  | DecisionUnavailablePayload;

export interface DecisionExplanationResponse {
  available: boolean;
  model: string;
  label: string;
  interpretationText?: string;
  generatedAt?: string;
  error?: string;
}

export interface DecisionCriterionTermBreakdown {
  criterionId: string;
  criterionLabel: string;
  activeWeight: number; // 0..1
  equalWeight: number; // 0..1
  performanceScore: number; // 0..4
  scaledScore: number; // 0..100
  activeContribution: number;
  equalContribution: number;
  isEvidenceInsufficient: boolean;
  isLowConfidence: boolean;
}

export interface DecisionWeightedRankingRow {
  opportunityId: string;
  opportunityTitle: string;
  activeIndex: number; // 0..100
  equalIndex: number; // 0..100
  delta: number; // activeIndex - equalIndex
  activeRank: number; // 1-based
  equalRank: number; // 1-based
  rankDelta: number; // equalRank - activeRank (>0 improved under active weights)
  lowConfidenceCount: number;
  insufficientEvidenceCount: number;
  insufficientCriteriaLabels: string[];
  lowConfidenceCriteriaLabels: string[];
  terms: DecisionCriterionTermBreakdown[];
  formulaSummary: string;
  caveatNotes: string[];
}

export interface DecisionSensitivityResult {
  topCriterionId: string;
  topCriterionLabel: string;
  topCriterionBaseWeight: number;
  perturbationPct: number; // e.g., 0.20
  baselineTopOpportunityId: string | null;
  baselineTopOpportunityTitle: string | null;
  plusTopOpportunityId: string | null;
  plusTopOpportunityTitle: string | null;
  minusTopOpportunityId: string | null;
  minusTopOpportunityTitle: string | null;
  isTopStable: boolean;
  summaryNote: string;
}

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function scaleRubricScoreTo100(score0to4: number): number {
  return Number(((clampNumber(score0to4, 0, 4) / 4) * 100).toFixed(2));
}

export function isCellLowConfidence(
  confidence: number,
  threshold = LOW_CONFIDENCE_THRESHOLD
): boolean {
  if (!Number.isFinite(confidence)) return true;
  return confidence < threshold;
}

export function isCellInsufficientEvidence(
  noul: number,
  threshold = EVIDENCE_SUFFICIENCY_THRESHOLD
): boolean {
  if (!Number.isFinite(noul)) return true;
  return noul < threshold;
}

/**
 * Defensively normalises Decision 1 `probabilities` whether returned as a
 * dense array `[p0, p1, p2, p3, p4]` or a keyed record `{ "0": p0, ... }`.
 */
export function normalizeScoreProbabilities(
  rawProbs: unknown,
  levelCount = 5
): number[] {
  const safeCount = Math.max(2, Math.trunc(levelCount));
  const values: number[] = Array.from({ length: safeCount }, () => 0);

  if (Array.isArray(rawProbs)) {
    for (let i = 0; i < Math.min(safeCount, rawProbs.length); i++) {
      const n = Number(rawProbs[i]);
      values[i] = Number.isFinite(n) && n > 0 ? n : 0;
    }
  } else if (rawProbs && typeof rawProbs === 'object') {
    const rec = rawProbs as Record<string, unknown>;
    for (let i = 0; i < safeCount; i++) {
      const candidate = rec[String(i)];
      const n = Number(candidate);
      values[i] = Number.isFinite(n) && n > 0 ? n : 0;
    }
  }

  const sum = values.reduce((acc, v) => acc + v, 0);
  if (sum <= 0) {
    return Array.from({ length: safeCount }, () => Number((1 / safeCount).toFixed(6)));
  }

  return values.map((v) => Number((v / sum).toFixed(6)));
}

/**
 * Normalises a raw dictionary of non-negative weights over `criteriaIds` so
 * they sum strictly to 1.0 (falls back to equal weights if sum <= 0).
 */
export function normalizeWeightMap(
  rawWeights: Record<string, number>,
  criteriaIds: string[]
): Record<string, number> {
  if (criteriaIds.length === 0) return {};

  const sanitized: Record<string, number> = {};
  let sum = 0;
  for (const id of criteriaIds) {
    const raw = rawWeights[id];
    const clean = Number.isFinite(raw) && raw > 0 ? raw : 0;
    sanitized[id] = clean;
    sum += clean;
  }

  const result: Record<string, number> = {};
  if (sum <= 0) {
    const eq = 1 / criteriaIds.length;
    for (const id of criteriaIds) {
      result[id] = eq;
    }
    return result;
  }

  for (const id of criteriaIds) {
    result[id] = sanitized[id] / sum;
  }
  return result;
}

/**
 * Equal-weight baseline (1/N for every criterion).
 */
export function buildEqualWeights(criteriaIds: string[]): Record<string, number> {
  if (criteriaIds.length === 0) return {};
  const eq = 1 / criteriaIds.length;
  const map: Record<string, number> = {};
  for (const id of criteriaIds) {
    map[id] = eq;
  }
  return map;
}

/**
 * Derives AI criterion weights strictly from Decision 1 Importance expected scores:
 *   weight_i = importanceScore_i / sum(importanceScores)
 *
 * INVARIANT: Confidence scores are NEVER used as criterion weights.
 */
export function deriveAiWeightsFromImportance(
  importanceAssessments: DecisionCriterionImportanceAssessment[]
): Record<string, number> {
  const ids = importanceAssessments.map((item) => item.criterionId);
  const raw: Record<string, number> = {};
  for (const item of importanceAssessments) {
    raw[item.criterionId] = clampNumber(item.expectedScore, 0, 4);
  }
  return normalizeWeightMap(raw, ids);
}

/**
 * Adjusts a single criterion slider to `targetWeight` (0..1) and proportionally
 * rescales all other criteria so the entire vector stays normalised to 1.0.
 */
export function applySingleSliderWeight(
  currentWeights: Record<string, number>,
  targetCriterionId: string,
  targetWeight: number,
  criteriaIds: string[]
): Record<string, number> {
  if (criteriaIds.length === 0) return {};
  if (criteriaIds.length === 1) {
    return { [criteriaIds[0]]: 1 };
  }

  const clampedTarget = clampNumber(targetWeight, 0, 1);
  const remainingMass = Math.max(0, 1 - clampedTarget);
  const otherIds = criteriaIds.filter((id) => id !== targetCriterionId);

  const normalizedCurrent = normalizeWeightMap(currentWeights, criteriaIds);
  const otherSum = otherIds.reduce(
    (acc, id) => acc + (normalizedCurrent[id] ?? 0),
    0
  );

  const next: Record<string, number> = {
    [targetCriterionId]: clampedTarget,
  };

  if (otherSum <= 0) {
    const share = remainingMass / otherIds.length;
    for (const id of otherIds) {
      next[id] = share;
    }
  } else {
    for (const id of otherIds) {
      next[id] = ((normalizedCurrent[id] ?? 0) / otherSum) * remainingMass;
    }
  }

  return normalizeWeightMap(next, criteriaIds);
}

/**
 * Computes the Experimental Research-Priority Index for every opportunity under
 * both Active Weights (AI-derived or user-adjusted) and Equal-Weight Baseline (1/N),
 * together with deterministic formula explanations and low-confidence / missing-evidence counts.
 */
export function computeOpportunityRankings(params: {
  criteria: readonly DecisionCriterionDefinition[];
  opportunityAssessments: readonly DecisionOpportunityAssessment[];
  activeWeightsById: Record<string, number>;
}): DecisionWeightedRankingRow[] {
  const criteriaIds = params.criteria.map((c) => c.id);
  if (criteriaIds.length === 0 || params.opportunityAssessments.length === 0) {
    return [];
  }

  const normalizedActive = normalizeWeightMap(params.activeWeightsById, criteriaIds);
  const equalWeights = buildEqualWeights(criteriaIds);

  const preliminary = params.opportunityAssessments.map((opp) => {
    let activeSum = 0;
    let equalSum = 0;
    let lowConfidenceCount = 0;
    let insufficientEvidenceCount = 0;
    const insufficientCriteriaLabels: string[] = [];
    const lowConfidenceCriteriaLabels: string[] = [];
    const terms: DecisionCriterionTermBreakdown[] = [];

    for (const crit of params.criteria) {
      const cell = opp.scoresByCriterion[crit.id];
      const activeWeight = normalizedActive[crit.id] ?? 0;
      const equalWeight = equalWeights[crit.id] ?? 0;
      const perfScore = cell ? clampNumber(cell.performanceScore, 0, 4) : 0;
      const scaled = scaleRubricScoreTo100(perfScore);
      const activeContribution = activeWeight * scaled;
      const equalContribution = equalWeight * scaled;

      activeSum += activeContribution;
      equalSum += equalContribution;

      const insufficient = cell ? cell.isEvidenceInsufficient : true;
      const lowConf = cell ? cell.isLowConfidence : true;

      if (insufficient) {
        insufficientEvidenceCount += 1;
        insufficientCriteriaLabels.push(crit.shortLabel);
      }
      if (lowConf) {
        lowConfidenceCount += 1;
        lowConfidenceCriteriaLabels.push(crit.shortLabel);
      }

      terms.push({
        criterionId: crit.id,
        criterionLabel: crit.label,
        activeWeight,
        equalWeight,
        performanceScore: perfScore,
        scaledScore: scaled,
        activeContribution: Number(activeContribution.toFixed(2)),
        equalContribution: Number(equalContribution.toFixed(2)),
        isEvidenceInsufficient: insufficient,
        isLowConfidence: lowConf,
      });
    }

    const activeIndex = Number(activeSum.toFixed(1));
    const equalIndex = Number(equalSum.toFixed(1));
    const delta = Number((activeIndex - equalIndex).toFixed(1));

    const formulaParts = terms.map(
      (t) =>
        `${(t.activeWeight * 100).toFixed(1)}% × ${t.scaledScore.toFixed(1)} (${t.performanceScore.toFixed(2)}/4)`
    );
    const formulaSummary = `${formulaParts.join(' + ')} = ${activeIndex.toFixed(1)} (Equal-weight baseline: ${equalIndex.toFixed(1)}, Δ ${delta >= 0 ? '+' : ''}${delta.toFixed(1)})`;

    const caveatNotes: string[] = [];
    if (insufficientEvidenceCount > 0) {
      caveatNotes.push(
        `Insufficient upstream evidence (noul < 0.50) flagged on: ${insufficientCriteriaLabels.join(', ')}.`
      );
    }
    if (lowConfidenceCount > 0) {
      caveatNotes.push(
        `Low calibration confidence (< 70%) flagged on: ${lowConfidenceCriteriaLabels.join(', ')}.`
      );
    }
    if (caveatNotes.length === 0) {
      caveatNotes.push(
        'All criteria passed the 0.50 evidence-sufficiency gate and 70% confidence threshold; index remains experimental.'
      );
    }

    return {
      opportunityId: opp.opportunityId,
      opportunityTitle: opp.opportunityTitle,
      activeIndex,
      equalIndex,
      delta,
      activeRank: 1,
      equalRank: 1,
      rankDelta: 0,
      lowConfidenceCount,
      insufficientEvidenceCount,
      insufficientCriteriaLabels,
      lowConfidenceCriteriaLabels,
      terms,
      formulaSummary,
      caveatNotes,
    };
  });

  // Compute deterministic ranks (stable tie-breaking by opportunityId)
  const byActive = [...preliminary].sort(
    (a, b) =>
      b.activeIndex - a.activeIndex ||
      a.opportunityId.localeCompare(b.opportunityId)
  );
  const byEqual = [...preliminary].sort(
    (a, b) =>
      b.equalIndex - a.equalIndex ||
      a.opportunityId.localeCompare(b.opportunityId)
  );

  const activeRankMap = new Map<string, number>();
  byActive.forEach((row, i) => activeRankMap.set(row.opportunityId, i + 1));

  const equalRankMap = new Map<string, number>();
  byEqual.forEach((row, i) => equalRankMap.set(row.opportunityId, i + 1));

  return byActive.map((row) => {
    const activeRank = activeRankMap.get(row.opportunityId) ?? 1;
    const equalRank = equalRankMap.get(row.opportunityId) ?? 1;
    return {
      ...row,
      activeRank,
      equalRank,
      rankDelta: equalRank - activeRank,
    };
  });
}

/**
 * Sensitivity Analysis:
 * Perturbs the highest-weighted criterion by +20% and -20% (renormalising
 * remaining weights proportionally) and reports whether the #1 opportunity
 * stays stable or shifts.
 */
export function computeSensitivityAnalysis(params: {
  criteria: readonly DecisionCriterionDefinition[];
  opportunityAssessments: readonly DecisionOpportunityAssessment[];
  activeWeightsById: Record<string, number>;
  perturbationPct?: number;
}): DecisionSensitivityResult | null {
  const criteriaIds = params.criteria.map((c) => c.id);
  if (criteriaIds.length === 0 || params.opportunityAssessments.length === 0) {
    return null;
  }

  const pct = params.perturbationPct ?? DEFAULT_SENSITIVITY_PERTURBATION;
  const baseWeights = normalizeWeightMap(params.activeWeightsById, criteriaIds);

  // Identify highest-weighted criterion deterministically
  let topCriterion = params.criteria[0];
  let topWeight = baseWeights[topCriterion.id] ?? 0;
  for (const crit of params.criteria) {
    const w = baseWeights[crit.id] ?? 0;
    if (w > topWeight) {
      topWeight = w;
      topCriterion = crit;
    }
  }

  const plusTargetWeight = clampNumber(topWeight * (1 + pct), 0, 0.95);
  const minusTargetWeight = clampNumber(topWeight * (1 - pct), 0, 0.95);

  const plusWeights = applySingleSliderWeight(
    baseWeights,
    topCriterion.id,
    plusTargetWeight,
    criteriaIds
  );
  const minusWeights = applySingleSliderWeight(
    baseWeights,
    topCriterion.id,
    minusTargetWeight,
    criteriaIds
  );

  const baseRanking = computeOpportunityRankings({
    criteria: params.criteria,
    opportunityAssessments: params.opportunityAssessments,
    activeWeightsById: baseWeights,
  });
  const plusRanking = computeOpportunityRankings({
    criteria: params.criteria,
    opportunityAssessments: params.opportunityAssessments,
    activeWeightsById: plusWeights,
  });
  const minusRanking = computeOpportunityRankings({
    criteria: params.criteria,
    opportunityAssessments: params.opportunityAssessments,
    activeWeightsById: minusWeights,
  });

  const baseTop = baseRanking[0] ?? null;
  const plusTop = plusRanking[0] ?? null;
  const minusTop = minusRanking[0] ?? null;

  const isTopStable = Boolean(
    baseTop &&
      plusTop &&
      minusTop &&
      baseTop.opportunityId === plusTop.opportunityId &&
      baseTop.opportunityId === minusTop.opportunityId
  );

  const pctLabel = Math.round(pct * 100);
  let summaryNote: string;
  if (!baseTop) {
    summaryNote = 'No opportunities available for sensitivity testing.';
  } else if (params.opportunityAssessments.length === 1) {
    summaryNote = `±${pctLabel}% weight shift on ${topCriterion.label}: Single opportunity evaluated (${baseTop.opportunityId}); comparative rank sensitivity requires ≥2 opportunities.`;
  } else if (isTopStable) {
    summaryNote = `±${pctLabel}% weight shift on ${topCriterion.label}: Top opportunity remains stable (${baseTop.opportunityId}).`;
  } else {
    const shifts: string[] = [];
    if (plusTop && plusTop.opportunityId !== baseTop.opportunityId) {
      shifts.push(`shifts to ${plusTop.opportunityId} at +${pctLabel}%`);
    }
    if (minusTop && minusTop.opportunityId !== baseTop.opportunityId) {
      shifts.push(`shifts to ${minusTop.opportunityId} at -${pctLabel}%`);
    }
    summaryNote = `±${pctLabel}% weight shift on ${topCriterion.label}: Top ranking ${shifts.join(' and ')} (sensitive to criterion weighting).`;
  }

  return {
    topCriterionId: topCriterion.id,
    topCriterionLabel: topCriterion.label,
    topCriterionBaseWeight: topWeight,
    perturbationPct: pct,
    baselineTopOpportunityId: baseTop?.opportunityId ?? null,
    baselineTopOpportunityTitle: baseTop?.opportunityTitle ?? null,
    plusTopOpportunityId: plusTop?.opportunityId ?? null,
    plusTopOpportunityTitle: plusTop?.opportunityTitle ?? null,
    minusTopOpportunityId: minusTop?.opportunityId ?? null,
    minusTopOpportunityTitle: minusTop?.opportunityTitle ?? null,
    isTopStable,
    summaryNote,
  };
}
