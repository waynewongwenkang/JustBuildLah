import type {
  AnalyticalStatus,
  CommercialEvidence,
  CommercialEvidenceKind,
  CompletenessStatus,
  MarketNeed,
  Megatrend,
  PatentDatasetRecord,
  PatentTimeSeriesPoint,
  ResearchOpportunity,
  Subtrend,
  TechnologyCluster,
  TechnologyDomain,
} from '../types/foresight';
import {
  SYNTHETIC_COVERAGE,
  SYNTHETIC_EXTRACTION_DATE,
  SYNTHETIC_SOURCE_ID,
} from './sourceRegister';

// Raw synthetic seed blocks matching Section 6 (A-E)
const RAW_TAXONOMY_ROWS = [
  'MT01 | Resource scarcity | Water security | MN01 | Reliable clean water | TD01 | Water treatment',
  'MT01 | Resource scarcity | Resource efficiency | MN02 | Industrial water reuse | TD02 | Industrial water recovery',
  'MT02 | Climate transition | Energy transition | MN03 | Renewable energy storage | TD03 | Energy storage',
] as const;

const RAW_CLUSTER_ROWS = [
  'TD01 | TC01 | Advanced membrane materials | Green | Green | Green',
  'TD01 | TC02 | Desalination technologies | Green | Green | Amber',
  'TD02 | TC03 | Wastewater recovery systems | Green | Green | Green',
  'TD02 | TC04 | Selective resource recovery | Green | Amber | Amber',
  'TD03 | TC05 | Solid-state batteries | Green | Amber | Green',
  'TD03 | TC06 | Sodium-ion batteries | Green | Green | Green',
] as const;

const RAW_PATENT_ROWS = [
  'TC01 | 80,90,110,125,150,180,220,270,330,410,510,620,740,850,920',
  'TC02 | 420,460,510,560,610,650,690,710,730,740,750,755,760,765,770',
  'TC03 | 120,140,160,190,220,260,310,360,420,490,550,620,690,760,820',
  'TC04 | 15,20,25,30,40,55,70,90,115,150,190,240,300,380,470',
  'TC05 | 60,80,100,130,170,230,310,420,570,750,950,1180,1400,1580,1700',
  'TC06 | 20,25,30,40,50,65,85,110,150,210,300,430,600,810,1050',
] as const;

const RAW_COMMERCIAL_EVIDENCE_ROWS = [
  'CE01 | TC01 | Need: reduce membrane fouling and downtime',
  'CE02 | TC01 | Demand: lower-energy filtration',
  'CE03 | TC01 | Barrier: durability and replacement costs',
  'CE04 | TC02 | Need: energy-efficient desalination',
  'CE05 | TC02 | Barrier: capital cost',
  'CE06 | TC03 | Demand: closed-loop water reuse',
  'CE07 | TC03 | Barrier: infrastructure integration',
  'CE08 | TC04 | Need: recover valuable wastewater materials',
  'CE09 | TC04 | Barrier: variable recovery economics',
  'CE10 | TC05 | Demand: energy density and safety',
  'CE11 | TC05 | Barrier: manufacturing scale and cost',
  'CE12 | TC06 | Demand: alternatives to lithium-ion',
  'CE13 | TC06 | Barrier: supply chain and long-term performance',
] as const;

const RAW_OPPORTUNITY_ROWS = [
  'OP01 | TC01 | Fouling-resistant coatings | CE01, CE03',
  'OP02 | TC01 | Low-energy selective membranes | CE02, CE03',
  'OP03 | TC02 | Energy-efficient desalination membranes | CE04, CE05',
  'OP04 | TC03 | Modular water recovery | CE06, CE07',
  'OP05 | TC04 | Selective material extraction | CE08, CE09',
  'OP06 | TC05 | Stable solid electrolyte interfaces | CE10, CE11',
  'OP07 | TC06 | High-cycle-life sodium-ion electrodes | CE12, CE13',
] as const;

const MEGATREND_DESCRIPTIONS: Record<string, string> = {
  MT01: 'Demographic concentration, industrial water intensity, and aquifer depletion elevate long-horizon demand for purification and circular recovery.',
  MT02: 'Grid decarbonisation and electrification require multi-duration energy storage architectures across stationary and mobility applications.',
};

