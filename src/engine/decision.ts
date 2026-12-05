import type {
  AssessmentDimensionId,
  DecisionCriterion,
  DecisionModelState,
  SensitivityDelta,
} from '../types/foresight';

export function createDefaultDecisionScaffold(): DecisionModelState {
  return {
    isEnabled: false,
    mode: 'inactive_scaffold',
    modelIdentifier: 'gemini-decision-1 (Planned P06)',
    criteria: [
      {
        id: 'megatrend',
        label: 'Megatrend alignment',
        importanceWeight: 0.25,
        technologyPerformanceScore: null,
        rationale:
          'Criterion importance weight only (decoupled from cluster megatrend performance).',
      },
      {
        id: 'momentum',
        label: 'Technology momentum',
        importanceWeight: 0.25,
        technologyPerformanceScore: null,
        rationale:
          'Criterion importance weight only (decoupled from patent trajectory metrics).',
      },
      {
        id: 'demand',
        label: 'Commercial demand',
        importanceWeight: 0.25,
        technologyPerformanceScore: null,
        rationale:
          'Criterion importance weight only (decoupled from commercial evidence counts).',
      },
      {
        id: 'ip',
        label: 'Research and IP potential',
        importanceWeight: 0.25,
        technologyPerformanceScore: null,
        rationale:
          'Criterion importance weight only (decoupled from opportunity hypotheses).',
      },
    ],
    lastComparisonNote:
      'Decision-weighting scaffold is inactive in P00. Criteria weights and technology performance scores remain strictly decoupled for P06.',
  };
}

export function normaliseWeights(criteria: DecisionCriterion[]): DecisionCriterion[] {
  const sanitized = criteria.map((c) => ({
    ...c,
    importanceWeight: Number.isFinite(c.importanceWeight)
      ? Math.max(0, c.importanceWeight)
      : 0,
  }));
  const sum = sanitized.reduce((acc, c) => acc + c.importanceWeight, 0);

  if (sum <= 0) {
    const equal = 1 / Math.max(1, sanitized.length);
    return sanitized.map((c) => ({
      ...c,
      importanceWeight: Number(equal.toFixed(6)),
    }));
  }

  return sanitized.map((c) => ({
    ...c,
    importanceWeight: Number((c.importanceWeight / sum).toFixed(6)),
  }));
}

export function computeWeightedPerformanceScore(
  criteria: DecisionCriterion[],
  performanceByCriterion: Record<AssessmentDimensionId, number>
): number | null {
  if (criteria.length === 0) return null;
  const normalised = normaliseWeights(criteria);
  let total = 0;
  for (const c of normalised) {
    const perf = performanceByCriterion[c.id];
    if (!Number.isFinite(perf)) {
      return null;
    }
    total += c.importanceWeight * perf;
  }
  return Number(total.toFixed(4));
}

export function compareAiVsEqualWeights(
  aiCriteria: DecisionCriterion[],
  performanceByCriterion: Record<AssessmentDimensionId, number>
): {
  equalWeightedScore: number | null;
  aiWeightedScore: number | null;
  scoreDelta: number | null;
} {
  const equalCriteria: DecisionCriterion[] = aiCriteria.map((c) => ({
    ...c,
    importanceWeight: 1 / aiCriteria.length,
  }));

  const equalWeightedScore = computeWeightedPerformanceScore(
    equalCriteria,
    performanceByCriterion
  );
  const aiWeightedScore = computeWeightedPerformanceScore(
    aiCriteria,
    performanceByCriterion
  );

  const scoreDelta =
    equalWeightedScore !== null && aiWeightedScore !== null
      ? Number((aiWeightedScore - equalWeightedScore).toFixed(4))
      : null;

  return {
    equalWeightedScore,
    aiWeightedScore,
    scoreDelta,
  };
}

export function applyManualWeightOverride(
  criteria: DecisionCriterion[],
  criterionId: AssessmentDimensionId,
  newRawWeight: number
): DecisionCriterion[] {
  const updated = criteria.map((c) =>
    c.id === criterionId
      ? { ...c, importanceWeight: Math.max(0, newRawWeight) }
      : c
  );
  return normaliseWeights(updated);
}

export function runSensitivityAnalysis(
  criteria: DecisionCriterion[],
  performanceByCriterion: Record<AssessmentDimensionId, number>,
  delta = 0.1
): SensitivityDelta[] {
  const baseNormalised = normaliseWeights(criteria);
  const baseScore =
    computeWeightedPerformanceScore(baseNormalised, performanceByCriterion) ?? 0;

  return baseNormalised.map((criterion) => {
    const perturbed = applyManualWeightOverride(
      baseNormalised,
      criterion.id,
      criterion.importanceWeight + delta
    );
    const perturbedScore =
      computeWeightedPerformanceScore(perturbed, performanceByCriterion) ?? 0;
    const diff = Number((perturbedScore - baseScore).toFixed(4));

    return {
      criterionId: criterion.id,
      deltaApplied: delta,
      resultingWeightedScore: perturbedScore,
      rankImpactNote:
        diff >= 0
          ? `+${diff.toFixed(3)} shift when ${criterion.label} importance increases`
          : `${diff.toFixed(3)} shift when ${criterion.label} importance increases`,
    };
  });
}
