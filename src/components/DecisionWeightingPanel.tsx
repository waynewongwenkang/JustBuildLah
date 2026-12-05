import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  RefreshCw,
  RotateCcw,
  Scale,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import {
  DEFAULT_DECISION_CRITERIA,
  computeOpportunityRankings,
  computeSensitivityAnalysis,
  deriveAiWeightsFromImportance,
  type DecisionAssessmentPayload,
  type DecisionExplanationResponse,
} from '../shared/decision/decisionCalculations';
import type {
  DecisionAssessClientRequest,
  DecisionExplainClientRequest,
} from '../services/foresightService';

interface DecisionWeightingPanelProps {
  clusterId: string;
  clusterName: string;
  domainName: string;
  dataMode: 'live' | 'synthetic';
  assessRequestPayload: DecisionAssessClientRequest;
  assessment: DecisionAssessmentPayload | null;
  unavailableError: string | null;
  isLoading: boolean;
  weightMode: 'ai_suggested' | 'equal_weight' | 'manual_override';
  weightsById: Record<string, number>;
  explanation: DecisionExplanationResponse | null;
  isExplanationLoading: boolean;
  onRunAssessment: (params: DecisionAssessClientRequest) => Promise<void>;
  onUpdateSlider: (criterionId: string, nextFraction: number) => void;
  onResetWeightsToAi: () => void;
  onApplyEqualWeights: () => void;
  onRequestExplanation: (params: DecisionExplainClientRequest) => Promise<void>;
  onCollapse: () => void;
}

function WeightModeLabel({
  mode,
}: {
  mode: 'ai_suggested' | 'equal_weight' | 'manual_override';
}) {
  if (mode === 'manual_override') return <>Manual weights</>;
  if (mode === 'equal_weight') return <>Equal-weight baseline (1/N)</>;
  return <>AI importance-derived weights</>;
}

function ProbabilitySparkBars({
  probabilities,
  legend,
}: {
  probabilities: number[];
  legend: string[];
}) {
  const maxProb = Math.max(0.01, ...probabilities);
  return (
    <div
      className="inline-flex items-end gap-[3px] h-5"
      aria-label="Calibrated rubric probability distribution across levels 0 to 4"
    >
      {probabilities.map((p, idx) => {
        const heightPx = Math.max(3, Math.round((p / maxProb) * 18));
        const pct = (p * 100).toFixed(1);
        const desc = legend[idx] ?? `Level ${idx}`;
        return (
          <div
            key={idx}
            title={`Level ${idx}: ${pct}% — ${desc}`}
            className="flex flex-col items-center justify-end h-full"
          >
            <span
              className="w-[5px] rounded-[2px] transition-all"
              style={{
                height: `${heightPx}px`,
                backgroundColor:
                  p >= 0.35
                    ? '#2997FF'
                    : p >= 0.15
                      ? 'rgba(41, 151, 255, 0.55)'
                      : 'rgba(142, 142, 147, 0.35)',
              }}
            />
          </div>
        );
      })}
    </div>
  );
}

