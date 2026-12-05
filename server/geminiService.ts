import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  findCuratedDomainBlueprint,
  sanitizeClassificationCodes,
} from '../src/data/classificationMappings';
import {
  DS01_MEGATRENDS,
  DS01_SUBTRENDS,
  DS02_EC_MEGATRENDS_HUB,
} from '../src/data/referenceTaxonomy';
import type {
  AnalyticalStatus,
  CommercialEvidence,
  GroundedSourceCitation,
  GroundingAttribution,
  MomentumAnalysis,
  RepresentativePatentPublication,
  ResearchOpportunity,
  TechnologyClassificationMapping,
} from '../src/types/foresight';

const GEMINI_MODEL = 'gemini-4-hydrogen';
const GEMINI_FAST_STRUCTURED_MODEL = 'gemini-3.1-flash-lite';

export function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key !== 'MY_GEMINI_API_KEY');
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured in the server environment. Configure it in Settings > Secrets or Cloud Run environment variables.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export interface InterpretedTechnologyDomain {
  domainId: string;
  domainName: string;
  scopeSummary: string;
  overlapDisclosure: string;
  clusters: TechnologyClassificationMapping[];
  usedCuratedBlueprint: boolean;
  defaultMegatrendId: string;
  defaultSubtrendId: string;
  defaultMarketNeedName: string;
}

/**
 * P05.2 — Interprets an investor's technology query into validated CPC/IPC technology clusters.
 * Uses verified official blueprints for core domains and Gemini structured output + strict CPC/IPC
 * syntax validation for arbitrary domains beyond the initial set.
 */
