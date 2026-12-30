import { forwardRef, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ReactFlow,
  Background,
  useViewport,
  MiniMap,
  ViewportPortal,
  useNodesState,
  useEdgesState,
  useReactFlow,
  useStoreApi,
  SelectionMode,
  Panel,
  type Connection,
  type FinalConnectionState,
  type OnSelectionChangeFunc,
  type Node,
  type Edge,
  type Viewport,
} from "@xyflow/react";
import { Map as MapIcon, Maximize, Minus, Plus } from "lucide-react";
import { useOrgChartStore } from "../store/useOrgChartStore";
import { isCanvasShortcutTarget } from "../lib/keyboardShortcuts";
import { computeInheritedAccentColors, computeLevels, computeNodeHeight, computeNodeWidth } from "../lib/nodeStyle";
import { computeDepartmentGroups, buildGroupTheme } from "../lib/groups";
import { computeGeometricStackIds, CARD_WIDTH, CARD_HEIGHT } from "../lib/compactLayout";
import { buildChildrenMap, computeCanvasHiddenNodeIds, computeDescendantCounts, wouldCreateHierarchyCycle } from "../lib/hierarchy";
import { resolveDisplay, isHierarchyEdge, type ChromeElement, type ChromeKey, type ChromeLayout } from "../types/orgchart";
import {
  computeFrameMembership,
  frameIdFromNodeId,
  frameNodeId,
  frameRectPx,
  frameSizePx,
  resolveFrameChrome,
} from "../lib/frames";
import { computeSmartRoute, type NodeRect } from "../lib/edgeRouting";
import {
  mergeTargets,
  neighborGaps,
  rectTargets,
  snapPosition,
  type NeighborGaps,
  type Rect,
  type SnapTargets,
} from "../lib/smartGuides";
import {
  resolveChromeElement,
  isChromeTextKey,
  textHeightMm,
  resolveChromeTextStyle,
  CHROME_TEXT_LINE_HEIGHT,
  CHROME_TEXT_FONT_FAMILY,
} from "../lib/chromeLayout";
import {
  availableAreaForSetup,
  chromeOffsetsForSetup,
  estimateReadability,
  pageSizeMm,
  COMFORT_MM_PER_PX,
  PT_PER_MM,
  READABLE_PT_GOOD,
  DEFAULT_PAGE,
} from "../lib/readability";
import { NodeCard, type NodeCardData } from "./NodeCard";
import { GroupBackground, type GroupBackgroundData } from "./GroupBackground";
import { OrgEdge } from "./OrgEdge";
import { ContextMenu, type ContextMenuItem } from "./ContextMenu";
import { PageGuide, type PageGuideData } from "./PageGuide";
import { ChromeElementNode, type ChromeElementData } from "./ChromeElement";
import { PageElementNode, type PageElementData } from "./PageElement";
import { SelectionToolbar } from "./SelectionToolbar";
import {
  arrangeSelection,
  distributionGap,
  type SelectionLayoutAction,
} from "../lib/selectionLayout";
import { useCollaboration } from "../collaboration/CollaborationContext";

interface MenuState {
  x: number;
  y: number;
  /** Menu d'un membre (clic droit sur une carte). */
  nodeId?: string;
  /** Menu d'un lien (clic droit sur une arête). */
  edgeId?: string;
  /** Menu d'une page explicite (clic droit sur une feuille). */
  frameId?: string;
  /** Menu du fond de canvas : position d'insertion en coordonnées flow. */
  flowPos?: { x: number; y: number };
}

const nodeTypes = {
  orgNode: NodeCard,
  groupBg: GroupBackground,
  pageGuide: PageGuide,
  chromeElement: ChromeElementNode,
  pageElement: PageElementNode,
};
const edgeTypes = { org: OrgEdge };

const FORMAT_LABEL = { a4: "A4", a3: "A3", a2: "A2" } as const;
const ORIENTATION_LABEL = { landscape: "paysage", portrait: "portrait" } as const;
/** Marge intérieure de la capture autour du contenu (captureFlow). */
const CAPTURE_MARGIN = 1.12;
function CanvasNavigation({ showMap, toggleMap }: { showMap: boolean; toggleMap: () => void }) {
  const { zoom } = useViewport();
  const { zoomIn, zoomOut, zoomTo, fitView } = useReactFlow();
  const button = "grid size-9 place-items-center rounded-lg hover:bg-zinc-500/10 disabled:opacity-35";
  return (
    <Panel position="bottom-left" className="flex items-center rounded-xl border border-zinc-500/20 bg-white p-1 text-zinc-700 shadow-sm dark:bg-zinc-900 dark:text-zinc-100">
      <button className={button} aria-label="Dézoomer" title="Dézoomer" disabled={zoom <= 0.1} onClick={() => zoomOut({ duration: motionMs(180) })}><Minus size={16} /></button>
      <button className="h-9 w-14 rounded-lg text-xs font-semibold tabular-nums hover:bg-zinc-500/10" aria-label={`Zoom à ${Math.round(zoom * 100)} %, revenir à 100 %`} title="Revenir à 100 %" onClick={() => zoomTo(1, { duration: motionMs(200) })}>{Math.round(zoom * 100)} %</button>
      <button className={button} aria-label="Zoomer" title="Zoomer" disabled={zoom >= 2} onClick={() => zoomIn({ duration: motionMs(180) })}><Plus size={16} /></button>
      <span className="mx-1 h-5 w-px bg-zinc-500/25" />
      <button className={button} aria-label="Voir tout l’organigramme" title="Voir tout l’organigramme" onClick={() => fitView({ padding: 0.15, duration: motionMs(260) })}><Maximize size={16} /></button>
      <button className={button + " aria-pressed:bg-primary-100 aria-pressed:text-primary-800"} aria-pressed={showMap} aria-label="Mini-carte" title={showMap ? "Masquer la mini-carte" : "Afficher la mini-carte"} onClick={toggleMap}><MapIcon size={16} /></button>
    </Panel>
  );
}

const motionMs = (ms: number) =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ? 0
    : ms;

// Conversions mm ↔ px canvas à l'échelle « confort » du cadre de page —
// mêmes formules que le résolveur, partagées par tous les éléments de chrome.
const mmToPx = (mm: number) => mm / COMFORT_MM_PER_PX;
const pxToMm = (px: number) => px * COMFORT_MM_PER_PX;

/**
 * Identifiants des nœuds React Flow d'édition :
 * - chrome de la page implicite : `chrome:<clé>` ;
 * - chrome d'une page explicite : `chrome:<frameId>:<clé>` (les ids de frame
 *   ne contiennent pas de « : ») ;
 * - feuille d'une page explicite : `frame:<frameId>` (helpers dans lib/frames).
 */
const CHROME_ID_PREFIX = "chrome:";
const PAGE_ELEMENT_ID_PREFIX = "page-element:";
const chromeNodeId = (key: ChromeKey, frameId?: string) =>
  `${CHROME_ID_PREFIX}${frameId ? `${frameId}:` : ""}${key}`;
const parseChromeNodeId = (id: string): { key: ChromeKey; frameId?: string } | undefined => {
  if (!id.startsWith(CHROME_ID_PREFIX)) return undefined;
  const rest = id.slice(CHROME_ID_PREFIX.length);
  const sep = rest.lastIndexOf(":");
  if (sep === -1) return { key: rest as ChromeKey };
  return { key: rest.slice(sep + 1) as ChromeKey, frameId: rest.slice(0, sep) };
};
const parsePageElementNodeId = (id: string): { frameId: string; elementId: string } | undefined => {
  if (!id.startsWith(PAGE_ELEMENT_ID_PREFIX)) return undefined;
  const rest = id.slice(PAGE_ELEMENT_ID_PREFIX.length);
  const separator = rest.indexOf(":");
  return separator > 0 ? { frameId: rest.slice(0, separator), elementId: rest.slice(separator + 1) } : undefined;
};

// Mesure de la largeur d'un libellé (mm) pour centrer les défauts de chrome —
// même pile de polices que le rendu à l'écran (ChromeElement) et que le PDF
// (Helvetica), à 96 CSS px/pouce, pour un centrage cohérent des trois rendus.
let measureCtx: CanvasRenderingContext2D | null | undefined;
function measureChromeTextMm(text: string, pt: number, bold = false, italic = false): number {
  if (measureCtx === undefined) {
    measureCtx = typeof document === "undefined" ? null : document.createElement("canvas").getContext("2d");
  }
  if (!measureCtx) return 0;
  measureCtx.font = `${italic ? "italic " : ""}${bold ? "700 " : ""}${pt}pt ${CHROME_TEXT_FONT_FAMILY}`;
  return (measureCtx.measureText(text).width * 25.4) / 96;
}

/** Ratio largeur/hauteur intrinsèque d'une image de logo, chargée en arrière-plan. */
function useImageAspect(url?: string): number {
  // L'aspect mémorisé est associé à l'URL mesurée : au changement de logo, on
  // repart du carré (1) tant que la nouvelle image n'est pas chargée.
  const [measured, setMeasured] = useState<{ url: string; aspect: number } | null>(null);
  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    const img = new window.Image();
    img.onload = () => {
      if (!cancelled && img.naturalWidth && img.naturalHeight) {
        setMeasured({ url, aspect: img.naturalWidth / img.naturalHeight });
      }
    };
    img.src = url;
    return () => {
      cancelled = true;
    };
  }, [url]);
  return url && measured?.url === url ? measured.aspect : 1;
}

/** Ratios intrinsèques de plusieurs logos de pages, mémorisés par data-URL. */
function useImageAspects(urls: Array<string | undefined>): Map<string, number> {
  const [aspects, setAspects] = useState<Map<string, number>>(() => new Map());
  useEffect(() => {
    let cancelled = false;
    for (const url of urls) {
      if (!url || aspects.has(url)) continue;
      const img = new window.Image();
      img.onload = () => {
        if (cancelled || !img.naturalWidth || !img.naturalHeight) return;
        setAspects((current) => {
          if (current.has(url)) return current;
          const next = new Map(current);
          next.set(url, img.naturalWidth / img.naturalHeight);
          return next;
        });
      };
      img.src = url;
    }
    return () => {
      cancelled = true;
    };
  }, [urls, aspects]);
  return aspects;
}

interface CanvasProps {
  themeMode?: "light" | "dark";
  showGroups?: boolean;
  dockSelection?: boolean;
  onEditSelection?: (field: "name" | "role") => void;
}

