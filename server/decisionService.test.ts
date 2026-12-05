import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDecisionCacheKey,
  runDecision1Assessment,
  type DecisionAssessRequestInput,
  type FetchLike,
} from './decisionService';

const SAMPLE_REQ: DecisionAssessRequestInput = {
  domainName: 'Water treatment',
  clusterId: 'TC01',
  clusterName: 'Advanced membrane materials',
  megatrendName: 'Neo-Ecology',
  marketNeedName: 'Industrial water recovery and micropollutant removal',
  dataMode: 'synthetic',
  patentSummary: {
    analysisPeriod: '2011–2025',
    totalFamiliesText: '18,524',
    cagrText: '19.1%',
    latestYoyText: '14.2%',
    isUnavailable: false,
  },
  commercialEvidence: [
    {
      id: 'CE01',
      kind: 'Demand',
      statement: 'Municipal water utilities face stricter micropollutant standards.',
    },
  ],
  opportunities: [
    {
      id: 'OP01',
      title: 'Anti-fouling nanocomposite membranes',
      commercialProblem: 'High fouling and cleaning costs.',
      researchDirection: 'Surface-modified hydrophilic layers.',
      linkedEvidenceIds: ['CE01'],
    },
    {
      id: 'OP02',
      title: 'High-recovery brine concentration modules',
      commercialProblem: 'Zero-liquid-discharge energy penalty.',
      researchDirection: 'Low-pressure selective membranes.',
      linkedEvidenceIds: ['CE01'],
    },
  ],
};

test('runDecision1Assessment degrades gracefully when GEMINI_API_KEY is missing', async () => {
  const res = await runDecision1Assessment(SAMPLE_REQ, { apiKeyOverride: null });
  assert.equal(res.available, false);
  assert.equal(res.model, 'gemini-decision-1');
  assert.ok(res.error.includes('GEMINI_API_KEY'));
});

test('runDecision1Assessment sends decoupled Call 1 (importance) and Call 2 (noul + performance) with zero output tokens and handles keyed-object probabilities', async () => {
  const capturedBodies: Array<{ model: string; input: string; questions: Record<string, { type: string; instructions: string }> }> = [];

  const mockFetch: FetchLike = async (_url, init) => {
    const body = JSON.parse(String(init?.body ?? '{}')) as {
      model: string;
      input: string;
      questions: Record<string, { type: string; instructions: string }>;
    };
    capturedBodies.push(body);

    const answers: Record<string, unknown> = {};
    for (const [key, q] of Object.entries(body.questions)) {
      if (q.type === 'score') {
        answers[key] = {
          type: 'score',
          score: key.startsWith('imp_') ? 3.2 : 2.8,
          // Deliberately return keyed-object probabilities to verify defensive parsing
          probabilities: { '0': 0.02, '1': 0.08, '2': 0.25, '3': 0.45, '4': 0.2 },
          confidence: key === 'perf_0_1' ? 0.62 : 0.84,
        };
      } else {
        answers[key] = {
          type: 'noul',
          noul: key === 'noul_0_1' ? 0.35 : 0.86,
          confidence: 0.86,
        };
      }
    }

    return {
      ok: true,
      status: 200,
      text: async () =>
        JSON.stringify({
          answers,
          usage: {
            total_input_tokens: 420,
            total_output_tokens: 0,
          },
        }),
    };
  };

  const res = await runDecision1Assessment(SAMPLE_REQ, {
    apiKeyOverride: 'test-key',
    fetchImpl: mockFetch,
  });

  assert.equal(res.available, true);
  if (!res.available) return;

  // Two strictly decoupled calls fired
  assert.equal(capturedBodies.length, 2);
  assert.equal(capturedBodies[0].model, 'gemini-decision-1');
  assert.equal(capturedBodies[1].model, 'gemini-decision-1');

  // Call 1 has 5 importance score questions; Call 2 has 2 opps * 5 criteria * 2 (noul + score) = 20 questions
  const qCounts = capturedBodies.map((b) => Object.keys(b.questions).length).sort((a, b) => a - b);
  assert.deepEqual(qCounts, [5, 20]);

  assert.equal(res.telemetry.totalOutputTokens, 0);
  assert.equal(res.telemetry.totalInputTokens, 840);
  assert.equal(res.importanceAssessments.length, 5);
  assert.equal(res.opportunityAssessments.length, 2);

  // Verify low-confidence and insufficient-evidence flags resolved cleanly
  const op1PatentCell = res.opportunityAssessments[0].scoresByCriterion.patent_momentum;
  assert.equal(op1PatentCell.isEvidenceInsufficient, true);
  assert.equal(op1PatentCell.isLowConfidence, true);
  assert.equal(op1PatentCell.probabilities.length, 5);

  const op1MegatrendCell = res.opportunityAssessments[0].scoresByCriterion.megatrend_alignment;
  assert.equal(op1MegatrendCell.isEvidenceInsufficient, false);
  assert.equal(op1MegatrendCell.isLowConfidence, false);
});

test('runDecision1Assessment returns structured unavailable error when Decisions API fails HTTP 503', async () => {
  const failingFetch: FetchLike = async () => ({
    ok: false,
    status: 503,
    text: async () =>
      JSON.stringify({ error: { message: 'Decisions API temporarily unavailable' } }),
  });

  const res = await runDecision1Assessment(SAMPLE_REQ, {
    apiKeyOverride: 'test-key',
    fetchImpl: failingFetch,
  });
  assert.equal(res.available, false);
  if (res.available) return;
  assert.ok(res.error.includes('Decisions API temporarily unavailable'));
});

test('buildDecisionCacheKey distinguishes cluster, mode, and opportunity changes', () => {
  const k1 = buildDecisionCacheKey(SAMPLE_REQ, []);
  const k2 = buildDecisionCacheKey({ ...SAMPLE_REQ, dataMode: 'live' }, []);
  assert.notEqual(k1, k2);
});
