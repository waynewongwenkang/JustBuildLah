import type {
  AnalyticalStatus,
  EffectiveAnalysisPeriod,
  EnrichedPatentYearPoint,
  MaturityStage,
  MomentumAnalysis,
  MomentumLabel,
  PatentDatasetRecord,
  PatentTimeSeriesPoint,
  SCurveValidationResult,
  SourceMode,
} from '../types/foresight';

export function computeCAGR(
  startValue: number,
  endValue: number,
  yearsSpan: number
): number | null {
  if (
    !Number.isFinite(startValue) ||
    !Number.isFinite(endValue) ||
    !Number.isFinite(yearsSpan) ||
    yearsSpan <= 0 ||
    startValue <= 0 ||
    endValue < 0
  ) {
    return null;
  }
  const ratio = endValue / startValue;
  return (Math.pow(ratio, 1 / yearsSpan) - 1) * 100;
}

export function computeYoY(
  previousValue: number,
  currentValue: number
): number | null {
  if (
    !Number.isFinite(previousValue) ||
    !Number.isFinite(currentValue) ||
    previousValue <= 0 ||
    currentValue < 0
  ) {
    return null;
  }
  return (currentValue / previousValue - 1) * 100;
}

export function computeEffectiveAnalysisPeriod(
  series: PatentTimeSeriesPoint[],
  requestedStartYear: number,
  requestedEndYear: number
): EffectiveAnalysisPeriod {
  const isInvalidRange =
    !Number.isFinite(requestedStartYear) ||
    !Number.isFinite(requestedEndYear) ||
    requestedStartYear > requestedEndYear;

  if (isInvalidRange) {
    return {
      displayedStartYear: Number.isFinite(requestedStartYear)
        ? Math.trunc(requestedStartYear)
        : 0,
      displayedEndYear: Number.isFinite(requestedEndYear)
        ? Math.trunc(requestedEndYear)
        : 0,
      effectiveStartYear: null,
      effectiveEndYear: null,
      completeYearCount: 0,
      potentiallyIncompleteYears: [],
      materiallyIncompleteYears: [],
      excludedYears: [],
      periodNote:
        'Invalid date range selected (start year must not exceed end year); analytical metrics are unavailable.',
    };
  }

  const start = Math.trunc(requestedStartYear);
  const end = Math.trunc(requestedEndYear);

  const windowPoints = series
    .filter((p) => p.year >= start && p.year <= end)
    .sort((a, b) => a.year - b.year);

  const potentiallyIncompleteYears = windowPoints
    .filter((p) => p.completeness === 'potentially_incomplete')
    .map((p) => p.year);

  const materiallyIncompleteYears = windowPoints
    .filter((p) => p.completeness === 'materially_incomplete')
    .map((p) => p.year);

  const analyticallyIncluded = windowPoints.filter(
    (p) => p.completeness !== 'materially_incomplete'
  );

  const completeYearCount = windowPoints.filter(
    (p) => p.completeness === 'complete'
  ).length;

  const effectiveStartYear =
    analyticallyIncluded.length > 0 ? analyticallyIncluded[0].year : null;
  const effectiveEndYear =
    analyticallyIncluded.length > 0
      ? analyticallyIncluded[analyticallyIncluded.length - 1].year
      : null;

  let periodNote = '';
  if (analyticallyIncluded.length === 0) {
    periodNote =
      'No complete or usable years fall inside the selected period; analytical metrics cannot be computed.';
  } else if (materiallyIncompleteYears.length > 0 || potentiallyIncompleteYears.length > 0) {
    const excludedText =
      materiallyIncompleteYears.length > 0
        ? `Materially incomplete year(s) (${materiallyIncompleteYears.join(', ')}) are excluded from CAGR and momentum calculations.`
        : '';
    const cautionText =
      potentiallyIncompleteYears.length > 0
        ? `Recent year(s) (${potentiallyIncompleteYears.join(', ')}) are flagged as potentially incomplete due to publication lag.`
        : '';
    periodNote = [excludedText, cautionText].filter(Boolean).join(' ');
  } else {
    periodNote = `All ${analyticallyIncluded.length} years in the selected range are complete.`;
  }

  return {
    displayedStartYear: start,
    displayedEndYear: end,
    effectiveStartYear,
    effectiveEndYear,
    completeYearCount,
    potentiallyIncompleteYears,
    materiallyIncompleteYears,
    excludedYears: materiallyIncompleteYears,
    periodNote,
  };
}