export async function interpretTechnologySearchQuery(
  rawQuery: string
): Promise<InterpretedTechnologyDomain> {
  const query = rawQuery.trim();
  if (!query) {
    throw new Error('Technology search query must not be empty.');
  }

  const curated = findCuratedDomainBlueprint(query);
  if (curated) {
    // If query targets a specific cluster inside the curated domain, keep the whole domain
    // or filter neatly in S01 while retaining parent context
    return {
      domainId: curated.domainId,
      domainName: curated.domainName,
      scopeSummary: curated.scopeSummary,
      overlapDisclosure: curated.overlapDisclosure,
      clusters: curated.clusters,
      usedCuratedBlueprint: true,
      defaultMegatrendId: curated.defaultMegatrendId,
      defaultSubtrendId: curated.defaultSubtrendId,
      defaultMarketNeedName: curated.defaultMarketNeedName,
    };
  }

  const ai = getGeminiClient();
  const response = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents: `Interpret the technology investor query "${query}" into 1 parent technology domain and 2 to 3 distinct technology clusters grounded in official Cooperative Patent Classification (CPC) and WIPO IPC codes.

Rules:
- Only output real, official CPC/IPC prefixes (e.g., B01D67/, H01M10/0562, C25B1/04, H01L31/04). Never invent non-existent section letters or fake codes.
- Include targeted technical keywords and exclusion keywords where helpful to avoid unrelated industrial uses.
- Explicitly note classification limitations and potential cluster overlap.
- Map the domain to the closest Zukunftsinstitut Megatrend ID from this exact list: ${DS01_MEGATRENDS.map((m) => `${m.id} (${m.name})`).join(', ')}.`,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          domainName: { type: Type.STRING },
          scopeSummary: { type: Type.STRING },
          overlapDisclosure: { type: Type.STRING },
          megatrendId: { type: Type.STRING },
          marketNeedName: { type: Type.STRING },
          clusters: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                clusterName: { type: Type.STRING },
                cpcCodes: { type: Type.ARRAY, items: { type: Type.STRING } },
                ipcCodes: { type: Type.ARRAY, items: { type: Type.STRING } },
                wipoTechnologyField: { type: Type.STRING },
                searchKeywords: { type: Type.ARRAY, items: { type: Type.STRING } },
                exclusionKeywords: { type: Type.ARRAY, items: { type: Type.STRING } },
                classificationReference: { type: Type.STRING },
                mappingMethodology: { type: Type.STRING },
                mappingConfidence: { type: Type.STRING },
                mappingLimitations: { type: Type.STRING },
              },
              required: [
                'clusterName',
                'cpcCodes',
                'ipcCodes',
                'searchKeywords',
                'classificationReference',
                'mappingMethodology',
                'mappingLimitations',
              ],
            },
          },
        },
        required: ['domainName', 'scopeSummary', 'overlapDisclosure', 'megatrendId', 'marketNeedName', 'clusters'],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    domainName?: string;
    scopeSummary?: string;
    overlapDisclosure?: string;
    megatrendId?: string;
    marketNeedName?: string;
    clusters?: Array<{
      clusterName: string;
      cpcCodes: string[];
      ipcCodes: string[];
      wipoTechnologyField?: string;
      searchKeywords: string[];
      exclusionKeywords?: string[];
      classificationReference: string;
      mappingMethodology: string;
      mappingConfidence?: string;
      mappingLimitations: string;
    }>;
  };

  const slug = query
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 14) || 'QUERY';
  const domainId = `LIVE-TD-${slug}`;
  const domainName = parsed.domainName?.trim() || query;

  const validMt = DS01_MEGATRENDS.find((m) => m.id === parsed.megatrendId) ?? DS01_MEGATRENDS[0];
  const validSt = DS01_SUBTRENDS.find((s) => s.megatrendId === validMt.id) ?? DS01_SUBTRENDS[0];

  const clusters: TechnologyClassificationMapping[] = (parsed.clusters ?? [])
    .slice(0, 3)
    .map((c, idx) => {
      const cpcValidated = sanitizeClassificationCodes(c.cpcCodes ?? []);
      const ipcValidated = sanitizeClassificationCodes(c.ipcCodes ?? []);
      const rejectedNote =
        cpcValidated.rejected.length + ipcValidated.rejected.length > 0
          ? ` Rejected malformed codes: ${[...cpcValidated.rejected, ...ipcValidated.rejected].join(', ')}.`
          : '';
      const conf: 'High' | 'Medium' | 'Low' =
        c.mappingConfidence === 'High' || c.mappingConfidence === 'Medium' || c.mappingConfidence === 'Low'
          ? c.mappingConfidence
          : 'Medium';

      return {
        domainId,
        domainName,
        clusterId: `LIVE-TC-${slug}-${idx + 1}`,
        clusterName: c.clusterName.trim(),
        cpcCodes: cpcValidated.valid,
        ipcCodes: ipcValidated.valid,
        wipoTechnologyField: c.wipoTechnologyField?.trim() || 'WIPO IPC technology field (AI-proposed mapping)',
        searchKeywords: (c.searchKeywords ?? []).slice(0, 8),
        exclusionKeywords: (c.exclusionKeywords ?? []).slice(0, 5),
        classificationReference: c.classificationReference.trim(),
        mappingMethodology: `${c.mappingMethodology.trim()} (Gemini-assisted proposal validated against official CPC/IPC syntax).`,
        mappingConfidence: cpcValidated.valid.length === 0 ? 'Low' : conf,
        mappingLimitations: `${c.mappingLimitations.trim()}${rejectedNote}`,
      };
    })
    .filter((c) => c.cpcCodes.length > 0 || c.ipcCodes.length > 0);

  if (clusters.length === 0) {
    throw new Error(
      `Could not establish validated official CPC/IPC classifications for "${query}". Try a more specific technical domain.`
    );
  }

  return {
    domainId,
    domainName,
    scopeSummary: parsed.scopeSummary?.trim() || `Technology clusters mapped for ${domainName}.`,
    overlapDisclosure:
      parsed.overlapDisclosure?.trim() ||
      'CPC/IPC clusters can share dual-classified patent families; treat cluster counts as non-exclusive unless an exclusive assignment rule is applied.',
    clusters,
    usedCuratedBlueprint: false,
    defaultMegatrendId: validMt.id,
    defaultSubtrendId: validSt.id,
    defaultMarketNeedName: parsed.marketNeedName?.trim() || `Emerging commercial applications in ${domainName}`,
  };
}

export interface LiveMegatrendMappingResult {
  megatrendId: string;
  subtrendId: string;
  marketNeedName: string;
  alignmentStatus: AnalyticalStatus;
  alignmentRationale: string;
  ecJrcSupplementaryNote: string;
  limitations: string;
  sources: GroundedSourceCitation[];
  isAiInferredRelationship: boolean;
}

/**
 * P05.4 — Connects DS01 primary Zukunftsinstitut taxonomy & DS02 EC JRC Megatrends Hub
 * with Google Search grounded market-need verification. Never automatically marks Green.
 */
