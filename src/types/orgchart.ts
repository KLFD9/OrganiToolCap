import { z } from "zod";

export const NodeStyleVariantSchema = z.enum(["glass", "flat", "card", "outline", "neon", "gradient", "minimal"]);
export type NodeStyleVariant = z.infer<typeof NodeStyleVariantSchema>;

export const OrgNodeStyleSchema = z.object({
  background: z.string(),
  textColor: z.string(),
  borderColor: z.string(),
  accentColor: z.string(),
});
export type OrgNodeStyle = z.infer<typeof OrgNodeStyleSchema>;

// Champs affichés sur les cartes. Optionnel et additif sur le format v1
// (même pattern que layout.mode) : les fichiers antérieurs restent valides,
// l'absence d'un champ vaut « affiché ».
export const OrgDisplayOptionsSchema = z.object({
  showPhotos: z.boolean().optional(),
  showRoles: z.boolean().optional(),
  showQualifications: z.boolean().optional(),
  showDepartments: z.boolean().optional(),
  showEmails: z.boolean().optional(),
  showPhones: z.boolean().optional(),
});
export type OrgDisplayOptions = z.infer<typeof OrgDisplayOptionsSchema>;

export const OrgThemeSchema = z.object({
  accent: z.string(),
  palette: z.array(z.string()).min(1),
  fontFamily: z.string(),
  nodeStyle: NodeStyleVariantSchema,
  cornerRadius: z.number(),
  logoUrl: z.string().optional(),          // logo de l'entreprise / du groupe
  secondaryLogoUrl: z.string().optional(), // logo d'une entité partenaire, le cas échéant
  display: OrgDisplayOptionsSchema.optional(),
});
export type OrgTheme = z.infer<typeof OrgThemeSchema>;

/** Options d'affichage effectives : tout est affiché par défaut. */
export function resolveDisplay(theme: Pick<OrgTheme, "display"> & Partial<Pick<OrgTheme, "nodeStyle">>): Required<OrgDisplayOptions> & { departmentOnBorder: boolean } {
  return {
    showPhotos: theme.display?.showPhotos ?? true,
    showRoles: theme.display?.showRoles ?? true,
    departmentOnBorder: theme.nodeStyle === "minimal",
    showQualifications: theme.display?.showQualifications ?? true,
    showDepartments: theme.display?.showDepartments ?? true,
    showEmails: theme.display?.showEmails ?? true,
    showPhones: theme.display?.showPhones ?? true,
  };
}

export const OrgNodeDataSchema = z.object({
  name: z.string(),
  givenName: z.string().optional(),
  familyName: z.string().optional(),
  role: z.string().optional(),
  entity: z.string().optional(),
  department: z.string().optional(),
  email: z.string().optional(),
  phone: z.string().optional(),
  avatarUrl: z.string().optional(),
  qualifications: z.array(z.object({ label: z.string().min(1), value: z.string().min(1) })).optional(),
});
export type OrgNodeData = z.infer<typeof OrgNodeDataSchema>;

export const OrgNodeSchema = z.object({
  id: z.string(),
  data: OrgNodeDataSchema,
  position: z.object({ x: z.number(), y: z.number() }),
  styleOverride: OrgNodeStyleSchema.partial().optional(),
});
export type OrgNode = z.infer<typeof OrgNodeSchema>;

/**
 * Nature d'un lien (format v2) :
 * - "hierarchy" (ou absent, pour les fichiers v1) : rattachement hiérarchique
 *   — un seul responsable par personne, anti-cycle, structure les layouts,
 *   le repli, les statistiques et la colonne Responsable du CSV.
 * - "dotted" : rattachement fonctionnel (dotted line) — trait pointillé,
 *   plusieurs autorisés par personne, ignoré par toute la logique d'arbre.
 */
export const OrgEdgeKindSchema = z.enum(["hierarchy", "dotted"]);
export type OrgEdgeKind = z.infer<typeof OrgEdgeKindSchema>;

/** Position d'accroche manuelle sur le contour d'une carte (0 = début du côté, 1 = fin). */
export const OrgEdgeAnchorSchema = z.object({
  side: z.enum(["top", "bottom", "left", "right"]),
  offset: z.number().min(0).max(1),
});
export type OrgEdgeAnchor = z.infer<typeof OrgEdgeAnchorSchema>;

