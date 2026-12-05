import crypto from 'node:crypto';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import {
  DEFAULT_DECISION_CRITERIA,
  IMPORTANCE_RUBRIC_LEVELS,
  PERFORMANCE_RUBRIC_LEVELS,
  clampNumber,
  isCellInsufficientEvidence,
  isCellLowConfidence,
  normalizeScoreProbabilities,
  scaleRubricScoreTo100,
  type DecisionAssessApiResponse,
  type DecisionAssessmentPayload,
  type DecisionCriterionDefinition,
  type DecisionCriterionImportanceAssessment,
  type DecisionExplanationResponse,
  type DecisionOpportunityAssessment,
  type DecisionOpportunityCriterionScore,
  type DecisionSensitivityResult,
  type DecisionWeightedRankingRow,
} from '../src/shared/decision/decisionCalculations';
import { sanitizeErrorMessage } from './serviceDiagnostics';

const DECISIONS_ENDPOINT =
  'https://generativelanguage.googleapis.com/v1beta/decisions';
const DECISION_MODEL = 'gemini-decision-1';
const EXPLAIN_MODEL = 'gemini-4-hydrogen';
const DECISIONS_TIMEOUT_MS = 25000;

export interface DecisionOpportunityInput {
  id: string;
  title: string;
  commercialProblem?: string;
  researchDirection?: string;
  barriers?: string[];
  contradictoryEvidence?: string[];
  informationGaps?: string[];
  recommendedNextInvestigations?: string[];
  linkedEvidenceIds?: string[];
}

export interface DecisionCommercialEvidenceInput {
  id: string;
  kind: string;
  statement: string;
  implicationNote?: string;
  informationGap?: string;
  direction?: string;
}

export interface DecisionAssessRequestInput {
  domainName: string;
  clusterId?: string;
  clusterName: string;
  megatrendName: string;
  marketNeedName: string;
  dataMode?: 'live' | 'synthetic';
  patentSummary: {
    analysisPeriod?: string;
    totalFamiliesText?: string;
    cagrText?: string;
    latestYoyText?: string;
    completenessNote?: string | null;
    isUnavailable?: boolean;
  };
  commercialEvidence: DecisionCommercialEvidenceInput[];
  opportunities: DecisionOpportunityInput[];
  customCriteria?: DecisionCriterionDefinition[];
  forceRefresh?: boolean;
}

interface RawDecisionScoreAnswer {
  type?: string;
  score?: number;
  probabilities?: number[] | Record<string, number>;
  legend?: string[] | Record<string, string>;
  confidence?: number;
}

interface RawDecisionNoulAnswer {
  type?: string;
  noul?: number;
  confidence?: number;
}

interface RawDecisionsApiResponse {
  answers?: Record<string, RawDecisionScoreAnswer | RawDecisionNoulAnswer>;
  usage?: {
    total_input_tokens?: number;
    total_output_tokens?: number;
  };
  prompt_feedback?: {
    block_reason?: string;
    block_reason_message?: string;
  };
  error?: {
    code?: number;
    message?: string;
    status?: string;
  };
}

export type FetchLike = (
  input: string | URL,
  init?: RequestInit
) => Promise<{
  ok: boolean;
  status: number;
  text: () => Promise<string>;
}>;

function getApiKey(): string | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key === 'MY_GEMINI_API_KEY') return null;
  return key;
}

function normalizeLegend(
  rawLegend: string[] | Record<string, string> | undefined,
  fallback: readonly string[]
): string[] {
  if (Array.isArray(rawLegend) && rawLegend.length === fallback.length) {
    return rawLegend.map((item, idx) =>
      typeof item === 'string' && item.trim() ? item.trim() : fallback[idx]
    );
  }
  if (rawLegend && typeof rawLegend === 'object') {
    return fallback.map((fb, idx) => {
      const val = (rawLegend as Record<string, unknown>)[String(idx)];
      return typeof val === 'string' && val.trim() ? val.trim() : fb;
    });
  }
  return [...fallback];
}