export function evaluateConditionalSCurve(
  analyticallyIncluded: EnrichedPatentYearPoint[],
  sourceMode: SourceMode
): SCurveValidationResult {
  const completePoints = analyticallyIncluded.filter(
    (p) => p.completeness === 'complete'
  );

  if (completePoints.length < 8) {
    return {
      isDefensible: false,
      reason: `Insufficient complete annual observations (${completePoints.length} complete years; minimum 8 required for S-curve testing). Showing annual and cumulative counts only.`,
      completePointsEvaluated: completePoints.length,
      rSquared: null,
      estimatedCeilingK: null,
      estimatedInflectionYear: null,
      epistemicCategory: 'missing_evidence',
    };
  }

  // Test whether growth exhibits a measurable deceleration/inflection in the latter third of complete years
  const n = completePoints.length;
  const splitIdx = Math.floor(n / 2);
  const firstHalf = completePoints.slice(0, splitIdx + 1);
  const secondHalf = completePoints.slice(splitIdx);

  const firstHalfCagr =
    firstHalf.length >= 2
      ? computeCAGR(
          firstHalf[0].familyCount,
          firstHalf[firstHalf.length - 1].familyCount,
          firstHalf[firstHalf.length - 1].year - firstHalf[0].year
        )
      : null;

  const secondHalfCagr =
    secondHalf.length >= 2
      ? computeCAGR(
          secondHalf[0].familyCount,
          secondHalf[secondHalf.length - 1].familyCount,
          secondHalf[secondHalf.length - 1].year - secondHalf[0].year
        )
      : null;

  // Check simple logistic curve R^2 over cumulative counts using candidate ceiling multiples
  const cumCounts = completePoints.map((p) => p.cumulativeCount);
  const maxCum = cumCounts[cumCounts.length - 1];
  const meanCum = cumCounts.reduce((acc, v) => acc + v, 0) / n;
  const ssTot = cumCounts.reduce((acc, v) => acc + Math.pow(v - meanCum, 2), 0);

  let bestR2 = 0;
  let bestK: number | null = null;
  let bestT0: number | null = null;

  if (ssTot > 0) {
    const startYr = completePoints[0].year;
    const multipliers = [1.15, 1.35, 1.6, 2.0, 2.75, 4.0];
    for (const m of multipliers) {
      const k = maxCum * m;
      // Linearize logit: ln(K/Y - 1) = -r * (t - t0)
      const pairs: Array<{ t: number; z: number }> = [];
      for (let i = 0; i < n; i++) {
        const y = cumCounts[i];
        if (y > 0 && y < k) {
          pairs.push({
            t: completePoints[i].year - startYr,
            z: Math.log(k / y - 1),
          });
        }
      }
      if (pairs.length < 6) continue;
      const meanT = pairs.reduce((s, p) => s + p.t, 0) / pairs.length;
      const meanZ = pairs.reduce((s, p) => s + p.z, 0) / pairs.length;
      let num = 0;
      let den = 0;
      for (const p of pairs) {
        num += (p.t - meanT) * (p.z - meanZ);
        den += Math.pow(p.t - meanT, 2);
      }
      if (den === 0) continue;
      const slope = num / den; // -r
      const intercept = meanZ - slope * meanT; // r * t0
      const r = -slope;
      if (r <= 0) continue;
      const t0 = intercept / r;

      let ssRes = 0;
      for (let i = 0; i < n; i++) {
        const t = completePoints[i].year - startYr;
        const pred = k / (1 + Math.exp(-r * (t - t0)));
        ssRes += Math.pow(cumCounts[i] - pred, 2);
      }
      const r2 = 1 - ssRes / ssTot;
      if (r2 > bestR2) {
        bestR2 = r2;
        bestK = Math.round(k);
        bestT0 = Math.round(startYr + t0);
      }
    }
  }

  const hasDecelerationInflection =
    firstHalfCagr !== null &&
    secondHalfCagr !== null &&
    secondHalfCagr < firstHalfCagr * 0.75;

  if (sourceMode === 'synthetic') {
    return {
      isDefensible: false,
      reason:
        'Conditional S-curve forecasting is disabled for synthetic demonstration series (no forward projection on invented counts). Showing observed annual and cumulative counts only.',
      completePointsEvaluated: completePoints.length,
      rSquared: bestK ? Number(bestR2.toFixed(3)) : null,
      estimatedCeilingK: null,
      estimatedInflectionYear: null,
      epistemicCategory: 'synthetic_demo',
    };
  }

  if (!hasDecelerationInflection || bestR2 < 0.95 || bestT0 === null) {
    return {
      isDefensible: false,
      reason:
        'Growth remains pre-inflection or goodness-of-fit threshold (R² ≥ 0.95 with identifiable ceiling) is not met. Showing observed annual and cumulative counts only.',
      completePointsEvaluated: completePoints.length,
      rSquared: bestK ? Number(bestR2.toFixed(3)) : null,
      estimatedCeilingK: null,
      estimatedInflectionYear: null,
      epistemicCategory: 'missing_evidence',
    };
  }

  return {
    isDefensible: true,
    reason: `Conditional logistic fit passed validation (R² = ${bestR2.toFixed(3)} across ${completePoints.length} complete years).`,
    completePointsEvaluated: completePoints.length,
    rSquared: Number(bestR2.toFixed(3)),
    estimatedCeilingK: bestK,
    estimatedInflectionYear: bestT0,
    epistemicCategory: 'modelled_projection',
  };
}

