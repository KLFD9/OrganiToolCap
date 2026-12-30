import { entityLabel } from "./capBrand";
import type { OrgEdge, OrgNode } from "../types/orgchart";
import { wouldCreateHierarchyCycle } from "./hierarchy";

/**
 * Import d'une liste de personnes depuis un CSV (export Excel / Google Sheets).
 *
 * Colonnes reconnues (insensible à la casse et aux accents) :
 * - nom / name / collaborateur            → obligatoire
 * - poste / rôle / fonction / title       → optionnel
 * - pôle / département / service / équipe → optionnel
 * - email / courriel / mail               → optionnel
 * - responsable / manager / n+1           → optionnel ; nom (ou email) du supérieur,
 *   utilisé pour reconstruire la hiérarchie.
 *
 * Le séparateur (`;` à la française ou `,`) est détecté automatiquement.
 */

export class CsvFormatError extends Error {}

export interface CsvImportResult {
  nodes: OrgNode[];
  edges: OrgEdge[];
  /** Avertissements non bloquants : responsable introuvable, doublons, lignes ignorées. */
  warnings: string[];
  ambiguousManagerTargets?: string[];
  unresolvedManagers?: Record<string, { reference: string; warning: string }>;
  /** Métadonnées de préparation, jamais ajoutées au fichier organigramme. */
  sourceIds?: Record<string, string>;
  sourceLines?: Record<string, number>;
  mappedFields?: PeopleColumnKey[];
  managerReferences?: Record<string, string>;
  managerSourceIds?: Record<string, string>;
  ignoredRows?: number;
  qualificationLabels?: string[];
}

export type PeopleColumnKey = "givenName" | "familyName" | "name" | "role" | "entity" | "department" | "email" | "phone" | "manager" | "id" | "managerId";
export type PeopleColumnMapping = Partial<Record<PeopleColumnKey, number>>;

/** Normalise pour comparaison : minuscules, accents retirés, espaces réduits. */
function normalize(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

const COLUMN_ALIASES: Record<PeopleColumnKey, string[]> = {
  id: ["identifiant", "id", "identifiant organitool", "matricule"],
  managerId: ["identifiant responsable", "responsable id", "manager id", "matricule manager", "matricule responsable"],
  givenName: ["prenom", "prenoms", "first name", "given name"],
  familyName: ["nom de famille", "surname", "last name", "family name"],
  name: ["nom", "name", "nom complet", "prenom nom", "nom et prenom", "nom prenom", "collaborateur", "personne"],
  role: ["poste", "role", "fonction", "title", "intitule", "intitule de poste", "intitule du poste"],
  entity: ["entite", "societe", "entreprise", "filiale", "entity", "company"],
  department: ["pole", "departement", "department", "service", "equipe", "direction", "bu"],
  email: ["email", "e-mail", "mail", "courriel", "adresse e-mail", "adresse email", "adresse mail", "email professionnel"],
  phone: ["telephone", "tel", "phone", "numero", "gsm", "mobile", "portable", "numero de telephone", "telephone professionnel", "mobile pro", "portable professionnel"],
  manager: ["responsable", "manager", "n+1", "superieur", "rattachement", "reports to", "responsable direct"],
};

/** Détecte le séparateur le plus probable sur la ligne d'en-tête. */
export function detectDelimiter(headerLine: string): "," | ";" | "\t" {
  const counts: Array<[",", number] | [";", number] | ["\t", number]> = [
    [";", (headerLine.match(/;/g) ?? []).length],
    [",", (headerLine.match(/,/g) ?? []).length],
    ["\t", (headerLine.match(/\t/g) ?? []).length],
  ];
  counts.sort((a, b) => b[1] - a[1]);
  return counts[0][1] > 0 ? counts[0][0] : ";";
}

/** Parse un CSV complet (guillemets, retours à la ligne dans les champs, CRLF) en lignes de cellules. */
export function parseCsv(text: string, delimiter: string, preserveBlankRows = false): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === delimiter) {
      row.push(cell);
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      cell = "";
      rows.push(row);
      row = [];
    } else {
      cell += char;
    }
  }
  row.push(cell);
  rows.push(row);

  // Élimine les lignes entièrement vides
  return preserveBlankRows ? rows : rows.filter((r) => r.some((c) => c.trim() !== ""));
}

