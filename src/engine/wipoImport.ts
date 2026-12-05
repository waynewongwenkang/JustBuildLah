import * as XLSX from 'xlsx';
import type { PatentTimeSeriesPoint, WipoImportedDataset } from '../types/foresight';

function detectMeasurementUnit(
  headers: string[],
  rawTextSample: string
): WipoImportedDataset['measurementUnit'] {
  const combined = `${headers.join(' ')} ${rawTextSample}`.toLowerCase();
  if (combined.includes('patent famil') || combined.includes('simple famil')) {
    return 'patent_families';
  }
  if (combined.includes('grant')) {
    return 'grants';
  }
  if (combined.includes('publication')) {
    return 'publications';
  }
  if (combined.includes('application') || combined.includes('filing')) {
    return 'applications';
  }
  return 'unknown';
}

function buildUnitWarning(unit: WipoImportedDataset['measurementUnit']): string {
  switch (unit) {
    case 'patent_families':
      return 'File labels counts as patent families. Confirm deduplication methodology before comparing against BigQuery simple patent families.';
    case 'applications':
      return 'WIPO IP Statistics reports patent applications, NOT deduplicated patent families. Application counts cannot be treated as equivalent to deduplicated family counts.';
    case 'publications':
      return 'File reports patent publications, NOT deduplicated patent families. Multiple jurisdictional publications can correspond to a single invention family.';
    case 'grants':
      return 'File reports patent grants, NOT deduplicated patent families or priority-year filings.';
    default:
      return 'Measurement unit could not be confirmed from file headers. Do not equate counts with deduplicated patent families without verifying WIPO metadata.';
  }
}

function parseNumericCell(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
    return Math.round(value);
  }
  if (typeof value === 'string') {
    const cleaned = value.replace(/[,\s]/g, '').trim();
    if (!cleaned || cleaned === '-' || cleaned === '..' || cleaned.toLowerCase() === 'n/a') {
      return null;
    }
    const parsed = Number(cleaned);
    if (Number.isFinite(parsed) && parsed >= 0) {
      return Math.round(parsed);
    }
  }
  return null;
}

/**
 * Parses a downloaded WIPO IP Statistics CSV or Excel workbook buffer (DS06 fallback).
 * Supports both wide format (Field column + year columns like 2011..2025)
 * and long format (Technology Field, Year, Count columns).
 * Never invents missing years as zero or fabricates cluster granularity.
 */
export function parseWipoDatasetBuffer(
  buffer: Buffer | Uint8Array | string,
  fileName: string
): WipoImportedDataset {
  const workbook =
    typeof buffer === 'string'
      ? XLSX.read(buffer, { type: 'string' })
      : XLSX.read(buffer, { type: 'buffer' });

  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('Uploaded file contains no readable worksheets.');
  }

  const sheet = workbook.Sheets[firstSheetName];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
    raw: true,
  });

  if (rows.length === 0) {
    throw new Error('Uploaded WIPO file contains no data rows.');
  }

  const detectedColumns = Object.keys(rows[0] ?? {});
  const sampleText = rows
    .slice(0, 5)
    .map((r) => Object.values(r).join(' '))
    .join(' ');

  const measurementUnit = detectMeasurementUnit(detectedColumns, sampleText);
  const unitWarning = buildUnitWarning(measurementUnit);

  // Detect wide format: multiple columns matching 4-digit years (1990..2030)
  const yearColumns = detectedColumns
    .map((col) => {
      const m = col.trim().match(/^(19\d{2}|20\d{2})$/);
      return m ? { col, year: Number(m[1]) } : null;
    })
    .filter((entry): entry is { col: string; year: number } => entry !== null)
    .sort((a, b) => a.year - b.year);

  const fieldCol =
    detectedColumns.find((c) =>
      /(field|technology|domain|sector|ipc|cpc|cluster|indicator|office)/i.test(c)
    ) ?? detectedColumns[0];

  const fieldSeriesMap = new Map<string, Map<number, number>>();
  const coverageYearSet = new Set<number>();

  if (yearColumns.length >= 2) {
    // Wide format
    for (const row of rows) {
      const rawField = String(row[fieldCol] ?? '').trim();
      if (!rawField) continue;
      const yearMap = fieldSeriesMap.get(rawField) ?? new Map<number, number>();
      for (const { col, year } of yearColumns) {
        const count = parseNumericCell(row[col]);
        if (count !== null) {
          yearMap.set(year, (yearMap.get(year) ?? 0) + count);
          coverageYearSet.add(year);
        }
      }
      if (yearMap.size > 0) {
        fieldSeriesMap.set(rawField, yearMap);
      }
    }
  } else {
    // Long format (Field, Year, Count/Value)
    const yearCol = detectedColumns.find((c) => /year/i.test(c));
    const countCol = detectedColumns.find((c) =>
      /(count|total|value|application|publication|grant|famil)/i.test(c)
    );
    if (!yearCol || !countCol) {
      throw new Error(
        'Could not locate year columns (e.g., 2011–2025) or Year + Count columns in the uploaded WIPO file.'
      );
    }

    for (const row of rows) {
      const rawField = String(row[fieldCol] ?? 'Unspecified technology field').trim();
      const year = parseNumericCell(row[yearCol]);
      const count = parseNumericCell(row[countCol]);
      if (year === null || year < 1980 || year > 2035 || count === null) continue;
      const yearMap = fieldSeriesMap.get(rawField) ?? new Map<number, number>();
      yearMap.set(year, (yearMap.get(year) ?? 0) + count);
      fieldSeriesMap.set(rawField, yearMap);
      coverageYearSet.add(year);
    }
  }

  const coverageYears = Array.from(coverageYearSet).sort((a, b) => a - b);
  if (fieldSeriesMap.size === 0 || coverageYears.length === 0) {
    throw new Error(
      'No valid numeric annual observations were found in the uploaded WIPO file.'
    );
  }

  const hasClusterHint = detectedColumns.some((c) => /(cluster|cpc)/i.test(c));
  const technologyGranularity: WipoImportedDataset['technologyGranularity'] = hasClusterHint
    ? 'cluster_level'
    : 'broad_field_only';

  const granularityWarning =
    technologyGranularity === 'broad_field_only'
      ? 'WIPO IP Statistics provides broad technology-field aggregates only. Cluster-level S02 treemap and cluster momentum remain Unavailable rather than inventing cluster-level splits.'
      : 'File includes cluster/CPC column metadata; verify deduplication and mapping definitions before interpreting cluster totals.';

  const fields = Array.from(fieldSeriesMap.entries()).map(([technologyField, yearMap]) => {
    const series: PatentTimeSeriesPoint[] = Array.from(yearMap.entries())
      .sort(([a], [b]) => a - b)
      .map(([year, familyCount]) => ({
        year,
        familyCount,
        completeness: year >= 2024 ? 'potentially_incomplete' : 'complete',
        completenessNote:
          year >= 2024
            ? 'Recent WIPO reporting year may be provisional due to filing/publication reporting lag.'
            : undefined,
      }));
    const totalCount = series.reduce((sum, pt) => sum + pt.familyCount, 0);
    return { technologyField, series, totalCount };
  });

  return {
    fileName,
    importedAt: new Date().toISOString(),
    measurementUnit,
    unitWarning,
    technologyGranularity,
    granularityWarning,
    detectedColumns,
    coverageYears,
    fields,
  };
}
