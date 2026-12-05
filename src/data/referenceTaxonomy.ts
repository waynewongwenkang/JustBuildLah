import type { Megatrend, Subtrend } from '../types/foresight';

/**
 * DS01 — Structured, versioned reference dataset aligned with the Zukunftsinstitut Megatrend Map 2025
 * (preserving original German megatrend terminology alongside English labels for traceability).
 *
 * DS02 — Supplementary macro-driver annotations referencing the European Commission JRC Megatrends Hub
 * (14 structural megatrends), kept distinct from the primary DS01 taxonomy.
 */
export const DS01_TAXONOMY_VERSION = 'Zukunftsinstitut-Megatrend-Map-2025-Ref-v1.0';
export const DS02_REFERENCE_VERSION = 'EC-JRC-Megatrends-Hub-Ref-v1.0';
export const REFERENCE_RETRIEVAL_DATE = '2026-01-15';

export const DS01_MEGATRENDS: Megatrend[] = [
  {
    id: 'ZI-MT01',
    name: 'Neo-Ecology',
    originalTerm: 'Neo-Ökologie',
    structuralSummary:
      'Reorientation of industry, resource stewardship, circular value chains, decarbonisation, and environmental resilience as core economic imperatives.',
    supplementaryNotes:
      'EC JRC Megatrends Hub (DS02) cross-links: Climate change and environmental degradation; Aggravating resource scarcity.',
    sourceId: 'SRC-ZUKUNFT-2025',
    sourceMode: 'reference',
    coverage: DS01_TAXONOMY_VERSION,
    retrievalDate: REFERENCE_RETRIEVAL_DATE,
    evidenceIds: [],
    epistemicCategory: 'observed_factual',
  },
  {
    id: 'ZI-MT02',
    name: 'Connectivity',
    originalTerm: 'Konnektivität',
    structuralSummary:
      'Digital networking of industrial infrastructure, autonomous sensing, AI-mediated analytics, and distributed cyber-physical systems.',
    supplementaryNotes:
      'EC JRC Megatrends Hub (DS02) cross-links: Accelerating technological change and hyperconnectivity.',
    sourceId: 'SRC-ZUKUNFT-2025',
    sourceMode: 'reference',
    coverage: DS01_TAXONOMY_VERSION,
    retrievalDate: REFERENCE_RETRIEVAL_DATE,
    evidenceIds: [],
    epistemicCategory: 'observed_factual',
  },
  {
    id: 'ZI-MT03',
    name: 'Mobility',
    originalTerm: 'Mobilität',
    structuralSummary:
      'Electrification, multimodal logistics, autonomous transport systems, and low-emission propulsion architectures.',
    supplementaryNotes:
      'EC JRC Megatrends Hub (DS02) cross-links: Growing consumption; Climate change and environmental degradation.',
    sourceId: 'SRC-ZUKUNFT-2025',
    sourceMode: 'reference',
    coverage: DS01_TAXONOMY_VERSION,
    retrievalDate: REFERENCE_RETRIEVAL_DATE,
    evidenceIds: [],
    epistemicCategory: 'observed_factual',
  },
  {
    id: 'ZI-MT04',
    name: 'Health',
    originalTerm: 'Gesundheit',
    structuralSummary:
      'Preventive diagnostics, biotechnology, clean environmental determinants of health, and personalised therapeutics.',
    supplementaryNotes:
      'EC JRC Megatrends Hub (DS02) cross-links: Shifting health challenges; Increasing demographic imbalances.',
    sourceId: 'SRC-ZUKUNFT-2025',
    sourceMode: 'reference',
    coverage: DS01_TAXONOMY_VERSION,
    retrievalDate: REFERENCE_RETRIEVAL_DATE,
    evidenceIds: [],
    epistemicCategory: 'observed_factual',
  },
  {
    id: 'ZI-MT05',
    name: 'Urbanisation',
    originalTerm: 'Urbanisierung',
    structuralSummary:
      'Dense metropolitan infrastructure requiring resilient water supply, distributed energy grids, waste recovery, and adaptive construction.',
    supplementaryNotes:
      'EC JRC Megatrends Hub (DS02) cross-links: Continuing urbanisation; Aggravating resource scarcity.',
    sourceId: 'SRC-ZUKUNFT-2025',
    sourceMode: 'reference',
    coverage: DS01_TAXONOMY_VERSION,
    retrievalDate: REFERENCE_RETRIEVAL_DATE,
    evidenceIds: [],
    epistemicCategory: 'observed_factual',
  },
  {
    id: 'ZI-MT06',
    name: 'Security',
    originalTerm: 'Sicherheit',
    structuralSummary:
      'Supply-chain sovereignty, critical infrastructure resilience, cybersecurity, water/energy security, and strategic material autonomy.',
    supplementaryNotes:
      'EC JRC Megatrends Hub (DS02) cross-links: Changing security paradigm; Expanding influence of East and South.',
    sourceId: 'SRC-ZUKUNFT-2025',
    sourceMode: 'reference',
    coverage: DS01_TAXONOMY_VERSION,
    retrievalDate: REFERENCE_RETRIEVAL_DATE,
    evidenceIds: [],
    epistemicCategory: 'observed_factual',
  },
  {
    id: 'ZI-MT07',
    name: 'Knowledge Culture',
    originalTerm: 'Wissenskultur',
    structuralSummary:
      'Acceleration of scientific discovery, computational R&D, interdisciplinary materials engineering, and lifelong technical upskilling.',
    supplementaryNotes:
      'EC JRC Megatrends Hub (DS02) cross-links: The changing nature of work; Accelerating technological change.',
    sourceId: 'SRC-ZUKUNFT-2025',
    sourceMode: 'reference',
    coverage: DS01_TAXONOMY_VERSION,
    retrievalDate: REFERENCE_RETRIEVAL_DATE,
    evidenceIds: [],
    epistemicCategory: 'observed_factual',
  },
  {
    id: 'ZI-MT08',
    name: 'Globalisation',
    originalTerm: 'Globalisierung',
    structuralSummary:
      'Restructuring of global trade corridors, regionalised manufacturing (glocalisation), and cross-border regulatory standards.',
    supplementaryNotes:
      'EC JRC Megatrends Hub (DS02) cross-links: Changing nature of work; Diversifying inequalities.',
    sourceId: 'SRC-ZUKUNFT-2025',
    sourceMode: 'reference',
    coverage: DS01_TAXONOMY_VERSION,
    retrievalDate: REFERENCE_RETRIEVAL_DATE,
    evidenceIds: [],
    epistemicCategory: 'observed_factual',
  },
  {
    id: 'ZI-MT09',
    name: 'New Work',
    originalTerm: 'New Work',
    structuralSummary:
      'Automation-augmented workflows, flexible industrial collaboration, and human-machine complementarity.',
    supplementaryNotes:
      'EC JRC Megatrends Hub (DS02) cross-links: The changing nature of work.',
    sourceId: 'SRC-ZUKUNFT-2025',
    sourceMode: 'reference',
    coverage: DS01_TAXONOMY_VERSION,
    retrievalDate: REFERENCE_RETRIEVAL_DATE,
    evidenceIds: [],
    epistemicCategory: 'observed_factual',
  },
  {
    id: 'ZI-MT10',
    name: 'Silver Society',
    originalTerm: 'Silver Society',
    structuralSummary:
      'Ageing populations driving demand for assistive technologies, chronic-care medtech, and accessible living environments.',
    supplementaryNotes:
      'EC JRC Megatrends Hub (DS02) cross-links: Increasing demographic imbalances.',
    sourceId: 'SRC-ZUKUNFT-2025',
    sourceMode: 'reference',
    coverage: DS01_TAXONOMY_VERSION,
    retrievalDate: REFERENCE_RETRIEVAL_DATE,
    evidenceIds: [],
    epistemicCategory: 'observed_factual',
  },
  {
    id: 'ZI-MT11',
    name: 'Individualisation',
    originalTerm: 'Individualisierung',
    structuralSummary:
      'Customised production, modular energy/utility autonomy, and tailored digital/consumer products.',
    supplementaryNotes:
      'EC JRC Megatrends Hub (DS02) cross-links: Growing consumption.',
    sourceId: 'SRC-ZUKUNFT-2025',
    sourceMode: 'reference',
    coverage: DS01_TAXONOMY_VERSION,
    retrievalDate: REFERENCE_RETRIEVAL_DATE,
    evidenceIds: [],
    epistemicCategory: 'observed_factual',
  },
  {
    id: 'ZI-MT12',
    name: 'Gender Shift',
    originalTerm: 'Gender Shift',
    structuralSummary:
      'Evolving workforce participation, inclusive product engineering, and broader equity in research and enterprise leadership.',
    supplementaryNotes:
      'EC JRC Megatrends Hub (DS02) cross-links: Diversifying inequalities.',
    sourceId: 'SRC-ZUKUNFT-2025',
    sourceMode: 'reference',
    coverage: DS01_TAXONOMY_VERSION,
    retrievalDate: REFERENCE_RETRIEVAL_DATE,
    evidenceIds: [],
    epistemicCategory: 'observed_factual',
  },
];