export function detectPeopleColumns(header: string[]): PeopleColumnMapping {
  const mapping: PeopleColumnMapping = {};
  header.forEach((raw, index) => {
    const cell = normalize(raw);
    for (const key of Object.keys(COLUMN_ALIASES) as PeopleColumnKey[]) {
      if (mapping[key] === undefined && COLUMN_ALIASES[key].includes(cell)) {
        mapping[key] = index;
      }
    }
  });
  if (mapping.givenName !== undefined && mapping.familyName === undefined && mapping.name !== undefined && normalize(header[mapping.name]) === "nom") {
    mapping.familyName = mapping.name;
    delete mapping.name;
  }
  return mapping;
}

/** Convertit des lignes tabulaires déjà décodées (CSV ou XLSX) en organigramme. */
export function importPeopleRows(
  rows: string[][],
  columns: PeopleColumnMapping,
  headerRowIndex = 0,
  qualificationColumns: Record<number, string> = {}
): CsvImportResult {
  if (columns.name === undefined && columns.givenName === undefined && columns.familyName === undefined) {
    throw new CsvFormatError("Associez une colonne « Nom complet », « Prénom » ou « Nom de famille ».");
  }

  const dataRows = rows.slice(headerRowIndex + 1);
  if (dataRows.length === 0) {
    throw new CsvFormatError("Le tableau doit contenir au moins une personne sous la ligne d’en-tête.");
  }

  const warnings: string[] = [];
  const nodes: OrgNode[] = [];
  const sourceRows = new Map<number, { row: string[]; id: string }>();
  const byName = new Map<string, string>();
  const byEmail = new Map<string, string>();
  const duplicateNames = new Set<string>();
  const duplicateEmails = new Set<string>();
  const sourceIds: Record<string, string> = {};
  const sourceLines: Record<string, number> = {};
  const managerReferences: Record<string, string> = {};
  const managerSourceIds: Record<string, string> = {};
  const bySourceId = new Map<string, string>();
  const duplicateIds = new Set<string>();
  let ignoredRows = 0;

  const cellAt = (row: string[], index: number | undefined): string | undefined => {
    if (index === undefined) return undefined;
    const value = row[index]?.trim();
    return value ? value : undefined;
  };

  dataRows.forEach((row, dataIndex) => {
    const sourceLine = headerRowIndex + dataIndex + 2;
    const givenName = cellAt(row, columns.givenName);
    const familyName = cellAt(row, columns.familyName);
    const name = cellAt(row, columns.name) || [givenName, familyName].filter(Boolean).join(" ");
    if (!name) {
      if (row.some((cell) => cell.trim())) {
        ignoredRows += 1;
        warnings.push(`Ligne ${sourceLine} ignorée : nom manquant.`);
      }
      return;
    }
    const id = `import-${dataIndex + 1}`;
    const sourceId = cellAt(row, columns.id);
    sourceLines[id] = sourceLine;
    if (sourceId) {
      sourceIds[id] = sourceId;
      if (bySourceId.has(sourceId)) duplicateIds.add(sourceId);
      bySourceId.set(sourceId, id);
    }
    const email = cellAt(row, columns.email);
    const nameKey = normalize(name);
    if (byName.has(nameKey)) {
      duplicateNames.add(nameKey);
      warnings.push(`Doublon de nom « ${name} » : utilisez l’e-mail ou l’identifiant pour les responsables.`);
    } else {
      byName.set(nameKey, id);
    }
    if (email) {
      const emailKey = email.trim().toLowerCase();
      if (byEmail.has(emailKey)) duplicateEmails.add(emailKey);
      byEmail.set(emailKey, id);
    }

    sourceRows.set(dataIndex, { row, id });
    nodes.push({
      id,
      position: { x: 0, y: (dataIndex + 1) * 140 },
      data: {
        name,
        ...(givenName ? { givenName } : {}),
        ...(familyName ? { familyName } : {}),
        role: cellAt(row, columns.role),
        ...(columns.entity !== undefined ? { entity: entityLabel(cellAt(row, columns.entity)) } : {}),
        department: cellAt(row, columns.department),
        email,
        phone: cellAt(row, columns.phone),
        ...(() => {
          const qualifications = Object.entries(qualificationColumns).flatMap(([index, label]) => {
            const value = cellAt(row, Number(index));
            return value ? [{ label, value }] : [];
          });
          return qualifications.length ? { qualifications } : {};
        })(),
      },
    });
  });

  if (nodes.length === 0) throw new CsvFormatError("Aucune personne valide trouvée dans le fichier.");

  const edges: OrgEdge[] = [];
  const ambiguousManagerTargets: string[] = [];
  const unresolvedManagers: NonNullable<CsvImportResult["unresolvedManagers"]> = {};
  for (const [dataIndex, source] of sourceRows) {
    const managerIdReference = cellAt(source.row, columns.managerId);
    if (managerIdReference) managerSourceIds[source.id] = managerIdReference;
    const manager = managerIdReference ?? cellAt(source.row, columns.manager);
    managerReferences[source.id] = manager ?? "";
    if (!manager) continue;
    const sourceLine = headerRowIndex + dataIndex + 2;
    const byAddress = manager.includes("@");
    const key = byAddress ? manager.trim().toLowerCase() : normalize(manager);
    const managerId = managerIdReference ? bySourceId.get(managerIdReference) : byAddress ? byEmail.get(key) : byName.get(key);
    if ((managerIdReference ? duplicateIds : byAddress ? duplicateEmails : duplicateNames).has(managerIdReference ?? key)) {
      ambiguousManagerTargets.push(source.id);
      warnings.push(`Ligne ${sourceLine} : responsable « ${manager} » ambigu, rattachement ignoré.`);
      continue;
    }
    if (!managerId) {
      const warning = `Responsable « ${manager} » introuvable (ligne ${sourceLine}) : nœud laissé sans rattachement.`;
      warnings.push(warning);
      unresolvedManagers[source.id] = { reference: manager, warning };
      continue;
    }
    if (managerId === source.id) {
      warnings.push(`Ligne ${sourceLine} : une personne ne peut pas être son propre responsable.`);
      continue;
    }
    if (wouldCreateHierarchyCycle(edges, managerId, source.id)) {
      warnings.push(
        `Ligne ${sourceLine} : le rattachement à « ${manager} » créerait une boucle hiérarchique et a été ignoré.`
      );
      continue;
    }
    edges.push({ id: `import-edge-${dataIndex + 1}`, source: managerId, target: source.id });
  }

  return { nodes, edges, warnings, qualificationLabels: Object.values(qualificationColumns), sourceIds, sourceLines, managerReferences, managerSourceIds, ignoredRows, mappedFields: Object.keys(columns) as PeopleColumnKey[], ...(ambiguousManagerTargets.length ? { ambiguousManagerTargets } : {}), ...(Object.keys(unresolvedManagers).length ? { unresolvedManagers } : {}) };
}

