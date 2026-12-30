import { useMemo, useState } from "react";
import { FileSpreadsheet, ShieldCheck, X } from "lucide-react";
import {
  CsvFormatError,
  detectPeopleColumns,
  inspectPeopleRows,
  importPeopleRows,
  type CsvImportResult,
  type PeopleColumnKey,
  type PeopleColumnMapping,
} from "../lib/csvImport";
import type { WorkbookSheet } from "../lib/xlsxImport";
import { qualificationColumnLabel } from "../lib/qualifications";
import { Modal } from "./Modal";

const FIELDS: Array<{ key: PeopleColumnKey; label: string; required?: boolean }> = [
  { key: "name", label: "Nom complet" },
  { key: "givenName", label: "Prénom(s)" },
  { key: "familyName", label: "Nom de famille" },
  { key: "role", label: "Poste" },
  { key: "entity", label: "Entité" },
  { key: "department", label: "Pôle / service" },
  { key: "email", label: "E-mail" },
  { key: "phone", label: "Téléphone" },
  { key: "manager", label: "Responsable" },
  { key: "id", label: "Identifiant" },
  { key: "managerId", label: "Identifiant responsable" },
];

interface SpreadsheetImportDialogProps {
  fileName: string;
  sheets: WorkbookSheet[];
  themeMode: "light" | "dark";
  updating?: boolean;
  onCancel: () => void;
  onConfirm: (result: CsvImportResult, clearEmpty: boolean, matchNames: boolean) => void;
}

