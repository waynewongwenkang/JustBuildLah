import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { SYNTHETIC_SEED_STORE } from '../data/seedData';
import { computeTechnologyMomentum } from './analytics';
import {
  buildClusterPatentSummaryStrip,
  buildOpportunityCardViewModel,
  resolveEffectiveCluster,
  resolveS03ClusterContext,
  selectOpportunitiesByCluster,
} from './opportunities';
import type { ResearchOpportunity } from '../types/foresight';

describe('S03 opportunity selectors and deterministic summaries', () => {
  it('resolves selected cluster directly or defaults to first cluster in selected domain', () => {
    const exact = resolveEffectiveCluster(
      SYNTHETIC_SEED_STORE.clusters,
      'TC02',
      'TD01'
    );
    assert.equal(exact.cluster?.id, 'TC02');
    assert.equal(exact.wasDefaultedFromDomain, false);

    const defaulted = resolveEffectiveCluster(
      SYNTHETIC_SEED_STORE.clusters,
      null,
      'TD03'
    );
    assert.equal(defaulted.cluster?.id, 'TC05');
    assert.equal(defaulted.wasDefaultedFromDomain, true);

    const none = resolveEffectiveCluster(SYNTHETIC_SEED_STORE.clusters, null, null);
    assert.equal(none.cluster, null);
  });

  it('resolves associated megatrend, subtrend, market need, and sibling clusters independently of S02', () => {
    const ctx = resolveS03ClusterContext({
      clusters: SYNTHETIC_SEED_STORE.clusters,
      domains: SYNTHETIC_SEED_STORE.domains,
      megatrends: SYNTHETIC_SEED_STORE.megatrends,
      subtrends: SYNTHETIC_SEED_STORE.subtrends,
      marketNeeds: SYNTHETIC_SEED_STORE.marketNeeds,
      selectedClusterId: 'TC01',
      selectedDomainId: 'TD01',
    });

    assert.equal(ctx.cluster?.name, 'Advanced membrane materials');
    assert.equal(ctx.domain?.name, 'Water treatment');
    assert.equal(ctx.megatrend?.name, 'Resource scarcity');
    assert.equal(ctx.subtrend?.name, 'Water security');
    assert.equal(ctx.marketNeed?.name, 'Reliable clean water');
    assert.deepEqual(
      ctx.siblingClusters.map((c) => c.id),
      ['TC01', 'TC02']
    );
  });

  it('retrieves opportunity records strictly by cluster ID only', () => {
    const tc01Opps = selectOpportunitiesByCluster(
      SYNTHETIC_SEED_STORE.researchOpportunities,
      'TC01'
    );
    assert.deepEqual(
      tc01Opps.map((o) => o.id),
      ['OP01', 'OP02']
    );

    const tc02Opps = selectOpportunitiesByCluster(
      SYNTHETIC_SEED_STORE.researchOpportunities,
      'TC02'
    );
    assert.deepEqual(
      tc02Opps.map((o) => o.id),
      ['OP03']
    );

    assert.deepEqual(
      selectOpportunitiesByCluster(SYNTHETIC_SEED_STORE.researchOpportunities, null),
      []
    );
  });

  it('builds summary KPI strip from shared momentum calculations and handles unavailable windows', () => {
    const tc01Momentum = computeTechnologyMomentum(
      SYNTHETIC_SEED_STORE.patentDatasets.TC01,
      2011,
      2025
    );
    const strip = buildClusterPatentSummaryStrip(tc01Momentum, 2011, 2025);
    assert.equal(strip.totalFamiliesText, '5,605');
    assert.equal(strip.cagrText, '19.1%');
    assert.equal(strip.cagrStatus, 'Green');
    assert.equal(strip.latestYoyText, '8.2%');
    assert.equal(strip.analysisPeriodText, '2011–2025');
    assert.equal(strip.isUnavailable, false);

    const singleYearMomentum = computeTechnologyMomentum(
      SYNTHETIC_SEED_STORE.patentDatasets.TC01,
      2025,
      2025
    );
    const singleStrip = buildClusterPatentSummaryStrip(
      singleYearMomentum,
      2025,
      2025
    );
    assert.equal(singleStrip.cagrText, 'Unavailable');
    assert.equal(singleStrip.cagrStatus, 'Grey');

    const missingStrip = buildClusterPatentSummaryStrip(null, 2011, 2025);
    assert.equal(missingStrip.totalFamiliesText, 'Unavailable');
    assert.equal(missingStrip.isUnavailable, true);
  });

  it('builds deterministic synthetic hypothesis view models without inferring novelty or patentability', () => {
    const op01 = SYNTHETIC_SEED_STORE.researchOpportunities.find(
      (o) => o.id === 'OP01'
    )!;
    const tc01Momentum = computeTechnologyMomentum(
      SYNTHETIC_SEED_STORE.patentDatasets.TC01,
      2011,
      2025
    );

    const vm = buildOpportunityCardViewModel(
      op01,
      SYNTHETIC_SEED_STORE.commercialEvidence,
      tc01Momentum,
      2011,
      2025
    );

    assert.equal(vm.eyebrow, 'OP01 / SYNTHETIC HYPOTHESIS');
    assert.equal(vm.isSyntheticHypothesis, true);
    assert.equal(vm.researchSubjectArea, 'Fouling-resistant coatings');
    assert.match(vm.commercialProblem, /Reduce membrane fouling and downtime/i);
    assert.match(vm.barriersSummary, /Durability and replacement costs/i);
    assert.deepEqual(
      vm.linkedEvidence.map((e) => e.id),
      ['CE01', 'CE03']
    );
    assert.deepEqual(vm.missingEvidenceIds, []);
    assert.match(vm.patentContextSummary, /5,605 patent families/);
    assert.match(vm.patentContextSummary, /19\.1% CAGR/);
    assert.match(
      vm.patentContextCaveat,
      /do not infer novelty, patentability, or white space/i
    );
  });

  it('explicitly marks missing fields and unlinked evidence IDs for investigation', () => {
    const sparseOpp: ResearchOpportunity = {
      id: 'OP99',
      clusterId: 'TC01',
      title: 'Sparse hypothesis',
      ipDirection: '',
      technologyCommercialRationale: '',
      competitiveTechnicalLimitations: [],
      informationGaps: [],
      recommendedNextInvestigations: [],
      sourceId: 'SRC-SYNTH-P00',
      sourceMode: 'synthetic',
      coverage: '2011–2025',
      retrievalDate: '2026-01-15',
      evidenceIds: ['CE999'],
      epistemicCategory: 'ai_interpretation',
    };

    const vm = buildOpportunityCardViewModel(
      sparseOpp,
      SYNTHETIC_SEED_STORE.commercialEvidence,
      null,
      2011,
      2025
    );

    assert.equal(vm.isCommercialProblemMissing, true);
    assert.match(vm.commercialProblem, /marked for investigation/i);
    assert.equal(vm.isResearchDirectionMissing, true);
    assert.match(vm.potentialResearchDirection, /marked for investigation/i);
    assert.equal(vm.isPatentContextUnavailable, true);
    assert.match(vm.patentContextSummary, /marked for investigation/i);
    assert.equal(vm.isBarriersMissing, true);
    assert.match(vm.barriersSummary, /marked for investigation/i);
    assert.equal(vm.isInformationGapMissing, true);
    assert.match(vm.informationGaps[0], /marked for investigation/i);
    assert.equal(vm.isNextInvestigationMissing, true);
    assert.match(vm.recommendedNextInvestigations[0], /marked for investigation/i);
    assert.deepEqual(vm.missingEvidenceIds, ['CE999']);
  });
});
