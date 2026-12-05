import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialInvestigationState,
  investigationReducer,
  resolveSectionDomId,
} from './investigationState';

test('initial state starts cleanly on S01 with no premature selections', () => {
  const initial = createInitialInvestigationState();
  assert.equal(initial.currentScreen, 'S01');
  assert.equal(initial.searchQuery, '');
  assert.equal(initial.selectedMegatrendId, null);
  assert.equal(initial.selectedMarketNeedId, null);
  assert.equal(initial.selectedDomainId, null);
  assert.equal(initial.selectedClusterId, null);
  assert.equal(initial.startYear, 2011);
  assert.equal(initial.endYear, 2025);
  assert.equal(initial.dataMode, 'live');
});

test('NAVIGATE_FROM_TILE sets domain & cluster without falsely marking megatrend as user-selected, and routes to exact target sections', () => {
  let state = createInitialInvestigationState();
  state = investigationReducer(state, {
    type: 'SET_SEARCH_QUERY',
    query: 'Water treatment',
  });

  state = investigationReducer(state, {
    type: 'NAVIGATE_FROM_TILE',
    domainId: 'TD01',
    clusterId: 'TC02',
    dimension: 'momentum',
  });

  assert.equal(state.currentScreen, 'S02');
  assert.equal(state.selectedDomainId, 'TD01');
  assert.equal(state.selectedClusterId, 'TC02');
  assert.equal(state.selectedMegatrendId, null);
  assert.equal(state.targetSection, 'growth');
  assert.equal(resolveSectionDomId(state.targetSection), 'growth');
  assert.equal(state.searchQuery, 'Water treatment');

  // Tile click for IP routes directly to S03
  state = investigationReducer(state, {
    type: 'NAVIGATE_FROM_TILE',
    domainId: 'TD01',
    clusterId: 'TC01',
    dimension: 'ip',
  });
  assert.equal(state.currentScreen, 'S03');
  assert.equal(state.selectedClusterId, 'TC01');
  assert.equal(state.targetSection, 'opportunity-insights');

  // Pin an opportunity, then change date range -> stale opportunity selection is invalidated
  state = investigationReducer(state, {
    type: 'SELECT_OPPORTUNITY',
    opportunityId: 'OP01',
  });
  assert.equal(state.selectedOpportunityId, 'OP01');
  state = investigationReducer(state, {
    type: 'SET_YEAR_RANGE',
    startYear: 2015,
    endYear: 2025,
  });
  assert.equal(state.selectedOpportunityId, null);

  // Return to S01 restores search state
  state = investigationReducer(state, { type: 'SET_SCREEN', screen: 'S01' });
  assert.equal(state.searchQuery, 'Water treatment');
});

test('upstream megatrend change clears incompatible downstream domain, cluster, and opportunity', () => {
  let state = createInitialInvestigationState();
  state = investigationReducer(state, { type: 'SELECT_DOMAIN', domainId: 'TD03' });
  state = investigationReducer(state, { type: 'SELECT_CLUSTER', clusterId: 'TC06' });
  state = investigationReducer(state, { type: 'SELECT_OPPORTUNITY', opportunityId: 'OP07' });
  assert.equal(state.selectedDomainId, 'TD03');
  assert.equal(state.selectedMegatrendId, 'MT02');

  const prevVersion = state.analysisContextVersion;
  state = investigationReducer(state, { type: 'SELECT_MEGATREND', megatrendId: 'MT01' });

  assert.equal(state.selectedMegatrendId, 'MT01');
  assert.equal(state.selectedDomainId, null);
  assert.equal(state.selectedClusterId, null);
  assert.equal(state.selectedOpportunityId, null);
  assert.equal(state.analysisContextVersion, prevVersion + 1);
});

test('SELECT_MARKET_NEED filters by trend and market need and RESET_FILTERS clears all selections', () => {
  let state = createInitialInvestigationState();
  state = investigationReducer(state, {
    type: 'SELECT_MARKET_NEED',
    marketNeedId: 'MN03',
  });
  assert.equal(state.selectedMarketNeedId, 'MN03');
  assert.equal(state.selectedMegatrendId, 'MT02');

  state = investigationReducer(state, {
    type: 'NAVIGATE_FROM_TILE',
    domainId: 'TD03',
    clusterId: 'TC05',
    dimension: 'demand',
  });
  // Reset clears everything, returns to S01, and remains in default live mode
  state = investigationReducer(state, { type: 'RESET_FILTERS' });
  assert.equal(state.currentScreen, 'S01');
  assert.equal(state.dataMode, 'live');
  assert.equal(state.searchQuery, '');
  assert.equal(state.selectedMegatrendId, null);
  assert.equal(state.selectedMarketNeedId, null);
  assert.equal(state.selectedDomainId, null);
  assert.equal(state.selectedClusterId, null);
  assert.equal(state.targetSection, null);

  // Explicitly switching to synthetic mode preserves synthetic mode on reset
  state = investigationReducer(state, { type: 'SET_DATA_MODE', mode: 'synthetic' });
  assert.equal(state.dataMode, 'synthetic');
  state = investigationReducer(state, { type: 'SET_SEARCH_QUERY', query: 'Water treatment' });
  state = investigationReducer(state, { type: 'RESET_FILTERS' });
  assert.equal(state.dataMode, 'synthetic');
  assert.equal(state.searchQuery, '');
});

