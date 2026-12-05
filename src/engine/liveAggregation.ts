import type {
  AnalyticalStatus,
  CommercialEvidence,
  ResearchOpportunity,
} from '../types/foresight';

/**
 * Derives S01 Commercial Demand status strictly from retrieved commercial evidence (DS07).
 * Rules (P05 Section 7):
 * - Distinguish direct demand evidence from indirect proxies (e.g., corporate R&D).
 * - NEVER count adoption barriers or contradictory evidence as positive commercial signals.
 * - Return Grey when supporting evidence is insufficient or absent.
 */
export function deriveCommercialDemandStatus(
  evidence: CommercialEvidence[]
): AnalyticalStatus {
  if (!evidence || evidence.length === 0) {
    return 'Grey';
  }

  let supportingDirectDemand = 0;
  let supportingIndirectProxy = 0;
  let contradictoryDemandSignals = 0;
  let barrierCount = 0;

  for (const item of evidence) {
    const isBarrier = item.kind === 'Barrier' || item.evidenceBasis === 'barrier';
    if (isBarrier) {
      barrierCount += 1;
      continue;
    }

    const direction = item.direction ?? 'supporting';
    if (direction === 'contradictory') {
      contradictoryDemandSignals += 1;
      continue;
    }

    // Supporting Need or Demand signal
    if (item.evidenceBasis === 'indirect_proxy') {
      supportingIndirectProxy += 1;
    } else {
      supportingDirectDemand += 1;
    }
  }

  // Only barriers with zero supporting demand evidence -> Red or Amber?
  // If contradictory demand signals outweigh supporting signals -> Red
  if (
    contradictoryDemandSignals > 0 &&
    supportingDirectDemand === 0 &&
    supportingIndirectProxy === 0
  ) {
    return 'Red';
  }

  if (supportingDirectDemand === 0 && supportingIndirectProxy === 0) {
    // Only barriers exist, no positive demand evidence -> insufficient positive demand evidence (Grey) or Amber
    return barrierCount > 0 ? 'Amber' : 'Grey';
  }

  if (
    supportingDirectDemand >= 2 &&
    contradictoryDemandSignals === 0 &&
    barrierCount <= supportingDirectDemand + 1
  ) {
    return 'Green';
  }

  if (
    supportingDirectDemand >= 1 &&
    contradictoryDemandSignals === 0 &&
    barrierCount <= 1
  ) {
    return 'Green';
  }

  if (contradictoryDemandSignals > supportingDirectDemand + supportingIndirectProxy) {
    return 'Red';
  }

  return 'Amber';
}

/**
 * Derives S01 Research & IP Potential status strictly from DS09 research hypotheses.
 * Rules (P05 Section 8):
 * - If no opportunities exist or all are marked insufficient evidence -> Grey.
 * - Requires actual resolved evidence references (not only rejected IDs).
 */
export function deriveResearchIpPotentialStatus(
  opportunities: ResearchOpportunity[],
  evidence: CommercialEvidence[]
): AnalyticalStatus {
  if (!opportunities || opportunities.length === 0) {
    return 'Grey';
  }

  const validEvidenceIdSet = new Set(evidence.map((e) => e.id));
  const credibleOpps = opportunities.filter((opp) => {
    if (opp.isInsufficientEvidence) return false;
    const resolvedIds = opp.evidenceIds.filter((id) => validEvidenceIdSet.has(id));
    return resolvedIds.length > 0 && opp.ipDirection.trim().length > 0;
  });

  if (credibleOpps.length === 0) {
    return 'Grey';
  }

  const hasContradictionsOrHeavyGaps = credibleOpps.every(
    (opp) =>
      (opp.contradictoryEvidence?.length ?? 0) >= 2 ||
      (opp.rejectedEvidenceIds?.length ?? 0) > 0
  );

  if (hasContradictionsOrHeavyGaps) {
    return 'Amber';
  }

  if (credibleOpps.length >= 1) {
    const demandStatus = deriveCommercialDemandStatus(evidence);
    if (demandStatus === 'Red') return 'Amber';
    return 'Green';
  }

  return 'Amber';
}
