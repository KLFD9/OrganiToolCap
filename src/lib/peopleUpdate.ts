import { isHierarchyEdge, resolveDisplay, type OrgChartFile, type OrgEdge, type OrgNode, type OrgNodeData } from "../types/orgchart";
import type { CsvImportResult } from "./csvImport";
import { wouldCreateHierarchyCycle } from "./hierarchy";
import { computeNodeHeight, computeNodeWidth } from "./nodeStyle";

export function personEmail(value?: string): string {
  return value?.trim().toLowerCase() ?? "";
}

export function personName(value: string): string {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").trim().toLowerCase().replace(/\s+/g, " ");
}

export function indexPeople(nodes: OrgNode[], keyOf: (node: OrgNode) => string): Map<string, OrgNode[]> {
  const index = new Map<string, OrgNode[]>();
  for (const node of nodes) {
    const key = keyOf(node);
    if (!key) continue;
    const entries = index.get(key);
    if (entries) entries.push(node);
    else index.set(key, [node]);
  }
  return index;
}

const fields = [
  ["name", "Nom affiché"],
  ["givenName", "Prénom"],
  ["familyName", "Nom de famille"],
  ["role", "Poste"],
  ["entity", "Entité"],
  ["department", "Pôle"],
  ["email", "E-mail"],
  ["phone", "Téléphone"],
] as const;

interface UpdateRow {
  id: string;
  label: string;
  existing?: OrgNode;
  source: OrgNode;
  patch: Partial<OrgNodeData>;
  changes: { label: string; before?: string; after: string }[];
  manager?: { id: string; label: string; imported: boolean };
  detachManager?: boolean;
}

export interface PeopleUpdatePlan {
  updates: UpdateRow[];
  arrivals: UpdateRow[];
  missing: string[];
  warnings: string[];
  unchanged: number;
  ignored: number;
}

