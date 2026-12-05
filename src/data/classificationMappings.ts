import type { TechnologyClassificationMapping } from '../types/foresight';

/**
 * Validated official CPC/IPC syntax pattern (Section A-H or Y, 2-digit class, 1-letter subclass,
 * optional main group / subgroup). Used to prevent invented codes or SQL injection.
 */
const OFFICIAL_CPC_IPC_PREFIX_REGEX = /^[A-HY]\d{2}[A-Z](?:\d{1,4}(?:\/\d{0,6})?)?$/;

export function normalizeClassificationCode(code: string): string {
  return code.toUpperCase().replace(/\s+/g, '').trim();
}

export function isValidOfficialClassificationCode(code: string): boolean {
  const normalized = normalizeClassificationCode(code);
  return OFFICIAL_CPC_IPC_PREFIX_REGEX.test(normalized);
}

export function sanitizeClassificationCodes(codes: string[]): {
  valid: string[];
  rejected: string[];
} {
  const valid: string[] = [];
  const rejected: string[] = [];
  const seen = new Set<string>();

  for (const raw of codes) {
    const normalized = normalizeClassificationCode(raw);
    if (!normalized) continue;
    if (isValidOfficialClassificationCode(normalized)) {
      if (!seen.has(normalized)) {
        seen.add(normalized);
        valid.push(normalized);
      }
    } else {
      rejected.push(raw);
    }
  }
  return { valid, rejected };
}

export interface CuratedDomainBlueprint {
  domainId: string;
  domainName: string;
  aliases: string[];
  scopeSummary: string;
  defaultMegatrendId: string; // DS01 ID
  defaultSubtrendId: string; // DS01 Subtrend ID
  defaultMarketNeedName: string;
  overlapDisclosure: string;
  clusters: TechnologyClassificationMapping[];
}

/**
 * Curated official CPC (DS04) and WIPO IPC / Technology Concordance (DS05) blueprints.
 * All CPC/IPC codes correspond to documented official CPC Scheme & WIPO IPC definitions.
 */