export async function mapDomainMegatrendsLive(
  domainName: string,
  clusterNames: string[],
  fallbackMegatrendId: string,
  fallbackSubtrendId: string,
  fallbackMarketNeedName: string
): Promise<LiveMegatrendMappingResult> {
  const ai = getGeminiClient();

  const ds01List = DS01_MEGATRENDS.map(
    (m) => `${m.id}: ${m.name} (${m.originalTerm ?? m.name})`
  ).join('; ');
  const ds02List = DS02_EC_MEGATRENDS_HUB.map((m) => `${m.id}: ${m.name}`).join('; ');

  // Step 1: Google Search grounded check for documented structural demand / megatrend evidence
  const groundedResp = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents: `Assess how the technology domain "${domainName}" (clusters: ${clusterNames.join(', ')}) connects to global structural megatrends and documented emerging market needs.
Reference primary taxonomy (Zukunftsinstitut Megatrend Map 2025): ${ds01List}.
Reference supplementary drivers (EC JRC Megatrends Hub): ${ds02List}.
Identify concrete regulatory, demographic, environmental, or industrial market needs backed by authoritative sources, and note where alignment is mixed or lacks evidence.`,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      tools: [{ googleSearch: {} }],
    },
  });

  const chunks = groundedResp.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const groundedSources: GroundedSourceCitation[] = [];
  const seenUrls = new Set<string>();
  for (const ch of chunks) {
    const uri = ch.web?.uri;
    const title = ch.web?.title;
    if (uri && isSafeHttpUrl(uri) && !seenUrls.has(uri)) {
      seenUrls.add(uri);
      groundedSources.push({ title: title || uri, url: uri });
    }
  }

  // Step 2: Structured extraction aligned to DS01 IDs
  const structResp = await ai.models.generateContent({
    model: GEMINI_FAST_STRUCTURED_MODEL,
    contents: `Based strictly on the grounded notes below, select the best matching DS01 Zukunftsinstitut megatrend ID, DS01 subtrend ID, documented emerging market need, EC JRC supplementary note, and alignment status (Green, Amber, Red, or Grey).
Use Grey if supporting structural evidence is weak or insufficient. Do NOT automatically assign Green.

Available DS01 Megatrends: ${DS01_MEGATRENDS.map((m) => `${m.id}=${m.name}`).join(', ')}
Available DS01 Subtrends: ${DS01_SUBTRENDS.map((s) => `${s.id}=${s.name} (parent ${s.megatrendId})`).join(', ')}

Grounded research notes:
${groundedResp.text ?? 'No notes retrieved.'}`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          megatrendId: { type: Type.STRING },
          subtrendId: { type: Type.STRING },
          marketNeedName: { type: Type.STRING },
          alignmentStatus: { type: Type.STRING },
          alignmentRationale: { type: Type.STRING },
          ecJrcSupplementaryNote: { type: Type.STRING },
          limitations: { type: Type.STRING },
        },
        required: [
          'megatrendId',
          'subtrendId',
          'marketNeedName',
          'alignmentStatus',
          'alignmentRationale',
          'ecJrcSupplementaryNote',
          'limitations',
        ],
      },
    },
  });

  const parsed = JSON.parse((structResp.text ?? '{}').trim()) as Partial<LiveMegatrendMappingResult>;

  const validMt =
    DS01_MEGATRENDS.find((m) => m.id === parsed.megatrendId)?.id ?? fallbackMegatrendId;
  const validSt =
    DS01_SUBTRENDS.find((s) => s.id === parsed.subtrendId && s.megatrendId === validMt)?.id ??
    DS01_SUBTRENDS.find((s) => s.megatrendId === validMt)?.id ??
    fallbackSubtrendId;

  const rawStatus = parsed.alignmentStatus;
  let alignmentStatus: AnalyticalStatus =
    rawStatus === 'Green' || rawStatus === 'Amber' || rawStatus === 'Red' || rawStatus === 'Grey'
      ? rawStatus
      : 'Grey';

  // If zero grounded external sources were returned, never claim Green alignment
  if (groundedSources.length === 0 && alignmentStatus === 'Green') {
    alignmentStatus = 'Grey';
  }

  return {
    megatrendId: validMt,
    subtrendId: validSt,
    marketNeedName: parsed.marketNeedName?.trim() || fallbackMarketNeedName,
    alignmentStatus,
    alignmentRationale:
      parsed.alignmentRationale?.trim() ||
      'AI-inferred relationship connecting DS01 taxonomy to documented industry drivers.',
    ecJrcSupplementaryNote:
      parsed.ecJrcSupplementaryNote?.trim() ||
      'Cross-referenced against EC JRC Megatrends Hub structural drivers.',
    limitations:
      parsed.limitations?.trim() ||
      'Relationship between DS01 megatrends and specific technology clusters is AI-inferred and requires investor validation.',
    sources: groundedSources.slice(0, 6),
    isAiInferredRelationship: true,
  };
}