export function computeTechnologyMomentum(
  dataset: PatentDatasetRecord,
  requestedStartYear: number,
  requestedEndYear: number
): MomentumAnalysis {
  const effectivePeriod = computeEffectiveAnalysisPeriod(
    dataset.series,
    requestedStartYear,
    requestedEndYear
  );

  const isInvalidRange =
    !Number.isFinite(requestedStartYear) ||
    !Number.isFinite(requestedEndYear) ||
    requestedStartYear > requestedEndYear;

  const windowPoints = isInvalidRange
    ? []
    : dataset.series
        .filter(
          (p) =>
            p.year >= effectivePeriod.displayedStartYear &&
            p.year <= effectivePeriod.displayedEndYear
        )
        .sort((a, b) => a.year - b.year);

  let runningCumulative = 0;
  const enrichedSeries: EnrichedPatentYearPoint[] = windowPoints.map((pt, idx) => {
    const validCount =
      Number.isFinite(pt.familyCount) && pt.familyCount >= 0 ? pt.familyCount : 0;
    runningCumulative += validCount;
    const prev = idx > 0 ? windowPoints[idx - 1] : null;
    const yoyGrowthPct = prev ? computeYoY(prev.familyCount, pt.familyCount) : null;

    return {
      year: pt.year,
      familyCount: pt.familyCount,
      cumulativeCount: runningCumulative,
      yoyGrowthPct: yoyGrowthPct !== null ? Number(yoyGrowthPct.toFixed(1)) : null,
      completeness: pt.completeness,
      includedInAnalyticalPeriod:
        pt.completeness !== 'materially_incomplete' &&
        Number.isFinite(pt.familyCount) &&
        pt.familyCount >= 0,
      completenessNote: pt.completenessNote,
    };
  });

  const analyticalPoints = enrichedSeries.filter((p) => p.includedInAnalyticalPeriod);
  const completePoints = enrichedSeries.filter((p) => p.completeness === 'complete');

  const displayedTotalFamilies = enrichedSeries.reduce(
    (sum, p) => sum + (Number.isFinite(p.familyCount) ? p.familyCount : 0),
    0
  );
  const effectiveTotalFamilies = analyticalPoints.reduce(
    (sum, p) => sum + p.familyCount,
    0
  );

  let effectiveCagrPct: number | null = null;
  if (analyticalPoints.length >= 2) {
    const first = analyticalPoints[0];
    const last = analyticalPoints[analyticalPoints.length - 1];
    const rawCagr = computeCAGR(
      first.familyCount,
      last.familyCount,
      last.year - first.year
    );
    effectiveCagrPct = rawCagr !== null ? Number(rawCagr.toFixed(1)) : null;
  }

  let latestYoyPct: number | null = null;
  if (analyticalPoints.length >= 2) {
    const prev = analyticalPoints[analyticalPoints.length - 2];
    const last = analyticalPoints[analyticalPoints.length - 1];
    const rawYoy = computeYoY(prev.familyCount, last.familyCount);
    latestYoyPct = rawYoy !== null ? Number(rawYoy.toFixed(1)) : null;
  }

  let recentCagrPct: number | null = null;
  if (analyticalPoints.length >= 4) {
    const recentSlice = analyticalPoints.slice(-4);
    const first = recentSlice[0];
    const last = recentSlice[recentSlice.length - 1];
    const rawRecent = computeCAGR(
      first.familyCount,
      last.familyCount,
      last.year - first.year
    );
    recentCagrPct = rawRecent !== null ? Number(rawRecent.toFixed(1)) : null;
  }

  const latestCompletePoint =
    completePoints.length > 0 ? completePoints[completePoints.length - 1] : null;

  let peakDisplayedYear: number | null = null;
  let peakDisplayedCount: number | null = null;
  for (const pt of enrichedSeries) {
    if (!Number.isFinite(pt.familyCount) || pt.familyCount < 0) continue;
    if (peakDisplayedCount === null || pt.familyCount > peakDisplayedCount) {
      peakDisplayedCount = pt.familyCount;
      peakDisplayedYear = pt.year;
    }
  }

  let status: AnalyticalStatus = 'Grey';
  let statusLabel: MomentumLabel = 'Insufficient evidence';
  const maturityStage: MaturityStage = 'Insufficient Data';

  // Provisional demo momentum thresholds (never treat unavailable/missing data as unfavourable):
  // Green >= 10% CAGR; Amber >= 5% and < 10%; Red < 5%; Grey if unavailable.
  if (analyticalPoints.length < 2 || effectiveCagrPct === null) {
    status = 'Grey';
    statusLabel = 'Insufficient evidence';
  } else {
    if (effectiveCagrPct >= 10) {
      status = 'Green';
      statusLabel = 'Favourable';
    } else if (effectiveCagrPct >= 5) {
      status = 'Amber';
      statusLabel = 'Mixed or inconclusive';
    } else {
      status = 'Red';
      statusLabel = 'Unfavourable';
    }
  }

  const sCurveValidation = evaluateConditionalSCurve(
    analyticalPoints,
    dataset.sourceMode
  );

  const summaryText =
    effectiveCagrPct !== null &&
    effectivePeriod.effectiveStartYear !== null &&
    effectivePeriod.effectiveEndYear !== null
      ? `${effectiveTotalFamilies.toLocaleString()} families across ${effectivePeriod.effectiveStartYear}–${effectivePeriod.effectiveEndYear} (${effectiveCagrPct > 0 ? '+' : ''}${effectiveCagrPct}% CAGR).`
      : 'Insufficient annual records in the selected range to compute growth rates.';

  const epistemicCaveats: string[] = [...dataset.dataLimitations];
  if (effectivePeriod.excludedYears.length > 0) {
    epistemicCaveats.push(
      `Excluded year(s) ${effectivePeriod.excludedYears.join(', ')} from CAGR & momentum calculations to prevent publication-lag distortion.`
    );
  }

  return {
    clusterId: dataset.clusterId,
    effectivePeriod,
    enrichedSeries,
    displayedTotalFamilies,
    effectiveTotalFamilies,
    effectiveCagrPct,
    recentCagrPct,
    latestYoyPct,
    latestCompleteYear: latestCompletePoint?.year ?? null,
    latestCompleteCount: latestCompletePoint?.familyCount ?? null,
    latestCompleteYoyPct: latestCompletePoint?.yoyGrowthPct ?? null,
    peakDisplayedYear,
    peakDisplayedCount,
    status,
    statusLabel,
    maturityStage,
    summaryText,
    epistemicCaveats,
    sCurveValidation,
  };
}
