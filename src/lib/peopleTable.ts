import { CsvFormatError, detectPeopleColumns, parseCsv, type PeopleColumnMapping } from "./csvImport";

import { flattenQualificationMatrix } from "./qualifications";

export interface PeopleSheet {
  name: string;
  rows: string[][];
  suggestedHeaderRow: number;
  suggestedMapping: PeopleColumnMapping;
}

export function preparePeopleSheet(name: string, rows: string[][]): PeopleSheet {
  rows = flattenQualificationMatrix(rows);
  let suggestedHeaderRow = 0;
  let suggestedMapping: PeopleColumnMapping = {};
  let bestScore = -1;
  rows.forEach((row, index) => {
    const mapping = detectPeopleColumns(row);
    const score = Object.keys(mapping).length + (mapping.name !== undefined || mapping.givenName !== undefined || mapping.familyName !== undefined ? 10 : 0);
    if (score > bestScore) {
      bestScore = score;
      suggestedHeaderRow = index;
      suggestedMapping = mapping;
    }
  });
  return { name, rows, suggestedHeaderRow, suggestedMapping };
}

/** Essaie les séparateurs sur de vraies cellules CSV, y compris les champs cités. */
export function preparePeopleCsv(text: string): PeopleSheet {
  const clean = text.replace(/^\uFEFF/, "");
  if (!clean.trim()) throw new CsvFormatError("Le fichier CSV est vide.");
  const candidates = [";", ",", "\t"].map((delimiter) => preparePeopleSheet("Liste CSV", parseCsv(clean, delimiter, true)));
  return candidates.sort((a, b) => {
    const score = (sheet: PeopleSheet) => Object.keys(sheet.suggestedMapping).length + (["name", "givenName", "familyName"].some((key) => key in sheet.suggestedMapping) ? 10 : 0);
    return score(b) - score(a);
  })[0];
}