export const CURATED_DOMAIN_BLUEPRINTS: CuratedDomainBlueprint[] = [
  {
    domainId: 'LIVE-TD-WATER',
    domainName: 'Water treatment',
    aliases: [
      'water treatment',
      'water purification',
      'wastewater treatment',
      'membrane',
      'membranes',
      'advanced membrane materials',
      'desalination',
      'reverse osmosis',
    ],
    scopeSummary:
      'Industrial and municipal water purification, membrane separation materials, and desalination technologies classified under CPC B01D and C02F.',
    defaultMegatrendId: 'ZI-MT01',
    defaultSubtrendId: 'ZI-ST03',
    defaultMarketNeedName: 'Resilient industrial and municipal clean water supply',
    overlapDisclosure:
      'Cluster queries can share dual-classified patent families (e.g., reverse osmosis membranes classified in both B01D67–71 and C02F1/44). Unique domain family totals are queried separately and cluster shares should not be interpreted as a strictly mutually exclusive partition.',
    clusters: [
      {
        domainId: 'LIVE-TD-WATER',
        domainName: 'Water treatment',
        clusterId: 'LIVE-TC-WATER-MEMB',
        clusterName: 'Advanced membrane materials',
        cpcCodes: ['B01D67/', 'B01D69/', 'B01D71/'],
        ipcCodes: ['B01D67/', 'B01D69/', 'B01D71/'],
        wipoTechnologyField: 'Chemical engineering / Environmental technology (WIPO IPC concordance)',
        searchKeywords: [
          'water',
          'wastewater',
          'filtration',
          'ultrafiltration',
          'nanofiltration',
          'reverse osmosis',
          'fouling',
        ],
        exclusionKeywords: ['fuel cell', 'battery separator', 'lithium'],
        classificationReference:
          'Official CPC Scheme: B01D67 (Processes specially adapted for manufacturing semi-permeable membranes), B01D69 (Semi-permeable membranes characterised by form/structure/properties), B01D71 (Semi-permeable membranes characterised by the material).',
        mappingMethodology:
          'Classification-first CPC prefix match (B01D67/, B01D69/, B01D71/) refined with water-filtration title/abstract keywords and exclusion of battery/fuel-cell separator membranes.',
        mappingConfidence: 'High',
        mappingLimitations:
          'B01D67–71 covers general semi-permeable membranes including gas and biomedical separation; English title/abstract keyword filtering reduces non-water noise but may omit non-English records lacking English abstracts.',
      },
      {
        domainId: 'LIVE-TD-WATER',
        domainName: 'Water treatment',
        clusterId: 'LIVE-TC-WATER-DESAL',
        clusterName: 'Desalination technologies',
        cpcCodes: ['C02F1/04', 'C02F1/14', 'C02F1/44', 'B01D61/02'],
        ipcCodes: ['C02F1/04', 'C02F1/44', 'B01D61/02'],
        wipoTechnologyField: 'Environmental technology (WIPO IPC concordance)',
        searchKeywords: ['desalination', 'seawater', 'brackish', 'brine', 'saline'],
        exclusionKeywords: [],
        classificationReference:
          'Official CPC Scheme: C02F1/04 (Treatment of water by distillation/evaporation), C02F1/14 (Solar distillation), C02F1/44 (Treatment of water by dialysis, osmosis or reverse osmosis), B01D61/02 (Reverse osmosis).',
        mappingMethodology:
          'CPC subclass/group filtering in C02F1/04, C02F1/14, C02F1/44, and B01D61/02 paired with desalination/seawater/brine application keywords.',
        mappingConfidence: 'High',
        mappingLimitations:
          'C02F1/44 overlaps with membrane separation families in B01D67–71; thermal and membrane desalination sub-methods are aggregated at cluster level.',
      },
    ],
  },
  {
    domainId: 'LIVE-TD-STORAGE',
    domainName: 'Energy storage',
    aliases: [
      'energy storage',
      'battery',
      'batteries',
      'lithium ion',
      'lithium-ion',
      'solid state battery',
      'solid-state',
      'grid storage',
    ],
    scopeSummary:
      'Electrochemical battery storage, solid-state electrolyte architectures, and utility-scale storage systems classified under CPC H01M and Y02E60/10.',
    defaultMegatrendId: 'ZI-MT01',
    defaultSubtrendId: 'ZI-ST02',
    defaultMarketNeedName: 'High-density, safe, and grid-scale energy storage',
    overlapDisclosure:
      'Solid-state lithium battery filings often carry both H01M10/0525 and H01M10/0562 codes. Unique domain totals are tracked separately from individual cluster sums.',
    clusters: [
      {
        domainId: 'LIVE-TD-STORAGE',
        domainName: 'Energy storage',
        clusterId: 'LIVE-TC-STOR-LIION',
        clusterName: 'Lithium-ion battery systems',
        cpcCodes: ['H01M10/0525', 'H01M10/052', 'H01M4/13'],
        ipcCodes: ['H01M10/0525', 'H01M10/052'],
        wipoTechnologyField: 'Electrical machinery, apparatus, energy (WIPO IPC concordance)',
        searchKeywords: ['lithium', 'battery', 'cathode', 'anode', 'secondary cell'],
        exclusionKeywords: ['solid-state electrolyte', 'solid electrolyte'],
        classificationReference:
          'Official CPC Scheme: H01M10/0525 (Rocking-chair or lithium-ion accumulators), H01M10/052 (Li-accumulators), H01M4/13 (Electrodes for accumulators with non-aqueous electrolyte).',
        mappingMethodology:
          'Official CPC H01M10/0525 and H01M4/13 grouping with exclusion keywords to reduce overlap with solid-state electrolyte families.',
        mappingConfidence: 'High',
        mappingLimitations:
          'Broad lithium-ion filing volume includes consumer electronics alongside EV and stationary grid applications.',
      },
      {
        domainId: 'LIVE-TD-STORAGE',
        domainName: 'Energy storage',
        clusterId: 'LIVE-TC-STOR-SOLID',
        clusterName: 'Solid-state batteries',
        cpcCodes: ['H01M10/0562', 'H01M10/0565'],
        ipcCodes: ['H01M10/0562', 'H01M10/0565'],
        wipoTechnologyField: 'Electrical machinery, apparatus, energy (WIPO IPC concordance)',
        searchKeywords: ['solid-state', 'solid electrolyte', 'sulfide', 'oxide electrolyte', 'garnet'],
        exclusionKeywords: [],
        classificationReference:
          'Official CPC Scheme: H01M10/0562 (Solid materials as electrolytes for Li-accumulators), H01M10/0565 (Polymeric materials as electrolytes).',
        mappingMethodology:
          'Direct official CPC classification for solid inorganic and polymeric electrolytes in lithium secondary cells.',
        mappingConfidence: 'High',
        mappingLimitations:
          'H01M10/0565 includes gel-polymer electrolytes; some early solid-state disclosures may be indexed only under parent H01M10/056.',
      },
    ],
  },
  {
    domainId: 'LIVE-TD-HYDROGEN',
    domainName: 'Green hydrogen & electrolysis',
    aliases: [
      'hydrogen',
      'green hydrogen',
      'electrolysis',
      'electrolyzer',
      'electrolyser',
      'fuel cell',
    ],
    scopeSummary:
      'Water electrolysis for low-carbon hydrogen production and electrochemical fuel-cell conversion classified under CPC C25B and H01M8.',
    defaultMegatrendId: 'ZI-MT01',
    defaultSubtrendId: 'ZI-ST02',
    defaultMarketNeedName: 'Industrial decarbonisation via clean hydrogen production',
    overlapDisclosure:
      'Reversible solid-oxide systems may be dual-classified across C25B and H01M8; overlap is disclosed explicitly.',
    clusters: [
      {
        domainId: 'LIVE-TD-HYDROGEN',
        domainName: 'Green hydrogen & electrolysis',
        clusterId: 'LIVE-TC-H2-ELEC',
        clusterName: 'Water electrolysis systems',
        cpcCodes: ['C25B1/04', 'C25B9/', 'C25B11/'],
        ipcCodes: ['C25B1/04', 'C25B9/'],
        wipoTechnologyField: 'Chemical engineering / Materials, metallurgy (WIPO IPC concordance)',
        searchKeywords: ['hydrogen', 'electrolysis', 'electrolyzer', 'electrolyser', 'pem', 'alkaline'],
        exclusionKeywords: [],
        classificationReference:
          'Official CPC Scheme: C25B1/04 (Electrolytic production of hydrogen or oxygen by electrolysis of water), C25B9 (Cells or assemblies of cells), C25B11 (Electrodes).',
        mappingMethodology:
          'Official CPC C25B1/04 core class supplemented with electrolysis cell/electrode classes refined by hydrogen keywords.',
        mappingConfidence: 'High',
        mappingLimitations:
          'C25B9 and C25B11 include chlor-alkali and other electrochemical cells when not tightly filtered by hydrogen keywords.',
      },
      {
        domainId: 'LIVE-TD-HYDROGEN',
        domainName: 'Green hydrogen & electrolysis',
        clusterId: 'LIVE-TC-H2-FC',
        clusterName: 'Hydrogen fuel cells',
        cpcCodes: ['H01M8/04', 'H01M8/10', 'H01M8/12'],
        ipcCodes: ['H01M8/04', 'H01M8/10', 'H01M8/12'],
        wipoTechnologyField: 'Electrical machinery, apparatus, energy (WIPO IPC concordance)',
        searchKeywords: ['fuel cell', 'hydrogen', 'proton exchange', 'solid oxide'],
        exclusionKeywords: [],
        classificationReference:
          'Official CPC Scheme: H01M8/04 (Auxiliary processes for fuel cells), H01M8/10 (Fuel cells with solid polymeric electrolytes), H01M8/12 (Fuel cells with solid oxide electrolytes).',
        mappingMethodology:
          'Official CPC H01M8 subclass grouping for PEM and solid-oxide fuel cells.',
        mappingConfidence: 'High',
        mappingLimitations:
          'Includes both stationary and mobility fuel-cell architectures.',
      },
    ],
  },
];

export function findCuratedDomainBlueprint(query: string): CuratedDomainBlueprint | null {
  const normalized = query.toLowerCase().trim();
  if (!normalized) return null;

  for (const bp of CURATED_DOMAIN_BLUEPRINTS) {
    if (
      bp.domainName.toLowerCase() === normalized ||
      bp.aliases.some((alias) => normalized.includes(alias) || alias.includes(normalized))
    ) {
      return bp;
    }
    if (
      bp.clusters.some(
        (c) =>
          c.clusterName.toLowerCase().includes(normalized) ||
          normalized.includes(c.clusterName.toLowerCase())
      )
    ) {
      return bp;
    }
  }
  return null;
}