export const OrgEdgeSchema = z.object({
  id: z.string(),
  source: z.string(),
  target: z.string(),
  kind: OrgEdgeKindSchema.optional(),
  // Corridor manuel optionnel du connecteur orthogonal. Son absence conserve
  // le routage automatique anti-collision (compatibilité des fichiers v2).
  routing: z
    .object({
      axis: z.enum(["x", "y"]),
      value: z.number(),
    })
    .optional(),
  // Positions d'accroche optionnelles. L'absence conserve le snap automatique
  // au centre des côtés, pour rester compatible avec les fichiers existants.
  anchors: z
    .object({
      source: OrgEdgeAnchorSchema.optional(),
      target: OrgEdgeAnchorSchema.optional(),
    })
    .optional(),
});
export type OrgEdge = z.infer<typeof OrgEdgeSchema>;

/** Vrai pour un lien hiérarchique (l'absence de `kind` vaut hiérarchique — fichiers v1). */
export function isHierarchyEdge(edge: OrgEdge): boolean {
  return edge.kind !== "dotted";
}

/** Sous-ensemble hiérarchique des liens : la seule entrée valide pour la logique d'arbre. */
export function hierarchyEdges(edges: OrgEdge[]): OrgEdge[] {
  return edges.filter(isHierarchyEdge);
}

/** Liens fonctionnels (pointillés). */
export function dottedEdges(edges: OrgEdge[]): OrgEdge[] {
  return edges.filter((e) => e.kind === "dotted");
}

/** Version courante du format de fichier. */
export const ORG_CHART_VERSION = 2;

/**
 * Position d'un élément d'en-tête/pied de page sur la feuille (WYSIWYG).
 * `x`/`y` en mm relatifs au coin haut-gauche de la page (ancrage haut-gauche) ;
 * `size` : taille de police en pt pour les textes, hauteur en mm pour les logos.
 */
export const ChromeElementSchema = z.object({
  x: z.number(),
  y: z.number(),
  size: z.number(),
  // Largeur explicite du gabarit d'un logo, en mm. Optionnelle et additive :
  // son absence conserve le ratio intrinsèque historique de l'image.
  width: z.number().optional(),
  // Mise en forme des textes de page. Champs optionnels additifs v2 :
  // absence = style typographique par défaut de l'élément.
  bold: z.boolean().optional(),
  italic: z.boolean().optional(),
  color: z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
});
export type ChromeElement = z.infer<typeof ChromeElementSchema>;

export const ChromeLayoutSchema = z.object({
  title: ChromeElementSchema.optional(),
  subtitle: ChromeElementSchema.optional(),
  logo: ChromeElementSchema.optional(),
  secondaryLogo: ChromeElementSchema.optional(),
  footer: ChromeElementSchema.optional(),
});
export type ChromeLayout = z.infer<typeof ChromeLayoutSchema>;
export type ChromeKey = keyof ChromeLayout;

/**
 * Élément libre posé sur une page explicite. Les coordonnées sont relatives à
 * la feuille, en mm : un logo, une photo ou une note reste donc avec sa page
 * quand celle-ci est déplacée sur le canvas. C'est volontairement distinct
 * des cartes et des liens, qui conservent leur appartenance géométrique.
 */
export const PageElementSchema = z.object({
  id: z.string(),
  type: z.enum(["text", "image"]),
  value: z.string(),
  x: z.number(),
  y: z.number(),
  width: z.number(),
  height: z.number(),
  fontSize: z.number().optional(),
  bold: z.boolean().optional(),
  italic: z.boolean().optional(),
  color: z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
});
export type PageElement = z.infer<typeof PageElementSchema>;

/** Format de page cible (cadre de page, frames, export). A2 = grande équipe / affiche. */
export const PageSetupSchema = z.object({
  format: z.enum(["a4", "a3", "a2"]),
  orientation: z.enum(["portrait", "landscape"]),
  margin: z.number(),
  // Placement des cartes à l'export. Champ additif v2 : absence = cadrage
  // historique ajusté/centré ; "exact" conserve les coordonnées de la frame.
  placement: z.enum(["fit", "exact"]).optional(),
});

/**
 * Frame de page (multi-pages, optionnel additif v2) : une feuille A4/A3 posée
 * sur le canvas infini. `position` est le coin haut-gauche de la feuille en px
 * canvas (échelle « confort » : la feuille imprime son contenu à ≥ 6,5 pt s'il
 * tient dans sa zone utile). Une carte appartient au frame qui contient son
 * centre — pas d'assignation persistée. L'ordre du tableau est l'ordre des
 * pages à l'export.
 */