export interface LiveCommercialEvidenceResult {
  evidence: CommercialEvidence[];
  attribution: GroundingAttribution;
}

/**
 * P05.5 — Retrieves grounded commercial intelligence via Gemini + Google Search grounding (DS07).
 * Step 1: Google Search grounded retrieval across all 7 required themes.
 * Step 2: Structured extraction strictly bound to actual groundingMetadata URLs (never invented URLs).
 */
export async function retrieveGroundedCommercialEvidence(params: {
  clusterId: string;
  clusterName: string;
  domainName: string;
  cpcCodes: string[];
}): Promise<LiveCommercialEvidenceResult> {
  const ai = getGeminiClient();
  const retrievalDate = new Date().toISOString().slice(0, 10);

  // Call 1: Live Google Search Grounding across all 7 P05.5 commercial themes
  const searchPrompt = `Perform authoritative web-grounded commercial intelligence research for the technology cluster "${params.clusterName}" (within domain "${params.domainName}", CPC reference: ${params.cpcCodes.join(', ')}).

Investigate these 7 themes prioritising government agencies, regulators, industry associations, corporate announcements, procurement documents, and credible research publications:
1. "${params.clusterName}" industrial applications & emerging problems addressed
2. "${params.clusterName}" commercial adoption & named adopters
3. "${params.clusterName}" industry demand & procurement drivers
4. "${params.clusterName}" corporate R&D activity (note this as an indirect proxy, distinct from direct commercial demand)
5. "${params.clusterName}" regulatory requirements & compliance mandates
6. "${params.clusterName}" technical challenges
7. "${params.clusterName}" commercialisation barriers & contradictory evidence (cost, scale-up, durability, stalled projects)

For every finding, explicitly state the organisation, publication/report title, publication date if stated, whether it is direct demand, indirect proxy, or a barrier, and whether it supports or contradicts commercial attractiveness.`;

  const groundedResp = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents: searchPrompt,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      tools: [{ googleSearch: {} }],
    },
  });

  const groundingMeta = groundedResp.candidates?.[0]?.groundingMetadata;
  const rawChunks = groundingMeta?.groundingChunks ?? [];
  const webSearchQueries = groundingMeta?.webSearchQueries ?? [];
  const renderedSearchEntryPointHtml =
    groundingMeta?.searchEntryPoint?.renderedContent ?? null;

  const groundedSources: GroundedSourceCitation[] = [];
  const seenUrls = new Set<string>();
  for (const ch of rawChunks) {
    const uri = ch.web?.uri;
    const title = ch.web?.title;
    if (uri && isSafeHttpUrl(uri) && !seenUrls.has(uri)) {
      seenUrls.add(uri);
      groundedSources.push({
        title: title?.trim() || uri,
        url: uri,
      });
    }
  }

  if (groundedSources.length === 0 || !groundedResp.text?.trim()) {
    return {
      evidence: [],
      attribution: {
        clusterId: params.clusterId,
        searchQueries: webSearchQueries,
        sources: [],
        renderedSearchEntryPointHtml,
        retrievedAt: new Date().toISOString(),
      },
    };
  }

  // Call 2: Structured JSON extraction strictly bound to the actual retrieved grounding chunks
  const indexedSourcesText = groundedSources
    .map((s, idx) => `[S${idx + 1}] Title: ${s.title} | URL: ${s.url}`)
    .join('\n');

  const extractResp = await ai.models.generateContent({
    model: GEMINI_FAST_STRUCTURED_MODEL,
    contents: `Extract 4 to 6 structured commercial evidence records from the grounded research notes below for "${params.clusterName}".

STRICT RULES:
- Every record MUST reference a real sourceIndex (1 to ${groundedSources.length}) from the Verified Grounding Sources list below. NEVER invent URLs, adopters, or statistics not present in the notes.
- Categorise each item as kind: "Need", "Demand", or "Barrier".
- Set direction: "supporting" or "contradictory".
- Set evidenceBasis: "direct_demand" (real procurement, regulation, commercial adoption), "indirect_proxy" (corporate R&D, pilot announcements), or "barrier" (cost, durability, technical/economic friction).
- Include at least 1 Barrier or contradictory evidence record if present in the notes.
- State concrete evidence limitations and information gaps for each record.

Verified Grounding Sources:
${indexedSourcesText}

Grounded Research Notes:
${groundedResp.text}`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          records: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                kind: { type: Type.STRING },
                statement: { type: Type.STRING },
                implicationNote: { type: Type.STRING },
                informationGap: { type: Type.STRING },
                direction: { type: Type.STRING },
                evidenceBasis: { type: Type.STRING },
                sourceOrganization: { type: Type.STRING },
                publicationDate: { type: Type.STRING },
                evidenceLimitations: { type: Type.STRING },
                sourceIndex: { type: Type.INTEGER },
              },
              required: [
                'kind',
                'statement',
                'implicationNote',
                'informationGap',
                'direction',
                'evidenceBasis',
                'sourceOrganization',
                'evidenceLimitations',
                'sourceIndex',
              ],
            },
          },
        },
        required: ['records'],
      },
    },
  });

  const parsed = JSON.parse((extractResp.text ?? '{"records":[]}').trim()) as {
    records?: Array<{
      kind: string;
      statement: string;
      implicationNote: string;
      informationGap: string;
      direction: string;
      evidenceBasis: string;
      sourceOrganization: string;
      publicationDate?: string;
      evidenceLimitations: string;
      sourceIndex: number;
    }>;
  };

  const evidence: CommercialEvidence[] = (parsed.records ?? [])
    .slice(0, 7)
    .map((rec, idx) => {
      const safeIndex =
        Number.isInteger(rec.sourceIndex) &&
        rec.sourceIndex >= 1 &&
        rec.sourceIndex <= groundedSources.length
          ? rec.sourceIndex - 1
          : idx % groundedSources.length;

      const resolvedSource = groundedSources[safeIndex];
      const kind: CommercialEvidence['kind'] =
        rec.kind === 'Need' || rec.kind === 'Demand' || rec.kind === 'Barrier'
          ? rec.kind
          : 'Demand';
      const direction: CommercialEvidence['direction'] =
        rec.direction === 'contradictory' || kind === 'Barrier'
          ? 'contradictory'
          : 'supporting';
      const evidenceBasis: CommercialEvidence['evidenceBasis'] =
        kind === 'Barrier'
          ? 'barrier'
          : rec.evidenceBasis === 'indirect_proxy'
            ? 'indirect_proxy'
            : 'direct_demand';

      const id = `CE-LIVE-${String(idx + 1).padStart(2, '0')}`;

      return {
        id,
        clusterId: params.clusterId,
        kind,
        statement: rec.statement.trim(),
        implicationNote: rec.implicationNote.trim(),
        informationGap: rec.informationGap.trim(),
        direction,
        evidenceBasis,
        sourceTitle: resolvedSource.title,
        sourceOrganization: rec.sourceOrganization?.trim() || resolvedSource.title,
        sourceUrl: resolvedSource.url,
        publicationDate: rec.publicationDate?.trim() || null,
        evidenceLimitations: rec.evidenceLimitations.trim(),
        sourceId: 'SRC-GEMINI-SEARCH',
        sourceMode: 'live',
        coverage: 'Live Google Search Grounding (DS07)',
        retrievalDate,
        evidenceIds: [id],
        epistemicCategory: 'commercial_evidence',
      };
    });

  return {
    evidence,
    attribution: {
      clusterId: params.clusterId,
      searchQueries: webSearchQueries,
      sources: groundedSources,
      renderedSearchEntryPointHtml,
      retrievedAt: new Date().toISOString(),
    },
  };
}