export function DecisionWeightingPanel({
  clusterName,
  domainName,
  dataMode,
  assessRequestPayload,
  assessment,
  unavailableError,
  isLoading,
  weightMode,
  weightsById,
  explanation,
  isExplanationLoading,
  onRunAssessment,
  onUpdateSlider,
  onResetWeightsToAi,
  onApplyEqualWeights,
  onRequestExplanation,
  onCollapse,
}: DecisionWeightingPanelProps) {
  const [showFormulaBreakdown, setShowFormulaBreakdown] = useState(false);

  const aiWeightsById = useMemo(() => {
    if (!assessment) return {};
    return deriveAiWeightsFromImportance(assessment.importanceAssessments);
  }, [assessment]);

  const rankings = useMemo(() => {
    if (!assessment) return [];
    return computeOpportunityRankings({
      criteria: assessment.criteria,
      opportunityAssessments: assessment.opportunityAssessments,
      activeWeightsById: weightsById,
    });
  }, [assessment, weightsById]);

  const sensitivity = useMemo(() => {
    if (!assessment) return null;
    return computeSensitivityAnalysis({
      criteria: assessment.criteria,
      opportunityAssessments: assessment.opportunityAssessments,
      activeWeightsById: weightsById,
      perturbationPct: 0.2,
    });
  }, [assessment, weightsById]);

  const totalActiveWeightPct = useMemo(() => {
    if (!assessment) return 0;
    const sum = assessment.criteria.reduce(
      (acc, c) => acc + (weightsById[c.id] ?? 0),
      0
    );
    return sum * 100;
  }, [assessment, weightsById]);

  const weightModeString =
    weightMode === 'manual_override'
      ? 'Manual user weights'
      : weightMode === 'equal_weight'
        ? 'Equal-weight baseline (1/N)'
        : 'AI importance-derived weights';

  const handleRunClick = () => {
    void onRunAssessment({
      ...assessRequestPayload,
      forceRefresh: Boolean(assessment),
    });
  };

  const handleExplainClick = () => {
    if (!assessment || rankings.length === 0) return;
    void onRequestExplanation({
      domainName,
      clusterName,
      weightModeLabel: weightModeString,
      rankings,
      sensitivity,
    });
  };

  return (
    <section
      id="experimental-decision-weighting"
      aria-label="Experimental Decision Weighting Panel"
      className="rounded-[20px] border border-[#303034] bg-[#171719] p-6 sm:p-8"
    >
      {/* Panel Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#26262A] pb-5">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-[18px] font-semibold tracking-tight text-[#F5F5F7]">
              Experimental Decision Weighting
            </h2>
            <span className="inline-flex items-center rounded-full border border-[#303034] bg-[#1E1E21] px-2.5 py-0.5 text-[11px] font-medium text-[#A1A1A6]">
              Gemini Decision 1 · Experimental
            </span>
          </div>
          <p className="text-xs font-normal text-[#8E8E93]">
            Calibrated closed-set rubric scoring for {clusterName} ({dataMode === 'live' ? 'Live Intelligence' : 'Synthetic Demo Data'}).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isLoading || assessRequestPayload.opportunities.length === 0}
            onClick={handleRunClick}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#2997FF] px-4 py-2 text-xs font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>
              {isLoading
                ? 'Running Decision 1…'
                : assessment
                  ? 'Re-run Decision 1'
                  : 'Run Decision 1 Assessment'}
            </span>
          </button>

          {assessment && (
            <>
              <button
                type="button"
                onClick={onResetWeightsToAi}
                disabled={weightMode === 'ai_suggested'}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#303034] bg-[#1E1E21] px-3 py-1.5 text-xs font-normal text-[#D1D1D6] transition-colors hover:border-[#48484D] hover:text-[#F5F5F7] disabled:opacity-45 whitespace-nowrap"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>Reset weights</span>
              </button>
              <button
                type="button"
                onClick={onApplyEqualWeights}
                disabled={weightMode === 'equal_weight'}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#303034] bg-[#1E1E21] px-3 py-1.5 text-xs font-normal text-[#D1D1D6] transition-colors hover:border-[#48484D] hover:text-[#F5F5F7] disabled:opacity-45 whitespace-nowrap"
              >
                <Scale className="h-3 w-3" aria-hidden="true" />
                <span>Apply equal weights</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onCollapse}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-normal text-[#8E8E93] transition-colors hover:text-[#F5F5F7]"
          >
            <span>Collapse</span>
            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Quiet Telemetry Strip (visible once assessment runs) */}
      {assessment && (
        <div
          data-testid="decision1-telemetry"
          className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#8E8E93]"
        >
          <span>
            Model: {assessment.telemetry.model} · Output tokens:{' '}
            {assessment.telemetry.totalOutputTokens} · Latency:{' '}
            {assessment.telemetry.latencyMs}ms · Calibrated probabilities
            {assessment.telemetry.cached ? ' · Cached' : ''}
          </span>
          <span>
            {assessment.criteria.length} criteria ×{' '}
            {assessment.opportunityAssessments.length}{' '}
            {assessment.opportunityAssessments.length === 1
              ? 'opportunity'
              : 'opportunities'}
          </span>
        </div>
      )}

      {/* Explicit Epistemic Guardrail Banner */}
      <div className="mt-4 rounded-[12px] border border-[#26262A] bg-[#1D1D20] px-4 py-3 text-xs font-normal leading-relaxed text-[#A1A1A6]">
        Experimental pre-disclosure prioritisation challenge. Gemini Decision 1 produces calibrated closed-set rubric probabilities with{' '}
        <span className="text-[#D1D1D6]">zero output tokens</span>; all criterion weights, priority indices, and sensitivity tests are computed deterministically. Calibration confidence is{' '}
        <span className="text-[#D1D1D6]">never used as a criterion weight</span>. Outputs are exploratory hypotheses, not patentability, novelty, or investment conclusions.
      </div>

      {/* Loading State */}
      {isLoading && (
        <div className="mt-6 space-y-3">
          <p className="text-xs font-normal text-[#5CB2FF]">
            Querying Gemini Decision 1 in two decoupled passes (Criterion Importance + parallel Evidence Sufficiency &amp; Opportunity Performance)…
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="h-28 animate-pulse rounded-[14px] border border-[#26262A] bg-[#1D1D20]" />
            <div className="h-28 animate-pulse rounded-[14px] border border-[#26262A] bg-[#1D1D20]" />
          </div>
        </div>
      )}

      {/* Graceful Unavailable / Error State */}
      {!isLoading && unavailableError && (
        <div className="mt-6 rounded-[14px] border border-[#303034] bg-[#1E1E21] p-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#E5B567]">
            Gemini Decision 1 Unavailable
          </p>
          <p className="mt-2 text-[14px] font-normal leading-[1.6] text-[#D1D1D6]">
            {unavailableError}
          </p>
          <p className="mt-1.5 text-xs font-normal text-[#8E8E93]">
            Core S01–S03 technology foresight analysis remains fully operational. No probabilities have been fabricated.
          </p>
          <button
            type="button"
            onClick={handleRunClick}
            className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-[#303034] bg-[#26262A] px-3.5 py-1.5 text-xs font-medium text-[#F5F5F7] transition-colors hover:border-[#2997FF]"
          >
            <RefreshCw className="h-3 w-3" aria-hidden="true" />
            <span>Retry Decision 1 Assessment</span>
          </button>
        </div>
      )}

      {/* Pre-Run Invitation State */}
      {!isLoading && !unavailableError && !assessment && (
        <div className="mt-6 rounded-[14px] border border-[#26262A] bg-[#1B1B1E] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8E8E93]">
                Ready to run · 5 decoupled research-prioritisation criteria
              </p>
              <p className="mt-1.5 text-[14px] font-normal leading-[1.6] text-[#D1D1D6]">
                Run Gemini Decision 1 to obtain calibrated criterion importance scores (0–4) and independent opportunity performance &amp; evidence-sufficiency gates for the{' '}
                {assessRequestPayload.opportunities.length}{' '}
                {assessRequestPayload.opportunities.length === 1
                  ? 'displayed hypothesis'
                  : 'displayed hypotheses'}
                .
              </p>
            </div>
          </div>

          <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
            {DEFAULT_DECISION_CRITERIA.map((c) => (
              <div
                key={c.id}
                className="rounded-[12px] border border-[#26262A] bg-[#171719] px-3.5 py-3"
              >
                <p className="text-xs font-medium text-[#D1D1D6]">{c.shortLabel}</p>
                <p className="mt-1 text-[11px] font-normal leading-snug text-[#8E8E93]">
                  {c.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Loaded Assessment Sections A & B */}
      {!isLoading && assessment && (
        <div className="mt-7 space-y-8">
          {/* SECTION A: Criterion Importance & Interactive Weight Sliders */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
              <div className="flex items-center gap-2">
                <SlidersHorizontal
                  className="h-3.5 w-3.5 text-[#8E8E93]"
                  aria-hidden="true"
                />
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8E8E93]">
                  Section A · Criterion Importance &amp; Weighting
                </h3>
              </div>
              <p className="text-[11px] font-normal text-[#8E8E93]">
                AI weight = Importance / Σ Importance · Sliders auto-normalise to 100%
              </p>
            </div>

            <div className="divide-y divide-[#26262A] rounded-[14px] border border-[#26262A] bg-[#1B1B1E]">
              {assessment.criteria.map((crit) => {
                const imp = assessment.importanceAssessments.find(
                  (i) => i.criterionId === crit.id
                );
                const aiWeight = aiWeightsById[crit.id] ?? 0;
                const activeWeight = weightsById[crit.id] ?? aiWeight;
                const sliderPct = Math.round(activeWeight * 100);
                const confPct = imp ? Math.round(imp.confidence * 100) : 0;

                return (
                  <div
                    key={crit.id}
                    className="grid items-center gap-4 px-4 py-3.5 lg:grid-cols-[minmax(220px,1.5fr)_130px_145px_minmax(220px,1.3fr)]"
                  >
                    {/* Label & Description */}
                    <div className="min-w-0">
                      <p className="text-[14px] font-medium text-[#F5F5F7]">
                        {crit.label}
                      </p>
                      <p className="mt-0.5 text-xs font-normal leading-snug text-[#8E8E93]">
                        {crit.description}
                      </p>
                    </div>

                    {/* Expected Importance Score (0..4) + 5-bar Calibrated Distribution */}
                    <div className="flex items-center gap-3">
                      <div>
                        <p className="text-[11px] font-normal text-[#8E8E93]">
                          Importance
                        </p>
                        <p className="text-[14px] font-semibold text-[#F5F5F7] tabular-nums">
                          {imp ? imp.expectedScore.toFixed(2) : '—'}
                          <span className="text-[11px] font-normal text-[#8E8E93]">
                            {' '}
                            / 4
                          </span>
                        </p>
                      </div>
                      {imp && (
                        <ProbabilitySparkBars
                          probabilities={imp.probabilities}
                          legend={imp.legend}
                        />
                      )}
                    </div>

                    {/* Calibration Confidence (Explicitly ≠ Weight) */}
                    <div>
                      <span
                        className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums"
                        style={
                          imp?.isLowConfidence
                            ? {
                                color: '#E5B567',
                                backgroundColor: 'rgba(229, 181, 103, 0.12)',
                              }
                            : {
                                color: '#A1A1A6',
                                backgroundColor: 'rgba(142, 142, 147, 0.12)',
                              }
                        }
                      >
                        <span>
                          {imp?.isLowConfidence ? 'Low conf.' : 'Conf.'}{' '}
                          {confPct}%
                        </span>
                      </span>
                      <p className="mt-1 text-[10px] font-normal text-[#8E8E93]">
                        Confidence ≠ weight
                      </p>
                    </div>

                    {/* Interactive Auto-Normalising Weight Slider */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs tabular-nums">
                        <span className="text-[#8E8E93]">
                          AI {(aiWeight * 100).toFixed(1)}%
                        </span>
                        <span className="font-semibold text-[#F5F5F7]">
                          Active {(activeWeight * 100).toFixed(1)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        aria-label={`Adjust weight for ${crit.label}`}
                        min={0}
                        max={80}
                        step={1}
                        value={Math.min(80, sliderPct)}
                        onChange={(e) =>
                          onUpdateSlider(crit.id, Number(e.target.value) / 100)
                        }
                        className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[#303034] accent-[#2997FF]"
                      />
                    </div>
                  </div>
                );
              })}

              {/* Summary Footer inside Section A */}
              <div className="flex flex-wrap items-center justify-between gap-2 bg-[#171719]/60 px-4 py-2.5 text-xs text-[#8E8E93]">
                <span>
                  Weighting mode:{' '}
                  <span className="font-medium text-[#D1D1D6]">
                    <WeightModeLabel mode={weightMode} />
                  </span>
                </span>
                <span className="font-mono tabular-nums text-[#D1D1D6]">
                  Active weight sum: {totalActiveWeightPct.toFixed(1)}%
                </span>
              </div>
            </div>
          </div>

          {/* SECTION B: Opportunity Priority Comparison + Sensitivity + Breakdown */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8E8E93]">
                Section B · Opportunity Comparison (Active vs. Equal-Weight Baseline)
              </h3>
              <p className="text-[11px] font-normal text-[#8E8E93]">
                Performance scores (0–4) are evaluated independently from criterion importance
              </p>
            </div>

            <div className="overflow-x-auto rounded-[14px] border border-[#26262A] bg-[#1B1B1E]">
              <table className="w-full min-w-[760px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#26262A] text-[11px] font-semibold uppercase tracking-[0.06em] text-[#8E8E93]">
                    <th className="px-4 py-3">Opportunity</th>
                    <th className="px-3 py-3 text-right">Active Index</th>
                    <th className="px-3 py-3 text-right">Equal (1/N)</th>
                    <th className="px-3 py-3 text-right">Delta</th>
                    {assessment.criteria.map((crit) => (
                      <th key={crit.id} className="px-2.5 py-3 text-center">
                        {crit.shortLabel}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#26262A]">
                  {rankings.map((row) => {
                    const oppAssessment = assessment.opportunityAssessments.find(
                      (o) => o.opportunityId === row.opportunityId
                    );
                    const deltaSign = row.delta > 0 ? '+' : '';
                    return (
                      <tr key={row.opportunityId} className="align-top">
                        <td className="px-4 py-3.5 max-w-[260px]">
                          <div className="flex items-center gap-2">
                            <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#26262A] px-1.5 font-mono text-[11px] font-medium text-[#D1D1D6]">
                              #{row.activeRank}
                            </span>
                            <span className="font-mono text-[11px] text-[#8E8E93]">
                              {row.opportunityId}
                            </span>
                            {row.rankDelta !== 0 && (
                              <span className="text-[11px] font-normal text-[#A1A1A6]">
                                (Eq. #{row.equalRank})
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-[13.5px] font-medium leading-snug text-[#F5F5F7]">
                            {row.opportunityTitle}
                          </p>
                          {(row.insufficientEvidenceCount > 0 ||
                            row.lowConfidenceCount > 0) && (
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                              {row.insufficientEvidenceCount > 0 && (
                                <span className="inline-flex items-center rounded-full border border-[#303034] bg-[#26262A] px-2 py-0.5 text-[10px] font-normal text-[#A1A1A6]">
                                  {row.insufficientEvidenceCount} insufficient evidence
                                </span>
                              )}
                              {row.lowConfidenceCount > 0 && (
                                <span
                                  className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-normal text-[#E5B567]"
                                  style={{
                                    backgroundColor: 'rgba(229, 181, 103, 0.10)',
                                  }}
                                >
                                  {row.lowConfidenceCount} low confidence
                                </span>
                              )}
                            </div>
                          )}
                        </td>

                        <td className="px-3 py-3.5 text-right tabular-nums">
                          <span className="text-[16px] font-semibold text-[#F5F5F7]">
                            {row.activeIndex.toFixed(1)}
                          </span>
                          <span className="block text-[10px] text-[#8E8E93]">
                            / 100
                          </span>
                        </td>

                        <td className="px-3 py-3.5 text-right tabular-nums">
                          <span className="text-[14px] font-normal text-[#D1D1D6]">
                            {row.equalIndex.toFixed(1)}
                          </span>
                        </td>

                        <td className="px-3 py-3.5 text-right tabular-nums">
                          <span
                            className={`text-[13px] font-medium ${
                              row.delta > 0.2
                                ? 'text-[#74D99F]'
                                : row.delta < -0.2
                                  ? 'text-[#E5B567]'
                                  : 'text-[#8E8E93]'
                            }`}
                          >
                            {deltaSign}
                            {row.delta.toFixed(1)}
                          </span>
                        </td>

                        {assessment.criteria.map((crit) => {
                          const cell =
                            oppAssessment?.scoresByCriterion[crit.id] ?? null;
                          if (!cell) {
                            return (
                              <td
                                key={crit.id}
                                className="px-2.5 py-3.5 text-center text-xs text-[#8E8E93]"
                              >
                                —
                              </td>
                            );
                          }
                          const tooltipText = [
                            `${crit.label}`,
                            `Performance: ${cell.performanceScore.toFixed(2)} / 4.00 (${cell.scaledScore.toFixed(1)}/100)`,
                            `Evidence sufficiency (noul): ${(cell.evidenceNoul * 100).toFixed(0)}%${cell.isEvidenceInsufficient ? ' [INSUFFICIENT <50%]' : ''}`,
                            `Performance confidence: ${(cell.performanceConfidence * 100).toFixed(0)}%${cell.isLowConfidence ? ' [LOW <70%]' : ''}`,
                          ].join('\n');

                          return (
                            <td
                              key={crit.id}
                              title={tooltipText}
                              className="px-2.5 py-3.5 text-center tabular-nums"
                            >
                              <div className="inline-flex flex-col items-center gap-1">
                                <span
                                  className={`text-[13px] font-medium ${
                                    cell.isEvidenceInsufficient
                                      ? 'text-[#8E8E93]'
                                      : 'text-[#D1D1D6]'
                                  }`}
                                >
                                  {cell.performanceScore.toFixed(1)}
                                  <span className="text-[10px] font-normal text-[#8E8E93]">
                                    /4
                                  </span>
                                </span>
                                <div className="flex items-center gap-1">
                                  {cell.isEvidenceInsufficient && (
                                    <span
                                      className="rounded px-1 py-[1px] text-[9px] font-medium text-[#A1A1A6] bg-[#2C2C30]"
                                      title="Insufficient evidence (noul < 0.50)"
                                    >
                                      Gap
                                    </span>
                                  )}
                                  {cell.isLowConfidence && (
                                    <span
                                      className="rounded px-1 py-[1px] text-[9px] font-medium text-[#E5B567]"
                                      style={{
                                        backgroundColor:
                                          'rgba(229, 181, 103, 0.12)',
                                      }}
                                      title="Low calibration confidence (< 70%)"
                                    >
                                      Low
                                    </span>
                                  )}
                                </div>
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Compact Sensitivity Analysis Bar */}
            {sensitivity && (
              <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[#26262A] bg-[#1D1D20] px-4 py-3 text-xs">
                <div className="flex items-center gap-2.5">
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{
                      backgroundColor: sensitivity.isTopStable
                        ? '#74D99F'
                        : '#E5B567',
                    }}
                    aria-hidden="true"
                  />
                  <span className="font-normal text-[#D1D1D6]">
                    <span className="font-medium text-[#F5F5F7]">
                      Sensitivity analysis:{' '}
                    </span>
                    {sensitivity.summaryNote}
                  </span>
                </div>
                <span className="font-mono text-[11px] text-[#8E8E93] tabular-nums">
                  Top weight: {(sensitivity.topCriterionBaseWeight * 100).toFixed(1)}%
                </span>
              </div>
            )}

            {/* Footer Controls: Deterministic Breakdown Toggle + Optional Generative Interpretation Button */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                aria-expanded={showFormulaBreakdown}
                onClick={() => setShowFormulaBreakdown((prev) => !prev)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2997FF] transition-opacity hover:opacity-85 hover:underline"
              >
                <span>Deterministic calculation breakdown</span>
                {showFormulaBreakdown ? (
                  <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                disabled={isExplanationLoading || rankings.length === 0}
                onClick={handleExplainClick}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#303034] bg-[#1E1E21] px-3.5 py-1.5 text-xs font-normal text-[#D1D1D6] transition-colors hover:border-[#48484D] hover:text-[#F5F5F7] disabled:opacity-50"
              >
                <Sparkles
                  className={`h-3.5 w-3.5 text-[#8E8E93] ${isExplanationLoading ? 'animate-pulse' : ''}`}
                  aria-hidden="true"
                />
                <span>
                  {isExplanationLoading
                    ? 'Generating interpretation note…'
                    : 'Generate AI interpretation note'}
                </span>
              </button>
            </div>

            {/* Expandable Deterministic Formula Breakdown */}
            {showFormulaBreakdown && (
              <div className="mt-3.5 space-y-3 rounded-[14px] border border-[#26262A] bg-[#1B1B1E] p-4">
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8E8E93]">
                  Deterministic Weighted Sum Formula (100% TypeScript Arithmetic)
                </p>
                <p className="text-xs font-normal text-[#A1A1A6]">
                  Priority Index = Σ (Active Weight_i × (Performance Score_i / 4 × 100)). Equal-Weight Baseline uses 1/{assessment.criteria.length} ({(100 / assessment.criteria.length).toFixed(1)}%) per criterion.
                </p>
                <div className="divide-y divide-[#26262A]">
                  {rankings.map((row) => (
                    <div key={row.opportunityId} className="py-2.5 first:pt-1 last:pb-0">
                      <p className="text-xs font-medium text-[#F5F5F7]">
                        #{row.activeRank} {row.opportunityId} — {row.opportunityTitle}
                      </p>
                      <p className="mt-1 font-mono text-[11px] leading-relaxed text-[#A1A1A6]">
                        {row.formulaSummary}
                      </p>
                      {row.caveatNotes.map((note, idx) => (
                        <p
                          key={idx}
                          className="mt-1 text-[11px] font-normal text-[#8E8E93]"
                        >
                          · {note}
                        </p>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Optional Generative Gemini Interpretation Note (Explicitly Separated & Badged) */}
            {explanation && (
              <div className="mt-4 rounded-[14px] border border-[#303034] bg-[#1D1D20] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#303034] bg-[#26262A] px-2.5 py-0.5 text-[11px] font-medium text-[#D1D1D6]">
                    <Sparkles className="h-3 w-3 text-[#2997FF]" aria-hidden="true" />
                    <span>{explanation.label}</span>
                  </span>
                  <span className="font-mono text-[11px] text-[#8E8E93]">
                    {explanation.model}
                  </span>
                </div>

                {explanation.available && explanation.interpretationText ? (
                  <ul className="mt-3 space-y-2 text-[13.5px] font-normal leading-[1.6] text-[#D1D1D6]">
                    {explanation.interpretationText
                      .replace(/\*\*/g, '')
                      .split(/\r?\n+/)
                      .map((line) => line.replace(/^[•\-*]\s*/, '').trim())
                      .filter(Boolean)
                      .map((line, idx) => (
                        <li key={idx} className="flex gap-2">
                          <span aria-hidden="true" className="text-[#525258]">
                            ·
                          </span>
                          <span>{line}</span>
                        </li>
                      ))}
                  </ul>
                ) : (
                  <p className="mt-2.5 text-xs font-normal text-[#A1A1A6]">
                    {explanation.error ||
                      'Optional generative interpretation note is currently unavailable.'}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
