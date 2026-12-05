import test from 'node:test';
import assert from 'node:assert/strict';
import {
  deriveCurrentDataProvenanceLabel,
  evaluateOpportunitySynthesisGate,
  shouldInvalidateCachesOnReconnect,
} from './liveOrchestration';

test('DS09 synthesis gate blocks premature execution while DS07 commercial evidence is pending', () => {
  const gate = evaluateOpportunitySynthesisGate({
    evidenceStatus: 'pending',
    evidenceCount: 0,
    patentDataset: null,
  });
  assert.equal(gate.canExecute, false);
  assert.equal(gate.reason, 'blocked_evidence_pending');
  assert.equal(gate.patentContextAvailable, false);
});

test('DS09 synthesis gate distinguishes idle missing evidence vs failed retrieval vs ready with evidence', () => {
  const idleGate = evaluateOpportunitySynthesisGate({
    evidenceStatus: 'idle',
    evidenceCount: 0,
    patentDataset: null,
  });
  assert.equal(idleGate.canExecute, false);
  assert.equal(idleGate.reason, 'needs_evidence_fetch_first');

  const failedGate = evaluateOpportunitySynthesisGate({
    evidenceStatus: 'failed',
    evidenceCount: 0,
    patentDataset: null,
  });
  assert.equal(failedGate.canExecute, true);
  assert.equal(failedGate.reason, 'ready_evidence_failed_disclose');

  const readyGate = evaluateOpportunitySynthesisGate({
    evidenceStatus: 'retrieved',
    evidenceCount: 5,
    patentDataset: null,
  });
  assert.equal(readyGate.canExecute, true);
  assert.equal(readyGate.reason, 'ready_with_evidence');
  assert.equal(readyGate.patentContextAvailable, false);
});

test('shouldInvalidateCachesOnReconnect triggers only when BigQuery transitions from disconnected to connected', () => {
  assert.equal(shouldInvalidateCachesOnReconnect(false, true), true);
  assert.equal(shouldInvalidateCachesOnReconnect(null, true), true);
  assert.equal(shouldInvalidateCachesOnReconnect(true, true), false);
  assert.equal(shouldInvalidateCachesOnReconnect(false, false), false);
  assert.equal(shouldInvalidateCachesOnReconnect(true, false), false);
});

test('deriveCurrentDataProvenanceLabel distinguishes Synthetic, Live, Cached Real, Reference, and Unavailable', () => {
  assert.equal(
    deriveCurrentDataProvenanceLabel({
      isLiveMode: false,
      bigqueryAvailabilityState: 'api_unavailable',
      hasLiveCachedSearch: false,
      hasLiveSearchData: false,
    }),
    'Synthetic'
  );
  assert.equal(
    deriveCurrentDataProvenanceLabel({
      isLiveMode: true,
      bigqueryAvailabilityState: 'live_data_retrieved',
      hasLiveCachedSearch: false,
      hasLiveSearchData: true,
    }),
    'Live'
  );
  assert.equal(
    deriveCurrentDataProvenanceLabel({
      isLiveMode: true,
      bigqueryAvailabilityState: 'api_unavailable',
      hasLiveCachedSearch: true,
      hasLiveSearchData: true,
    }),
    'Cached Real'
  );
  assert.equal(
    deriveCurrentDataProvenanceLabel({
      isLiveMode: true,
      bigqueryAvailabilityState: 'permission_denied',
      hasLiveCachedSearch: false,
      hasLiveSearchData: false,
    }),
    'Unavailable'
  );
});