/**
 * P05.6 — Synthesizes evidence-based pre-disclosure research hypotheses (DS09) using
 * structured JSON output strictly anchored to retrieved upstream evidence IDs & patent context.
 */
export async function synthesizeLiveResearchOpportunities(params: {
  domainName: string;
  clusterId: string;
  clusterName: string;
  cpcCodes: string[];
  megatrendName: string;
  marketNeedName: string;
  momentum: MomentumAnalysis | null;
  representativePublications: RepresentativePatentPublication[];
  commercialEvidence: CommercialEvidence[];
  dataLimitations: string[];
  startYear: number;
  endYear: number;
}): Promise<ResearchOpportunity[]> {
  const ai = getGeminiClient();
  const retrievalDate = new Date().toISOString().slice(0, 10);

  const validEvidenceIds = new Set(params.commercialEvidence.map((e) => e.id));

  // If zero commercial evidence AND zero patent data exist, return explicit insufficient-evidence record
  const hasPatentData = Boolean(
    params.momentum &&
      params.momentum.enrichedSeries.some((p) => p.includedInAnalyticalPeriod)
  );
  if (params.commercialEvidence.length === 0 && !hasPatentData) {
    return [
      {
        id: 'OP-LIVE-INSUFFICIENT',
        clusterId: params.clusterId,
        title: 'Insufficient upstream evidence to formulate credible research hypotheses',
        ipDirection: '',
        technologyCommercialRationale:
          'Neither verified historical patent series nor grounded commercial evidence were retrieved for this cluster.',
        competitiveTechnicalLimitations: params.dataLimitations,
        informationGaps: [
          'Retrieve verified BigQuery/WIPO patent family counts and grounded DS07 commercial evidence before scoping R&D directions.',
        ],
        recommendedNextInvestigations: [
          'Verify BigQuery API availability and re-run live commercial evidence grounding for this cluster.',
        ],
        isInsufficientEvidence: true,
        insufficientEvidenceReason:
          'No upstream patent metrics or grounded commercial evidence records exist to anchor a credible research hypothesis.',
        sourceId: 'SRC-GEMINI-SYNTHESIS',
        sourceMode: 'unavailable',
        coverage: `${params.startYear}–${params.endYear}`,
        retrievalDate,
        evidenceIds: [],
        epistemicCategory: 'missing_evidence',
      },
    ];
  }

  const evidenceSummaryJson = JSON.stringify(
    params.commercialEvidence.map((e) => ({
      id: e.id,
      kind: e.kind,
      direction: e.direction,
      evidenceBasis: e.evidenceBasis,
      statement: e.statement,
      implicationNote: e.implicationNote,
      informationGap: e.informationGap,
      sourceOrganization: e.sourceOrganization,
    })),
    null,
    2
  );

  const patentSummary = hasPatentData && params.momentum
    ? {
        period: `${params.startYear}–${params.endYear}`,
        totalPatentFamilies: params.momentum.effectiveTotalFamilies,
        cagrPct: params.momentum.effectiveCagrPct,
        latestYoyPct: params.momentum.latestYoyPct,
        periodNote: params.momentum.effectivePeriod.periodNote,
        representativePublications: params.representativePublications.slice(0, 5),
      }
    : {
        status: 'Unavailable',
        note: 'Actual BigQuery patent counts were unavailable for this run; do NOT invent patent statistics.',
      };

  const response = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents: `You are a pre-disclosure strategic technology foresight analyst. Synthesize 2 evidence-based research opportunity hypotheses for further R&D and IP exploration based ONLY on the supplied upstream evidence.

STRICT EPISTEMIC RULES:
- NEVER claim that a proposed subject area is novel, patentable, or unoccupied technological white space.
- Patent growth and commercial demand alone do NOT establish patentability.
- Every supportingCommercialEvidenceIds entry MUST be copied verbatim from the supplied Commercial Evidence IDs (${Array.from(validEvidenceIds).join(', ') || 'NONE'}). Do not invent evidence IDs.
- If the supplied evidence is too weak to support a credible direction, set insufficientEvidence=true and explain why instead of forcing a recommendation.
- Explicitly include contradictory evidence, technical/commercial limitations, information gaps, and recommended next investigations.

Context:
- Domain: ${params.domainName}
- Cluster: ${params.clusterName} (${params.clusterId})
- CPC/IPC: ${params.cpcCodes.join(', ')}
- Megatrend: ${params.megatrendName}
- Market Need: ${params.marketNeedName}
- Calculated Patent Metrics: ${JSON.stringify(patentSummary)}
- Known Data Limitations: ${JSON.stringify(params.dataLimitations)}
- Retrieved Commercial Evidence (DS07):
${evidenceSummaryJson}`,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          insufficientEvidence: { type: Type.BOOLEAN },
          insufficientReason: { type: Type.STRING },
          opportunities: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                researchSubjectArea: { type: Type.STRING },
                emergingProblemAddressed: { type: Type.STRING },
                potentialCommercialApplications: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                proposedTechnicalResearchDirection: { type: Type.STRING },
                supportingPatentReferences: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                supportingCommercialEvidenceIds: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                contradictoryEvidence: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                technicalAndCommercialLimitations: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                informationGaps: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                recommendedNextInvestigations: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
              },
              required: [
                'researchSubjectArea',
                'emergingProblemAddressed',
                'potentialCommercialApplications',
                'proposedTechnicalResearchDirection',
                'supportingCommercialEvidenceIds',
                'contradictoryEvidence',
                'technicalAndCommercialLimitations',
                'informationGaps',
                'recommendedNextInvestigations',
              ],
            },
          },
        },
        required: ['insufficientEvidence', 'opportunities'],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{"insufficientEvidence":true,"opportunities":[]}').trim()) as {
    insufficientEvidence?: boolean;
    insufficientReason?: string;
    opportunities?: Array<{
      researchSubjectArea: string;
      emergingProblemAddressed: string;
      potentialCommercialApplications: string[];
      proposedTechnicalResearchDirection: string;
      supportingPatentReferences?: string[];
      supportingCommercialEvidenceIds: string[];
      contradictoryEvidence: string[];
      technicalAndCommercialLimitations: string[];
      informationGaps: string[];
      recommendedNextInvestigations: string[];
    }>;
  };

  if (parsed.insufficientEvidence || !parsed.opportunities || parsed.opportunities.length === 0) {
    return [
      {
        id: 'OP-LIVE-INSUFFICIENT',
        clusterId: params.clusterId,
        title: 'Insufficient evidence for credible research direction',
        ipDirection: '',
        technologyCommercialRationale:
          parsed.insufficientReason?.trim() ||
          'Available upstream evidence does not support a defensible pre-disclosure research direction.',
        competitiveTechnicalLimitations: params.dataLimitations,
        informationGaps: ['Additional primary commercial validation and prior-art scoping required.'],
        recommendedNextInvestigations: ['Expand grounded search and retrieve complete cluster patent records.'],
        isInsufficientEvidence: true,
        insufficientEvidenceReason: parsed.insufficientReason?.trim(),
        sourceId: 'SRC-GEMINI-SYNTHESIS',
        sourceMode: 'live',
        coverage: `${params.startYear}–${params.endYear}`,
        retrievalDate,
        evidenceIds: [],
        epistemicCategory: 'missing_evidence',
      },
    ];
  }

  return parsed.opportunities.slice(0, 3).map((opp, idx) => {
    const rawRefs = opp.supportingCommercialEvidenceIds ?? [];
    const validatedIds: string[] = [];
    const rejectedIds: string[] = [];
    for (const refId of rawRefs) {
      if (validEvidenceIds.has(refId)) {
        if (!validatedIds.includes(refId)) validatedIds.push(refId);
      } else if (refId.trim()) {
        rejectedIds.push(refId.trim());
      }
    }

    const id = `OP-LIVE-${String(idx + 1).padStart(2, '0')}`;

    return {
      id,
      clusterId: params.clusterId,
      title: opp.researchSubjectArea.trim(),
      emergingProblem: opp.emergingProblemAddressed.trim(),
      potentialCommercialApplications: (opp.potentialCommercialApplications ?? [])
        .map((s) => s.trim())
        .filter(Boolean),
      ipDirection: opp.proposedTechnicalResearchDirection.trim(),
      technologyCommercialRationale: opp.emergingProblemAddressed.trim(),
      supportingPatentRefs: (opp.supportingPatentReferences ?? [])
        .map((s) => s.trim())
        .filter(Boolean),
      contradictoryEvidence: (opp.contradictoryEvidence ?? [])
        .map((s) => s.trim())
        .filter(Boolean),
      competitiveTechnicalLimitations: (opp.technicalAndCommercialLimitations ?? [])
        .map((s) => s.trim())
        .filter(Boolean),
      informationGaps: (opp.informationGaps ?? []).map((s) => s.trim()).filter(Boolean),
      recommendedNextInvestigations: (opp.recommendedNextInvestigations ?? [])
        .map((s) => s.trim())
        .filter(Boolean),
      rejectedEvidenceIds: rejectedIds,
      sourceId: 'SRC-GEMINI-SYNTHESIS',
      sourceMode: 'live',
      coverage: `${params.startYear}–${params.endYear} (DS09 Live Synthesis)`,
      retrievalDate,
      evidenceIds: validatedIds,
      epistemicCategory: 'ai_interpretation',
    };
  });
}