export function SpreadsheetImportDialog({
  fileName,
  sheets,
  themeMode,
  updating = false,
  onCancel,
  onConfirm,
}: SpreadsheetImportDialogProps) {
  const [sheetIndex, setSheetIndex] = useState(0);
  const [headerRow, setHeaderRow] = useState(sheets[0]?.suggestedHeaderRow ?? 0);
  const [mapping, setMapping] = useState<PeopleColumnMapping>(sheets[0]?.suggestedMapping ?? {});
  const [error, setError] = useState<string | null>(null);
  const [clearEmpty, setClearEmpty] = useState(false);
  const [matchNames, setMatchNames] = useState(false);
  const [columnChoices, setColumnChoices] = useState<Record<number, boolean>>({});
  const sheet = sheets[sheetIndex];
  const header = sheet?.rows[headerRow] ?? [];
  const missingName = mapping.name === undefined && mapping.givenName === undefined && mapping.familyName === undefined;
  const issues = useMemo(() => sheet && !missingName ? inspectPeopleRows(sheet.rows, mapping, headerRow) : [], [sheet, mapping, headerRow, missingName]);
  const preview = useMemo(() => sheet?.rows.slice(headerRow + 1, headerRow + 5) ?? [], [sheet, headerRow]);

  const qualificationColumns = Object.fromEntries(header.flatMap((label, index) => {
    const suggested = qualificationColumnLabel(label);
    if (Object.values(mapping).includes(index) || !(columnChoices[index] ?? Boolean(suggested))) return [];
    return [[index, suggested ?? (label.trim() || `Colonne ${index + 1}`)]];
  }));

  const selectSheet = (index: number) => {
    const next = sheets[index];
    setColumnChoices({});
    setSheetIndex(index);
    setHeaderRow(next.suggestedHeaderRow);
    setMapping(next.suggestedMapping);
    setError(null);
  };

  const selectHeader = (index: number) => {
    setColumnChoices({});
    setHeaderRow(index);
    setMapping(detectPeopleColumns(sheet.rows[index] ?? []));
    setError(null);
  };

  const mapField = (key: PeopleColumnKey, raw: string) => {
    const index = raw === "" ? undefined : Number(raw);
    setMapping((current) => {
      const next = { ...current };
      for (const field of FIELDS) {
        if (field.key !== key && next[field.key] === index) delete next[field.key];
      }
      if (index === undefined) delete next[key];
      else next[key] = index;
      return next;
    });
    setError(null);
  };

  const confirm = () => {
    try {
      onConfirm(importPeopleRows(sheet.rows, mapping, headerRow, qualificationColumns), clearEmpty, matchNames);
    } catch (err) {
      setError(err instanceof CsvFormatError ? err.message : "Impossible de lire cette feuille.");
    }
  };

  const panel = themeMode === "dark"
    ? "border-zinc-800 bg-zinc-950 text-zinc-100"
    : "border-zinc-200 bg-white text-zinc-900";
  const input = themeMode === "dark"
    ? "border-zinc-800 bg-zinc-900 text-zinc-100"
    : "border-zinc-200 bg-white text-zinc-800";

  return (
    <Modal titleId="xlsx-title" onCancel={onCancel} className={`max-w-3xl ${panel}`}>
        <header className="flex items-start justify-between border-b border-zinc-200/70 px-6 py-5 dark:border-zinc-800">
          <div className="flex gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
              <FileSpreadsheet className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h2 id="xlsx-title" className="text-base font-bold">{updating ? "Préparer la mise à jour" : "Préparer la liste"}</h2>
              <p className="mt-1 break-all text-xs text-zinc-500">{fileName}</p>
            </div>
          </div>
          <button type="button" aria-label="Annuler la préparation" onClick={onCancel} className="shrink-0 rounded-lg p-2 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800">
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="overflow-y-auto px-6 py-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs font-semibold">
              Feuille
              <select value={sheetIndex} onChange={(event) => selectSheet(Number(event.target.value))} className={`mt-1.5 w-full rounded-xl border px-3 py-2 ${input}`}>
                {sheets.map((item, index) => <option key={`${item.name}-${index}`} value={index}>{item.name}</option>)}
              </select>
            </label>
            <label className="text-xs font-semibold">
              Ligne d’en-tête
              <input type="number" min={1} max={Math.max(1, sheet.rows.length)} value={headerRow + 1} onChange={(event) => {
                const row = Number(event.target.value);
                if (Number.isInteger(row) && row >= 1 && row <= sheet.rows.length) selectHeader(row - 1);
              }} className={`mt-1.5 w-full rounded-xl border px-3 py-2 ${input}`} />
            </label>
          </div>

          {missingName && <p role="alert" className="mt-3 text-sm">Associez une colonne de nom ou de prénom.</p>}
          {issues.length === 1 && <p role="status" className="mt-3 text-xs text-amber-800 dark:text-amber-200">{issues[0]}</p>}
          {issues.length > 1 && <details className="mt-3 text-xs text-amber-800 dark:text-amber-200">
            <summary className="cursor-pointer font-semibold">À vérifier ({issues.length}) · {issues[0]}</summary>
            <ul className="mt-1 max-h-32 overflow-auto">{issues.slice(1).map(issue => <li key={issue}>{issue}</li>)}</ul>
          </details>}
          <details key={sheetIndex + "-" + headerRow} open={missingName || undefined} className="mt-5">
            <summary className="cursor-pointer text-sm font-semibold">Correspondance des colonnes · {Object.keys(mapping).length} associées</summary>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {FIELDS.map((field) => (
                <label key={field.key} className="flex min-w-0 flex-col gap-1 text-xs font-medium">
                  <span>{field.label}{field.required ? " *" : ""}</span>
                  <select aria-label={`Colonne ${field.label}`} value={mapping[field.key] ?? ""} onChange={(event) => mapField(field.key, event.target.value)} className={`w-full min-w-0 rounded-lg border px-2 py-1.5 ${input}`}>
                    <option value="">Non utilisée</option>
                    {header.map((cell, index) => <option key={index} value={index}>{cell || `Colonne ${index + 1}`}</option>)}
                  </select>
                </label>
              ))}
            </div>
          </details>

          <details className="mt-5 border-y border-zinc-500/20 py-3 text-sm">
            <summary className="cursor-pointer font-semibold">Colonnes d’habilitation · {Object.keys(qualificationColumns).length}</summary>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {header.map((label, index) => !Object.values(mapping).includes(index) && <label key={index} className="flex items-start gap-2">
                <input type="checkbox" className="mt-1" checked={index in qualificationColumns} onChange={(event) => setColumnChoices({ ...columnChoices, [index]: event.target.checked })} />
                <span className="min-w-0 break-words">{qualificationColumnLabel(label) ?? (label || `Colonne ${index + 1}`)}</span>
              </label>)}
            </div>
          </details>

          {updating && <section className="mt-4 space-y-3 text-xs">
            <p>Reconnaissance par identifiant de fiche, sinon par e-mail unique. Les personnes absentes de la liste sont conservées. Les identifiants des responsables priment sur leurs noms.</p>
            <label className="flex items-start gap-2"><input type="checkbox" checked={matchNames} onChange={(event) => setMatchNames(event.target.checked)} /><span>Pour les lignes sans e-mail ni identifiant, rapprocher par nom complet unique. Les noms ambigus ou inconnus sont ignorés.</span></label>
            {!matchNames && mapping.email === undefined && mapping.id === undefined && <p role="alert" className="font-semibold text-amber-800 dark:text-amber-200">Associez une colonne « E-mail » ou « Identifiant » pour reconnaître les fiches.</p>}
            <label className="flex items-start gap-2"><input type="checkbox" checked={clearEmpty} onChange={(event) => setClearEmpty(event.target.checked)} className="mt-0.5 accent-primary-700" /><span>Effacer les données correspondant aux cellules vides, responsable compris. Vérifiez les suppressions dans l’aperçu.</span></label>
            {!clearEmpty && <p>Par défaut, les cellules vides conservent les valeurs actuelles.</p>}
            {clearEmpty && mapping.managerId !== undefined && mapping.manager !== undefined && <p>Pour retirer un responsable, videz les deux cellules « Responsable » et « Identifiant responsable ».</p>}
          </section>}

          <section className="mt-5 overflow-hidden border-y border-zinc-500/20">
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-[11px]">
                <thead className="bg-zinc-100 dark:bg-zinc-900"><tr>{header.map((cell, index) => <th key={index} className="whitespace-nowrap px-3 py-2 font-bold">{cell || `Colonne ${index + 1}`}</th>)}</tr></thead>
                <tbody>{preview.map((row, rowIndex) => <tr key={rowIndex} className="border-t border-zinc-100 dark:border-zinc-900">{header.map((_, index) => <td key={index} className="max-w-48 truncate px-3 py-2">{row[index]}</td>)}</tr>)}</tbody>
              </table>
            </div>
          </section>

          <div className="mt-4 flex items-start gap-2 rounded-xl bg-emerald-50 px-3.5 py-3 text-xs text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
            <p><b>Lecture locale.</b> Le fichier ne quitte jamais cet appareil.</p>
          </div>
          {error && <p role="alert" className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-950/40 dark:text-red-300">{error}</p>}
        </div>

        <footer className="flex justify-end gap-2 border-t border-zinc-200/70 px-6 py-4 dark:border-zinc-800">
          <button type="button" onClick={onCancel} className="h-9 rounded-lg px-4 text-xs font-semibold text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800">Annuler</button>
          <button type="button" onClick={confirm} disabled={(mapping.name === undefined && mapping.givenName === undefined && mapping.familyName === undefined) || (updating && !matchNames && mapping.email === undefined && mapping.id === undefined)} className="h-9 rounded-lg bg-primary-700 px-4 text-xs font-semibold text-white disabled:opacity-40">Vérifier {updating ? "les changements" : "la liste"}</button>
        </footer>
    </Modal>
  );
}