export function resolveDecisionCriteria(
  customCriteria?: DecisionCriterionDefinition[]
): DecisionCriterionDefinition[] {
  if (!Array.isArray(customCriteria) || customCriteria.length === 0) {
    return DEFAULT_DECISION_CRITERIA.map((c) => ({ ...c }));
  }

  const sanitized: DecisionCriterionDefinition[] = [];
  const seen = new Set<string>();
  for (const raw of customCriteria.slice(0, 7)) {
    const id = String(raw.id ?? '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '_')
      .slice(0, 40);
    const label = String(raw.label ?? '').trim();
    if (!id || !label || seen.has(id)) continue;
    seen.add(id);
    sanitized.push({
      id,
      label,
      shortLabel: String(raw.shortLabel ?? label).trim().slice(0, 24),
      description: String(raw.description ?? label).trim(),
    });
  }

  return sanitized.length >= 2
    ? sanitized
    : DEFAULT_DECISION_CRITERIA.map((c) => ({ ...c }));
}

export function buildDecisionCacheKey(
  req: DecisionAssessRequestInput,
  criteria: DecisionCriterionDefinition[]
): string {
  const digest = crypto
    .createHash('sha256')
    .update(
      JSON.stringify({
        clusterId: req.clusterId ?? req.clusterName,
        domainName: req.domainName,
        dataMode: req.dataMode ?? 'live',
        patentSummary: req.patentSummary,
        criteriaIds: criteria.map((c) => c.id),
        opportunities: req.opportunities.map((o) => ({
          id: o.id,
          title: o.title,
          linkedEvidenceIds: o.linkedEvidenceIds ?? [],
        })),
        evidenceCount: req.commercialEvidence.length,
      })
    )
    .digest('hex')
    .slice(0, 16);

  const normalizedCluster = (req.clusterId || req.clusterName || 'cluster')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-');
  return `decisions:${normalizedCluster}:${digest}`;
}

function serializeClusterContextForImportance(
  req: DecisionAssessRequestInput
): string {
  return JSON.stringify(
    {
      task_scope: 'Pre-disclosure strategic technology research prioritisation',
      data_mode: req.dataMode ?? 'live',
      domain: req.domainName,
      cluster: {
        id: req.clusterId ?? req.clusterName,
        name: req.clusterName,
      },
      megatrend: req.megatrendName,
      market_need: req.marketNeedName,
      patent_context: req.patentSummary,
      commercial_evidence_summary: req.commercialEvidence.slice(0, 12).map((e) => ({
        id: e.id,
        kind: e.kind,
        direction: e.direction ?? (e.kind === 'Barrier' ? 'contradictory' : 'supporting'),
        statement: e.statement,
        information_gap: e.informationGap ?? '',
      })),
    },
    null,
    2
  );
}

function serializeContextForOpportunities(
  req: DecisionAssessRequestInput
): string {
  return JSON.stringify(
    {
      task_scope:
        'Evaluate individual pre-disclosure research opportunity hypotheses strictly from supplied context; do NOT assume facts not present.',
      data_mode: req.dataMode ?? 'live',
      domain: req.domainName,
      cluster: {
        id: req.clusterId ?? req.clusterName,
        name: req.clusterName,
      },
      megatrend: req.megatrendName,
      market_need: req.marketNeedName,
      patent_context: req.patentSummary,
      commercial_evidence: req.commercialEvidence.slice(0, 12).map((e) => ({
        id: e.id,
        kind: e.kind,
        direction: e.direction ?? (e.kind === 'Barrier' ? 'contradictory' : 'supporting'),
        statement: e.statement,
        implication_note: e.implicationNote ?? '',
        information_gap: e.informationGap ?? '',
      })),
      opportunities: req.opportunities.slice(0, 6).map((opp) => ({
        id: opp.id,
        title: opp.title,
        commercial_problem: opp.commercialProblem ?? '',
        research_direction: opp.researchDirection ?? '',
        barriers: opp.barriers ?? [],
        contradictory_evidence: opp.contradictoryEvidence ?? [],
        information_gaps: opp.informationGaps ?? [],
        linked_evidence_ids: opp.linkedEvidenceIds ?? [],
      })),
    },
    null,
    2
  );
}

async function postDecisionsApi(params: {
  apiKey: string;
  input: string;
  questions: Record<
    string,
    {
      type: 'score' | 'noul';
      instructions: string;
      criteria?:
        | readonly string[]
        | { true_description: string; false_description: string };
    }
  >;
  fetchImpl: FetchLike;
}): Promise<{ data: RawDecisionsApiResponse; latencyMs: number }> {
  const startedAt = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DECISIONS_TIMEOUT_MS);

  try {
    const res = await params.fetchImpl(DECISIONS_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': params.apiKey,
        'User-Agent': 'aistudio-build',
      },
      body: JSON.stringify({
        model: DECISION_MODEL,
        input: params.input,
        questions: params.questions,
      }),
      signal: controller.signal,
    });

    const rawText = await res.text();
    let parsed: RawDecisionsApiResponse = {};
    try {
      parsed = rawText ? (JSON.parse(rawText) as RawDecisionsApiResponse) : {};
    } catch {
      parsed = {};
    }

    if (!res.ok) {
      const apiErr =
        parsed.error?.message ||
        parsed.prompt_feedback?.block_reason_message ||
        parsed.prompt_feedback?.block_reason ||
        `Gemini Decisions API returned HTTP ${res.status}.`;
      throw new Error(apiErr);
    }

    if (!parsed.answers || typeof parsed.answers !== 'object') {
      const blockReason =
        parsed.prompt_feedback?.block_reason_message ||
        parsed.prompt_feedback?.block_reason;
      throw new Error(
        blockReason
          ? `Decisions API returned no answers (${blockReason}).`
          : 'Decisions API returned an empty or invalid answers payload.'
      );
    }

    return {
      data: parsed,
      latencyMs: Math.max(1, Date.now() - startedAt),
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Executes the two decoupled Gemini Decision 1 calls:
 *  - Call 1: Criterion Importance (5-level ordered score rubric)
 *  - Call 2: Parallel Evidence Sufficiency (noul) + Opportunity Performance (score)
 *            for every displayed opportunity x every criterion in one batched request.
 *
 * Returns a structured `{ available: false, error }` payload if GEMINI_API_KEY is missing
 * or if the Decisions API fails — never fabricates probabilities.
 */
export async function runDecision1Assessment(
  req: DecisionAssessRequestInput,
  options?: { fetchImpl?: FetchLike; apiKeyOverride?: string | null }
): Promise<DecisionAssessApiResponse> {
  const apiKey =
    options?.apiKeyOverride !== undefined ? options.apiKeyOverride : getApiKey();
  const fetchImpl: FetchLike =
    options?.fetchImpl ?? ((url, init) => fetch(url, init));

  if (!apiKey) {
    return {
      available: false,
      model: DECISION_MODEL,
      error:
        'GEMINI_API_KEY is not configured in the server environment; Gemini Decision 1 assessment is unavailable.',
    };
  }

  const criteria = resolveDecisionCriteria(req.customCriteria);
  const opportunities = req.opportunities.slice(0, 6);
  if (opportunities.length === 0) {
    return {
      available: false,
      model: DECISION_MODEL,
      error: 'No opportunity hypotheses are available for this cluster to assess.',
    };
  }

  // Call 1 — Criterion Importance (strictly independent of individual opportunity performance)
  const importanceInput = serializeClusterContextForImportance(req);
  const importanceQuestions: Record<
    string,
    { type: 'score'; instructions: string; criteria: readonly string[] }
  > = {};

  criteria.forEach((crit, idx) => {
    importanceQuestions[`imp_${idx}`] = {
      type: 'score',
      instructions: `For prioritising pre-disclosure R&D directions in the "${req.clusterName}" technology cluster (domain: "${req.domainName}", megatrend: "${req.megatrendName}"), how strategically important is the criterion "${crit.label}" (${crit.description})? Rate strictly the criterion's strategic importance for this cluster, independent of any single opportunity's score.`,
      criteria: IMPORTANCE_RUBRIC_LEVELS,
    };
  });

  // Call 2 — Decoupled Evidence Sufficiency (noul) + Opportunity Performance (score)
  const opportunityInput = serializeContextForOpportunities(req);
  const opportunityQuestions: Record<
    string,
    {
      type: 'score' | 'noul';
      instructions: string;
      criteria?:
        | readonly string[]
        | { true_description: string; false_description: string };
    }
  > = {};

  opportunities.forEach((opp, oppIdx) => {
    criteria.forEach((crit, critIdx) => {
      opportunityQuestions[`noul_${oppIdx}_${critIdx}`] = {
        type: 'noul',
        instructions: `Does the supplied context contain sufficient concrete evidence (patent data, commercial evidence records, or documented technical details) to credibly assess opportunity "${opp.id}: ${opp.title}" on the criterion "${crit.label}" (${crit.description})?`,
        criteria: {
          true_description:
            'Concrete relevant data or evidence for this criterion is present in the supplied context.',
          false_description:
            'Key upstream data for this criterion is unavailable, missing, or too sparse to assess credibly.',
        },
      };

      opportunityQuestions[`perf_${oppIdx}_${critIdx}`] = {
        type: 'score',
        instructions: `Based strictly on the supplied context, how strongly does opportunity "${opp.id}: ${opp.title}" perform on the criterion "${crit.label}" (${crit.description})? Penalise unresolved barriers, contradictory evidence, or unavailable patent/commercial evidence rather than assuming unstated strength.`,
        criteria: PERFORMANCE_RUBRIC_LEVELS,
      };
    });
  });

  try {
    // Execute Call 1 and Call 2 in parallel (they share zero mutable state and are strictly decoupled)
    const [impRes, oppRes] = await Promise.all([
      postDecisionsApi({
        apiKey,
        input: importanceInput,
        questions: importanceQuestions,
        fetchImpl,
      }),
      postDecisionsApi({
        apiKey,
        input: opportunityInput,
        questions: opportunityQuestions,
        fetchImpl,
      }),
    ]);

    const importanceAssessments: DecisionCriterionImportanceAssessment[] =
      criteria.map((crit, idx) => {
        const raw = impRes.data.answers?.[`imp_${idx}`] as
          | RawDecisionScoreAnswer
          | undefined;
        if (!raw || raw.type !== 'score' || typeof raw.score !== 'number') {
          throw new Error(
            `Decisions API returned an invalid importance score for criterion "${crit.label}".`
          );
        }
        const expectedScore = Number(clampNumber(raw.score, 0, 4).toFixed(4));
        const confidence = Number(clampNumber(raw.confidence ?? 0, 0, 1).toFixed(4));
        const probabilities = normalizeScoreProbabilities(
          raw.probabilities,
          IMPORTANCE_RUBRIC_LEVELS.length
        );
        const legend = normalizeLegend(raw.legend, IMPORTANCE_RUBRIC_LEVELS);
        return {
          criterionId: crit.id,
          label: crit.label,
          expectedScore,
          probabilities,
          legend,
          confidence,
          isLowConfidence: isCellLowConfidence(confidence),
        };
      });

    const opportunityAssessments: DecisionOpportunityAssessment[] =
      opportunities.map((opp, oppIdx) => {
        const scoresByCriterion: Record<
          string,
          DecisionOpportunityCriterionScore
        > = {};

        criteria.forEach((crit, critIdx) => {
          const rawNoul = oppRes.data.answers?.[`noul_${oppIdx}_${critIdx}`] as
            | RawDecisionNoulAnswer
            | undefined;
          const rawPerf = oppRes.data.answers?.[`perf_${oppIdx}_${critIdx}`] as
            | RawDecisionScoreAnswer
            | undefined;

          if (!rawNoul || rawNoul.type !== 'noul' || typeof rawNoul.noul !== 'number') {
            throw new Error(
              `Decisions API returned an invalid evidence-sufficiency answer for "${opp.id}" on "${crit.label}".`
            );
          }
          if (!rawPerf || rawPerf.type !== 'score' || typeof rawPerf.score !== 'number') {
            throw new Error(
              `Decisions API returned an invalid performance score for "${opp.id}" on "${crit.label}".`
            );
          }

          const evidenceNoul = Number(clampNumber(rawNoul.noul, 0.01, 0.99).toFixed(4));
          const evidenceConfidence = Number(
            clampNumber(rawNoul.confidence ?? 0, 0, 1).toFixed(4)
          );
          const performanceScore = Number(
            clampNumber(rawPerf.score, 0, 4).toFixed(4)
          );
          const performanceConfidence = Number(
            clampNumber(rawPerf.confidence ?? 0, 0, 1).toFixed(4)
          );
          const probabilities = normalizeScoreProbabilities(
            rawPerf.probabilities,
            PERFORMANCE_RUBRIC_LEVELS.length
          );
          const legend = normalizeLegend(rawPerf.legend, PERFORMANCE_RUBRIC_LEVELS);

          scoresByCriterion[crit.id] = {
            criterionId: crit.id,
            performanceScore,
            scaledScore: scaleRubricScoreTo100(performanceScore),
            probabilities,
            legend,
            performanceConfidence,
            evidenceNoul,
            evidenceConfidence,
            isEvidenceInsufficient: isCellInsufficientEvidence(evidenceNoul),
            isLowConfidence:
              isCellLowConfidence(performanceConfidence) ||
              isCellLowConfidence(evidenceConfidence),
          };
        });

        return {
          opportunityId: opp.id,
          opportunityTitle: opp.title,
          scoresByCriterion,
        };
      });

    const totalInputTokens =
      (impRes.data.usage?.total_input_tokens ?? 0) +
      (oppRes.data.usage?.total_input_tokens ?? 0);
    const totalOutputTokens =
      (impRes.data.usage?.total_output_tokens ?? 0) +
      (oppRes.data.usage?.total_output_tokens ?? 0);

    const payload: DecisionAssessmentPayload = {
      available: true,
      clusterId: req.clusterId ?? req.clusterName,
      clusterName: req.clusterName,
      domainName: req.domainName,
      dataMode: req.dataMode === 'synthetic' ? 'synthetic' : 'live',
      criteria,
      importanceAssessments,
      opportunityAssessments,
      telemetry: {
        model: DECISION_MODEL,
        totalInputTokens,
        totalOutputTokens,
        latencyMs: Math.max(impRes.latencyMs, oppRes.latencyMs),
        importanceCallLatencyMs: impRes.latencyMs,
        performanceCallLatencyMs: oppRes.latencyMs,
        cached: false,
        retrievedAt: new Date().toISOString(),
      },
    };

    return payload;
  } catch (err: unknown) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    return {
      available: false,
      model: DECISION_MODEL,
      error:
        sanitizeErrorMessage(rawMsg) ??
        'Gemini Decision 1 assessment failed unexpectedly.',
    };
  }
}