export const DS01_SUBTRENDS: Subtrend[] = [
  {
    id: 'ZI-ST01',
    megatrendId: 'ZI-MT01',
    name: 'Circular Economy & Resource Efficiency',
    originalTerm: 'Circular Economy / Ressourceneffizienz',
    sourceId: 'SRC-ZUKUNFT-2025',
    sourceMode: 'reference',
    coverage: DS01_TAXONOMY_VERSION,
    retrievalDate: REFERENCE_RETRIEVAL_DATE,
    evidenceIds: [],
    epistemicCategory: 'observed_factual',
  },
  {
    id: 'ZI-ST02',
    megatrendId: 'ZI-MT01',
    name: 'Decarbonisation & Energy Transition',
    originalTerm: 'Dekarbonisierung / Energiewende',
    sourceId: 'SRC-ZUKUNFT-2025',
    sourceMode: 'reference',
    coverage: DS01_TAXONOMY_VERSION,
    retrievalDate: REFERENCE_RETRIEVAL_DATE,
    evidenceIds: [],
    epistemicCategory: 'observed_factual',
  },
  {
    id: 'ZI-ST03',
    megatrendId: 'ZI-MT01',
    name: 'Zero Waste & Clean Water Systems',
    originalTerm: 'Zero Waste / Nachhaltige Wassersysteme',
    sourceId: 'SRC-ZUKUNFT-2025',
    sourceMode: 'reference',
    coverage: DS01_TAXONOMY_VERSION,
    retrievalDate: REFERENCE_RETRIEVAL_DATE,
    evidenceIds: [],
    epistemicCategory: 'observed_factual',
  },
  {
    id: 'ZI-ST04',
    megatrendId: 'ZI-MT02',
    name: 'Industrial IoT & Applied AI',
    originalTerm: 'Künstliche Intelligenz & Vernetzte Systeme',
    sourceId: 'SRC-ZUKUNFT-2025',
    sourceMode: 'reference',
    coverage: DS01_TAXONOMY_VERSION,
    retrievalDate: REFERENCE_RETRIEVAL_DATE,
    evidenceIds: [],
    epistemicCategory: 'observed_factual',
  },
  {
    id: 'ZI-ST05',
    megatrendId: 'ZI-MT03',
    name: 'E-Mobility & Electrified Propulsion',
    originalTerm: 'E-Mobilität',
    sourceId: 'SRC-ZUKUNFT-2025',
    sourceMode: 'reference',
    coverage: DS01_TAXONOMY_VERSION,
    retrievalDate: REFERENCE_RETRIEVAL_DATE,
    evidenceIds: [],
    epistemicCategory: 'observed_factual',
  },
  {
    id: 'ZI-ST06',
    megatrendId: 'ZI-MT05',
    name: 'Smart Cities & Resilient Infrastructure',
    originalTerm: 'Smart Cities / Resiliente Infrastruktur',
    sourceId: 'SRC-ZUKUNFT-2025',
    sourceMode: 'reference',
    coverage: DS01_TAXONOMY_VERSION,
    retrievalDate: REFERENCE_RETRIEVAL_DATE,
    evidenceIds: [],
    epistemicCategory: 'observed_factual',
  },
  {
    id: 'ZI-ST07',
    megatrendId: 'ZI-MT06',
    name: 'Supply Chain & Resource Resilience',
    originalTerm: 'Resilienz & Versorgungssicherheit',
    sourceId: 'SRC-ZUKUNFT-2025',
    sourceMode: 'reference',
    coverage: DS01_TAXONOMY_VERSION,
    retrievalDate: REFERENCE_RETRIEVAL_DATE,
    evidenceIds: [],
    epistemicCategory: 'observed_factual',
  },
  {
    id: 'ZI-ST08',
    megatrendId: 'ZI-MT04',
    name: 'Precision MedTech & Clean Environment Health',
    originalTerm: 'MedTech & Prävention',
    sourceId: 'SRC-ZUKUNFT-2025',
    sourceMode: 'reference',
    coverage: DS01_TAXONOMY_VERSION,
    retrievalDate: REFERENCE_RETRIEVAL_DATE,
    evidenceIds: [],
    epistemicCategory: 'observed_factual',
  },
];