const DOMAIN_SCOPES: Record<string, string> = {
  TD01: 'Municipal and industrial water purification architectures, high-flux separation media, and brine-minimised treatment.',
  TD02: 'Closed-loop industrial effluent recycling, zero-liquid-discharge process engineering, and selective solute extraction.',
  TD03: 'Electrochemical energy storage chemistries, solid-state electrolytes, and resource-abundant battery platforms.',
};

const CLUSTER_METADATA: Record<
  string,
  { description: string; cpcIpc: string[] }
> = {
  TC01: {
    description:
      'Polymeric, ceramic, and nanocomposite filtration membranes engineered for permeability, selectivity, and fouling resistance.',
    cpcIpc: ['B01D 67/00', 'B01D 69/12', 'B01D 71/00', 'C02F 1/44'],
  },
  TC02: {
    description:
      'Reverse osmosis, forward osmosis, and thermal-hybrid desalination processes aimed at lowering specific energy consumption.',
    cpcIpc: ['C02F 1/44', 'C02F 103/08', 'B01D 61/02'],
  },
  TC03: {
    description:
      'Integrated industrial wastewater recycling loops combining biological polishing, membrane bioreactors, and automated monitoring.',
    cpcIpc: ['C02F 9/00', 'C02F 3/12', 'C02F 1/00'],
  },
  TC04: {
    description:
      'Electrochemical, ion-exchange, and membrane-based extraction of critical metals, nutrients, and salts from industrial waste streams.',
    cpcIpc: ['C02F 1/469', 'C22B 7/00', 'B01D 61/42'],
  },
  TC05: {
    description:
      'Oxide, sulfide, and polymer solid electrolytes paired with lithium-metal anodes and interface-stabilising interlayers.',
    cpcIpc: ['H01M 10/0562', 'H01M 10/0525', 'H01M 4/13'],
  },
  TC06: {
    description:
      'Prussian blue analogues, layered oxide cathodes, hard-carbon anodes, and non-aqueous electrolytes for sodium-ion cells.',
    cpcIpc: ['H01M 10/054', 'H01M 4/58', 'H01M 4/587'],
  },
};

const EVIDENCE_ENRICHMENT: Record<
  string,
  { implicationNote: string; informationGap: string }
> = {
  CE01: {
    implicationNote:
      'Unscheduled chemical cleaning cycles and premature element replacement constrain plant operating margins.',
    informationGap:
      'Synthetic statement lacks sector-specific downtime cost benchmarks across food vs semiconductor plants.',
  },
  CE02: {
    implicationNote:
      'High transmembrane pressure drives electricity spend in municipal and industrial RO installations.',
    informationGap:
      'Synthetic statement omits kWh/m3 target thresholds required to trigger retrofit adoption.',
  },
  CE03: {
    implicationNote:
      'Novel surface chemistries fail commercial adoption if oxidant tolerance and 3–5 year lifespans are unproven.',
    informationGap:
      'No accelerated ageing validation metrics or chlorine-exposure tolerances included in demo seed.',
  },
  CE04: {
    implicationNote:
      'Specific energy reductions remain decisive for coastal utility tenders and brine-constrained sites.',
    informationGap:
      'Regional electricity tariff sensitivity and pre-treatment CAPEX trade-offs require live market verification.',
  },
  CE05: {
    implicationNote:
      'Long asset depreciation horizons slow capital turnover toward unproven desalination configurations.',
    informationGap:
      'Project finance bankability criteria and warranty requirements are outside the synthetic seed scope.',
  },
  CE06: {
    implicationNote:
      'Zero-liquid-discharge mandates and municipal discharge tariffs encourage on-site closed-loop systems.',
    informationGap:
      'Jurisdictional regulatory enforcement timelines are not encoded in synthetic demo records.',
  },
  CE07: {
    implicationNote:
      'Brownfield industrial facilities face footprint, piping, and process-control integration friction.',
    informationGap:
      'Retrofit commissioning lead times and plant-floor space constraints require primary engineering interviews.',
  },
  CE08: {
    implicationNote:
      'Lithium, cobalt, and phosphorus recovery from brines offers dual compliance and secondary-feedstock value.',
    informationGap:
      'Feedstream concentration variability across mining vs battery-recycling effluents is not quantified.',
  },
  CE09: {
    implicationNote:
      'Commodity price swings and reagent consumption make unit economics sensitive to feed purity.',
    informationGap:
      'Minimum recoverable concentration thresholds for positive net margin require techno-economic modelling.',
  },
  CE10: {
    implicationNote:
      'EV range and thermal-runaway mitigation remain primary buyer specifications for next-generation cells.',
    informationGap:
      'Pack-level energy density penalties from stack pressure hardware are not captured in synthetic data.',
  },
  CE11: {
    implicationNote:
      'Dry-room atmosphere control, sulfide handling, and sintering throughput create steep gigafactory CAPEX hurdles.',
    informationGap:
      'Yield-rate benchmarks at pilot (>100 MWh) line scale require live industry grounding.',
  },
  CE12: {
    implicationNote:
      'Grid storage and cost-sensitive mobility seek chemistry diversification away from lithium and cobalt supply chains.',
    informationGap:
      'Lithium carbonate spot-price parity bands where sodium-ion wins stationary RFPs need live verification.',
  },
  CE13: {
    implicationNote:
      'Hard-carbon precursor consistency and multi-thousand-cycle calendar life still trail mature LFP supply chains.',
    informationGap:
      'Independent third-party 5,000-cycle degradation datasets are missing from the synthetic demo store.',
  },
};