/**
 * Convertit le contenu d'un fichier CSV en nœuds + liens hiérarchiques.
 * Lance `CsvFormatError` si la colonne « nom » est introuvable ou si le fichier est vide.
 */
export function importPeopleCsv(text: string): CsvImportResult {
  const trimmed = text.replace(/^\uFEFF/, ""); // BOM Excel
  if (!trimmed.trim()) throw new CsvFormatError("Le fichier CSV est vide.");

  const delimiter = detectDelimiter(trimmed.split(/\r?\n/, 1)[0]);
  const rows = parseCsv(trimmed, delimiter);
  if (rows.length < 2) {
    throw new CsvFormatError("Le fichier CSV doit contenir une ligne d'en-tête et au moins une personne.");
  }

  const columns = detectPeopleColumns(rows[0]);
  if (columns.name === undefined && columns.givenName === undefined && columns.familyName === undefined) {
    throw new CsvFormatError(
      "Colonne « Nom » introuvable. L'en-tête doit contenir une colonne nom/name/collaborateur."
    );
  }

  return importPeopleRows(rows, columns);
}

export function inspectPeopleRows(rows: string[][], mapping: PeopleColumnMapping, header: number) {
  const issues: string[] = [];
  const seen = new Map<string, number>();
  for (let i = header + 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row.some(value => value.trim())) continue;
    const read = (key: PeopleColumnKey) => row[mapping[key] ?? -1]?.trim() ?? "";
    if (!read("name") && !read("givenName") && !read("familyName")) {
      issues.push("Ligne " + (i + 1) + " ignorée, nom manquant.");
      continue;
    }
    const email = read("email").toLowerCase();
    if (email && !/^[^\s@]+@[^\s@]+$/.test(email)) issues.push("Ligne " + (i + 1) + " · e-mail à vérifier.");
    for (const [label, value] of [["E-mail", email], ["Identifiant", read("id")]]) {
      if (!value) continue;
      const key = label + value;
      const first = seen.get(key);
      if (first) issues.push(label + " répété aux lignes " + first + " et " + (i + 1) + ".");
      else seen.set(key, i + 1);
    }
  }
  return issues;
}