export function planPeopleUpdate(current: Pick<OrgChartFile, "nodes" | "edges">, incoming: CsvImportResult, clearEmpty = false, matchNames = false): PeopleUpdatePlan {
  const emailOf = (node: OrgNode) => personEmail(node.data.email);
  const nameOf = (node: OrgNode) => personName(node.data.name);
  const currentEmails = indexPeople(current.nodes, emailOf);
  const currentNames = indexPeople(current.nodes, nameOf);
  const identityPair = (node: OrgNode) => {
    const { givenName, familyName } = node.data;
    return givenName?.trim() && familyName?.trim() ? JSON.stringify([personName(givenName), personName(familyName)]) : "";
  };
  const currentPairs = indexPeople(current.nodes, identityPair);
  const incomingPairs = indexPeople(incoming.nodes, identityPair);
  const incomingNames = indexPeople(incoming.nodes, nameOf);
  const incomingEmails = indexPeople(incoming.nodes, emailOf);
  const currentIds = indexPeople(current.nodes, (node) => node.id);
  const incomingIds = indexPeople(incoming.nodes, (node) => incoming.sourceIds?.[node.id] ?? "");
  const candidates = new Map(incoming.nodes.map((node) => {
    const sourceId = incoming.sourceIds?.[node.id];
    return [node.id, sourceId ? currentIds.get(sourceId) ?? [] : (matchNames && !emailOf(node) ? (identityPair(node) && currentPairs.has(identityPair(node)) ? currentPairs.get(identityPair(node)) : currentNames.get(nameOf(node))) : currentEmails.get(emailOf(node))) ?? []];
  }));
  const targetCounts = new Map<string, number>();
  for (const matches of candidates.values()) {
    if (matches.length === 1) targetCounts.set(matches[0].id, (targetCounts.get(matches[0].id) ?? 0) + 1);
  }
  const currentParents = new Map(current.edges.filter(isHierarchyEdge).map((edge) => [edge.target, edge.source]));
  const incomingParents = new Map(incoming.edges.filter(isHierarchyEdge).map((edge) => [edge.target, edge.source]));
  const unsafe = new Set(incoming.ambiguousManagerTargets);
  const rows = new Map<string, UpdateRow>();
  const matched = new Set<string>();
  const warnings = [...incoming.warnings];
  const resolvedWarnings = new Set<string>();
  let ignored = incoming.ignoredRows ?? 0;

  for (const source of incoming.nodes) {
    const email = emailOf(source);
    const name = source.data.name;
    const sourceId = incoming.sourceIds?.[source.id];
    const matches = candidates.get(source.id)!;
    let reason: string | undefined;
    if (sourceId) {
      if (incomingIds.get(sourceId)!.length > 1) reason = "identifiant répété dans le fichier";
      else if (matches.length !== 1) reason = "identifiant absent ou ambigu dans cet organigramme";
    } else {
      if (!email) {
        if (!matchNames || matches.length !== 1 || (identityPair(source) ? incomingPairs.get(identityPair(source)) : incomingNames.get(nameOf(source)))?.length !== 1) reason = "identité manquante ou nom non unique";
      }
      else if ((incomingEmails.get(email)?.length ?? 0) > 1) reason = "e-mail répété dans le fichier";
      else if (matches.length > 1) reason = "plusieurs fiches portent cet e-mail ; téléchargez l’annuaire avec ses identifiants";
      else if (!matches.length && currentNames.has(nameOf(source))) reason = "e-mail différent pour un nom existant ; utilisez l’annuaire avec ses identifiants";
    }
    if (reason || (matches.length === 1 && targetCounts.get(matches[0].id)! > 1)) {
      ignored += 1;
      warnings.push(`Ligne ${incoming.sourceLines?.[source.id] ?? "?"} · « ${name} » ignoré : identité à vérifier (${reason ?? "plusieurs lignes visent la même fiche"}).`);
      // N'annonce pas comme départ une personne impliquée dans une ambiguïté.
      for (const candidate of [...matches, ...(currentNames.get(nameOf(source)) ?? [])]) matched.add(candidate.id);
      continue;
    }
    const existing = matches[0];
    if (existing) matched.add(existing.id);
    const changes: UpdateRow["changes"] = [];
    const patch: Partial<OrgNodeData> = {};
    if (existing) {
      for (const [field, label] of fields) {
        const value = source.data[field];
        if (field === "name" && incoming.mappedFields && !incoming.mappedFields.includes("name")) {
          const given = source.data.givenName ?? existing.data.givenName;
          const family = source.data.familyName ?? existing.data.familyName;
          if (!given || !family || (given === existing.data.givenName && family === existing.data.familyName)) continue;
          const name = [given, family].join(" ");
          if (name !== existing.data.name) {
            patch.name = name;
            changes.push({ label, before: existing.data.name, after: name });
          }
          continue;
        }
        if ((!value && (!clearEmpty || !incoming.mappedFields?.includes(field))) || (value ?? "") === (existing.data[field] ?? "") || (field === "email" && email === emailOf(existing))) continue;
        patch[field] = value;
        changes.push({ label, before: existing.data[field], after: value || "Effacer" });
      }
    }
    if (existing && incoming.qualificationLabels?.length) {
      const qualifications = new Map(existing.data.qualifications?.map(({ label, value }) => [label, value]));
      const values = new Map(source.data.qualifications?.map(({ label, value }) => [label, value]));
      for (const label of incoming.qualificationLabels) {
        const before = qualifications.get(label);
        const after = values.get(label);
        if (before === after || (!after && !clearEmpty)) continue;
        if (after) qualifications.set(label, after);
        else qualifications.delete(label);
        changes.push({ label, before, after: after ?? "Effacer" });
      }
      if (changes.some(({ label }) => incoming.qualificationLabels?.includes(label))) {
        patch.qualifications = Array.from(qualifications, ([label, value]) => ({ label, value }));
      }
    }
    rows.set(source.id, { id: source.id, label: name, existing, source, patch, changes });
  }

  const currentNamesById = new Map(current.nodes.map((node) => [node.id, node.data.name]));
  for (const row of rows.values()) {
    const parentId = incomingParents.get(row.id);
    if (unsafe.has(row.id)) {
      warnings.push(`Responsable de « ${row.label} » ambigu : rattachement conservé.`);
      continue;
    }
    const unresolved = incoming.unresolvedManagers?.[row.id];
    let manager = parentId ? rows.get(parentId) : undefined;
    const managerSourceId = incoming.managerSourceIds?.[row.id];
    if (!manager && unresolved && (managerSourceId || unresolved.reference.includes("@"))) {
      const [candidate, duplicate] = managerSourceId ? currentIds.get(managerSourceId) ?? [] : currentEmails.get(personEmail(unresolved.reference)) ?? [];
      if (candidate && !duplicate) {
        manager = { id: candidate.id, label: candidate.data.name, existing: candidate, source: candidate, patch: {}, changes: [] };
        resolvedWarnings.add(unresolved.warning);
      }
    }
    if (!manager) {
      if (parentId) warnings.push(`Responsable de « ${row.label} » à vérifier : rattachement conservé.`);
      if (clearEmpty && row.existing && incoming.managerReferences?.[row.id] === "" && incoming.mappedFields?.some((field) => field === "manager" || field === "managerId")) {
        const previous = currentParents.get(row.existing.id);
        if (previous) {
          row.detachManager = true;
          row.changes.push({ label: "Responsable", before: currentNamesById.get(previous), after: "Aucun responsable" });
        }
      }
      continue;
    }
    const currentParent = row.existing ? currentParents.get(row.existing.id) : undefined;
    if (currentParent && currentParent === manager.existing?.id) continue;
    row.manager = { id: manager.existing?.id ?? manager.id, label: manager.label, imported: !manager.existing };
    row.changes.push({ label: "Responsable", before: currentParent ? currentNamesById.get(currentParent) : undefined, after: manager.label });
  }

  return {
    updates: [...rows.values()].filter((row) => row.existing && row.changes.length),
    arrivals: [...rows.values()].filter((row) => !row.existing),
    missing: current.nodes.filter((node) => !matched.has(node.id)).map((node) => node.data.name),
    warnings: warnings.filter((warning) => !resolvedWarnings.has(warning)),
    unchanged: [...rows.values()].filter((row) => row.existing && !row.changes.length).length,
    ignored,
  };
}

