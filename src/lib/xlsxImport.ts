import { preparePeopleSheet, type PeopleSheet } from "./peopleTable";

export type WorkbookSheet = PeopleSheet;

function cellToText(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toLocaleDateString("fr-FR");
  return String(value).trim();
}

/** Lit toutes les feuilles d'un classeur XLSX, exclusivement en mémoire locale. */
export async function readPeopleWorkbook(file: File): Promise<WorkbookSheet[]> {
  const { default: readXlsxFile } = await import("read-excel-file/browser");
  const sheets = await readXlsxFile(file);
  return sheets.map((sheet) => {
    const rows = sheet.data.map((row) => row.map(cellToText));
    return preparePeopleSheet(sheet.sheet, rows);
  });
}