export const OrgFrameSchema = z.object({
  id: z.string(),
  name: z.string(),
  // Repère de navigation facultatif : aide à retrouver une entité dans le
  // rail et sur l'étiquette du canvas, sans modifier le contenu imprimé.
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  position: z.object({ x: z.number(), y: z.number() }),
  page: PageSetupSchema,
  // Titre / sous-titre propres à la page ; absents = hérités du document.
  meta: z
    .object({
      title: z.string().optional(),
      subtitle: z.string().optional(),
      // Logos propres à la page ; absents = logos hérités du document.
      // La géométrie reste dans chromeLayout afin qu'un remplacement conserve
      // exactement le même gabarit, tout en restant déplaçable.
      logoUrl: z.string().optional(),
      secondaryLogoUrl: z.string().optional(),
    })
    .optional(),
  // Disposition d'en-tête propre à la page ; absente = celle du document.
  chromeLayout: ChromeLayoutSchema.optional(),
  // Éléments de composition propres à cette feuille (logos additionnels,
  // photos, légendes…). Optionnel additif : les fichiers existants restent
  // inchangés et les éléments ne sont jamais assimilés à des cartes.
  elements: z.array(PageElementSchema).optional(),
});
export type OrgFrame = z.infer<typeof OrgFrameSchema>;

export const OrgChartFileSchema = z.object({
  format: z.literal("orgchart"),
  // v1 : liens sans `kind`. v2 : liens hiérarchiques ou pointillés.
  version: z.union([z.literal(1), z.literal(2)]),
  meta: z.object({
    title: z.string(),
    subtitle: z.string().optional(),  // ex: groupe / entité affichée sous le titre à l'export
    footer: z.string().optional(),    // pied de page affiché à l'export
    createdAt: z.string(),
    updatedAt: z.string(),
    // Positions personnalisées des éléments d'en-tête/pied sur la feuille.
    // Optionnel et additif : absence = disposition historique par défaut.
    chromeLayout: ChromeLayoutSchema.optional(),
  }),
  templateId: z.string(),
  theme: OrgThemeSchema,
  nodes: z.array(OrgNodeSchema),
  edges: z.array(OrgEdgeSchema),
  layout: z.object({
    direction: z.enum(["TB", "LR"]),
    auto: z.boolean(),
    // "tree" : arbre classique (elkjs). "compact" : équipes terrain empilées
    // verticalement (optimisé pour l'impression). Optionnel : les fichiers v1
    // antérieurs restent valides.
    mode: z.enum(["tree", "compact"]).optional(),
    // Format de page cible du document (cadre de page dans le canvas,
    // rangement automatique et valeurs par défaut de l'export).
    // Optionnel et additif : les fichiers antérieurs restent valides.
    page: PageSetupSchema.optional(),
  }),
  // Pages explicites (multi-pages). Optionnel et additif : absence = document
  // « à une page implicite » qui suit le contenu (comportement historique).
  frames: z.array(OrgFrameSchema).optional(),
});
export type OrgChartFile = z.infer<typeof OrgChartFileSchema>;

/**
 * Répare les identifiants de pages vides ou dupliqués sans changer leur ordre
 * ni leur contenu. La génération est déterministe : deux collaborateurs qui
 * ouvrent le même fichier produisent exactement les mêmes ids.
 */
export function normalizeFrameIds(file: OrgChartFile): OrgChartFile {
  if (!file.frames || file.frames.length === 0) return file;

  const reservedIds = new Set(
    file.frames.map((frame) => frame.id.trim()).filter(Boolean),
  );
  const usedIds = new Set<string>();
  let changed = false;

  const frames = file.frames.map((frame) => {
    const cleanId = frame.id.trim();
    if (cleanId && !usedIds.has(cleanId)) {
      usedIds.add(cleanId);
      if (cleanId === frame.id) return frame;
      changed = true;
      return { ...frame, id: cleanId };
    }

    const base = cleanId || "page";
    let suffix = cleanId ? 2 : 1;
    let id = `${base}-${suffix}`;
    while (reservedIds.has(id) || usedIds.has(id)) {
      suffix += 1;
      id = `${base}-${suffix}`;
    }
    usedIds.add(id);
    changed = true;
    return { ...frame, id };
  });

  return changed ? { ...file, frames } : file;
}

/**
 * Migration à l'ouverture : porte un fichier valide vers la version courante.
 * v1 → v2 : aucune transformation de données nécessaire — l'absence de `kind`
 * sur un lien vaut « hiérarchique », seule la version est relevée.
 */
export function migrateOrgChartFile(file: OrgChartFile): OrgChartFile {
  return normalizeFrameIds(
    file.version === ORG_CHART_VERSION
      ? file
      : { ...file, version: ORG_CHART_VERSION },
  );
}