/**
 * Optional secondary generative interpretation using standard Gemini (`gemini-4-hydrogen`).
 * Explicitly separate from Decision 1 calibrated probabilities.
 */
export async function generateDecisionInterpretationNote(params: {
  domainName: string;
  clusterName: string;
  weightModeLabel: string;
  rankings: DecisionWeightedRankingRow[];
  sensitivity: DecisionSensitivityResult | null;
}): Promise<DecisionExplanationResponse> {
  const apiKey = getApiKey();
  const label =
    'AI-Generated Interpretation (Generative Gemini) — separate from Decision 1 probabilities';

  if (!apiKey) {
    return {
      available: false,
      model: EXPLAIN_MODEL,
      label,
      error:
        'GEMINI_API_KEY is not configured in the server environment; generative interpretation note is unavailable.',
    };
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const summaryContext = {
      domain: params.domainName,
      cluster: params.clusterName,
      weightMode: params.weightModeLabel,
      rankings: params.rankings.map((r) => ({
        id: r.opportunityId,
        title: r.opportunityTitle,
        activeRank: r.activeRank,
        activeIndex: r.activeIndex,
        equalRank: r.equalRank,
        equalIndex: r.equalIndex,
        delta: r.delta,
        insufficientEvidenceCriteria: r.insufficientCriteriaLabels,
        lowConfidenceCriteria: r.lowConfidenceCriteriaLabels,
      })),
      sensitivity: params.sensitivity
        ? {
            topCriterion: params.sensitivity.topCriterionLabel,
            isTopStable: params.sensitivity.isTopStable,
            summaryNote: params.sensitivity.summaryNote,
          }
        : null,
    };

    const response = await ai.models.generateContent({
      model: EXPLAIN_MODEL,
      contents: `Write a concise, executive-grade 3-bullet interpretation note summarising the key trade-offs, sensitivity findings, and evidence gaps from this experimental pre-disclosure decision-weighting table.

STRICT RULES:
- Do NOT claim novelty, patentability, freedom-to-operate, or investment readiness.
- Do NOT imply that calibrated probabilities validate the derived weights.
- Explicitly highlight any criteria flagged for insufficient evidence or low confidence.
- Plain text only: do NOT use markdown bold (**), headings, or code fences.
- Keep it calm, objective, and under 140 words total (3 short plain-text bullets starting with "• ").

Computed deterministic table:
${JSON.stringify(summaryContext, null, 2)}`,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    const text = (response.text ?? '')
      .replace(/\*\*/g, '')
      .replace(/^[-*]\s+/gm, '• ')
      .trim();
    if (!text) {
      return {
        available: false,
        model: EXPLAIN_MODEL,
        label,
        error: 'Generative Gemini returned an empty interpretation note.',
      };
    }

    return {
      available: true,
      model: EXPLAIN_MODEL,
      label,
      interpretationText: text,
      generatedAt: new Date().toISOString(),
    };
  } catch (err: unknown) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    return {
      available: false,
      model: EXPLAIN_MODEL,
      label,
      error:
        sanitizeErrorMessage(rawMsg) ??
        'Failed to generate optional interpretation note.',
    };
  }
}
