import type { SourceRegisterEntry } from '../types/foresight';

export const SYNTHETIC_SOURCE_ID = 'SRC-SYNTH-P00';
export const SYNTHETIC_EXTRACTION_DATE = '2026-01-15';
export const SYNTHETIC_COVERAGE = '2011–2025 (Synthetic Demonstration Dataset)';

export const SOURCE_REGISTER_DISCLAIMER =
  'Planned live source URLs listed in this register are reference architecture targets for P05–P06 integration. They are NOT evidence for any synthetic demonstration claim displayed in P00.';

export const SOURCE_REGISTER: SourceRegisterEntry[] = [
  {
    sourceId: 'SRC-SYNTH-P00',
    name: 'TechForesight P00 Synthetic Seed Dataset',
    role: 'Active demonstration dataset for P00–P04 UI and analytical validation',
    plannedIntegrationPhase: 'Reference',
    sourceMode: 'synthetic',
    plannedUrl: 'local://synthetic-seed-p00',
    isEvidenceForSyntheticClaims: false,
    epistemicNote:
      'Invented demonstration records only. Not derived from real patent filings or empirical commercial surveys.',
  },
  {
    sourceId: 'SRC-ZUKUNFT-2025',
    name: 'Zukunftsinstitut Megatrend Map 2025',
    role: 'Primary structural megatrend & subtrend taxonomy',
    plannedIntegrationPhase: 'P05',
    sourceMode: 'unavailable',
    plannedUrl: 'https://www.zukunftsinstitut.de/dossier/megatrends/',
    isEvidenceForSyntheticClaims: false,
    epistemicNote:
      'Planned taxonomy reference only. Not connected in P00 and not evidence for synthetic demo records.',
  },
  {
    sourceId: 'SRC-EC-MEGATRENDS',
    name: 'European Commission Megatrends Hub',
    role: 'Supplementary macro-driver & policy context',
    plannedIntegrationPhase: 'P05',
    sourceMode: 'unavailable',
    plannedUrl: 'https://knowledge4policy.ec.europa.eu/foresight/tool/megatrends-hub_en',
    isEvidenceForSyntheticClaims: false,
    epistemicNote:
      'Planned supplementary context only. Not connected in P00 and not evidence for synthetic demo records.',
  },
  {
    sourceId: 'SRC-BQ-PATENTS',
    name: 'Google Patents Public Data on BigQuery',
    role: 'Primary historical patent family counts (2011–2025), priority year & CPC/IPC',
    plannedIntegrationPhase: 'P05',
    sourceMode: 'unavailable',
    plannedUrl: 'https://console.cloud.google.com/marketplace/product/google_patents_public_datasets/google-patents-public-data',
    isEvidenceForSyntheticClaims: false,
    epistemicNote:
      'Planned BigQuery SQL integration in P05. Not connected in P00; synthetic patent arrays are used for analytical validation.',
  },
  {
    sourceId: 'SRC-WIPO-FALLBACK',
    name: 'WIPO PATENTSCOPE / IP Statistics',
    role: 'Fallback patent family & jurisdiction cross-check source',
    plannedIntegrationPhase: 'P05',
    sourceMode: 'unavailable',
    plannedUrl: 'https://www.wipo.int/ipstats/en/',
    isEvidenceForSyntheticClaims: false,
    epistemicNote:
      'Planned fallback patent reference only. Not connected in P00.',
  },
  {
    sourceId: 'SRC-GEMINI-SEARCH',
    name: 'Gemini with Google Search Grounding',
    role: 'Live commercial demand, barriers, and market signal retrieval',
    plannedIntegrationPhase: 'P05',
    sourceMode: 'unavailable',
    plannedUrl: 'https://ai.google.dev/gemini-api/docs/google-search',
    isEvidenceForSyntheticClaims: false,
    epistemicNote:
      'Planned live grounding integration in P05. Not called in P00.',
  },
  {
    sourceId: 'SRC-GEMINI-SYNTHESIS',
    name: 'Gemini Analytical Synthesis',
    role: 'Structured pre-disclosure research opportunity synthesis & gap identification',
    plannedIntegrationPhase: 'P05',
    sourceMode: 'unavailable',
    plannedUrl: 'https://ai.google.dev/gemini-api/docs',
    isEvidenceForSyntheticClaims: false,
    epistemicNote:
      'Planned synthesis integration in P05. Not called in P00.',
  },
  {
    sourceId: 'SRC-GEMINI-DECISION-1',
    name: 'Gemini Decision 1 (Criteria Weighting)',
    role: 'Optional criteria-importance weighting panel (decoupled from technology performance)',
    plannedIntegrationPhase: 'P06',
    sourceMode: 'unavailable',
    plannedUrl: 'https://ai.google.dev/gemini-api/docs',
    isEvidenceForSyntheticClaims: false,
    epistemicNote:
      'Planned optional P06 decision-weighting integration. Scaffolded as inactive in P00.',
  },
];