export function applyPeopleUpdate(
  file: OrgChartFile,
  plan: PeopleUpdatePlan,
  selected: ReadonlySet<string>,
  newId: () => string = () => crypto.randomUUID(),
): { nodes: OrgNode[]; edges: OrgEdge[]; skipped: string[] } {
  const updates = plan.updates.filter((row) => selected.has(row.id));
  const arrivals = plan.arrivals.filter((row) => selected.has(row.id));
  const updatesById = new Map(updates.map((row) => [row.existing!.id, row]));
  const display = resolveDisplay(file.theme);
  const bottom = file.nodes.reduce((max, node) => Math.max(max, node.position.y + computeNodeHeight(node, display)), 0);
  const minX = file.frames?.length
    ? Math.min(...file.frames.map((frame) => frame.position.x)) - 500
    : file.nodes.reduce((min, node) => Math.min(min, node.position.x), 0);
  let x = minX;
  let y = bottom + 112;
  let rowHeight = 0;
  const newIds = new Map<string, string>();
  const nodes = file.nodes.map((node) => {
    const update = updatesById.get(node.id);
    return update && Object.keys(update.patch).length ? { ...node, data: { ...node.data, ...update.patch } } : node;
  });
  for (const arrival of arrivals) {
    const id = newId();
    newIds.set(arrival.id, id);
    const node = { ...arrival.source, id, position: { x, y } };
    nodes.push(node);
    x += computeNodeWidth(node, display.showPhotos) + 40;
    rowHeight = Math.max(rowHeight, computeNodeHeight(node, display));
    // Avec des feuilles explicites, les arrivées attendent à gauche du document.
    if (file.frames?.length || x - minX > 800) {
      x = minX;
      y += rowHeight + 40;
      rowHeight = 0;
    }
  }

  const skipped: string[] = [];
  const ids = new Set(nodes.map((node) => node.id));
  const proposals = new Map<string, { source: string; target: string; label: string }>();
  const detached = new Set(updates.filter((row) => row.detachManager).map((row) => row.existing!.id));
  const baseEdges = detached.size ? file.edges.filter((edge) => !(isHierarchyEdge(edge) && detached.has(edge.target))) : file.edges;
  for (const row of [...updates, ...arrivals]) {
    if (!row.manager) continue;
    const source = row.manager.imported ? newIds.get(row.manager.id) : row.manager.id;
    const target = row.existing?.id ?? newIds.get(row.id)!;
    if (!source || !ids.has(source)) {
      skipped.push(row.label);
      continue;
    }
    proposals.set(target, { source, target, label: row.label });
  }

  // Vérifie le graphe final d'abord : remplacer un autre lien du lot peut
  // libérer un chemin qui serait cyclique en appliquant les lignes une à une.
  while (proposals.size) {
    const projected = [
      ...baseEdges.filter((edge) => !(isHierarchyEdge(edge) && proposals.has(edge.target))),
      ...[...proposals.values()].map(({ source, target }) => ({ id: target, source, target })),
    ];
    const invalid = [...proposals.values()].filter(({ source, target }) => wouldCreateHierarchyCycle(projected, source, target));
    if (!invalid.length) break;
    for (const proposal of invalid) {
      skipped.push(proposal.label);
      proposals.delete(proposal.target);
    }
  }

  const edges: OrgEdge[] = proposals.size ? [
    ...baseEdges.filter((edge) => !(isHierarchyEdge(edge) && proposals.has(edge.target))),
    ...[...proposals.values()].map(({ source, target }) => ({ id: newId(), source, target, kind: "hierarchy" as const })),
  ] : baseEdges;
  return { nodes: nodes.length === file.nodes.length && nodes.every((node, index) => node === file.nodes[index]) ? file.nodes : nodes, edges, skipped };
}
