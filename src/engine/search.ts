import type {
  MarketNeed,
  Megatrend,
  TechnologyCluster,
  TechnologyDomain,
} from '../types/foresight';

export interface MatchedClusterRow {
  cluster: TechnologyCluster;
  domain: TechnologyDomain;
  megatrend: Megatrend | null;
  marketNeed: MarketNeed | null;
  matchReason: 'all' | 'domain_match' | 'cluster_match' | 'megatrend_filter';
}

export function singularizeWord(word: string): string {
  const w = word.toLowerCase().trim();
  if (w.length <= 3) return w;
  if (w.endsWith('ies') && w.length > 4) {
    return `${w.slice(0, -3)}y`;
  }
  if (
    w.endsWith('ses') ||
    w.endsWith('xes') ||
    w.endsWith('zes') ||
    w.endsWith('ches') ||
    w.endsWith('shes')
  ) {
    return w.slice(0, -2);
  }
  if (w.endsWith('s') && !w.endsWith('ss') && !w.endsWith('us') && !w.endsWith('is')) {
    return w.slice(0, -1);
  }
  return w;
}

export function normalizeForSearch(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function tokenizeSingular(text: string): string[] {
  const normalized = normalizeForSearch(text);
  if (!normalized) return [];
  return normalized.split(/\s+/).map(singularizeWord);
}

export function matchesNameWithPlurals(targetName: string, rawQuery: string): boolean {
  const cleanQuery = normalizeForSearch(rawQuery);
  if (!cleanQuery) return true;

  const cleanTarget = normalizeForSearch(targetName);
  if (cleanTarget.includes(cleanQuery)) {
    return true;
  }

  const queryTokens = tokenizeSingular(rawQuery);
  const targetTokens = tokenizeSingular(targetName);
  if (queryTokens.length === 0) return true;

  const singularTargetPhrase = targetTokens.join(' ');
  const singularQueryPhrase = queryTokens.join(' ');
  if (singularTargetPhrase.includes(singularQueryPhrase)) {
    return true;
  }

  return queryTokens.every((qt) =>
    targetTokens.some((tt) => tt === qt || tt.includes(qt))
  );
}

export interface SearchClustersParams {
  query: string;
  selectedMegatrendId: string | null;
  selectedMarketNeedId: string | null;
  domains: TechnologyDomain[];
  clusters: TechnologyCluster[];
  megatrends: Megatrend[];
  marketNeeds: MarketNeed[];
}

export function searchTechnologyClusters({
  query,
  selectedMegatrendId,
  selectedMarketNeedId,
  domains,
  clusters,
  megatrends,
  marketNeeds,
}: SearchClustersParams): MatchedClusterRow[] {
  const domainById = new Map(domains.map((d) => [d.id, d]));
  const megatrendById = new Map(megatrends.map((m) => [m.id, m]));
  const needById = new Map(marketNeeds.map((n) => [n.id, n]));

  const hasQuery = normalizeForSearch(query).length > 0;
  const hasMegatrendFilter = Boolean(selectedMegatrendId || selectedMarketNeedId);

  const results: MatchedClusterRow[] = [];

  for (const cluster of clusters) {
    const domain = domainById.get(cluster.domainId);
    if (!domain) continue;

    if (selectedMegatrendId && domain.megatrendId !== selectedMegatrendId) {
      continue;
    }
    if (selectedMarketNeedId && domain.marketNeedId !== selectedMarketNeedId) {
      continue;
    }

    const megatrend = megatrendById.get(domain.megatrendId) ?? null;
    const marketNeed = needById.get(domain.marketNeedId) ?? null;

    if (!hasQuery) {
      results.push({
        cluster,
        domain,
        megatrend,
        marketNeed,
        matchReason: hasMegatrendFilter ? 'megatrend_filter' : 'all',
      });
      continue;
    }

    // Domain matches return all child clusters
    const domainMatched = matchesNameWithPlurals(domain.name, query);
    if (domainMatched) {
      results.push({
        cluster,
        domain,
        megatrend,
        marketNeed,
        matchReason: 'domain_match',
      });
      continue;
    }

    // Cluster matches return that cluster and its parent
    const clusterMatched = matchesNameWithPlurals(cluster.name, query);
    if (clusterMatched) {
      results.push({
        cluster,
        domain,
        megatrend,
        marketNeed,
        matchReason: 'cluster_match',
      });
    }
  }

  return results;
}