export interface EcJrcMegatrendRef {
  id: string;
  name: string;
  summary: string;
  linkedDs01Ids: string[];
}

export const DS02_EC_MEGATRENDS_HUB: EcJrcMegatrendRef[] = [
  {
    id: 'EC-MT01',
    name: 'Aggravating resource scarcity',
    summary:
      'Rising competition for freshwater, critical raw materials, and arable land drives industrial demand for high-recovery separation, recycling, and desalination.',
    linkedDs01Ids: ['ZI-MT01', 'ZI-MT05', 'ZI-MT06'],
  },
  {
    id: 'EC-MT02',
    name: 'Climate change and environmental degradation',
    summary:
      'Regulatory decarbonisation targets and physical climate risks accelerate clean energy storage, grid flexibility, and industrial emissions abatement.',
    linkedDs01Ids: ['ZI-MT01', 'ZI-MT03'],
  },
  {
    id: 'EC-MT03',
    name: 'Accelerating technological change and hyperconnectivity',
    summary:
      'Rapid advances in semiconductors, AI, sensors, and advanced materials transform R&D cycles and infrastructure optimisation.',
    linkedDs01Ids: ['ZI-MT02', 'ZI-MT07'],
  },
  {
    id: 'EC-MT04',
    name: 'Continuing urbanisation',
    summary:
      'Growing metropolitan populations intensify strain on municipal water treatment, district energy, and low-footprint industrial utilities.',
    linkedDs01Ids: ['ZI-MT05', 'ZI-MT01'],
  },
  {
    id: 'EC-MT05',
    name: 'Changing security paradigm',
    summary:
      'Geopolitical shifts elevate strategic autonomy in energy storage supply chains, semiconductor manufacturing, and critical water infrastructure.',
    linkedDs01Ids: ['ZI-MT06', 'ZI-MT08'],
  },
  {
    id: 'EC-MT06',
    name: 'Shifting health challenges',
    summary:
      'Emerging contaminants (PFAS, microplastics), demographic ageing, and preventive care reshape diagnostics and clean-environment technologies.',
    linkedDs01Ids: ['ZI-MT04', 'ZI-MT10'],
  },
];
