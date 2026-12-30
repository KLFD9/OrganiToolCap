import { isHierarchyEdge, type OrgEdge, type OrgNode } from "../types/orgchart";

/**
 * Utilitaires de parcours de la hiérarchie. Seuls les liens hiérarchiques
 * sont considérés — les rattachements fonctionnels (pointillés, format v2)
 * sont ignorés par toute la logique d'arbre. Les arêtes hiérarchiques forment
 * une forêt (un seul responsable par personne, anti-cycle garanti par le
 * store), mais chaque fonction se protège quand même contre un fichier
 * malformé.
 */

/** Map responsable → subordonnés directs (liens hiérarchiques uniquement). */
export function buildChildrenMap(edges: OrgEdge[]): Map<string, string[]> {
  const children = new Map<string, string[]>();
  for (const e of edges) {
    if (!isHierarchyEdge(e)) continue;
    const list = children.get(e.source);
    if (list) list.push(e.target);
    else children.set(e.source, [e.target]);
  }
  return children;
}

/**
 * Vrai si relier `source → target` (hiérarchiquement) créerait un cycle,
 * c'est-à-dire si `target` est déjà un ancêtre hiérarchique de `source`.
 */
export function wouldCreateHierarchyCycle(edges: OrgEdge[], source: string, target: string): boolean {
  const parentOf = new Map<string, string>();
  for (const e of edges) {
    if (isHierarchyEdge(e)) parentOf.set(e.target, e.source);
  }

  let current: string | undefined = source;
  const seen = new Set<string>();
  while (current) {
    if (current === target) return true;
    if (seen.has(current)) break;
    seen.add(current);
    current = parentOf.get(current);
  }
  return false;
}

/** Ensemble de tous les descendants (directs et indirects) d'un nœud. */
export function computeDescendants(edges: OrgEdge[], rootId: string): Set<string> {
  const children = buildChildrenMap(edges);
  const result = new Set<string>();
  const queue = [...(children.get(rootId) ?? [])];
  while (queue.length > 0) {
    const id = queue.pop()!;
    if (result.has(id)) continue;
    result.add(id);
    for (const child of children.get(id) ?? []) queue.push(child);
  }
  return result;
}

/**
 * Nœuds masqués par le repli : union des descendants de chaque branche
 * repliée. Un nœud replié à l'intérieur d'une branche déjà masquée reste
 * simplement masqué.
 */
export function computeHiddenNodeIds(collapsedIds: Iterable<string>, edges: OrgEdge[]): Set<string> {
  const children = buildChildrenMap(edges);
  const hidden = new Set<string>();
  for (const rootId of collapsedIds) {
    const queue = [...(children.get(rootId) ?? [])];
    while (queue.length > 0) {
      const id = queue.pop()!;
      if (hidden.has(id)) continue;
      hidden.add(id);
      for (const child of children.get(id) ?? []) queue.push(child);
    }
  }
  return hidden;
}

/** Cartes exclues par la vue temporaire d’une équipe. */
export function computeHiddenTeamNodeIds(nodes: OrgNode[], edges: OrgEdge[], rootId: string | null): Set<string> {
  if (!rootId || !nodes.some((node) => node.id === rootId)) return new Set();
  const members = computeDescendants(edges, rootId);
  members.add(rootId);
  return new Set(nodes.filter((node) => !members.has(node.id)).map((node) => node.id));
}

/** Visibilité commune au canevas et à ses exports. */
export function computeCanvasHiddenNodeIds(
  nodes: OrgNode[],
  edges: OrgEdge[],
  collapsedIds: string[],
  teamRootId: string | null
): Set<string> {
  const excluded = computeHiddenTeamNodeIds(nodes, edges, teamRootId);
  const hidden = computeHiddenNodeIds(collapsedIds.filter((id) => id !== teamRootId && !excluded.has(id)), edges);
  for (const id of excluded) hidden.add(id);
  return hidden;
}

/** Un arbre unique expose ses équipes de premier niveau. Une forêt expose ses responsables racines. */
export function directionRoots(nodes: OrgNode[], edges: OrgEdge[]): OrgNode[] {
  const ids = new Set(nodes.map((node) => node.id));
  const hierarchy = edges.filter((edge) => isHierarchyEdge(edge) && ids.has(edge.source) && ids.has(edge.target));
  const children = buildChildrenMap(hierarchy);
  const hasParent = new Set(hierarchy.map((edge) => edge.target));
  const roots = nodes.filter((node) => !hasParent.has(node.id) && children.has(node.id));
  if (roots.length !== 1) return roots;

  const directs = new Set(children.get(roots[0].id));
  const teamLeads = nodes.filter((node) => directs.has(node.id) && children.has(node.id));
  return teamLeads.length ? teamLeads : roots;
}

/**
 * Ouvre uniquement les branches nécessaires pour rendre un membre visible.
 * Utile pour les accès programmatiques (recherche, annuaire, ajout) : une
 * sélection ne doit jamais pointer vers une carte encore masquée.
 */
export function revealNodeInCollapsedBranches(
  collapsedIds: Iterable<string>,
  edges: OrgEdge[],
  nodeId: string
): string[] {
  return [...collapsedIds].filter(
    (collapsedId) => !computeHiddenNodeIds([collapsedId], edges).has(nodeId)
  );
}

/**
 * Nombre de descendants (équipe totale) de chaque nœud, en un seul parcours.
 * Les nœuds sans équipe ne figurent pas dans la map (compte implicite : 0).
 */
export function computeDescendantCounts(edges: OrgEdge[]): Map<string, number> {
  const children = buildChildrenMap(edges);
  const counts = new Map<string, number>();
  const visiting = new Set<string>();

  const count = (id: string): number => {
    const memo = counts.get(id);
    if (memo !== undefined) return memo;
    if (visiting.has(id)) return 0; // cycle dans un fichier malformé : on coupe
    visiting.add(id);
    let total = 0;
    for (const child of children.get(id) ?? []) {
      total += 1 + count(child);
    }
    visiting.delete(id);
    counts.set(id, total);
    return total;
  };

  for (const id of children.keys()) count(id);
  return counts;
}
