import test from 'node:test';
import assert from 'node:assert/strict';
import { SYNTHETIC_SEED_STORE } from '../data/seedData';
import {
  matchesNameWithPlurals,
  searchTechnologyClusters,
  singularizeWord,
} from './search';

test('singularizeWord handles simple English plural forms', () => {
  assert.equal(singularizeWord('batteries'), 'battery');
  assert.equal(singularizeWord('technologies'), 'technology');
  assert.equal(singularizeWord('membranes'), 'membrane');
  assert.equal(singularizeWord('treatments'), 'treatment');
  assert.equal(singularizeWord('systems'), 'system');
  assert.equal(singularizeWord('processes'), 'process');
});

test('domain search returns all child clusters with case-insensitive and plural matching', () => {
  const waterRows = searchTechnologyClusters({
    query: 'Water treatment',
    selectedMegatrendId: null,
    selectedMarketNeedId: null,
    domains: SYNTHETIC_SEED_STORE.domains,
    clusters: SYNTHETIC_SEED_STORE.clusters,
    megatrends: SYNTHETIC_SEED_STORE.megatrends,
    marketNeeds: SYNTHETIC_SEED_STORE.marketNeeds,
  });
  assert.deepEqual(
    waterRows.map((r) => r.cluster.id),
    ['TC01', 'TC02']
  );
  assert.equal(waterRows[0].matchReason, 'domain_match');

  const pluralWater = searchTechnologyClusters({
    query: 'WATER TREATMENTS',
    selectedMegatrendId: null,
    selectedMarketNeedId: null,
    domains: SYNTHETIC_SEED_STORE.domains,
    clusters: SYNTHETIC_SEED_STORE.clusters,
    megatrends: SYNTHETIC_SEED_STORE.megatrends,
    marketNeeds: SYNTHETIC_SEED_STORE.marketNeeds,
  });
  assert.deepEqual(
    pluralWater.map((r) => r.cluster.id),
    ['TC01', 'TC02']
  );

  const energyRows = searchTechnologyClusters({
    query: 'energy storage',
    selectedMegatrendId: null,
    selectedMarketNeedId: null,
    domains: SYNTHETIC_SEED_STORE.domains,
    clusters: SYNTHETIC_SEED_STORE.clusters,
    megatrends: SYNTHETIC_SEED_STORE.megatrends,
    marketNeeds: SYNTHETIC_SEED_STORE.marketNeeds,
  });
  assert.deepEqual(
    energyRows.map((r) => r.cluster.id),
    ['TC05', 'TC06']
  );
});

test('cluster search returns matching clusters with their parent domain using simple plural matching', () => {
  const batteryRows = searchTechnologyClusters({
    query: 'battery',
    selectedMegatrendId: null,
    selectedMarketNeedId: null,
    domains: SYNTHETIC_SEED_STORE.domains,
    clusters: SYNTHETIC_SEED_STORE.clusters,
    megatrends: SYNTHETIC_SEED_STORE.megatrends,
    marketNeeds: SYNTHETIC_SEED_STORE.marketNeeds,
  });
  assert.deepEqual(
    batteryRows.map((r) => r.cluster.id),
    ['TC05', 'TC06']
  );
  assert.equal(batteryRows[0].domain.id, 'TD03');
  assert.equal(batteryRows[0].matchReason, 'cluster_match');

  const desalRows = searchTechnologyClusters({
    query: 'desalination technology',
    selectedMegatrendId: null,
    selectedMarketNeedId: null,
    domains: SYNTHETIC_SEED_STORE.domains,
    clusters: SYNTHETIC_SEED_STORE.clusters,
    megatrends: SYNTHETIC_SEED_STORE.megatrends,
    marketNeeds: SYNTHETIC_SEED_STORE.marketNeeds,
  });
  assert.deepEqual(
    desalRows.map((r) => r.cluster.id),
    ['TC02']
  );
  assert.equal(desalRows[0].domain.id, 'TD01');
});

test('megatrend and market need filters return matching clusters and unmatched queries return empty array', () => {
  const needRows = searchTechnologyClusters({
    query: '',
    selectedMegatrendId: 'MT01',
    selectedMarketNeedId: 'MN02',
    domains: SYNTHETIC_SEED_STORE.domains,
    clusters: SYNTHETIC_SEED_STORE.clusters,
    megatrends: SYNTHETIC_SEED_STORE.megatrends,
    marketNeeds: SYNTHETIC_SEED_STORE.marketNeeds,
  });
  assert.deepEqual(
    needRows.map((r) => r.cluster.id),
    ['TC03', 'TC04']
  );

  const emptyRows = searchTechnologyClusters({
    query: 'quantum photonics',
    selectedMegatrendId: null,
    selectedMarketNeedId: null,
    domains: SYNTHETIC_SEED_STORE.domains,
    clusters: SYNTHETIC_SEED_STORE.clusters,
    megatrends: SYNTHETIC_SEED_STORE.megatrends,
    marketNeeds: SYNTHETIC_SEED_STORE.marketNeeds,
  });
  assert.equal(emptyRows.length, 0);
  assert.equal(matchesNameWithPlurals('Solid-state batteries', 'solid state battery'), true);
});
