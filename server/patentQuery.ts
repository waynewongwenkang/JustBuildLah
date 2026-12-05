import { sanitizeClassificationCodes } from '../src/data/classificationMappings';
import type {
  CompletenessStatus,
  PatentTimeSeriesPoint,
  TechnologyClassificationMapping,
} from '../src/types/foresight';

export const BIGQUERY_PATENTS_TABLE = 'patents-public-data.patents.publications';

export interface ParameterizedPatentQuery {
  query: string;
  params: Record<string, string | number>;
  validatedCpcCodes: string[];
  validatedIpcCodes: string[];
  rejectedCodes: string[];
}

function escapeRegexLiteral(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildPrefixRegex(codes: string[]): string {
  if (codes.length === 0) return '^$';
  const escaped = codes.map((c) => escapeRegexLiteral(c));
  return `^(${escaped.join('|')})`;
}

function buildKeywordRegex(keywords: string[]): string {
  const cleaned = keywords
    .map((k) => k.trim().toLowerCase())
    .filter((k) => k.length >= 2 && k.length <= 64);
  if (cleaned.length === 0) return '';
  return `\\b(${cleaned.map(escapeRegexLiteral).join('|')})\\b`;
}

/**
 * Builds a deterministic, parameterized BigQuery SQL query for annual deduplicated
 * simple patent family counts based on earliest valid family priority year (P05.3).
 * Never executes unrestricted AI-generated SQL.
 */
export function buildClusterAnnualPatentQuery(
  mapping: TechnologyClassificationMapping,
  startYear: number,
  endYear: number
): ParameterizedPatentQuery {
  const safeStart = Math.max(1990, Math.min(2030, Math.trunc(startYear)));
  const safeEnd = Math.max(safeStart, Math.min(2030, Math.trunc(endYear)));

  const cpcCheck = sanitizeClassificationCodes(mapping.cpcCodes);
  const ipcCheck = sanitizeClassificationCodes(mapping.ipcCodes);

  if (cpcCheck.valid.length === 0 && ipcCheck.valid.length === 0) {
    throw new Error(
      `No valid official CPC or IPC classification codes available for cluster "${mapping.clusterName}".`
    );
  }

  const cpcRegex = buildPrefixRegex(cpcCheck.valid);
  const ipcRegex = buildPrefixRegex(ipcCheck.valid);
  const includeKeywordRegex = buildKeywordRegex(mapping.searchKeywords);
  const excludeKeywordRegex = buildKeywordRegex(mapping.exclusionKeywords);

  const classConditions: string[] = [];
  if (cpcCheck.valid.length > 0) {
    classConditions.push(`EXISTS (
      SELECT 1
      FROM UNNEST(p.cpc) AS c
      WHERE REGEXP_CONTAINS(REPLACE(c.code, ' ', ''), @cpcRegex)
    )`);
  }
  if (ipcCheck.valid.length > 0) {
    classConditions.push(`EXISTS (
      SELECT 1
      FROM UNNEST(p.ipc) AS i
      WHERE REGEXP_CONTAINS(REPLACE(i.code, ' ', ''), @ipcRegex)
    )`);
  }

  const keywordClauses: string[] = [];
  if (includeKeywordRegex) {
    keywordClauses.push(`AND (
      EXISTS (
        SELECT 1 FROM UNNEST(p.title_localized) AS t
        WHERE REGEXP_CONTAINS(LOWER(t.text), @includeKeywordRegex)
      )
      OR EXISTS (
        SELECT 1 FROM UNNEST(p.abstract_localized) AS a
        WHERE REGEXP_CONTAINS(LOWER(a.text), @includeKeywordRegex)
      )
    )`);
  }
  if (excludeKeywordRegex) {
    keywordClauses.push(`AND NOT EXISTS (
      SELECT 1 FROM UNNEST(p.title_localized) AS t
      WHERE REGEXP_CONTAINS(LOWER(t.text), @excludeKeywordRegex)
    )`);
  }

  const query = `
WITH matched_families AS (
  SELECT DISTINCT p.family_id
  FROM \`${BIGQUERY_PATENTS_TABLE}\` AS p
  WHERE p.family_id IS NOT NULL
    AND p.family_id != ''
    AND (${classConditions.join(' OR ')})
    ${keywordClauses.join('\n    ')}
),

family_dates AS (
  SELECT
    p.family_id,
    MIN(p.priority_date) AS earliest_priority_date
  FROM \`${BIGQUERY_PATENTS_TABLE}\` AS p
  INNER JOIN matched_families AS f
    ON p.family_id = f.family_id
  WHERE p.priority_date > 0
  GROUP BY p.family_id
),

annual_activity AS (
  SELECT
    EXTRACT(
      YEAR FROM SAFE.PARSE_DATE(
        '%Y%m%d',
        CAST(earliest_priority_date AS STRING)
      )
    ) AS priority_year,
    COUNT(*) AS patent_family_count
  FROM family_dates
  GROUP BY priority_year
)

SELECT
  priority_year,
  patent_family_count
FROM annual_activity
WHERE priority_year BETWEEN @startYear AND @endYear
ORDER BY priority_year;
`.trim();

  const params: Record<string, string | number> = {
    startYear: safeStart,
    endYear: safeEnd,
  };
  if (cpcCheck.valid.length > 0) params.cpcRegex = cpcRegex;
  if (ipcCheck.valid.length > 0) params.ipcRegex = ipcRegex;
  if (includeKeywordRegex) params.includeKeywordRegex = includeKeywordRegex;
  if (excludeKeywordRegex) params.excludeKeywordRegex = excludeKeywordRegex;

  return {
    query,
    params,
    validatedCpcCodes: cpcCheck.valid,
    validatedIpcCodes: ipcCheck.valid,
    rejectedCodes: [...cpcCheck.rejected, ...ipcCheck.rejected],
  };
}

/**
 * Builds a deterministic parameterized BigQuery query for representative patent publications
 * belonging to the matched cluster families (P05.3).
 */
export function buildRepresentativePublicationsQuery(
  mapping: TechnologyClassificationMapping,
  startYear: number,
  endYear: number,
  limit = 6
): ParameterizedPatentQuery {
  const base = buildClusterAnnualPatentQuery(mapping, startYear, endYear);
  const safeLimit = Math.max(1, Math.min(15, Math.trunc(limit)));

  const cpcClause =
    base.validatedCpcCodes.length > 0
      ? `EXISTS (SELECT 1 FROM UNNEST(p.cpc) AS c WHERE REGEXP_CONTAINS(REPLACE(c.code, ' ', ''), @cpcRegex))`
      : '';
  const ipcClause =
    base.validatedIpcCodes.length > 0
      ? `EXISTS (SELECT 1 FROM UNNEST(p.ipc) AS i WHERE REGEXP_CONTAINS(REPLACE(i.code, ' ', ''), @ipcRegex))`
      : '';
  const classUnion = [cpcClause, ipcClause].filter(Boolean).join(' OR ');

  const query = `
SELECT
  p.publication_number,
  p.family_id,
  CAST(p.priority_date AS STRING) AS priority_date,
  p.country_code,
  (SELECT t.text FROM UNNEST(p.title_localized) AS t WHERE t.language = 'en' LIMIT 1) AS title_en,
  ARRAY(SELECT a.name FROM UNNEST(p.assignee_harmonized) AS a WHERE a.name IS NOT NULL LIMIT 3) AS assignees
FROM \`${BIGQUERY_PATENTS_TABLE}\` AS p
WHERE p.family_id IS NOT NULL
  AND p.family_id != ''
  AND p.priority_date > 0
  AND EXTRACT(YEAR FROM SAFE.PARSE_DATE('%Y%m%d', CAST(p.priority_date AS STRING))) BETWEEN @startYear AND @endYear
  AND (${classUnion})
QUALIFY ROW_NUMBER() OVER (PARTITION BY p.family_id ORDER BY p.priority_date DESC, p.publication_number ASC) = 1
ORDER BY p.priority_date DESC
LIMIT ${safeLimit};
`.trim();

  return {
    ...base,
    query,
  };
}

/**
 * Classifies patent priority-year completeness accounting for the standard ~18-month
 * international patent publication delay (P05.3).
 * Never fills missing years with zero unless zero activity was verified.
 */
export function classifyPriorityYearCompleteness(
  year: number,
  referenceYear = 2026
): { completeness: CompletenessStatus; completenessNote?: string } {
  if (year >= referenceYear - 1) {
    return {
      completeness: 'materially_incomplete',
      completenessNote: `${year} priority-year counts are materially incomplete due to 18-month patent publication lag and are excluded from CAGR calculations.`,
    };
  }
  if (year === referenceYear - 2) {
    return {
      completeness: 'potentially_incomplete',
      completenessNote: `${year} priority-year counts may be partially incomplete due to late national-phase and PCT publication lag.`,
    };
  }
  return { completeness: 'complete' };
}

export function mapBigQueryRowsToSeries(
  rows: Array<{ priority_year: number | string; patent_family_count: number | string }>,
  referenceYear = 2026
): PatentTimeSeriesPoint[] {
  return rows
    .map((row): PatentTimeSeriesPoint | null => {
      const year = Number(row.priority_year);
      const familyCount = Number(row.patent_family_count);
      if (!Number.isFinite(year) || !Number.isFinite(familyCount) || familyCount < 0) {
        return null;
      }
      const { completeness, completenessNote } = classifyPriorityYearCompleteness(
        year,
        referenceYear
      );
      return {
        year: Math.trunc(year),
        familyCount: Math.trunc(familyCount),
        completeness,
        ...(completenessNote ? { completenessNote } : {}),
      };
    })
    .filter((pt): pt is PatentTimeSeriesPoint => pt !== null)
    .sort((a, b) => a.year - b.year);
}