const OPPORTUNITY_ENRICHMENT: Record<
  string,
  {
    ipDirection: string;
    rationale: string;
    limitations: string[];
    gaps: string[];
    nextInvestigations: string[];
  }
> = {
  OP01: {
    ipDirection:
      'Zwitterionic and hydrophilic graft-polymer surface treatments resilient to oxidative cleaning protocols.',
    rationale:
      'Addresses plant downtime and replacement cost barriers (CE01, CE03) across high-fouling industrial streams.',
    limitations: [
      'Surface coatings frequently delaminate or lose hydrophilicity after repeated chlorine CIP cycles.',
      'Roll-to-roll interfacial polymerisation compatibility must be preserved without flux loss.',
    ],
    gaps: [
      'Lack of comparative pilot fouling-rate data under real industrial feedwaters.',
      'Freedom-to-operate screening across existing zwitterionic membrane families not performed in P00.',
    ],
    nextInvestigations: [
      'Pull BigQuery CPC B01D 67/00 assignee concentration and priority-year shifts (planned P05).',
      'Gather live industrial membrane OEM cleaning-chemical tolerance benchmarks via Search grounding.',
    ],
  },
  OP02: {
    ipDirection:
      'Sub-nanometre aquaporin-inspired or mixed-matrix selective active layers reducing operating pressure.',
    rationale:
      'Targets energy-intensive filtration bottlenecks (CE02) while addressing durability constraints (CE03).',
    limitations: [
      'Permeability-selectivity trade-offs narrow salt rejection under variable feed salinity.',
      'Nanomaterial dispersion defects at module scale drive batch rejection rates.',
    ],
    gaps: [
      'Insufficient lifecycle cost data comparing thin-film nanocomposite vs standard polyamide elements.',
      'No verified manufacturing yield benchmarks at spiral-wound 8-inch module format.',
    ],
    nextInvestigations: [
      'Inspect recent 2021–2024 patent claims in B01D 69/12 for defect-healing interlayer strategies.',
      'Evaluate energy-cost sensitivity across municipal vs industrial brackish water tariffs.',
    ],
  },
  OP03: {
    ipDirection:
      'High-recovery energy-recovery-device co-design and chlorine-tolerant desalination membrane chemistries.',
    rationale:
      'Maturing desalination patent growth requires targeted efficiency gains to overcome capital-cost inertia (CE04, CE05).',
    limitations: [
      'Thermodynamic minimum energy limits constrain incremental RO membrane efficiency gains.',
      'Incumbent utilities demand 5+ year performance guarantees before adopting non-standard elements.',
    ],
    gaps: [
      'Unclear commercial margin uplift relative to established pressure-exchanger retrofits.',
      'Missing empirical data on high-salinity brine concentration (>70 g/L TDS) membrane stability.',
    ],
    nextInvestigations: [
      'Separate brine-mining and ultra-high-pressure RO sub-clusters in live BigQuery patent query.',
      'Benchmark utility procurement cycle barriers and EPC qualification requirements.',
    ],
  },
  OP04: {
    ipDirection:
      'Skid-mounted, sensor-guided modular water recovery units with automated fouling diagnostics.',
    rationale:
      'Enables closed-loop industrial water reuse (CE06) while reducing brownfield integration friction (CE07).',
    limitations: [
      'Modular skids can sacrifice economies of scale at flow rates above 5,000 m3/day.',
      'Sensor fouling and calibration drift undermine closed-loop control reliability.',
    ],
    gaps: [
      'Limited evidence on standardizing skid interfaces across heterogeneous chemical/food plants.',
      'Uncertain payback periods across regions with subsidised industrial water tariffs.',
    ],
    nextInvestigations: [
      'Map patent families combining C02F 9/00 process trains with inline optical/impedance sensors.',
      'Assess Water-as-a-Service commercial contracting models to mitigate CAPEX barriers.',
    ],
  },
  OP05: {
    ipDirection:
      'Ion-imprinted electrodialysis and redox-active sorbents for selective lithium/metal extraction from brines.',
    rationale:
      'Captures rising resource-efficiency demand (CE08) if selectivity overcomes variable recovery economics (CE09).',
    limitations: [
      'Competitive co-ion interference (Mg2+, Ca2+, Na+) degrades sorbent capacity and regeneration efficiency.',
      'Acid/base elution chemical consumption can outweigh recovered mineral value at low concentrations.',
    ],
    gaps: [
      'No verified reagent-consumption cost curves across multi-cycle industrial brine trials.',
      'Patent landscape is young and fragmented; recent 2023–2025 filings face publication lag.',
    ],
    nextInvestigations: [
      'Track recent electrochemical intercalation vs DLE sorbent filings once 2024–2025 lag settles.',
      'Run unit-economics sensitivity against lithium and critical-mineral forward price bands.',
    ],
  },
  OP06: {
    ipDirection:
      'Conformable halide/polymer composite interlayers and low-pressure sulfide-cathode interfacial coatings.',
    rationale:
      'Addresses core energy-density and safety demand (CE10) where manufacturing scale remains the dominant bottleneck (CE11).',
    limitations: [
      'Dendrite propagation at high current densities and interfacial impedance growth over cycling.',
      'Moisture sensitivity of sulfide electrolytes adds steep dry-room capital intensity.',
    ],
    gaps: [
      'Stack-pressure engineering requirements at automotive cell level remain inconsistently reported.',
      'Pilot-line scrap rates and continuous-sintering cost structures lack transparent public benchmarks.',
    ],
    nextInvestigations: [
      'Audit BigQuery H01M 10/0562 filings by dry-process vs wet-slurry fabrication claims.',
      'Cross-check commercial automotive OEM SOP timelines via grounded market search.',
    ],
  },
  OP07: {
    ipDirection:
      'Pre-sodiation additives, controlled-porosity hard-carbon anodes, and cobalt-free layered oxide cathodes.',
    rationale:
      'Capitalises on rapid patent acceleration and lithium-diversification demand (CE12) by targeting cycle life and supply chain gaps (CE13).',
    limitations: [
      'Lower volumetric energy density vs NMC/LFP restricts weight- and space-constrained vehicle segments.',
      'First-cycle irreversible capacity loss and gas evolution in hard-carbon anodes.',
    ],
    gaps: [
      'Hard-carbon bio-precursor consistency and domestic refining capacity bottlenecks.',
      'Insufficient independent >4,000-cycle stationary field data relative to LFP incumbents.',
    ],
    nextInvestigations: [
      'Decompose TC06 patent surge (2020–2023 complete years) between hard-carbon and Prussian-white cathodes.',
      'Validate LFP vs sodium-ion $/kWh pack cost crossover under current lithium price regimes.',
    ],
  },
};