export const Canvas = forwardRef<HTMLDivElement, CanvasProps>(({ themeMode = "light", showGroups = false, dockSelection = false, onEditSelection }, ref) => {
  const collaboration = useCollaboration();
  const storeNodes = useOrgChartStore((s) => s.nodes);
  const storeEdges = useOrgChartStore((s) => s.edges);
  const theme = useOrgChartStore((s) => s.theme);
  const layout = useOrgChartStore((s) => s.layout);
  const selectedNodeIds = useOrgChartStore((s) => s.selectedNodeIds);
  const collapsedNodeIds = useOrgChartStore((s) => s.collapsedNodeIds);
  const setNodePosition = useOrgChartStore((s) => s.setNodePosition);
  const setNodePositions = useOrgChartStore((s) => s.setNodePositions);
  const updateNodesStyleOverride = useOrgChartStore((s) => s.updateNodesStyleOverride);
  const addEdge = useOrgChartStore((s) => s.addEdge);
  const selectNodes = useOrgChartStore((s) => s.selectNodes);
  const addNode = useOrgChartStore((s) => s.addNode);
  const addNodeAt = useOrgChartStore((s) => s.addNodeAt);
  const duplicateNode = useOrgChartStore((s) => s.duplicateNode);
  const deleteNode = useOrgChartStore((s) => s.deleteNode);
  const deleteEdge = useOrgChartStore((s) => s.deleteEdge);
  const setEdgeKind = useOrgChartStore((s) => s.setEdgeKind);
  const setEdgeRouting = useOrgChartStore((s) => s.setEdgeRouting);
  const setEdgeAnchors = useOrgChartStore((s) => s.setEdgeAnchors);
  const toggleCollapsed = useOrgChartStore((s) => s.toggleCollapsed);
  const expandAll = useOrgChartStore((s) => s.expandAll);
  const applyAutoLayout = useOrgChartStore((s) => s.applyAutoLayout);
  const setChromeElement = useOrgChartStore((s) => s.setChromeElement);
  const setFrameChromeElement = useOrgChartStore((s) => s.setFrameChromeElement);
  const addFrameElement = useOrgChartStore((s) => s.addFrameElement);
  const updateFrameElement = useOrgChartStore((s) => s.updateFrameElement);
  const deleteFrameElement = useOrgChartStore((s) => s.deleteFrameElement);
  const frames = useOrgChartStore((s) => s.frames);
  const selectedFrameId = useOrgChartStore((s) => s.selectedFrameId);
  const selectFrame = useOrgChartStore((s) => s.selectFrame);
  const addFrame = useOrgChartStore((s) => s.addFrame);
  const deleteFrame = useOrgChartStore((s) => s.deleteFrame);
  const duplicateFrame = useOrgChartStore((s) => s.duplicateFrame);
  const moveFrameWithContent = useOrgChartStore((s) => s.moveFrameWithContent);
  const addFrameForBranch = useOrgChartStore((s) => s.addFrameForBranch);
  const arrangeFrame = useOrgChartStore((s) => s.arrangeFrame);

  const teamViewRootId = useOrgChartStore((s) => s.teamViewRootId);
  const setTeamView = useOrgChartStore((s) => s.setTeamView);
  const { screenToFlowPosition, fitView, fitBounds, getZoom, getViewport, setViewport } = useReactFlow();
  const [beforeTeamView, setBeforeTeamView] = useState<Viewport | null>(null);
  const teamRoot = storeNodes.find((node) => node.id === teamViewRootId);
  const [menu, setMenu] = useState<MenuState | null>(null);
  const pageImageInputRef = useRef<HTMLInputElement>(null);
  const [pendingPageImageFrameId, setPendingPageImageFrameId] = useState<string | null>(null);
  const previousSelectedFrameRef = useRef<string | null>(selectedFrameId);

  // Si la page actuellement cadrée disparaît (suppression ou annulation de sa
  // création), ne jamais laisser la caméra sur une zone devenue vide. On
  // recadre uniquement dans ce cas précis ; les autres suppressions ne
  // perturbent pas le placement de travail du client.
  useEffect(() => {
    const previousSelectedFrameId = previousSelectedFrameRef.current;
    previousSelectedFrameRef.current = selectedFrameId;
    if (
      !previousSelectedFrameId ||
      frames.some((frame) => frame.id === previousSelectedFrameId)
    ) {
      return;
    }
    requestAnimationFrame(() => {
      if (frames.length === 0) {
        void fitView({ duration: motionMs(300), padding: 0.15 });
        return;
      }
      const rects = frames.map(frameRectPx);
      const left = Math.min(...rects.map((rect) => rect.x));
      const top = Math.min(...rects.map((rect) => rect.y));
      const right = Math.max(...rects.map((rect) => rect.x + rect.width));
      const bottom = Math.max(...rects.map((rect) => rect.y + rect.height));
      void fitBounds(
        { x: left, y: top, width: right - left, height: bottom - top },
        { duration: motionMs(300), padding: 0.1 }
      );
    });
  }, [selectedFrameId, frames, fitBounds, fitView]);
  // Sélection d'arêtes : un lien se sélectionne UNIQUEMENT par clic direct
  // (réglage du corridor). Les arêtes portent `selectable: false` : React
  // Flow n'écrit jamais leur sélection (lasso compris), seul cet état local
  // le fait. Deux écrivains (RF + nous) sur les flags `selected` des arêtes
  // reconstruites créent un écho retardé → boucle infinie StoreUpdater ↔
  // setRfEdges (« Maximum update depth exceeded » au lasso englobant des liens).
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [mapPreference, setMapPreference] = useState<boolean | null>(() => {
    try {
      const value = localStorage.getItem("organi_show_minimap");
      return value === null ? null : value === "true";
    } catch { return null; }
  });
  const showMiniMap = mapPreference ?? storeNodes.length > 12;
  const toggleMap = () => {
    setMapPreference(!showMiniMap);
    try { localStorage.setItem("organi_show_minimap", String(!showMiniMap)); }
    catch { /* La préférence reste disponible dans cette session. */ }
  };

  const levels = useMemo(() => computeLevels(storeNodes, storeEdges), [storeNodes, storeEdges]);
  const inheritedAccentColors = useMemo(
    () => computeInheritedAccentColors(storeNodes, storeEdges),
    [storeNodes, storeEdges]
  );

  // Repli de branches : nœuds masqués et effectifs par responsable
  const hiddenIds = useMemo(
    () => computeCanvasHiddenNodeIds(storeNodes, storeEdges, collapsedNodeIds, teamViewRootId),
    [storeNodes, collapsedNodeIds, storeEdges, teamViewRootId]
  );
  const childrenMap = useMemo(() => buildChildrenMap(storeEdges), [storeEdges]);
  const descendantCounts = useMemo(() => computeDescendantCounts(storeEdges), [storeEdges]);
  const visibleNodes = useMemo(
    () => (hiddenIds.size === 0 ? storeNodes : storeNodes.filter((n) => !hiddenIds.has(n.id))),
    [storeNodes, hiddenIds]
  );

  // Groupes de feuilles effectivement empilés (disposition compacte) :
  // poignée cible à gauche et lien parent routé « en épine ». La détection est
  // géométrique — dès que la fratrie est disposée autrement (rangée, carte
  // déplacée), les liens retombent sur le snap standard, quel que soit le
  // mode de layout. Même logique que l'export (WYSIWYG).
  const stackedIds = useMemo(
    () => computeGeometricStackIds(storeNodes, storeEdges),
    [storeNodes, storeEdges]
  );

  // Cadre de page : surface A4 ou grand format à l'échelle « confort », centrée sur le
  // contenu comme le fera l'export (fit-contain centré).
  const pageGuideEnabled = useOrgChartStore((s) => s.pageGuide);
  const page = useOrgChartStore((s) => s.layout.page) ?? DEFAULT_PAGE;
  const meta = useOrgChartStore((s) => s.meta);

  // Appartenance géométrique des cartes aux pages explicites (multi-pages)
  const hasFrames = frames.length > 0;
  const membership = useMemo(
    () => computeFrameMembership(frames, visibleNodes),
    [frames, visibleNodes]
  );

  // Page implicite (comportement historique) : uniquement sans pages explicites
  const pageGuideNodes = useMemo<Node<PageGuideData>[]>(() => {
    if (!pageGuideEnabled || hasFrames || visibleNodes.length === 0) return [];

    const chrome = {
      title: meta.title,
      footer: meta.footer,
      logoUrl: theme.logoUrl,
      secondaryLogoUrl: theme.secondaryLogoUrl,
    };
    const paperMm = pageSizeMm(page.format, page.orientation);
    const offsets = chromeOffsetsForSetup(page, chrome);
    const avail = availableAreaForSetup(page, chrome);

    // Encombrement du contenu (marge de capture incluse) et son centre
    const xs = visibleNodes.map((n) => n.position.x);
    const ys = visibleNodes.map((n) => n.position.y);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    const display = resolveDisplay(theme);
    const maxRight = Math.max(...visibleNodes.map((n) => n.position.x + computeNodeWidth(n, display.showPhotos)));
    const maxBottom = Math.max(...visibleNodes.map((n) => n.position.y + computeNodeHeight(n, display)));
    const boundsW = (maxRight - minX) * CAPTURE_MARGIN;
    const boundsH = (maxBottom - minY) * CAPTURE_MARGIN;
    const centerX = minX + (maxRight - minX) / 2;
    const centerY = minY + (maxBottom - minY) / 2;

    const px = (mm: number) => mm / COMFORT_MM_PER_PX;
    const width = px(paperMm.width);
    const height = px(paperMm.height);
    const estimate = estimateReadability(boundsW, boundsH, avail.width, avail.height);

    return [
      {
        id: "__page-guide__",
        type: "pageGuide",
        position: { x: centerX - width / 2, y: centerY - height / 2 },
        draggable: false,
        selectable: false,
        focusable: false,
        zIndex: -2,
        data: {
          width,
          height,
          insetLeft: px(page.margin),
          insetRight: px(page.margin),
          insetTop: px(offsets.topOffset),
          insetBottom: px(offsets.bottomOffset),
          hasHeader: offsets.topOffset > page.margin,
          hasFooter: offsets.bottomOffset > page.margin,
          label: `${FORMAT_LABEL[page.format]} ${ORIENTATION_LABEL[page.orientation]} · le contenu doit tenir dans les pointillés`,
          readability: estimate,
          dark: themeMode === "dark",
        },
      },
    ];
  }, [pageGuideEnabled, hasFrames, visibleNodes, page, meta, theme, themeMode]);

  // Pages explicites : une feuille par frame, déplaçable par son étiquette
  // (classe frame-drag-handle) — le déplacement emporte les cartes membres.
  const frameGuideNodes = useMemo<Node<PageGuideData>[]>(() => {
    if (!pageGuideEnabled || !hasFrames) return [];
    const nodesById = new Map(visibleNodes.map((n) => [n.id, n]));

    return frames.map((frame) => {
      const chrome = resolveFrameChrome(frame, meta);
      const pageChrome = {
        title: chrome.title,
        footer: meta.footer,
        logoUrl: theme.logoUrl,
        secondaryLogoUrl: theme.secondaryLogoUrl,
      };
      const size = frameSizePx(frame.page);
      const offsets = chromeOffsetsForSetup(frame.page, pageChrome);
      const avail = availableAreaForSetup(frame.page, pageChrome);

      const members = (membership.byFrame.get(frame.id) ?? [])
        .map((id) => nodesById.get(id))
        .filter((n): n is NonNullable<typeof n> => Boolean(n));
      const display = resolveDisplay(theme);
      let readability: PageGuideData["readability"];
      if (members.length > 0) {
        const minLeft = Math.min(...members.map((n) => n.position.x));
        const minTop = Math.min(...members.map((n) => n.position.y));
        const maxRight = Math.max(...members.map((n) => n.position.x + computeNodeWidth(n, display.showPhotos)));
        const maxBottom = Math.max(...members.map((n) => n.position.y + computeNodeHeight(n, display)));
        readability = frame.page.placement === "exact"
          ? { fontPt: READABLE_PT_GOOD, rating: "good" }
          : estimateReadability((maxRight - minLeft) * CAPTURE_MARGIN, (maxBottom - minTop) * CAPTURE_MARGIN, avail.width, avail.height);
      }

      return {
        id: frameNodeId(frame.id),
        type: "pageGuide" as const,
        position: frame.position,
        draggable: true,
        dragHandle: ".frame-drag-handle",
        // Non sélectionnable au sens React Flow : la feuille ne doit jamais
        // rejoindre un drag de groupe, voler la sélection de cartes, ni (même
        // avec selectable: false) remonter dans onSelectionChange — d'où
        // `data.isSelected` plutôt que le `selected` géré par React Flow.
        selectable: false,
        focusable: false,
        zIndex: -2,
        // La feuille est transparente aux événements (pan au clic droit,
        // lasso, clic droit → menu de fond passent au canevas). Seule
        // l'étiquette (pointer-events-auto) déclenche drag, clic de sélection
        // et menu contextuel.
        style: { pointerEvents: "none" as const },
        data: {
          width: size.width,
          height: size.height,
          insetLeft: mmToPx(frame.page.margin),
          insetRight: mmToPx(frame.page.margin),
          insetTop: mmToPx(offsets.topOffset),
          insetBottom: mmToPx(offsets.bottomOffset),
          hasHeader: offsets.topOffset > frame.page.margin,
          hasFooter: offsets.bottomOffset > frame.page.margin,
          label: `${FORMAT_LABEL[frame.page.format]} ${ORIENTATION_LABEL[frame.page.orientation]} · ${frame.page.placement === "exact" ? "placements préservés" : "ajusté"}`,
          readability,
          dark: themeMode === "dark",
          frameName: frame.name,
          frameColor: frame.color,
          memberCount: members.length,
          isSelected: frame.id === selectedFrameId,
          onSelect: () => selectFrame(frame.id),
        },
      };
    });
  }, [
    pageGuideEnabled,
    hasFrames,
    frames,
    selectedFrameId,
    selectFrame,
    membership,
    visibleNodes,
    meta,
    theme,
    themeMode,
  ]);

  // Éléments d'en-tête/pied de page manipulables (titre, sous-titre, logos,
  // footer) : posés sur le cadre de page, même résolveur que l'export PDF
  // (lib/chromeLayout) — toute divergence visuelle entre les deux est un bug.
  const primaryLogoAspect = useImageAspect(theme.logoUrl);
  const secondaryLogoAspect = useImageAspect(theme.secondaryLogoUrl);
  const pageLogoUrls = useMemo(
    () => frames.flatMap((frame) => [frame.meta?.logoUrl, frame.meta?.secondaryLogoUrl]),
    [frames]
  );
  const pageLogoAspects = useImageAspects(pageLogoUrls);

  const handleChromeResizeEnd = useCallback(
    (
      frameId: string | undefined,
      key: ChromeKey,
      params: { x: number; y: number; width: number; height: number },
      current: ChromeElement
    ) => {
      const isText = isChromeTextKey(key);
      // La boîte d'un élément de texte fait `fontPx * CHROME_TEXT_LINE_HEIGHT`
      // (voir le calcul de `boxHeight` ci-dessous) : il faut retirer cet
      // interligne avant de reconvertir la hauteur glissée en taille de police,
      // sinon la police gonfle un peu plus à chaque redimensionnement.
      const sizeMm = pxToMm(isText ? params.height / CHROME_TEXT_LINE_HEIGHT : params.height);
      const element = {
        ...current,
        x: pxToMm(params.x),
        y: pxToMm(params.y),
        size: isText ? sizeMm * PT_PER_MM : sizeMm,
        ...(!isText ? { width: pxToMm(params.width) } : {}),
      };
      if (frameId) setFrameChromeElement(frameId, key, element);
      else setChromeElement(key, element);
    },
    [setChromeElement, setFrameChromeElement]
  );

  const { chromeElementNodes, resolvedChrome } = useMemo(() => {
    const nodes: Node<ChromeElementData>[] = [];
    // Position résolue de chaque élément, indexée par id de nœud React Flow
    // (sert au commit de fin de drag, qui ne change que x/y).
    const resolved = new Map<string, ChromeElement>();
    if (!pageGuideEnabled) return { chromeElementNodes: nodes, resolvedChrome: resolved };

    interface ChromeItem {
      key: ChromeKey;
      variant: "text" | "logo";
      value: string;
      logoAspect?: number;
    }
    const buildItems = (chrome: {
      title?: string;
      subtitle?: string;
      logoUrl?: string;
      secondaryLogoUrl?: string;
    }): ChromeItem[] => {
      const items: ChromeItem[] = [];
      if (chrome.title) items.push({ key: "title", variant: "text", value: chrome.title });
      if (chrome.subtitle) items.push({ key: "subtitle", variant: "text", value: chrome.subtitle });
      if (chrome.logoUrl) {
        items.push({
          key: "logo",
          variant: "logo",
          value: chrome.logoUrl,
          logoAspect: pageLogoAspects.get(chrome.logoUrl) ?? primaryLogoAspect,
        });
      }
      if (chrome.secondaryLogoUrl) {
        items.push({
          key: "secondaryLogo",
          variant: "logo",
          value: chrome.secondaryLogoUrl,
          logoAspect: pageLogoAspects.get(chrome.secondaryLogoUrl) ?? secondaryLogoAspect,
        });
      }
      if (meta.footer) items.push({ key: "footer", variant: "text", value: meta.footer });
      return items;
    };

    const pushChromeNodes = (
      items: ChromeItem[],
      layout: ChromeLayout | undefined,
      pageSetup: typeof page,
      parentId: string,
      frameId?: string
    ) => {
      for (const { key, variant, value, logoAspect } of items) {
        const isText = variant === "text";
        const element = resolveChromeElement(layout, key, pageSetup, {
          measureTextMm: measureChromeTextMm,
          text: isText ? value : undefined,
          logoAspect,
        });
        const id = chromeNodeId(key, frameId);
        resolved.set(id, element);

        const fontPx = isText ? mmToPx(textHeightMm(element.size)) : undefined;
        const heightPx = isText ? undefined : mmToPx(element.size);
        const widthPx = isText ? undefined : mmToPx(element.width ?? element.size * (logoAspect ?? 1));
        // Boîte de sélection collée au rendu : largeur mesurée du libellé (même
        // police que l'affichage), pas une approximation par nombre de caractères.
        const boxWidth = isText
          ? Math.max(24, mmToPx(measureChromeTextMm(value, element.size, element.bold, element.italic)))
          : widthPx ?? 24;
        const boxHeight = isText ? (fontPx ?? 12) * CHROME_TEXT_LINE_HEIGHT : heightPx ?? 24;

        const textStyle = isText
          ? resolveChromeTextStyle(key, element, themeMode === "dark")
          : undefined;
        nodes.push({
          id,
          type: "chromeElement",
          parentId,
          extent: "parent",
          position: { x: mmToPx(element.x), y: mmToPx(element.y) },
          draggable: true,
          selectable: true,
          zIndex: 5,
          style: { width: boxWidth, height: boxHeight },
          data: {
            chromeKey: key,
            variant,
            value,
            fontPx,
            heightPx,
            widthPx,
            bold: textStyle?.bold,
            italic: textStyle?.italic,
            color: textStyle?.color,
            element,
            dark: themeMode === "dark",
            frameId,
            onResizeEnd: (k: ChromeKey, params: { x: number; y: number; width: number; height: number }) =>
              handleChromeResizeEnd(frameId, k, params, element),
            onStyleChange: (k: ChromeKey, styled: ChromeElement) => {
              if (frameId) setFrameChromeElement(frameId, k, styled);
              else setChromeElement(k, styled);
            },
          },
        });
      }
    };

    if (hasFrames) {
      // Une série d'éléments par page : valeurs héritées du document (titre /
      // sous-titre surchargés par frame.meta), disposition héritée élément par
      // élément (frame.chromeLayout prime sur celle du document).
      for (const frame of frames) {
        pushChromeNodes(
          buildItems(resolveFrameChrome(frame, {
            ...meta,
            logoUrl: theme.logoUrl,
            secondaryLogoUrl: theme.secondaryLogoUrl,
          })),
          { ...meta.chromeLayout, ...frame.chromeLayout },
          frame.page,
          frameNodeId(frame.id),
          frame.id
        );
      }
    } else if (pageGuideNodes.length > 0) {
      pushChromeNodes(
        buildItems({ ...meta, logoUrl: theme.logoUrl, secondaryLogoUrl: theme.secondaryLogoUrl }),
        meta.chromeLayout,
        page,
        "__page-guide__"
      );
    }

    return { chromeElementNodes: nodes, resolvedChrome: resolved };
  }, [
    pageGuideEnabled,
    pageGuideNodes.length,
    hasFrames,
    frames,
    meta,
    page,
    theme.logoUrl,
    theme.secondaryLogoUrl,
    primaryLogoAspect,
    secondaryLogoAspect,
    pageLogoAspects,
    themeMode,
    handleChromeResizeEnd,
    setChromeElement,
    setFrameChromeElement,
  ]);

  const pageElementNodes = useMemo<Node<PageElementData>[]>(() => {
    if (!pageGuideEnabled || !hasFrames) return [];
    return frames.flatMap((frame) => (frame.elements ?? []).map((element) => ({
      id: `page-element:${frame.id}:${element.id}`,
      type: "pageElement" as const,
      parentId: frameNodeId(frame.id),
      extent: "parent" as const,
      position: { x: mmToPx(element.x), y: mmToPx(element.y) },
      draggable: true,
      selectable: true,
      zIndex: 6,
      style: { width: mmToPx(element.width), height: mmToPx(element.height) },
      data: {
        element: { ...element, fontSize: element.fontSize ? mmToPx(element.fontSize * 0.352778) : undefined },
        dark: themeMode === "dark",
        onChange: (patch) => updateFrameElement(frame.id, element.id, {
          ...patch,
          ...(patch.width !== undefined ? { width: pxToMm(patch.width) } : {}),
          ...(patch.height !== undefined ? { height: pxToMm(patch.height) } : {}),
          ...(patch.fontSize !== undefined ? { fontSize: pxToMm(patch.fontSize) / 0.352778 } : {}),
        }),
        onDelete: () => deleteFrameElement(frame.id, element.id),
      },
    })));
  }, [pageGuideEnabled, hasFrames, frames, themeMode, updateFrameElement, deleteFrameElement]);

  // Zones de regroupement visuel par pôle / département (nœuds visibles uniquement)
  const groupNodes = useMemo<Node<GroupBackgroundData>[]>(() => {
    if (!showGroups) return [];
    return computeDepartmentGroups(visibleNodes).map((group) => ({
      id: group.id,
      type: "groupBg",
      position: { x: group.x, y: group.y },
      draggable: false,
      selectable: false,
      focusable: false,
      zIndex: -1,
      data: {
        department: group.department,
        width: group.width,
        height: group.height,
        color: buildGroupTheme(theme, group.colorIndex),
      },
    }));
  }, [visibleNodes, theme, showGroups]);

  // Adapter les nœuds pour le canvas. La sélection n'est PAS estampillée ici :
  // React Flow en est propriétaire (préservée à la poussée, cf. useEffect) et
  // le store n'en garde qu'un miroir via onSelectionChange — réinjecter une
  // copie du store (en retard d'un cycle) crée une boucle infinie de
  // sélection (« Maximum update depth exceeded »).
  const memberRfNodes = useMemo<Node<NodeCardData>[]>(
    () =>
      visibleNodes.map((n) => ({
        id: n.id,
        type: "orgNode",
        position: n.position,
        data: {
          orgNode: n,
          theme,
          level: levels.get(n.id) ?? 0,
          direction: layout.direction,
          targetSide: stackedIds.has(n.id) ? ("left" as const) : undefined,
          childCount: n.id === teamViewRootId ? 0 : childrenMap.get(n.id)?.length ?? 0,
          hiddenCount: collapsedNodeIds.includes(n.id) ? descendantCounts.get(n.id) ?? 0 : 0,
          collapsed: collapsedNodeIds.includes(n.id),
          // Estompage lié au cadre de page : la vue « propre » (cadre masqué,
          // utilisée aussi par les captures d'export) n'estompe rien.
          outOfPage: pageGuideEnabled && hasFrames && membership.orphanIds.has(n.id),
          inheritedAccentColor: inheritedAccentColors.get(n.id),
        },
      })),
    [
      visibleNodes,
      theme,
      levels,
      layout.direction,
      stackedIds,
      childrenMap,
      descendantCounts,
      collapsedNodeIds,
      hasFrames,
      membership,
      pageGuideEnabled,
      inheritedAccentColors,
      teamViewRootId,
    ]
  );

  const initialRfNodes = useMemo<Node[]>(
    () => [...pageGuideNodes, ...frameGuideNodes, ...chromeElementNodes, ...pageElementNodes, ...groupNodes, ...memberRfNodes],
    [pageGuideNodes, frameGuideNodes, chromeElementNodes, pageElementNodes, groupNodes, memberRfNodes]
  );

  // Rectangles des cartes (espace px du canvas) pour le snap géométrique des
  // liens : le côté d'attache est recalculé à chaque déplacement de carte.
  const nodeRects = useMemo(() => {
    const display = resolveDisplay(theme);
    const rects = new Map<string, NodeRect>();
    for (const n of visibleNodes) {
      rects.set(n.id, {
        x: n.position.x,
        y: n.position.y,
        width: computeNodeWidth(n, display.showPhotos),
        height: computeNodeHeight(n, display),
      });
    }
    return rects;
  }, [visibleNodes, theme]);

  const selectedMemberIds = useMemo(
    () => selectedNodeIds.filter((id) => nodeRects.has(id)),
    [selectedNodeIds, nodeRects]
  );
  const selectedRects = useMemo(
    () => selectedMemberIds.map((id) => ({ id, ...nodeRects.get(id)! })),
    [selectedMemberIds, nodeRects]
  );
  const arrangeDisabledReason = useMemo(() => {
    if (!hasFrames || selectedMemberIds.length < 2) return undefined;
    const pages = new Set(
      selectedMemberIds.map((id) => membership.frameOf.get(id) ?? "__outside__")
    );
    return pages.size > 1
      ? "Sélectionnez des cartes d’une même page"
      : undefined;
  }, [hasFrames, selectedMemberIds, membership]);
  const distributionDisabledReasons = useMemo(() => {
    if (selectedRects.length < 3 || arrangeDisabledReason) return undefined;
    const horizontal = distributionGap(selectedRects, "x");
    const vertical = distributionGap(selectedRects, "y");
    return {
      ...(horizontal !== undefined && horizontal < 0
        ? { "distribute-x": "Espace horizontal insuffisant" }
        : {}),
      ...(vertical !== undefined && vertical < 0
        ? { "distribute-y": "Espace vertical insuffisant" }
        : {}),
    };
  }, [selectedRects, arrangeDisabledReason]);
  const arrangeSelectedNodes = useCallback(
    (action: SelectionLayoutAction) => {
      if (arrangeDisabledReason) return;
      setNodePositions(arrangeSelection(selectedRects, action));
    },
    [arrangeDisabledReason, selectedRects, setNodePositions]
  );
  const selectedBranchRootId = useMemo(() => {
    if (selectedMemberIds.length !== 1) return undefined;
    const id = selectedMemberIds[0];
    return (descendantCounts.get(id) ?? 0) > 0 ? id : undefined;
  }, [selectedMemberIds, descendantCounts]);
  const focusTeam = useCallback(() => {
    if (!selectedBranchRootId) return;
    if (!teamViewRootId) setBeforeTeamView(getViewport());
    setTeamView(selectedBranchRootId);
    const hidden = computeCanvasHiddenNodeIds(storeNodes, storeEdges, collapsedNodeIds, selectedBranchRootId);
    const members = storeNodes.filter((node) => !hidden.has(node.id));
    if (!members.length) return;
    const display = resolveDisplay(theme);
    const x = Math.min(...members.map((node) => node.position.x));
    const y = Math.min(...members.map((node) => node.position.y));
    const right = Math.max(...members.map((node) => node.position.x + computeNodeWidth(node, display.showPhotos)));
    const bottom = Math.max(...members.map((node) => node.position.y + computeNodeHeight(node, display)));
    void fitBounds({ x, y, width: right - x, height: bottom - y }, { duration: motionMs(300), padding: 0.23 });
  }, [selectedBranchRootId, teamViewRootId, getViewport, setTeamView, storeNodes, storeEdges, collapsedNodeIds, theme, fitBounds]);

  const exitTeam = () => {
    setTeamView(null);
    const previous = beforeTeamView;
    setBeforeTeamView(null);
    if (previous) void setViewport(previous, { duration: motionMs(300) });
  };

  const createBranchPage = useCallback(async () => {
    if (!selectedBranchRootId) return;
    const frameId = await addFrameForBranch(selectedBranchRootId);
    const frame = useOrgChartStore.getState().frames.find((candidate) => candidate.id === frameId);
    if (!frame) return;
    selectFrame(frame.id);
    requestAnimationFrame(() =>
      fitBounds(frameRectPx(frame), { duration: motionMs(300), padding: 0.1 })
    );
  }, [selectedBranchRootId, addFrameForBranch, selectFrame, fitBounds]);

  // Adapter les connexions (edges) avec un tracé ultra-propre et une animation subtile
  const initialRfEdges = useMemo<Edge[]>(
    () =>
      storeEdges
        .filter((e) => !hiddenIds.has(e.source) && !hiddenIds.has(e.target))
        .map((e) => {
        const touchesSelectedNode = selectedNodeIds.includes(e.source) || selectedNodeIds.includes(e.target);
        const isSelected = selectedEdgeId === e.id;
        const isDotted = e.kind === "dotted";
        const conversionBase = isSelected && isDotted
          ? storeEdges.filter(
              (candidate) => candidate.id !== e.id && !(isHierarchyEdge(candidate) && candidate.target === e.target)
            )
          : [];
        const hierarchyConversionBlocked = isSelected && isDotted
          ? wouldCreateHierarchyCycle(conversionBase, e.source, e.target)
          : false;
        const hierarchyConversionReplacesManager = isSelected && isDotted
          ? storeEdges.some(
              (candidate) => candidate.id !== e.id && isHierarchyEdge(candidate) && candidate.target === e.target
            )
          : false;
        // Snap intelligent : côté d'attache choisi selon la géométrie relative
        // des deux cartes (subordonné dessous → haut de sa carte ; à côté →
        // latéral). Les subordonnés empilés (disposition compacte) gardent le
        // tracé « en épine » historique : bas du parent → côté gauche.
        // Un corridor manuel prend la main même sur une arête issue de la
        // disposition compacte ; « Réinitialiser » restaure alors l'épine.
        const spine = !isDotted && stackedIds.has(e.target) && !e.routing && !e.anchors;
        const sourceRect = nodeRects.get(e.source);
        const targetRect = nodeRects.get(e.target);
        const obstacles = [...nodeRects.entries()]
          .filter(([id]) => id !== e.source && id !== e.target)
          .map(([, rect]) => rect);
        const smartRoute =
          !spine && sourceRect && targetRect
            ? computeSmartRoute(sourceRect, targetRect, obstacles, e.routing, e.anchors)
            : undefined;
        const sides =
          smartRoute
            ? smartRoute
            : { sourceSide: "bottom" as const, targetSide: spine ? ("left" as const) : ("top" as const) };
        const routeAxis =
          sides.sourceSide === "left" || sides.sourceSide === "right" ? ("x" as const) : ("y" as const);
        return {
          id: e.id,
          source: e.source,
          target: e.target,
          sourceHandle: `s-${sides.sourceSide}`,
          targetHandle: `t-${sides.targetSide}`,
          type: "org",
          selected: isSelected,
          // La sélection d'un lien appartient à cet état local (clic direct) :
          // React Flow ne doit jamais la piloter (cf. selectedEdgeId).
          selectable: false,
          animated: touchesSelectedNode,
          data: {
            spine,
            dotted: isDotted,
            routePoints: smartRoute?.points,
            routeAxis,
            routing: e.routing?.axis === routeAxis ? e.routing : undefined,
            hasManualRouting: Boolean(e.routing),
            onRoutingChange: (routing: NonNullable<typeof e.routing>) => setEdgeRouting(e.id, routing),
            sourceRect,
            targetRect,
            anchors: e.anchors,
            onAnchorsChange: (anchors: NonNullable<typeof e.anchors>) => setEdgeAnchors(e.id, anchors),
            hierarchyConversionBlocked,
            hierarchyConversionReplacesManager,
            onKindChange: (kind: "hierarchy" | "dotted") => setEdgeKind(e.id, kind),
            onResetRouting: () => setEdgeRouting(e.id, undefined),
            dark: themeMode === "dark",
          },
          style: {
            stroke: isSelected || touchesSelectedNode
              ? theme.accent
              : themeMode === "dark"
              ? "rgba(161, 161, 170, 0.25)"
              : "rgba(39, 39, 42, 0.15)",
            strokeWidth: isSelected ? 2.25 : touchesSelectedNode ? 2 : 1.25,
            // Rattachement fonctionnel : trait pointillé (format v2)
            strokeDasharray: isDotted ? "6 5" : undefined,
          },
        };
      }),
    [storeEdges, theme.accent, selectedNodeIds, selectedEdgeId, themeMode, stackedIds, hiddenIds, nodeRects, setEdgeKind, setEdgeRouting, setEdgeAnchors]
  );

  const [rfNodes, setRfNodes, onNodesChangeBase] = useNodesState(initialRfNodes);
  const [rfEdges, setRfEdges, onEdgesChangeBase] = useEdgesState(initialRfEdges);

  // La poussée préserve la sélection courante de React Flow : elle ne doit
  // JAMAIS la modifier, sinon chaque poussée déclenche un écho de sélection
  // qui redéclenche une poussée (boucle infinie). La sélection programmatique
  // passe par addSelectedNodes (effet dédié ci-dessous).
  useEffect(() => {
    setRfNodes((prev) => {
      const selected = new Set(prev.filter((n) => n.selected).map((n) => n.id));
      return initialRfNodes.map((n) => (selected.has(n.id) ? { ...n, selected: true } : n));
    });
  }, [initialRfNodes, setRfNodes]);
  useEffect(() => setRfEdges(initialRfEdges), [initialRfEdges, setRfEdges]);

  /**
   * Retire un connecteur dans les deux sources d'état qui participent au
   * rendu. `rfEdges` est une copie de travail React Flow (notamment pendant
   * le déplacement d'une carte), tandis que le store est la source de vérité
   * du fichier. Attendre l'effet de synchronisation entre les deux laisse une
   * fenêtre où React Flow peut conserver un ancien SVG après des suppressions
   * rapprochées. La mise à jour optimiste ferme cette fenêtre ; l'effet
   * ci-dessus reste le garde-fou de réconciliation avec le document.
   */
  const removeEdge = useCallback(
    (edgeId: string) => {
      setRfEdges((current) => current.filter((edge) => edge.id !== edgeId));
      setSelectedEdgeId((current) => (current === edgeId ? null : current));
      setMenu((current) => (current?.edgeId === edgeId ? null : current));
      deleteEdge(edgeId);
    },
    [deleteEdge, setRfEdges]
  );

  // Suppr./Retour arrière suivent le même chemin que le menu contextuel. Le
  // raccourci est volontairement borné à la zone du canvas : jamais dans une
  // saisie ou après avoir focalisé la toolbar/une autre vue de l'éditeur.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Delete" && event.key !== "Backspace") return;
      const target = event.target as HTMLElement | null;
      const isEditable =
        target instanceof HTMLElement &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
      const active = document.activeElement as HTMLElement | null;
      if (isEditable || !active?.closest(".canvas-focus-scope") || !selectedEdgeId) return;

      event.preventDefault();
      removeEdge(selectedEdgeId);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [removeEdge, selectedEdgeId]);

  // Sélection programmatique (annuaire, recherche, menus, ajout de membre) :
  // seule une sélection qui ne PROVIENT PAS du canvas est appliquée côté
  // React Flow. Les mises à jour miroir (onSelectionChange → store) sont
  // reconnues via lastCanvasSelectionRef et ignorées ici — réappliquer un
  // écho du canvas relancerait la boucle infinie de sélection.
  const rfStoreApi = useStoreApi();
  const lastCanvasSelectionRef = useRef<string[]>([]);
  useEffect(() => {
    // Valeurs lues à l'exécution (pas les captures du rendu) : pendant un
    // lasso, plusieurs émissions s'enchaînent dans un même lot et un effet
    // peut s'exécuter avec une capture en retard — comparer du périmé au
    // frais déclencherait une désélection fantôme.
    const storeSelection = useOrgChartStore.getState().selectedNodeIds;
    const mirror = lastCanvasSelectionRef.current;
    const fromCanvas =
      mirror.length === storeSelection.length && storeSelection.every((id) => mirror.includes(id));
    if (fromCanvas) return;
    // Un membre tout juste créé n'atteint React Flow qu'au commit suivant
    // (poussée → StoreUpdater) : appliquer trop tôt viderait la sélection.
    // `rfNodes` en dépendance fait réessayer l'effet quand les nœuds arrivent.
    const { nodeLookup, addSelectedNodes } = rfStoreApi.getState();
    if (!storeSelection.every((id) => nodeLookup.has(id))) return;
    addSelectedNodes(storeSelection);
  }, [selectedNodeIds, rfNodes, rfStoreApi]);

  // Guides magnétiques : cibles construites au début du drag d'une carte,
  // trait(s) violet(s) affichés pendant l'aimantation.
  const snapTargetsRef = useRef<SnapTargets | null>(null);
  const [guides, setGuides] = useState<{ v?: number; h?: number } | null>(null);

  // Écarts façon Figma : rectangles des cartes voisines capturés au début du
  // drag (indépendant du cadre de page), badges en px affichés pendant le
  // déplacement vers le voisin le plus proche dans chaque direction alignée.
  const neighborRectsRef = useRef<Rect[]>([]);
  const [gaps, setGaps] = useState<NeighborGaps | null>(null);

  const onNodesChange = useCallback(
    (changes: Parameters<typeof onNodesChangeBase>[0]) => {
      // Aimantation + écarts pendant le glisser d'une carte seule (les
      // sélections multiples glissent librement) : la position du changement
      // est ajustée avant d'être appliquée — le commit final hérite de la
      // position aimantée.
      const positionChanges = changes.filter((c) => c.type === "position" && c.position);
      if (positionChanges.length === 1) {
        const change = positionChanges[0] as { position: { x: number; y: number }; dragging?: boolean; id: string };
        if (!parseChromeNodeId(change.id) && !parsePageElementNodeId(change.id) && !frameIdFromNodeId(change.id)) {
          const node = storeNodes.find((n) => n.id === change.id);
          const nodeW = node ? computeNodeWidth(node, theme.display?.showPhotos ?? true) : CARD_WIDTH;
          const nodeH = node ? computeNodeHeight(node, resolveDisplay(theme)) : CARD_HEIGHT;

          const targets = snapTargetsRef.current;
          if (targets) {
            const threshold = 8 / Math.max(0.05, getZoom());
            const snapped = snapPosition(
              change.position.x,
              change.position.y,
              nodeW,
              nodeH,
              targets,
              threshold
            );
            change.position = { x: snapped.x, y: snapped.y };
            if (change.dragging) {
              setGuides(
                snapped.vLine !== undefined || snapped.hLine !== undefined
                  ? { v: snapped.vLine, h: snapped.hLine }
                  : null
              );
            }
          }

          if (change.dragging && neighborRectsRef.current.length > 0) {
            const result = neighborGaps(
              { x: change.position.x, y: change.position.y, width: nodeW, height: nodeH },
              neighborRectsRef.current
            );
            setGaps(result.left || result.right || result.top || result.bottom ? result : null);
          }

          // Re-snap et évitement en direct : la carte déplacée peut être une
          // extrémité OU un obstacle pour n'importe quel connecteur.
          if (change.dragging) {
            const draggedRect: NodeRect = {
              x: change.position.x,
              y: change.position.y,
              width: nodeW,
              height: nodeH,
            };
            const liveRects = new Map(nodeRects);
            liveRects.set(change.id, draggedRect);
            setRfEdges((eds) =>
              eds.map((ed) => {
                if ((ed.data as { spine?: boolean } | undefined)?.spine) return ed;
                const sourceRect = liveRects.get(ed.source);
                const targetRect = liveRects.get(ed.target);
                if (!sourceRect || !targetRect) return ed;
                const stored = storeEdges.find((edge) => edge.id === ed.id);
                const obstacles = [...liveRects.entries()]
                  .filter(([id]) => id !== ed.source && id !== ed.target)
                  .map(([, rect]) => rect);
                const route = computeSmartRoute(sourceRect, targetRect, obstacles, stored?.routing, stored?.anchors);
                const sides = route;
                const sourceHandle = `s-${sides.sourceSide}`;
                const targetHandle = `t-${sides.targetSide}`;
                const routeAxis =
                  sides.sourceSide === "left" || sides.sourceSide === "right" ? ("x" as const) : ("y" as const);
                return {
                  ...ed,
                  sourceHandle,
                  targetHandle,
                  data: {
                    ...ed.data,
                    routePoints: route.points,
                    routeAxis,
                    routing: stored?.routing?.axis === routeAxis ? stored.routing : undefined,
                  },
                };
              })
            );
          }
        }
      }

      onNodesChangeBase(changes);
      const memberPositions: Array<{ id: string; position: { x: number; y: number } }> = [];
      for (const change of changes) {
        if (change.type === "position" && change.position && change.dragging === false) {
          const chromeRef = parseChromeNodeId(change.id);
          if (chromeRef) {
            // Simple déplacement (sans redimensionnement) : la taille stockée
            // est conservée, seule la position change.
            const current = resolvedChrome.get(change.id);
            if (current) {
              const element = {
                ...current,
                x: pxToMm(change.position.x),
                y: pxToMm(change.position.y),
              };
              if (chromeRef.frameId) setFrameChromeElement(chromeRef.frameId, chromeRef.key, element);
              else setChromeElement(chromeRef.key, element);
            }
          } else if (parsePageElementNodeId(change.id)) {
            const pageElementRef = parsePageElementNodeId(change.id)!;
            updateFrameElement(pageElementRef.frameId, pageElementRef.elementId, {
              x: pxToMm(change.position.x),
              y: pxToMm(change.position.y),
            });
          } else if (frameIdFromNodeId(change.id)) {
            // Feuille de page : commit géré par onNodeDragStop (déplacement
            // solidaire avec les cartes membres), rien à faire ici.
          } else {
            memberPositions.push({ id: change.id, position: change.position });
          }
        }
      }
      if (memberPositions.length > 0) setNodePositions(memberPositions);
    },
    [
      onNodesChangeBase,
      setNodePositions,
      resolvedChrome,
      setChromeElement,
      setFrameChromeElement,
      updateFrameElement,
      getZoom,
      storeNodes,
      theme,
      nodeRects,
      storeEdges,
      setRfEdges,
    ]
  );

  // Déplacement solidaire d'une page : pendant le glisser de la feuille, les
  // cartes dont le centre était dans la page au départ suivent visuellement ;
  // au relâchement, feuille + cartes sont déplacées dans le store en une seule
  // entrée d'historique (moveFrameWithContent).
  const frameDragRef = useRef<{
    frameId: string;
    startPos: { x: number; y: number };
    memberStarts: Map<string, { x: number; y: number }>;
  } | null>(null);

  const onNodeDragStart = useCallback(
    (_event: MouseEvent | TouchEvent, node: Node) => {
      const frameId = frameIdFromNodeId(node.id);
      if (frameId) {
        const memberIds = membership.byFrame.get(frameId) ?? [];
        const byId = new Map(storeNodes.map((n) => [n.id, n]));
        const memberStarts = new Map<string, { x: number; y: number }>();
        for (const id of memberIds) {
          const member = byId.get(id);
          if (member) memberStarts.set(id, { ...member.position });
        }
        frameDragRef.current = { frameId, startPos: { ...node.position }, memberStarts };
        return;
      }
      // Carte membre : prépare les rectangles voisins (écarts, toujours) et
      // les cibles d'aimantation (cartes voisines + marges / bords / axes
      // centraux des pages visibles, seulement si le cadre de page est actif).
      if (node.type === "orgNode") {
        const cardRects: Rect[] = visibleNodes
          .filter((n) => n.id !== node.id)
          .map((n) => ({
            x: n.position.x,
            y: n.position.y,
            width: computeNodeWidth(n, theme.display?.showPhotos ?? true),
            height: CARD_HEIGHT,
          }));
        neighborRectsRef.current = cardRects;

        if (pageGuideEnabled) {
          const pageRects: Rect[] = [];
          for (const pg of [...pageGuideNodes, ...frameGuideNodes]) {
            const d = pg.data;
            // Feuille entière (bords + centre) et zone utile (marges)
            pageRects.push({ x: pg.position.x, y: pg.position.y, width: d.width, height: d.height });
            pageRects.push({
              x: pg.position.x + d.insetLeft,
              y: pg.position.y + d.insetTop,
              width: d.width - d.insetLeft - d.insetRight,
              height: d.height - d.insetTop - d.insetBottom,
            });
          }
          snapTargetsRef.current = mergeTargets(rectTargets(cardRects), rectTargets(pageRects));
        }
      }
    },
    [membership, storeNodes, pageGuideEnabled, visibleNodes, pageGuideNodes, frameGuideNodes, theme.display?.showPhotos]
  );

  const onNodeDrag = useCallback(
    (_event: MouseEvent | TouchEvent, node: Node) => {
      const drag = frameDragRef.current;
      if (!drag || frameIdFromNodeId(node.id) !== drag.frameId) return;
      const dx = node.position.x - drag.startPos.x;
      const dy = node.position.y - drag.startPos.y;
      setRfNodes((nodes) =>
        nodes.map((n) => {
          const start = drag.memberStarts.get(n.id);
          return start ? { ...n, position: { x: start.x + dx, y: start.y + dy } } : n;
        })
      );
    },
    [setRfNodes]
  );

  const onNodeDragStop = useCallback(
    (_event: MouseEvent | TouchEvent, node: Node) => {
      snapTargetsRef.current = null;
      neighborRectsRef.current = [];
      setGuides(null);
      setGaps(null);
      const drag = frameDragRef.current;
      if (!drag || frameIdFromNodeId(node.id) !== drag.frameId) return;
      frameDragRef.current = null;
      moveFrameWithContent(drag.frameId, node.position, [...drag.memberStarts.keys()]);
    },
    [moveFrameWithContent]
  );

  const onConnect = useCallback(
    (connection: Connection) => {
      if (connection.source && connection.target) {
        addEdge(connection.source, connection.target);
      }
    },
    [addEdge]
  );

  // Tirer un lien depuis la poignée source et le lâcher dans le vide crée
  // directement un subordonné à cet endroit (pattern « add node on edge drop »).
  const onConnectEnd = useCallback(
    (event: MouseEvent | TouchEvent, connectionState: FinalConnectionState) => {
      if (connectionState.isValid) return;
      const from = connectionState.fromNode;
      if (!from || from.type !== "orgNode" || connectionState.fromHandle?.type !== "source") return;
      // connectionState.to est en coordonnées écran relatives au conteneur,
      // pas en coordonnées flow — on repart du pointeur (souris ou tactile).
      const point = "changedTouches" in event ? event.changedTouches[0] : event;
      if (!point) return;
      const to = screenToFlowPosition({ x: point.clientX, y: point.clientY });
      addNodeAt({ x: to.x - CARD_WIDTH / 2, y: to.y - CARD_HEIGHT / 2 }, from.id);
    },
    [addNodeAt, screenToFlowPosition]
  );

  const onNodeContextMenu = useCallback(
    (event: React.MouseEvent, node: Node) => {
      event.preventDefault();
      const frameId = frameIdFromNodeId(node.id);
      if (frameId) {
        // Feuille d'une page explicite : menu de page
        setMenu({ x: event.clientX, y: event.clientY, frameId });
        return;
      }
      const chromeRef = parseChromeNodeId(node.id);
      if (chromeRef?.frameId) {
        setMenu({ x: event.clientX, y: event.clientY, frameId: chromeRef.frameId });
        return;
      }
      if (node.type !== "orgNode") {
        // Éléments d'en-tête/pied, cadre implicite ou fond de groupe : pas un
        // membre — on retombe sur le menu de fond (ajouter un membre ici…),
        // comme si le clic avait atteint le canevas vide.
        const { clientX, clientY } = event;
        setMenu({ x: clientX, y: clientY, flowPos: screenToFlowPosition({ x: clientX, y: clientY }) });
        return;
      }
      selectNodes([node.id]);
      setMenu({ x: event.clientX, y: event.clientY, nodeId: node.id });
    },
    [selectNodes, screenToFlowPosition]
  );

  const onEdgeContextMenu = useCallback((event: React.MouseEvent, edge: Edge) => {
    event.preventDefault();
    setSelectedEdgeId(edge.id);
    setMenu({ x: event.clientX, y: event.clientY, edgeId: edge.id });
  }, []);

  const onEdgeClick = useCallback(
    (_event: React.MouseEvent, edge: Edge) => {
      // Parité avec la sélection native de React Flow (addSelectedEdges) :
      // cliquer un lien désélectionne les cartes.
      selectNodes([]);
      setSelectedEdgeId(edge.id);
    },
    [selectNodes]
  );

  const onPaneContextMenu = useCallback(
    (event: React.MouseEvent | MouseEvent) => {
      event.preventDefault();
      const { clientX, clientY } = event;
      const flowPos = screenToFlowPosition({ x: clientX, y: clientY });
      // Le fond de la feuille est transparent aux événements pour préserver
      // le lasso. On requalifie donc ici explicitement sa bande d'en-tête :
      // clic droit dans l'identité d'une page = menu de composition de page.
      const headerFrame = frames.find((frame) => {
        const rect = frameRectPx(frame);
        const headerBottom = frame.position.y + mmToPx(frame.page.margin + 24);
        return flowPos.x >= rect.x && flowPos.x <= rect.x + rect.width && flowPos.y >= rect.y && flowPos.y <= headerBottom;
      });
      if (headerFrame) {
        selectFrame(headerFrame.id);
        setMenu({ x: clientX, y: clientY, frameId: headerFrame.id, flowPos });
        return;
      }
      setMenu({
        x: clientX,
        y: clientY,
        flowPos,
      });
    },
    [screenToFlowPosition, frames, selectFrame]
  );

  // Centre une carte sur sa page : la feuille explicite (frame) qui contient
  // son centre, ou la page implicite sinon — même géométrie que le cadre de
  // page affiché (pageGuideNodes / frameGuideNodes), donc le résultat colle
  // pile à ce que l'utilisateur voit.
  const centerNodeOnPage = useCallback(
    (nodeId: string) => {
      const node = storeNodes.find((n) => n.id === nodeId);
      if (!node) return;
      const nodeW = computeNodeWidth(node, theme.display?.showPhotos ?? true);

      const frameId = membership.frameOf.get(nodeId);
      let rect: { x: number; y: number; width: number; height: number } | undefined;
      if (frameId) {
        const frame = frames.find((f) => f.id === frameId);
        if (frame) rect = frameRectPx(frame);
      } else {
        const guide = pageGuideNodes[0];
        if (guide) rect = { x: guide.position.x, y: guide.position.y, width: guide.data.width, height: guide.data.height };
      }
      if (!rect) return;

      setNodePosition(nodeId, {
        x: rect.x + rect.width / 2 - nodeW / 2,
        y: rect.y + rect.height / 2 - CARD_HEIGHT / 2,
      });
      requestAnimationFrame(() => fitBounds(rect!, { duration: motionMs(300), padding: 0.15 }));
    },
    [storeNodes, theme.display?.showPhotos, membership, frames, pageGuideNodes, setNodePosition, fitBounds]
  );

  const menuItems = useMemo<ContextMenuItem[]>(() => {
    if (!menu) return [];

    if (menu.edgeId) {
      const edge = storeEdges.find((e) => e.id === menu.edgeId);
      if (!edge) return [];
      const isDotted = !isHierarchyEdge(edge);
      // La conversion vers hiérarchique remplace l'ancien responsable ;
      // elle est bloquée si elle créerait un cycle.
      const conversionBase = storeEdges.filter(
        (e) => e.id !== edge.id && !(isHierarchyEdge(e) && e.target === edge.target)
      );
      const cycleBlocked = isDotted && wouldCreateHierarchyCycle(conversionBase, edge.source, edge.target);
      return [
        {
          label: edge.routing ? "Réinitialiser le tracé automatique" : "Ajuster le tracé",
          hint: edge.routing ? "évite les cartes" : "faire glisser la poignée",
          onClick: () => {
            if (edge.routing) {
              setEdgeRouting(edge.id, undefined);
              return;
            }
            const sourceRect = nodeRects.get(edge.source);
            const targetRect = nodeRects.get(edge.target);
            if (!sourceRect || !targetRect) return;
            const route = computeSmartRoute(sourceRect, targetRect);
            const axis = route.sourceSide === "left" || route.sourceSide === "right" ? "x" : "y";
            const middle = route.points[Math.floor(route.points.length / 2)];
            setEdgeRouting(edge.id, { axis, value: axis === "x" ? middle.x : middle.y });
          },
        },
        {
          label: isDotted ? "Convertir en lien hiérarchique" : "Convertir en lien fonctionnel",
          hint: isDotted ? (cycleBlocked ? "créerait un cycle" : undefined) : "pointillé",
          disabled: cycleBlocked,
          onClick: () => setEdgeKind(edge.id, isDotted ? "hierarchy" : "dotted"),
        },
        {
          label: "Supprimer le lien",
          hint: "Suppr.",
          danger: true,
          separator: true,
          onClick: () => removeEdge(edge.id),
        },
      ];
    }

    if (menu.frameId) {
      const frameId = menu.frameId;
      const frame = frames.find((f) => f.id === frameId);
      if (!frame) return [];
      const memberCount = membership.byFrame.get(frameId)?.length ?? 0;
      return [
        {
          label: "Ajouter un texte dans l’en-tête",
          onClick: () => addFrameElement(frameId, {
            type: "text",
            value: "Double-cliquez pour modifier",
            x: Math.max(frame.page.margin, pxToMm((menu.flowPos?.x ?? frame.position.x) - frame.position.x)),
            y: Math.max(frame.page.margin, pxToMm((menu.flowPos?.y ?? frame.position.y) - frame.position.y)),
            width: 80, height: 14, fontSize: 12, color: "#27272A",
          }),
        },
        {
          label: "Ajouter un logo ou une image",
          onClick: () => {
            setPendingPageImageFrameId(frameId);
            requestAnimationFrame(() => pageImageInputRef.current?.click());
          },
        },
        {
          label: "Recadrer sur la page",
          separator: true,
          onClick: () => fitBounds(frameRectPx(frame), { duration: motionMs(300), padding: 0.1 }),
        },
        {
          label: "Ranger le contenu de la page",
          hint: memberCount > 0 ? `${memberCount} carte${memberCount > 1 ? "s" : ""}` : undefined,
          disabled: memberCount === 0,
          onClick: () => void arrangeFrame(frameId),
        },
        {
          label: "Dupliquer la page",
          hint: memberCount > 0 ? `avec ${memberCount} carte${memberCount > 1 ? "s" : ""}` : "vide",
          onClick: () => duplicateFrame(frameId),
        },
        {
          label: "Supprimer la page",
          hint: "les cartes restent",
          danger: true,
          separator: true,
          onClick: () => deleteFrame(frameId),
        },
      ];
    }

    if (menu.nodeId) {
      const nodeId = menu.nodeId;
      const childCount = childrenMap.get(nodeId)?.length ?? 0;
      const isCollapsed = collapsedNodeIds.includes(nodeId);
      const teamCount = descendantCounts.get(nodeId) ?? 0;
      const parentEdge = storeEdges.find((e) => isHierarchyEdge(e) && e.target === nodeId);
      const items: ContextMenuItem[] = [
        { label: "Modifier la fiche", onClick: () => onEditSelection?.("role") },
        { label: "Ajouter un subordonné", hint: "Tab", onClick: () => { addNode(nodeId); onEditSelection?.("name"); } },
        { label: "Ajouter un collègue", hint: "Entrée", onClick: () => addNode(parentEdge?.source) },
        { label: "Dupliquer le membre", hint: "⌘/Ctrl+D", onClick: () => duplicateNode(nodeId) },
      ];
      if (pageGuideEnabled) {
        const nodeFrameId = membership.frameOf.get(nodeId);
        const targetPage = nodeFrameId ? frames.find((f) => f.id === nodeFrameId)?.page : page;
        items.push({
          label: "Centrer sur la page",
          hint: targetPage ? `${FORMAT_LABEL[targetPage.format]} ${ORIENTATION_LABEL[targetPage.orientation]}` : undefined,
          onClick: () => centerNodeOnPage(nodeId),
        });
      }
      if (childCount > 0) {
        items.push({ label: "Sélectionner toute la branche", onClick: () => {
          useOrgChartStore.getState().selectBranch(nodeId);
          document.querySelector<HTMLElement>("[data-editor-canvas]")?.focus({ preventScroll: true });
        } });
        if (nodeId !== teamViewRootId) items.push({ label: "Voir cette équipe", onClick: focusTeam });
        if (nodeId !== teamViewRootId) items.push({
          label: isCollapsed ? "Déplier la branche" : "Replier la branche",
          hint: `${teamCount} membre${teamCount > 1 ? "s" : ""}`,
          separator: true,
          onClick: () => toggleCollapsed(nodeId),
        });
        items.push({
          label: "Créer une page de pôle",
          hint: `${teamCount + 1} carte${teamCount + 1 > 1 ? "s" : ""} copiée${teamCount + 1 > 1 ? "s" : ""}`,
          onClick: async () => {
            const frameId = await addFrameForBranch(nodeId);
            const frame = useOrgChartStore.getState().frames.find((f) => f.id === frameId);
            if (frame) {
              // fitBounds : indépendant du rendu du nœud (qui peut suivre d'une frame)
              requestAnimationFrame(() => fitBounds(frameRectPx(frame), { duration: motionMs(300), padding: 0.1 }));
            }
          },
        });
      }
      if (parentEdge) {
        items.push({
          label: "Détacher du responsable",
          separator: childCount === 0,
          onClick: () => removeEdge(parentEdge.id),
        });
      }
      items.push({
        label: "Supprimer ce membre",
        hint: "Suppr",
        danger: true,
        separator: true,
        onClick: () => deleteNode(nodeId),
      });
      return items;
    }

    const flowPos = menu.flowPos ?? { x: 0, y: 0 };
    const items: ContextMenuItem[] = [
      {
        label: "Ajouter un membre ici",
        onClick: () => addNodeAt({ x: flowPos.x - CARD_WIDTH / 2, y: flowPos.y - CARD_HEIGHT / 2 }),
      },
      {
        label: hasFrames ? "Ajouter une page" : "Ajouter une page (multi-pages)",
        onClick: () => {
          const frameId = addFrame();
          const frame = useOrgChartStore.getState().frames.find((f) => f.id === frameId);
          if (frame) {
            requestAnimationFrame(() => fitBounds(frameRectPx(frame), { duration: motionMs(300), padding: 0.1 }));
          }
        },
      },
      {
        label: "Ranger automatiquement",
        separator: true,
        onClick: async () => {
          await applyAutoLayout();
          requestAnimationFrame(() => fitView({ duration: motionMs(300), padding: 0.2 }));
        },
      },
      { label: "Recadrer la vue", onClick: () => fitView({ duration: motionMs(300), padding: 0.2 }) },
    ];
    if (collapsedNodeIds.length > 0) {
      items.push({ label: "Tout déplier", separator: true, onClick: expandAll });
    }
    return items;
  }, [
    menu,
    childrenMap,
    collapsedNodeIds,
    descendantCounts,
    storeEdges,
    nodeRects,
    frames,
    membership,
    hasFrames,
    addNode,
    addNodeAt,
    duplicateNode,
    deleteNode,
    removeEdge,
    teamViewRootId,
    toggleCollapsed,
    expandAll,
    applyAutoLayout,
    setEdgeKind,
    setEdgeRouting,
    fitView,
    fitBounds,
    addFrame,
    addFrameForBranch,
    arrangeFrame,
    duplicateFrame,
    deleteFrame,
    addFrameElement,
    pageGuideEnabled,
    page,
    centerNodeOnPage,
    onEditSelection,
    focusTeam,
  ]);

  const onSelectionChange: OnSelectionChangeFunc = useCallback(
    ({ nodes }) => {
      // Les éléments libres ont leur propre sélection React Flow. Ils ne sont
      // pas des membres : ne jamais écrire leurs ids dans selectedNodeIds,
      // sinon l'inspecteur et les raccourcis de l'organigramme les désélectionnent.
      const memberIds = nodes.filter((node) => node.type === "orgNode").map((node) => node.id);
      lastCanvasSelectionRef.current = memberIds;
      selectNodes(memberIds);
      // Sélectionner des cartes (clic, lasso) désélectionne le lien actif.
      // Les arêtes émises par React Flow ne sont PAS reflétées ici : ce ne
      // sont que l'écho de nos propres flags (cf. selectedEdgeId).
      if (nodes.length > 0) setSelectedEdgeId((prev) => (prev === null ? prev : null));
    },
    [selectNodes]
  );

  // Clic sur le fond du canevas : désélectionne explicitement cartes ET page
  // (onSelectionChange seul ne suffit pas à effacer une page sélectionnée,
  // cf. commentaire de selectNodes dans le store).
  const onPaneClick = useCallback(() => {
    selectNodes([]);
    selectFrame(null);
    setSelectedEdgeId(null);
  }, [selectNodes, selectFrame]);

  // Couleurs de fond de la grille
  const gridColor = themeMode === "dark" ? "rgba(255, 255, 255, 0.04)" : "rgba(0, 0, 0, 0.05)";
  const maskColor = themeMode === "dark" ? "rgba(9, 9, 11, 0.7)" : "rgba(250, 249, 246, 0.7)";

  // Appareil disposant d'un pointeur tactile (tablette, écran tactile,
  // hybride) : on adopte le comportement Figma — un doigt glisse pour
  // déplacer le canevas, sans passer par Espace ou un bouton de souris
  // dédié. `any-pointer` (et pas seulement `pointer`) pour capter aussi les
  // PC portables tactiles où la souris/trackpad reste le pointeur principal.
  const isCoarsePointer = useMemo(
    () => typeof window !== "undefined" && window.matchMedia("(any-pointer: coarse)").matches,
    []
  );

  return (
    <div
      ref={ref}
      className="canvas-focus-scope h-full w-full focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary-500"
      data-editor-canvas
      role="region"
      aria-label="Canevas de l’organigramme"
      tabIndex={0}
      onPointerDownCapture={(event) => {
        // Une sélection à la souris donne les raccourcis au canevas, sans
        // voler le focus aux champs ou aux commandes qu'il contient.
        if (isCanvasShortcutTarget(event.target)) {
          event.currentTarget.focus({ preventScroll: true });
        }
      }}
    >
      <ReactFlow
        nodes={rfNodes}
        edges={rfEdges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChangeBase}
        onConnect={onConnect}
        onConnectEnd={onConnectEnd}
        onNodeDragStart={onNodeDragStart}
        onNodeDrag={onNodeDrag}
        onNodeDragStop={onNodeDragStop}
        onNodeContextMenu={onNodeContextMenu}
        onEdgeClick={onEdgeClick}
        onEdgeContextMenu={onEdgeContextMenu}
        onPaneContextMenu={onPaneContextMenu}
        onSelectionChange={onSelectionChange}
        onPaneClick={onPaneClick}
        onPointerMove={(event) => {
          if (collaboration.status !== "active") return;
          collaboration.updateCursor(
            screenToFlowPosition({ x: event.clientX, y: event.clientY }),
          );
        }}
        onPointerLeave={() => collaboration.updateCursor(null)}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        fitView
        minZoom={0.1}
        maxZoom={2}
        proOptions={{ hideAttribution: true }}
        selectionOnDrag={!isCoarsePointer}
        selectionMode={SelectionMode.Partial}
        panOnDrag={isCoarsePointer ? true : [1, 2]}
        panOnScroll
        panOnScrollSpeed={0.8}
        zoomOnScroll={false}
        zoomOnPinch
        deleteKeyCode={null}
        multiSelectionKeyCode={["Meta", "Control"]}
        className="transition-colors duration-300"
      >
        <Background gap={24} color={gridColor} />
        {collaboration.status === "active" && (
          <ViewportPortal>
            {collaboration.participants
              .filter((participant) => !participant.isLocal)
              .flatMap((participant) =>
                participant.selectedNodeIds.map((nodeId) => {
                  const rect = nodeRects.get(nodeId);
                  if (!rect) return null;
                  return (
                    <div
                      key={`${participant.clientId}:${nodeId}`}
                      className="pointer-events-none absolute z-[90] rounded-2xl"
                      style={{
                        left: rect.x - 3,
                        top: rect.y - 3,
                        width: rect.width + 6,
                        height: rect.height + 6,
                        border: `3px solid ${participant.color}`,
                      }}
                    >
                      <span
                        className="absolute -top-6 left-0 whitespace-nowrap rounded px-1.5 py-0.5 text-[10px] font-bold text-white shadow-sm"
                        style={{ background: participant.color }}
                      >
                        {participant.editingNodeId === nodeId
                          ? `${participant.name} · modifie`
                          : participant.name}
                      </span>
                    </div>
                  );
                }),
              )}
            {collaboration.participants
              .filter((participant) => !participant.isLocal && participant.cursor)
              .map((participant) => {
                const cursor = participant.cursor!;
                const invZoom = 1 / Math.max(0.05, getZoom());
                return (
                  <div
                    key={participant.clientId}
                    className="pointer-events-none absolute left-0 top-0 z-[100] flex items-start"
                    style={{
                      transform: `translate(${cursor.x}px, ${cursor.y}px) scale(${invZoom})`,
                      transformOrigin: "top left",
                    }}
                  >
                    <svg width="18" height="22" viewBox="0 0 18 22" aria-hidden="true">
                      <path
                        d="M2 1.5 16 12l-7 .8-4.2 6.4L2 1.5Z"
                        fill={participant.color}
                        stroke="white"
                        strokeWidth="1.5"
                      />
                    </svg>
                    <span
                      className="-ml-1 mt-4 whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-bold text-white shadow-lg"
                      style={{ background: participant.color }}
                    >
                      {participant.name}
                    </span>
                  </div>
                );
              })}
          </ViewportPortal>
        )}
        <SelectionToolbar
          nodeIds={selectedMemberIds}
          theme={theme}
          themeMode={themeMode}
          onArrange={arrangeSelectedNodes}
          arrangeDisabledReason={arrangeDisabledReason}
          distributionDisabledReasons={distributionDisabledReasons}
          onColorChange={(color) => updateNodesStyleOverride(selectedMemberIds, { accentColor: color })}
          onOpenMenu={(event) => {
            const id = selectedMemberIds[0];
            if (!id) return;
            const rect = event.currentTarget.getBoundingClientRect();
            setMenu({ x: rect.left, y: rect.bottom + 6, nodeId: id });
          }}
          onDuplicate={() => {
            const id = selectedMemberIds[0];
            if (id) duplicateNode(id);
          }}
          docked={dockSelection}
          onOpenInspector={() => onEditSelection?.("role")}
          onAddChild={() => {
            const id = selectedMemberIds[0];
            if (id) {
              addNode(id);
              onEditSelection?.("name");
            }
          }}
          onFocusTeam={selectedBranchRootId && selectedBranchRootId !== teamViewRootId ? focusTeam : undefined}
          onCreateBranchPage={selectedBranchRootId ? createBranchPage : undefined}
        />
        {teamRoot && (
          <Panel position="top-center" className="max-w-[calc(100%_-_2rem)]">
            <div className="flex items-center gap-2 rounded-full border border-primary-300 bg-white px-2 py-1 pl-3 text-xs text-primary-900 shadow dark:border-primary-700 dark:bg-zinc-900 dark:text-primary-100">
              <span className="truncate">Équipe de {teamRoot.data.name || "ce membre"}</span>
              <button type="button" onClick={exitTeam} className="shrink-0 rounded-full px-2 py-1.5 font-semibold hover:bg-primary-100 focus-visible:outline-2 focus-visible:outline-primary-500 dark:hover:bg-primary-950">Tout afficher</button>
            </div>
          </Panel>
        )}
        <CanvasNavigation showMap={showMiniMap} toggleMap={toggleMap} />
        {showMiniMap && <MiniMap ariaLabel="Mini-carte" pannable zoomable maskColor={maskColor} className="max-sm:!bottom-14" />}

        {/* Guides magnétiques : traits violets pendant l'aimantation */}
        {guides && (guides.v !== undefined || guides.h !== undefined) && (
          <ViewportPortal>
            {guides.v !== undefined && (
              <div
                className="pointer-events-none"
                style={{
                  position: "absolute",
                  left: guides.v,
                  top: -100000,
                  width: 1,
                  height: 200000,
                  background: "rgba(109, 74, 174, 0.7)",
                }}
              />
            )}
            {guides.h !== undefined && (
              <div
                className="pointer-events-none"
                style={{
                  position: "absolute",
                  top: guides.h,
                  left: -100000,
                  height: 1,
                  width: 200000,
                  background: "rgba(109, 74, 174, 0.7)",
                }}
              />
            )}
          </ViewportPortal>
        )}

        {/* Écarts façon Figma : segment + badge en px vers le voisin le plus
            proche dans chaque direction alignée, pendant le glisser d'une
            carte. Le badge est mis à l'échelle inverse du zoom pour rester
            lisible à taille d'écran constante, comme dans Figma. */}
        {gaps && (
          <ViewportPortal>
            {(["left", "right", "top", "bottom"] as const).map((dir) => {
              const g = gaps[dir];
              if (!g) return null;
              const horizontal = g.axis === "x";
              const midpoint = (g.from + g.to) / 2;
              const invZoom = 1 / Math.max(0.05, getZoom());
              return (
                <div key={dir}>
                  <div
                    className="pointer-events-none"
                    style={
                      horizontal
                        ? { position: "absolute", left: g.from, top: g.at, width: g.to - g.from, height: 1, background: "rgba(109, 74, 174, 0.85)" }
                        : { position: "absolute", top: g.from, left: g.at, height: g.to - g.from, width: 1, background: "rgba(109, 74, 174, 0.85)" }
                    }
                  />
                  <div
                    className="pointer-events-none select-none rounded px-1.5 py-0.5 text-[11px] font-semibold text-white shadow-sm"
                    style={{
                      position: "absolute",
                      left: horizontal ? midpoint : g.at,
                      top: horizontal ? g.at : midpoint,
                      transform: `translate(-50%, -50%) scale(${invZoom})`,
                      background: "#6D4AAE",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {Math.round(g.gap)}
                  </div>
                </div>
              );
            })}
          </ViewportPortal>
        )}
      </ReactFlow>

      {menu && (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          items={menuItems}
          onClose={() => setMenu(null)}
          themeMode={themeMode}
          colors={menu.nodeId ? [...new Set([theme.accent, ...theme.palette])].slice(0, 5) : undefined}
          onColorChange={menu.nodeId ? (color) => updateNodesStyleOverride([menu.nodeId!], { accentColor: color }) : undefined}
        />
      )}
      <input
        ref={pageImageInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          const frameId = pendingPageImageFrameId;
          if (!file || !frameId) return;
          const reader = new FileReader();
          reader.onload = () => {
            addFrameElement(frameId, { type: "image", value: reader.result as string, x: 8, y: 8, width: 36, height: 22 });
            setPendingPageImageFrameId(null);
          };
          reader.readAsDataURL(file);
          event.target.value = "";
        }}
      />
    </div>
  );
});

Canvas.displayName = "Canvas";
