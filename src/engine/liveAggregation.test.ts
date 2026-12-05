import test from 'node:test';
import assert from 'node:assert/strict';
import {
  deriveCommercialDemandStatus,
  deriveResearchIpPotentialStatus,
} from './liveAggregation';
import type { CommercialEvidence, ResearchOpportunity } from '../types/foresight';

function makeEvidence(overrides: Partial<CommercialEvidence>): CommercialEvidence {
  return {
    id: 'CE-LIVE-01',
    clusterId: 'LIVE-TC-1',
    kind: 'Demand',
    statement: 'Industrial procurement mandate for low-energy membranes.',
    implicationNote: 'Direct municipal procurement.',
    informationGap: 'Lifecycle cost benchmark.',
    direction: 'supporting',
    evidenceBasis: 'direct_demand',
    sourceId: 'SRC-GEMINI-SEARCH',
    sourceMode: 'live',
    coverage: 'DS07',
    retrievalDate: '2026-01-15',
    evidenceIds: ['CE-LIVE-01'],
    epistemicCategory: 'commercial_evidence',
    ...overrides,
  };
}

test('deriveCommercialDemandStatus never counts barriers as positive demand signals', () => {
  const barriersOnly = [
    makeEvidence({ id: 'CE-1', kind: 'Barrier', evidenceBasis: 'barrier', direction: 'contradictory' }),
    makeEvidence({ id: 'CE-2', kind: 'Barrier', evidenceBasis: 'barrier', direction: 'contradictory' }),
  ];
  assert.equal(deriveCommercialDemandStatus(barriersOnly), 'Amber');
  assert.equal(deriveCommercialDemandStatus([]), 'Grey');

  const directSupporting = [
    makeEvidence({ id: 'CE-1', kind: 'Need', evidenceBasis: 'direct_demand', direction: 'supporting' }),
    makeEvidence({ id: 'CE-2', kind: 'Demand', evidenceBasis: 'direct_demand', direction: 'supporting' }),
    makeEvidence({ id: 'CE-3', kind: 'Barrier', evidenceBasis: 'barrier', direction: 'contradictory' }),
  ];
  assert.equal(deriveCommercialDemandStatus(directSupporting), 'Green');

  const indirectOnly = [
    makeEvidence({ id: 'CE-1', kind: 'Demand', evidenceBasis: 'indirect_proxy', direction: 'supporting' }),
  ];
  assert.equal(deriveCommercialDemandStatus(indirectOnly), 'Amber');
});

test('deriveResearchIpPotentialStatus returns Grey when hypotheses are insufficient or lack resolved evidence', () => {
  const ev = [makeEvidence({ id: 'CE-LIVE-01' })];
  const insufficientOpp: ResearchOpportunity = {
    id: 'OP-LIVE-INSUFFICIENT',
    clusterId: 'LIVE-TC-1',
    title: 'Insufficient evidence',
    ipDirection: '',
    technologyCommercialRationale: 'Insufficient evidence',
    competitiveTechnicalLimitations: [],
    informationGaps: ['Need data'],
    recommendedNextInvestigations: ['Investigate'],
    isInsufficientEvidence: true,
    sourceId: 'SRC-GEMINI-SYNTHESIS',
    sourceMode: 'live',
    coverage: '2011–2025',
    retrievalDate: '2026-01-15',
    evidenceIds: [],
    epistemicCategory: 'missing_evidence',
  };

  assert.equal(deriveResearchIpPotentialStatus([insufficientOpp], ev), 'Grey');

  const groundedOpp: ResearchOpportunity = {
    ...insufficientOpp,
    id: 'OP-LIVE-01',
    title: 'Anti-fouling zwitterionic coating',
    ipDirection: 'Investigate chlorine-tolerant surface modifications.',
    isInsufficientEvidence: false,
    evidenceIds: ['CE-LIVE-01'],
    epistemicCategory: 'ai_interpretation',
  };

  assert.equal(deriveResearchIpPotentialStatus([groundedOpp], ev), 'Green');
});