export interface ParsedSeedStore {
  megatrends: Megatrend[];
  subtrends: Subtrend[];
  marketNeeds: MarketNeed[];
  domains: TechnologyDomain[];
  clusters: TechnologyCluster[];
  patentDatasets: Record<string, PatentDatasetRecord>;
  commercialEvidence: CommercialEvidence[];
  researchOpportunities: ResearchOpportunity[];
}

function parseStatus(raw: string): AnalyticalStatus {
  const trimmed = raw.trim();
  if (trimmed === 'Green' || trimmed === 'Amber' || trimmed === 'Red' || trimmed === 'Grey') {
    return trimmed;
  }
  return 'Grey';
}

function parseSyntheticPatentArray(clusterId: string, rawValues: string): PatentTimeSeriesPoint[] {
  const counts = rawValues.split(',').map((v) => Number(v.trim()));
  const startYear = 2011;
  return counts.map((familyCount, idx) => {
    const year = startYear + idx;
    // Publication lag awareness: 2024–2025 are flagged as potentially_incomplete caution years;
    // materially_incomplete exclusion remains active in analytics.ts for live datasets with incomplete tails.
    let completeness: CompletenessStatus = 'complete';
    let completenessNote: string | undefined;
    if (year === 2024 || year === 2025) {
      completeness = 'potentially_incomplete';
      completenessNote =
        `Recent priority year (${year}): subject to patent publication lag in real datasets; synthetic demo counts are included across the selected range.`;
    }
    return {
      year,
      familyCount,
      completeness,
      completenessNote,
    };
  });
}