test('searching Energy storage after Water treatment clears stale water domain, cluster, opportunity, and incompatible megatrend filter', () => {
  let state = createInitialInvestigationState();
  state = investigationReducer(state, {
    type: 'SELECT_MEGATREND',
    megatrendId: 'MT01',
  });
  state = investigationReducer(state, {
    type: 'NAVIGATE_FROM_TILE',
    domainId: 'TD01',
    clusterId: 'TC01',
    dimension: 'ip',
  });
  state = investigationReducer(state, {
    type: 'SELECT_OPPORTUNITY',
    opportunityId: 'OP01',
  });

  // Return to S01 and search Energy storage
  state = investigationReducer(state, { type: 'SET_SCREEN', screen: 'S01' });
  state = investigationReducer(state, {
    type: 'SET_SEARCH_QUERY',
    query: 'Energy storage',
  });

  assert.equal(state.searchQuery, 'Energy storage');
  assert.equal(state.selectedMegatrendId, null);
  assert.equal(state.selectedMarketNeedId, null);
  assert.equal(state.selectedDomainId, null);
  assert.equal(state.selectedClusterId, null);
  assert.equal(state.selectedOpportunityId, null);
});

test('SET_YEAR_RANGE ignores inverted or non-finite date ranges without corrupting state', () => {
  let state = createInitialInvestigationState();
  state = investigationReducer(state, {
    type: 'SET_YEAR_RANGE',
    startYear: 2020,
    endYear: 2025,
  });
  assert.equal(state.startYear, 2020);
  assert.equal(state.endYear, 2025);

  // Inverted range ignored
  const afterInverted = investigationReducer(state, {
    type: 'SET_YEAR_RANGE',
    startYear: 2025,
    endYear: 2018,
  });
  assert.equal(afterInverted.startYear, 2020);
  assert.equal(afterInverted.endYear, 2025);

  // NaN range ignored
  const afterNaN = investigationReducer(state, {
    type: 'SET_YEAR_RANGE',
    startYear: Number.NaN,
    endYear: 2025,
  });
  assert.equal(afterNaN.startYear, 2020);
  assert.equal(afterNaN.endYear, 2025);
});

test('optionalDecisionModelState updates cleanly and auto-clears on cluster, domain, or dataMode change', () => {
  let state = createInitialInvestigationState();
  state = investigationReducer(state, { type: 'SET_DATA_MODE', mode: 'synthetic' });
  state = investigationReducer(state, {
    type: 'NAVIGATE_FROM_TILE',
    domainId: 'TD01',
    clusterId: 'TC01',
    dimension: 'ip',
  });

  state = investigationReducer(state, {
    type: 'SET_DECISION_MODEL_MODE',
    mode: 'ai_suggested',
    lastComparisonNote: 'Decision 1 assessment active for TC01.',
  });
  assert.equal(state.optionalDecisionModelState.isEnabled, true);
  assert.equal(state.optionalDecisionModelState.mode, 'ai_suggested');
  assert.equal(state.optionalDecisionModelState.modelIdentifier, 'gemini-decision-1');

  // Switching cluster automatically invalidates decision state
  state = investigationReducer(state, {
    type: 'SELECT_CLUSTER',
    clusterId: 'TC02',
  });
  assert.equal(state.optionalDecisionModelState.isEnabled, false);
  assert.equal(state.optionalDecisionModelState.mode, 'inactive_scaffold');

  // Re-activate, then switch domain -> invalidates
  state = investigationReducer(state, {
    type: 'SET_DECISION_MODEL_MODE',
    mode: 'manual_override',
  });
  assert.equal(state.optionalDecisionModelState.isEnabled, true);
  state = investigationReducer(state, {
    type: 'SELECT_DOMAIN',
    domainId: 'TD02',
  });
  assert.equal(state.optionalDecisionModelState.isEnabled, false);

  // Re-activate, then switch dataMode -> invalidates
  state = investigationReducer(state, {
    type: 'SET_DECISION_MODEL_MODE',
    mode: 'equal_weight',
  });
  assert.equal(state.optionalDecisionModelState.isEnabled, true);
  state = investigationReducer(state, {
    type: 'SET_DATA_MODE',
    mode: 'live',
  });
  assert.equal(state.optionalDecisionModelState.isEnabled, false);
});