export function buildParsedSeedStore(): ParsedSeedStore {
  const megatrendMap = new Map<string, Megatrend>();
  const subtrendMap = new Map<string, Subtrend>();
  const marketNeeds: MarketNeed[] = [];
  const domains: TechnologyDomain[] = [];

  for (const row of RAW_TAXONOMY_ROWS) {
    const [mtId, mtName, stName, mnId, mnName, tdId, tdName] = row
      .split('|')
      .map((s) => s.trim());

    const stId = `${mtId}-ST-${stName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

    if (!megatrendMap.has(mtId)) {
      megatrendMap.set(mtId, {
        id: mtId,
        name: mtName,
        structuralSummary: MEGATREND_DESCRIPTIONS[mtId] ?? '',
        sourceId: SYNTHETIC_SOURCE_ID,
        sourceMode: 'synthetic',
        coverage: SYNTHETIC_COVERAGE,
        retrievalDate: SYNTHETIC_EXTRACTION_DATE,
        evidenceIds: [],
        epistemicCategory: 'synthetic_demo',
      });
    }

    if (!subtrendMap.has(stId)) {
      subtrendMap.set(stId, {
        id: stId,
        megatrendId: mtId,
        name: stName,
        sourceId: SYNTHETIC_SOURCE_ID,
        sourceMode: 'synthetic',
        coverage: SYNTHETIC_COVERAGE,
        retrievalDate: SYNTHETIC_EXTRACTION_DATE,
        evidenceIds: [],
        epistemicCategory: 'synthetic_demo',
      });
    }

    marketNeeds.push({
      id: mnId,
      megatrendId: mtId,
      subtrendId: stId,
      name: mnName,
      domainId: tdId,
      sourceId: SYNTHETIC_SOURCE_ID,
      sourceMode: 'synthetic',
      coverage: SYNTHETIC_COVERAGE,
      retrievalDate: SYNTHETIC_EXTRACTION_DATE,
      evidenceIds: [],
      epistemicCategory: 'synthetic_demo',
    });

    domains.push({
      id: tdId,
      name: tdName,
      megatrendId: mtId,
      subtrendId: stId,
      marketNeedId: mnId,
      scopeSummary: DOMAIN_SCOPES[tdId] ?? '',
      sourceId: SYNTHETIC_SOURCE_ID,
      sourceMode: 'synthetic',
      coverage: SYNTHETIC_COVERAGE,
      retrievalDate: SYNTHETIC_EXTRACTION_DATE,
      evidenceIds: [],
      epistemicCategory: 'synthetic_demo',
    });
  }

  // Parse commercial evidence first so clusters & opportunities can reference evidence IDs cleanly
  const commercialEvidence: CommercialEvidence[] = RAW_COMMERCIAL_EVIDENCE_ROWS.map((row) => {
    const [id, clusterId, statementRaw] = row.split('|').map((s) => s.trim());
    const colonIdx = statementRaw.indexOf(':');
    const kindRaw = colonIdx > -1 ? statementRaw.slice(0, colonIdx).trim() : 'Need';
    const statement = colonIdx > -1 ? statementRaw.slice(colonIdx + 1).trim() : statementRaw;
    const kind: CommercialEvidenceKind =
      kindRaw === 'Demand' || kindRaw === 'Barrier' ? kindRaw : 'Need';
    const enrichment = EVIDENCE_ENRICHMENT[id] ?? {
      implicationNote: '',
      informationGap: '',
    };

    return {
      id,
      clusterId,
      kind,
      statement,
      implicationNote: enrichment.implicationNote,
      informationGap: enrichment.informationGap,
      sourceId: SYNTHETIC_SOURCE_ID,
      sourceMode: 'synthetic',
      coverage: SYNTHETIC_COVERAGE,
      retrievalDate: SYNTHETIC_EXTRACTION_DATE,
      evidenceIds: [id],
      epistemicCategory: 'commercial_evidence',
    };
  });

  const evidenceIdsByCluster = new Map<string, string[]>();
  for (const ce of commercialEvidence) {
    const list = evidenceIdsByCluster.get(ce.clusterId) ?? [];
    list.push(ce.id);
    evidenceIdsByCluster.set(ce.clusterId, list);
  }

  const clusters: TechnologyCluster[] = RAW_CLUSTER_ROWS.map((row) => {
    const [domainId, id, name, megatrendRaw, demandRaw, ipRaw] = row
      .split('|')
      .map((s) => s.trim());
    const meta = CLUSTER_METADATA[id] ?? { description: '', cpcIpc: [] };

    return {
      id,
      domainId,
      name,
      description: meta.description,
      cpcIpcClassification: meta.cpcIpc,
      seededMegatrendStatus: parseStatus(megatrendRaw),
      seededDemandStatus: parseStatus(demandRaw),
      seededIpStatus: parseStatus(ipRaw),
      sourceId: SYNTHETIC_SOURCE_ID,
      sourceMode: 'synthetic',
      coverage: SYNTHETIC_COVERAGE,
      retrievalDate: SYNTHETIC_EXTRACTION_DATE,
      evidenceIds: evidenceIdsByCluster.get(id) ?? [],
      epistemicCategory: 'synthetic_demo',
    };
  });

  const patentDatasets: Record<string, PatentDatasetRecord> = {};
  for (const row of RAW_PATENT_ROWS) {
    const [clusterId, valuesRaw] = row.split('|').map((s) => s.trim());
    const clusterMeta = CLUSTER_METADATA[clusterId];
    patentDatasets[clusterId] = {
      clusterId,
      dateBasis: 'earliest_priority_year',
      sourceDataset: 'Synthetic Demo Patent Family Series (Structured for BigQuery Compatibility)',
      extractionDate: SYNTHETIC_EXTRACTION_DATE,
      coveragePeriod: { startYear: 2011, endYear: 2025 },
      cpcIpcClassification: clusterMeta?.cpcIpc ?? [],
      series: parseSyntheticPatentArray(clusterId, valuesRaw),
      dataLimitations: [
        'Synthetic demonstration patent family counts — not real filings from Google Patents Public Data or WIPO.',
        '2024 priority counts are flagged potentially_incomplete and 2025 priority counts are flagged materially_incomplete to simulate 18-month publication lag.',
        'Patent family volume reflects filing activity only; it does not establish novelty, patentability, or commercial demand.',
      ],
      sourceId: SYNTHETIC_SOURCE_ID,
      sourceMode: 'synthetic',
      coverage: SYNTHETIC_COVERAGE,
      retrievalDate: SYNTHETIC_EXTRACTION_DATE,
      evidenceIds: evidenceIdsByCluster.get(clusterId) ?? [],
      epistemicCategory: 'synthetic_demo',
    };
  }

  const researchOpportunities: ResearchOpportunity[] = RAW_OPPORTUNITY_ROWS.map((row) => {
    const [id, clusterId, title, evidenceRaw] = row.split('|').map((s) => s.trim());
    const evidenceIds = evidenceRaw.split(',').map((s) => s.trim()).filter(Boolean);
    const enrichment = OPPORTUNITY_ENRICHMENT[id] ?? {
      ipDirection: '',
      rationale: '',
      limitations: [],
      gaps: [],
      nextInvestigations: [],
    };

    return {
      id,
      clusterId,
      title,
      ipDirection: enrichment.ipDirection,
      technologyCommercialRationale: enrichment.rationale,
      competitiveTechnicalLimitations: enrichment.limitations,
      informationGaps: enrichment.gaps,
      recommendedNextInvestigations: enrichment.nextInvestigations,
      sourceId: SYNTHETIC_SOURCE_ID,
      sourceMode: 'synthetic',
      coverage: SYNTHETIC_COVERAGE,
      retrievalDate: SYNTHETIC_EXTRACTION_DATE,
      evidenceIds,
      epistemicCategory: 'ai_interpretation',
    };
  });

  return {
    megatrends: Array.from(megatrendMap.values()),
    subtrends: Array.from(subtrendMap.values()),
    marketNeeds,
    domains,
    clusters,
    patentDatasets,
    commercialEvidence,
    researchOpportunities,
  };
}

export const SYNTHETIC_SEED_STORE = buildParsedSeedStore();
