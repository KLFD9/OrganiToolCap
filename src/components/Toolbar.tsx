import { changedCardIds } from "../lib/directoryEditions";
import { ChangeReviewDialog } from "./ChangeReviewDialog";
import { applyPeopleUpdate, planPeopleUpdate, type PeopleUpdatePlan } from "../lib/peopleUpdate";
import { useEffect, useRef, useState } from "react";
import { useReactFlow } from "@xyflow/react";
import {
  FilePlus2,
  Sparkles,
  FolderOpen,
  FileSpreadsheet,
  Undo2,
  Redo2,
  Wand2,
  Shrink,
  Maximize,
  Boxes,
  Users,
  Presentation,
  Sun,
  Moon,
  Save,
  SaveAll,
  Download,
  Frame,
  ChevronDown,
  SlidersHorizontal,
  Eye,
  GitCompareArrows,
  Share2,
} from "lucide-react";
import { hasSameDocument, useOrgChartStore } from "../store/useOrgChartStore";
import { openOrgChartFile, parseOrgChartFile, saveOrgChartFile, FileFormatError } from "../lib/fileIO";
import { CsvFormatError, type CsvImportResult } from "../lib/csvImport";
import { preparePeopleCsv } from "../lib/peopleTable";
import { ExcelWorkflowDialog, type SpreadsheetMode } from "./ExcelWorkflowDialog";
import type { WorkbookSheet } from "../lib/xlsxImport";
import type { OrgChartDiff } from "../lib/orgChartDiff";
import { availableAreaForSetup, DEFAULT_PAGE } from "../lib/readability";
import { demoCompany } from "../templates/demoCompany";
import { CsvImportDialog } from "./CsvImportDialog";
import { SpreadsheetImportDialog } from "./SpreadsheetImportDialog";
import { OrgChartDiffDialog } from "./OrgChartDiffDialog";
import { resolveDisplay, type OrgChartFile } from "../types/orgchart";
import { useCollaboration } from "../collaboration/CollaborationContext";
import { clearDraft } from "../lib/db";
import { ChartSearch } from "./ChartSearch";
import type { ChartSearchResult } from "../lib/chartSearch";
import { frameRectPx } from "../lib/frames";
import { collaborationToolbarLabel } from "../lib/collaborationStatus";

interface ToolbarProps {
  onExportClick: () => void;
  onNewClick: () => void;
  themeMode: "light" | "dark";
  onToggleTheme: () => void;
  showGroups: boolean;
  onToggleGroups: () => void;
  onTogglePresentation: () => void;
  directoryOpen: boolean;
  onCardsChanged: (ids: Set<string>) => void;
  onToggleDirectory: () => void;
  spreadsheetMode: SpreadsheetMode | null;
  onSpreadsheetModeChange: (mode: SpreadsheetMode | null) => void;
}

function motionDuration(ms: number): number {
  if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
    return 0;
  }
  return ms;
}

export function Toolbar({
  onExportClick,
  onNewClick,
  themeMode,
  onToggleTheme,
  showGroups,
  onToggleGroups,
  onTogglePresentation,
  directoryOpen,
  onCardsChanged,
  onToggleDirectory,
  spreadsheetMode,
  onSpreadsheetModeChange,
}: ToolbarProps) {
  const title = useOrgChartStore((s) => s.meta.title);
  const isDirty = useOrgChartStore((s) => s.isDirty);
  const hasFileHandle = useOrgChartStore((s) => Boolean(s.fileHandle));
  const layout = useOrgChartStore((s) => s.layout);
  const setTitle = useOrgChartStore((s) => s.setTitle);
  const loadFile = useOrgChartStore((s) => s.loadFile);
  const loadImportedFile = useOrgChartStore((s) => s.loadImportedFile);
  const toFile = useOrgChartStore((s) => s.toFile);
  const setLayoutDirection = useOrgChartStore((s) => s.setLayoutDirection);
  const applyAutoLayout = useOrgChartStore((s) => s.applyAutoLayout);
  const applyAutoLayoutForPage = useOrgChartStore((s) => s.applyAutoLayoutForPage);
  const applyCompactLayout = useOrgChartStore((s) => s.applyCompactLayout);
  const pageGuide = useOrgChartStore((s) => s.pageGuide);
  const togglePageGuide = useOrgChartStore((s) => s.togglePageGuide);
  const undo = useOrgChartStore((s) => s.undo);
  const redo = useOrgChartStore((s) => s.redo);
  const canUndo = useOrgChartStore((s) => s.past.length > 0);
  const canRedo = useOrgChartStore((s) => s.future.length > 0);
  const nodes = useOrgChartStore((s) => s.nodes);
  const selectNode = useOrgChartStore((s) => s.selectNode);
  const collaboration = useCollaboration();
  const collaborationLabel = collaborationToolbarLabel(
    collaboration.connectionState,
    collaboration.peerCount,
    collaboration.participants.length,
  );

  const { fitBounds, fitView, getNode, setCenter } = useReactFlow();

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [pendingCsv, setPendingCsv] = useState<{ fileName: string; result: CsvImportResult } | null>(null);
  const [pendingWorkbook, setPendingWorkbook] = useState<{ fileName: string; sheets: WorkbookSheet[]; snapshot?: ReturnType<typeof useOrgChartStore.getState> } | null>(null);
  const [diffResult, setDiffResult] = useState<{ referenceName: string; diff: OrgChartDiff } | null>(null);
  const [csvBusy, setCsvBusy] = useState(false);
  const [pendingUpdate, setPendingUpdate] = useState<{ fileName: string; snapshot: ReturnType<typeof useOrgChartStore.getState>; file: OrgChartFile; plan: PeopleUpdatePlan } | null>(null);
  const fileModeRef = useRef<SpreadsheetMode>("create");
  const csvInputRef = useRef<HTMLInputElement>(null);
  const compareInputRef = useRef<HTMLInputElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!(event.target instanceof Element && toolbarRef.current?.contains(event.target) && event.target.closest("details"))) {
        toolbarRef.current?.querySelectorAll("details[open]").forEach((menu) => menu.removeAttribute("open"));
      }
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
    };
  }, []);

  const handleSave = async (saveAs = false) => {
    // Le ref protège aussi deux Ctrl+S déclenchés avant le prochain rendu React.
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setError(null);
    setNotice(null);
    const state = useOrgChartStore.getState();
    const snapshot = state.captureSaveSnapshot();
    try {
      const handle = await saveOrgChartFile(snapshot.file, saveAs ? undefined : state.fileHandle);
      if (state.markSaved(handle, snapshot)) {
        // Le fichier est déjà écrit : un échec du cache ne doit pas annoncer un échec d'enregistrement.
        await clearDraft().catch((err: unknown) => console.error("Impossible de nettoyer le brouillon local.", err));
      } else if (useOrgChartStore.getState().documentSession === snapshot.documentSession) {
        setNotice("Fichier enregistré. Les modifications effectuées pendant l’enregistrement restent à enregistrer.");
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setError("Échec de l'enregistrement. Vos modifications sont conservées dans l’éditeur.");
      console.error(err);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handleLoadExample = () => {
    if (useOrgChartStore.getState().isDirty && !window.confirm(
      "Ouvrir l’exemple remplacera votre document et ses modifications non enregistrées. Continuer ?",
    )) return;
    loadFile(demoCompany);
    setError(null);
    setNotice(null);
  };

  const showAll = () => {
    closeMenus();
    if (directoryOpen) onToggleDirectory();
    useOrgChartStore.getState().setTeamView(null);
    requestAnimationFrame(() => fitView({ duration: motionDuration(300), padding: 0.2 }));
  };

  const handleSearchSelect = (result: ChartSearchResult) => {
    if (directoryOpen) onToggleDirectory();
    if (result.kind === "page") {
      const { frames, selectFrame } = useOrgChartStore.getState();
      const frame = frames.find((candidate) => candidate.id === result.id);
      selectFrame(frame?.id ?? null);
      requestAnimationFrame(() => {
        const options = { duration: motionDuration(350), padding: 0.15 };
        if (frame) void fitBounds(frameRectPx(frame), options);
        else void fitView(options);
      });
      return;
    }

    selectNode(result.id);
    requestAnimationFrame(() => {
      const node = getNode(result.id);
      if (!node) return;
      const width = node.measured?.width ?? node.width ?? 240;
      const height = node.measured?.height ?? node.height ?? 110;
      void setCenter(node.position.x + width / 2, node.position.y + height / 2, {
        zoom: 1.2,
        duration: motionDuration(400),
      });
    });
  };

  const handleOpen = async () => {
    setError(null);
    setNotice(null);
    if (isDirty && !window.confirm("Le document actuel n’est pas enregistré. Enregistrez-le avant d’ouvrir un autre fichier pour ne pas perdre vos modifications.")) {
      return;
    }
    try {
      const result = await openOrgChartFile();
      if (result.kind === "orgchart") {
        loadFile(result.file, result.handle);
        return;
      }

      if (result.kind === "pdf") {
        const { importOrgChartPdf } = await import("../lib/pdfRoundTrip");
        const file = await importOrgChartPdf(result.data);
        loadFile(file);
        const pages = file.frames?.length ?? 1;
        setNotice(`Organigramme restauré depuis le PDF · ${file.nodes.length} carte${file.nodes.length > 1 ? "s" : ""}, ${pages} page${pages > 1 ? "s" : ""}.`);
        return;
      }

      // PowerPoint : round-trip (json embarqué) ou extraction SmartArt
      const { importPptxFile } = await import("../lib/pptxImport");
      const imported = await importPptxFile(result.data);
      if (imported.kind === "orgchart") {
        loadFile(imported.file);
        return;
      }

      // Personnes extraites d'un SmartArt : thème courant + rangement automatique
      const current = toFile();
      loadImportedFile({
        ...current,
        meta: {
          ...current.meta,
          title: result.fileName.replace(/\.[^.]+$/, "") || current.meta.title,
          updatedAt: new Date().toISOString(),
        },
        nodes: imported.nodes,
        edges: imported.edges,
        frames: undefined,
      });
      await applyAutoLayout();
      requestAnimationFrame(() => fitView({ duration: motionDuration(300), padding: 0.2 }));
      if (imported.warnings.length > 0) setNotice(imported.warnings.join(" · "));
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      const [{ PptxImportError }, { PdfImportError }] = await Promise.all([
        import("../lib/pptxImport"),
        import("../lib/pdfRoundTrip"),
      ]);
      if (err instanceof FileFormatError || err instanceof PptxImportError || err instanceof PdfImportError) {
        setError(err.message);
      } else {
        setError("Impossible d'ouvrir ce fichier.");
      }
      console.error(err);
    }
  };

  const reviewPeopleUpdate = (fileName: string, result: CsvImportResult, snapshot: ReturnType<typeof useOrgChartStore.getState>, clearEmpty: boolean, matchNames: boolean) => {
    if (!hasSameDocument(snapshot, useOrgChartStore.getState())) {
      setError("Le document a changé. Rouvrez le fichier pour recalculer les écarts.");
      return;
    }
    setPendingUpdate({ fileName, snapshot, file: snapshot.toFile(), plan: planPeopleUpdate(snapshot, result, clearEmpty, matchNames) });
  };

  const handleImportPeople = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    const snapshot = fileModeRef.current === "update" ? useOrgChartStore.getState() : undefined;
    setError(null);
    setNotice(null);
    try {
      if (/\.xlsx$/i.test(f.name)) {
        const { readPeopleWorkbook } = await import("../lib/xlsxImport");
        const sheets = await readPeopleWorkbook(f);
        if (sheets.length === 0) throw new CsvFormatError("Le classeur Excel ne contient aucune feuille.");
        setPendingWorkbook({ fileName: f.name, sheets, snapshot });
        return;
      }
      const text = await f.text();
      setPendingWorkbook({ fileName: f.name, sheets: [preparePeopleCsv(text)], snapshot });
    } catch (err) {
      setError(err instanceof CsvFormatError ? err.message : "Impossible d’importer ce fichier Excel ou CSV.");
      console.error(err);
    }
  };

  const handleCompareFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError(null);
    setNotice(null);
    try {
      const reference = parseOrgChartFile(await file.text());
      const { compareOrgCharts } = await import("../lib/orgChartDiff");
      setDiffResult({ referenceName: file.name, diff: compareOrgCharts(reference, toFile()) });
    } catch (err) {
      setError(err instanceof FileFormatError ? err.message : "Impossible de comparer ce fichier.");
      console.error(err);
    }
  };

  const confirmCsvImport = async (organize: boolean) => {
    if (!pendingCsv) return;
    setCsvBusy(true);
    setError(null);
    setNotice(null);
    try {
      const current = toFile();
      const now = new Date().toISOString();
      const importedTitle = pendingCsv.fileName.replace(/\.[^.]+$/, "") || current.meta.title;
      let importedNodes = pendingCsv.result.nodes;
      let importedLayout = current.layout;

      if (organize) {
        const page = current.layout.page ?? DEFAULT_PAGE;
        const area = availableAreaForSetup(page, {
          title: importedTitle,
          footer: current.meta.footer,
          logoUrl: current.theme.logoUrl,
          secondaryLogoUrl: current.theme.secondaryLogoUrl,
        });
        const { optimizeLayoutForPage } = await import("../lib/exportLayout");
        const [best] = await optimizeLayoutForPage(
          pendingCsv.result.nodes,
          pendingCsv.result.edges,
          current.layout,
          area,
          resolveDisplay(current.theme)
        );
        importedNodes = best.nodes;
        importedLayout = { ...current.layout, ...best.layout };
      }

      loadImportedFile({
        ...current,
        meta: { ...current.meta, title: importedTitle, createdAt: now, updatedAt: now },
        nodes: importedNodes,
        edges: pendingCsv.result.edges,
        layout: importedLayout,
        // Un import ouvre un nouveau document ; les anciennes pages ne doivent
        // jamais absorber les nouvelles cartes par leur géométrie.
        frames: undefined,
      });

      const warningCount = pendingCsv.result.warnings.length;
      setPendingCsv(null);
      requestAnimationFrame(() => fitView({ duration: motionDuration(300), padding: 0.2 }));
      setNotice(
        warningCount > 0
          ? `Import terminé · ${warningCount} point${warningCount > 1 ? "s" : ""} à vérifier dans le fichier source.`
          : `Import terminé · ${importedNodes.length} personne${importedNodes.length > 1 ? "s" : ""}.`
      );
    } catch (err) {
      console.error(err);
      setError("Impossible de préparer la mise en page du fichier CSV.");
    } finally {
      setCsvBusy(false);
    }
  };

  const handleAutoLayout = async () => {
    if (directoryOpen) onToggleDirectory();
    setBusy(true);
    try {
      // Rangement optimisé pour le format de page du document : la meilleure
      // disposition (arbre, compacte, grille) pour le papier cible est choisie.
      await applyAutoLayoutForPage();
      requestAnimationFrame(() => fitView({ duration: motionDuration(300), padding: 0.2 }));
    } finally {
      setBusy(false);
    }
  };

  const closeMenus = () => {
    toolbarRef.current?.querySelectorAll("details[open]").forEach((menu) => menu.removeAttribute("open"));
  };

  const handleMenuToggle = (event: React.SyntheticEvent<HTMLDetailsElement>) => {
    const current = event.currentTarget;
    if (!current.open) return;
    toolbarRef.current?.querySelectorAll<HTMLDetailsElement>("details[open]").forEach((menu) => {
      if (menu !== current) menu.open = false;
    });
  };

  const iconButton = `flex h-9 w-9 items-center justify-center rounded-lg transition-colors disabled:cursor-not-allowed disabled:opacity-30 ${
    themeMode === "dark"
      ? "text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
      : "text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
  }`;
  const menuTrigger = `flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3 text-xs font-semibold transition-colors cursor-pointer list-none [&::-webkit-details-marker]:hidden ${
    themeMode === "dark"
      ? "text-zinc-300 hover:bg-zinc-800"
      : "text-zinc-600 hover:bg-zinc-100"
  }`;
  const menuPanel = `absolute top-[calc(100%+8px)] z-50 max-h-[calc(100dvh-5rem)] w-64 overflow-y-auto overscroll-contain rounded-xl border p-1.5 shadow-2xl ${
    themeMode === "dark"
      ? "border-zinc-800 bg-zinc-950 shadow-black/40"
      : "border-zinc-200 bg-white shadow-zinc-300/40"
  }`;
  const menuItem = `flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs transition-colors ${
    themeMode === "dark" ? "text-zinc-300 hover:bg-zinc-800" : "text-zinc-700 hover:bg-zinc-100"
  }`;
  const excelMenuItem = <button type="button" data-action="import-csv" className={menuItem} onClick={() => {
    closeMenus();
    onSpreadsheetModeChange(nodes.length ? "update" : "create");
  }}><FileSpreadsheet className="h-4 w-4 shrink-0 text-zinc-400" /><span><b className="block font-semibold">Excel / CSV</b><small className="text-zinc-500 dark:text-zinc-400">Créer ou actualiser</small></span></button>;

  return (
    <div ref={toolbarRef} data-editor-toolbar onBlur={(event) => {
      const menu = event.target.closest("details");
      if (menu && event.relatedTarget && !menu.contains(event.relatedTarget)) menu.open = false;
    }} onKeyDownCapture={(event) => {
      if (!(event.target instanceof Element) || event.altKey || event.ctrlKey || event.metaKey || event.nativeEvent.isComposing) return;
      const menu = event.target.closest("details");
      if (!menu || !event.currentTarget.contains(menu)) return;
      if (event.key === "Escape") {
        event.stopPropagation();
        event.preventDefault();
        menu.open = false;
        menu.querySelector("summary")?.focus();
        return;
      }
      if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
      if (!menu.open && (event.key === "Home" || event.key === "End")) return;
      const commands = Array.from(menu.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"));
      if (!commands.length) return;
      event.stopPropagation();
      event.preventDefault();
      menu.open = true;
      const index = commands.findIndex(button => button === event.target);
      const last = commands.length - 1;
      const next = event.key === "Home" ? 0 : event.key === "End" ? last
        : event.key === "ArrowDown" ? (index + 1) % commands.length : index <= 0 ? last : index - 1;
      commands[next].focus();
    }} className={`relative z-20 flex h-14 w-full shrink-0 items-center gap-1 border-b px-2 transition-colors sm:gap-3 sm:px-3 ${
        themeMode === "dark"
          ? "border-zinc-800 bg-[#111113] text-text-dark"
          : "border-zinc-200/80 bg-white text-text-light"
      }`}
    >
      <div className="flex shrink-0 items-center gap-2 lg:gap-2.5">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-800 text-[11px] font-black tracking-tight text-white shadow-sm" aria-label="OrganiTool CAP">
          CAP
        </div>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          aria-label="Titre du document"
          className={`hidden h-9 w-36 rounded-lg border border-transparent bg-transparent px-2 text-sm font-semibold transition-colors focus:outline-none xl:block 2xl:w-44 ${
            themeMode === "dark"
              ? "text-zinc-100 hover:bg-zinc-900 focus:border-zinc-700 focus:bg-zinc-900"
              : "text-zinc-900 hover:bg-zinc-50 focus:border-zinc-200 focus:bg-white"
          }`}
        />
        <span role="status" className={`hidden items-center gap-1.5 whitespace-nowrap text-[10px] font-medium md:flex ${isDirty ? "text-amber-600 dark:text-amber-400" : "text-zinc-400 dark:text-zinc-500"}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${isDirty ? "bg-amber-500" : hasFileHandle ? "bg-emerald-500" : "bg-zinc-400"}`} />
          {saving ? "Enregistrement…" : isDirty ? "À enregistrer" : hasFileHandle ? "Enregistré" : "Aucune modification"}
        </span>
      </div>
      <div className="hidden h-6 w-px bg-zinc-200 dark:bg-zinc-800 sm:block" />

      <nav className="hidden items-center gap-1 2xl:flex" aria-label="Outils du document">
        <details className="relative" onToggle={handleMenuToggle}>
          <summary className={menuTrigger}><span>Fichier</span><ChevronDown className="h-3 w-3" /></summary>
          <div className={`${menuPanel} left-0`}>
            <button className={menuItem} onClick={() => { closeMenus(); onNewClick(); }}><FilePlus2 className="h-4 w-4 text-zinc-400" /><span><b className="block font-semibold">Nouveau</b><small className="text-zinc-400">Créer un autre organigramme</small></span></button>
            <button data-action="open" className={menuItem} onClick={() => { closeMenus(); void handleOpen(); }}><FolderOpen className="h-4 w-4 text-zinc-400" /><span><b className="block font-semibold">Ouvrir</b><small className="text-zinc-400">Fichier OrganiTool</small></span></button>
            {excelMenuItem}
            <button className={menuItem} onClick={() => { closeMenus(); compareInputRef.current?.click(); }}><GitCompareArrows className="h-4 w-4 text-zinc-400" /><span><b className="block font-semibold">Comparer deux versions</b><small className="text-zinc-400">Mesurer les évolutions localement</small></span></button>
            <button className={menuItem} onClick={() => { closeMenus(); handleLoadExample(); }}><Sparkles className="h-4 w-4 text-zinc-400" /><span><b className="block font-semibold">Voir l’exemple</b><small className="text-zinc-400">Société Horizon</small></span></button>
            <div className="my-1 h-px bg-zinc-100 dark:bg-zinc-800" />
            <button className={menuItem} disabled={saving} onClick={() => { closeMenus(); void handleSave(true); }}><SaveAll className="h-4 w-4 text-zinc-400" /><span><b className="block font-semibold">Enregistrer une copie</b><small className="text-zinc-400">Créer un fichier distinct</small></span></button>
          </div>
        </details>

        <details className="relative" onToggle={handleMenuToggle}>
          <summary className={menuTrigger}><SlidersHorizontal className="h-3.5 w-3.5" /><span>Mise en page</span><ChevronDown className="h-3 w-3" /></summary>
          <div className={`${menuPanel} left-0`}>
            <button disabled={busy} className={menuItem} onClick={() => { closeMenus(); void handleAutoLayout(); }}><Wand2 className={`h-4 w-4 text-primary-500 ${busy ? "animate-pulse" : ""}`} /><span><b className="block font-semibold">Réorganiser pour la page</b><small className="text-zinc-400">Choisir automatiquement la disposition la plus lisible</small></span></button>
            <button className={menuItem} onClick={() => { closeMenus(); applyCompactLayout(); requestAnimationFrame(() => fitView({ duration: motionDuration(300), padding: 0.2 })); }}><Shrink className="h-4 w-4 text-zinc-400" /><span><b className="block font-semibold">Disposition compacte</b><small className="text-zinc-400">Rapprocher les équipes</small></span></button>
            <button className={menuItem} onClick={() => { closeMenus(); setLayoutDirection(layout.direction === "TB" ? "LR" : "TB"); }}><Frame className="h-4 w-4 rotate-45 text-zinc-400" /><span><b className="block font-semibold">Sens de lecture</b><small className="text-zinc-400">Actuel : {layout.direction === "TB" ? "haut vers bas" : "gauche vers droite"}</small></span></button>
          </div>
        </details>

        <details className="relative" onToggle={handleMenuToggle}>
          <summary className={menuTrigger}><Eye className="h-3.5 w-3.5" /><span>Affichage</span><ChevronDown className="h-3 w-3" /></summary>
          <div className={`${menuPanel} left-0`}>
            <button className={menuItem} aria-pressed={pageGuide} onClick={togglePageGuide}><Frame className="h-4 w-4 text-zinc-400" /><span className="flex-1"><b className="block font-semibold">Cadre de page</b><small className="text-zinc-400">Visualiser la zone imprimable</small></span><span className={`h-2 w-2 rounded-full ${pageGuide ? "bg-primary-500" : "bg-zinc-300 dark:bg-zinc-700"}`} /></button>
            <button className={menuItem} aria-pressed={showGroups} onClick={onToggleGroups}><Boxes className="h-4 w-4 text-zinc-400" /><span className="flex-1"><b className="block font-semibold">Blocs de pôles</b><small className="text-zinc-400">Regrouper visuellement les équipes</small></span><span className={`h-2 w-2 rounded-full ${showGroups ? "bg-primary-500" : "bg-zinc-300 dark:bg-zinc-700"}`} /></button>
            <button className={menuItem} onClick={showAll}><Maximize className="h-4 w-4 text-zinc-400" /><span><b className="block font-semibold">Tout afficher</b><small className="text-zinc-400">Recentrer l’organigramme</small></span></button>
            <button className={menuItem} onClick={() => { closeMenus(); onTogglePresentation(); }}><Presentation className="h-4 w-4 text-zinc-400" /><span><b className="block font-semibold">Mode présentation</b><small className="text-zinc-400">Masquer l’interface</small></span></button>
          </div>
        </details>
      </nav>

      <details className="relative 2xl:hidden" onToggle={handleMenuToggle}>
        <summary className={`${menuTrigger} px-2.5`} aria-label="Outils">
          <SlidersHorizontal className="h-4 w-4" />
          <span className="hidden lg:inline">Outils</span>
          <ChevronDown className="hidden h-3 w-3 lg:block" />
        </summary>
        <div className={`${menuPanel} left-0 grid w-72 max-w-[calc(100vw-5rem)] grid-cols-2 gap-1 max-[375px]:grid-cols-1`}>
          <button data-action="open" className={menuItem} onClick={() => { closeMenus(); void handleOpen(); }}><FolderOpen className="h-4 w-4 text-zinc-400" /><span className="font-semibold">Ouvrir</span></button>
          {excelMenuItem}
        <button className={menuItem} onClick={() => { closeMenus(); compareInputRef.current?.click(); }}><GitCompareArrows className="h-4 w-4 text-zinc-400" /><span className="font-semibold">Comparer</span></button>
          <button disabled={busy} className={menuItem} onClick={() => { closeMenus(); void handleAutoLayout(); }}><Wand2 className="h-4 w-4 text-primary-500" /><span className="font-semibold">Réorganiser</span></button>
          <button className={menuItem} onClick={showAll}><Maximize className="h-4 w-4 text-zinc-400" /><span className="font-semibold">Tout afficher</span></button>
          <button className={menuItem} onClick={() => { closeMenus(); onTogglePresentation(); }}><Presentation className="h-4 w-4 text-zinc-400" /><span className="font-semibold">Présenter</span></button>
          <button className={menuItem} onClick={() => { closeMenus(); onNewClick(); }}><FilePlus2 className="h-4 w-4 text-zinc-400" /><span className="font-semibold">Nouveau</span></button>
          <button disabled={!canUndo} className={menuItem} onClick={() => { closeMenus(); undo(); }}><Undo2 className="h-4 w-4 text-zinc-400" /><span className="font-semibold">Annuler</span></button>
          <button disabled={!canRedo} className={menuItem} onClick={() => { closeMenus(); redo(); }}><Redo2 className="h-4 w-4 text-zinc-400" /><span className="font-semibold">Rétablir</span></button>
        </div>
      </details>

      <input ref={csvInputRef} type="file" accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv,text/tab-separated-values" className="hidden" onChange={(event) => void handleImportPeople(event)} />
      <input ref={compareInputRef} type="file" accept=".json,.orgchart.json,application/json" className="hidden" onChange={handleCompareFile} />

      <div className="mx-auto flex shrink-0 rounded-lg bg-zinc-100 p-0.5 dark:bg-zinc-900" role="group" aria-label="Changer de vue">
        <button aria-label="Organigramme" title="Organigramme" onClick={() => directoryOpen && onToggleDirectory()} aria-pressed={!directoryOpen} className={`flex h-8 items-center gap-2 rounded-md px-2 text-xs font-semibold transition-colors lg:px-3 ${!directoryOpen ? "bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-white" : "text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"}`}><Frame className="h-3.5 w-3.5" /><span className="hidden md:inline">Organigramme</span></button>
        <button aria-label="Annuaire" title="Annuaire" onClick={() => !directoryOpen && onToggleDirectory()} aria-pressed={directoryOpen} className={`flex h-8 items-center gap-2 rounded-md px-2 text-xs font-semibold transition-colors lg:px-3 ${directoryOpen ? "bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-white" : "text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"}`}><Users className="h-3.5 w-3.5" /><span className="hidden md:inline">Annuaire</span></button>
      </div>

      <div className="ml-auto flex items-center gap-1">
        <ChartSearch directory={directoryOpen} onSelect={handleSearchSelect} actions={[
          { label: directoryOpen ? "Afficher l’organigramme" : "Ouvrir l’annuaire", run: onToggleDirectory },
          { label: "Importer Excel / CSV", run: () => onSpreadsheetModeChange(nodes.length ? "update" : "create") },
          { label: "Ouvrir un fichier", run: () => void handleOpen() },
          { label: "Comparer deux versions", run: () => compareInputRef.current?.click() },
          ...(!saving ? [{ label: "Enregistrer une copie", run: () => void handleSave(true) }] : []),
          ...(nodes.length && !busy ? [
            { label: "Exporter l’organigramme PDF / PNG / PowerPoint", run: () => { if (directoryOpen) onToggleDirectory(); onExportClick(); } },
            { label: "Tout afficher", run: showAll },
            { label: "Mode présentation", run: onTogglePresentation },
          ] : []),
          { label: "Changer de thème", run: onToggleTheme },
        ]} />
        <button aria-label="Annuler" title="Annuler (Ctrl+Z)" onClick={undo} disabled={!canUndo} className={`${iconButton} hidden lg:flex`}><Undo2 className="h-4 w-4" /></button>
        <button aria-label="Rétablir" title="Rétablir (Ctrl+Maj+Z)" onClick={redo} disabled={!canRedo} className={`${iconButton} hidden lg:flex`}><Redo2 className="h-4 w-4" /></button>
        <button aria-label="Changer de thème" title="Mode clair / sombre" onClick={onToggleTheme} className={`${iconButton} hidden sm:flex`}>{themeMode === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}</button>
        <div className="mx-1 hidden h-6 w-px bg-zinc-200 sm:block dark:bg-zinc-800" />
        <button
          onClick={collaboration.openDialog}
          aria-label={
            collaboration.connectionState === "reconnecting"
              ? "Collaboration : reconnexion automatique en cours"
              : collaboration.connectionState === "connecting"
                ? "Collaboration : connexion en cours"
                : collaboration.connectionState === "online"
                  ? collaboration.peerCount === 0
                    ? "Collaboration : en attente d’un collaborateur"
                    : `Collaboration : ${collaborationLabel}`
                  : collaboration.invitationAvailable
                    ? "Rejoindre la session collaborative"
                    : "Partager en direct"
          }
          title={
            collaboration.connectionState === "reconnecting"
              ? "Connexion interrompue · votre travail reste local et sera resynchronisé automatiquement"
              : undefined
          }
          className={`relative flex h-9 items-center gap-2 rounded-lg border px-2 text-xs font-semibold transition-colors sm:px-3 ${
            collaboration.status === "active"
              ? collaboration.connectionState === "online"
                ? "border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                : collaboration.connectionState === "reconnecting"
                  ? "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
                  : "border-primary-300 bg-primary-50 text-primary-700 hover:bg-primary-100 dark:border-primary-800 dark:bg-primary-950/40 dark:text-primary-300"
              : collaboration.invitationAvailable
                ? "border-primary-300 bg-primary-50 text-primary-700 hover:bg-primary-100 dark:border-primary-800 dark:bg-primary-950/40 dark:text-primary-300"
                : themeMode === "dark"
                  ? "border-zinc-800 text-zinc-300 hover:bg-zinc-900"
                  : "border-zinc-200 text-zinc-600 hover:bg-zinc-50"
          }`}
        >
          <Share2 className="h-3.5 w-3.5" />
          <span className="hidden lg:inline">
            {collaboration.status === "active"
              ? collaborationLabel
              : collaboration.invitationAvailable
                ? "Rejoindre"
                : "Partager"}
          </span>
          {collaboration.status === "active" && (
            <span
              className={`h-2 w-2 rounded-full ${
                collaboration.connectionState === "online"
                  ? "bg-emerald-500"
                  : collaboration.connectionState === "reconnecting"
                    ? "bg-amber-500"
                    : "bg-primary-500"
              }`}
            />
          )}
        </button>
        <button data-action="save" aria-label={saving ? "Enregistrement en cours" : "Enregistrer"} aria-busy={saving} disabled={saving} onClick={() => void handleSave()} className={`flex h-9 items-center gap-2 rounded-lg px-3 text-xs font-semibold transition-colors disabled:cursor-wait disabled:opacity-60 ${isDirty ? "bg-primary-700 text-white hover:bg-primary-600 dark:bg-primary-600 dark:hover:bg-primary-500" : themeMode === "dark" ? "bg-zinc-800 text-zinc-300 hover:bg-zinc-700" : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200"}`}><Save className="h-3.5 w-3.5" /><span className="hidden sm:inline">{saving ? "Enregistrement…" : "Enregistrer"}</span></button>
        {!directoryOpen && <button data-action="export" aria-label="Exporter l’organigramme" title="Exporter l’organigramme" onClick={onExportClick} className="flex h-9 items-center gap-2 rounded-lg bg-primary-800 px-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-primary-700 sm:px-3"><Download className="h-3.5 w-3.5" /><span className="hidden sm:inline">Exporter</span></button>}
      </div>

      {(error || notice) && <div role="status" className={`absolute left-1/2 top-[calc(100%+8px)] z-50 -translate-x-1/2 rounded-lg border px-4 py-2 text-xs shadow-lg ${error ? "border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300" : "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300"}`}>{error ?? notice}</div>}
      {spreadsheetMode && <ExcelWorkflowDialog mode={spreadsheetMode} onModeChange={onSpreadsheetModeChange} onCancel={() => onSpreadsheetModeChange(null)} onChooseFile={() => {
        fileModeRef.current = spreadsheetMode;
        onSpreadsheetModeChange(null);
        csvInputRef.current?.click();
      }} />}
      {pendingCsv && (
        <CsvImportDialog
          fileName={pendingCsv.fileName}
          result={pendingCsv.result}
          currentNodeCount={nodes.length}
          currentDocumentDirty={isDirty}
          busy={csvBusy}
          themeMode={themeMode}
          onCancel={() => setPendingCsv(null)}
          onConfirm={(organize) => void confirmCsvImport(organize)}
        />
      )}
      {pendingWorkbook && (
        <SpreadsheetImportDialog
          fileName={pendingWorkbook.fileName}
          sheets={pendingWorkbook.sheets}
          themeMode={themeMode}
          updating={Boolean(pendingWorkbook.snapshot)}
          onCancel={() => setPendingWorkbook(null)}
          onConfirm={(result, clearEmpty, matchNames) => {
            if (pendingWorkbook.snapshot) reviewPeopleUpdate(pendingWorkbook.fileName, result, pendingWorkbook.snapshot, clearEmpty, matchNames);
            else setPendingCsv({ fileName: pendingWorkbook.fileName, result });
            setPendingWorkbook(null);
          }}
        />
      )}
      {pendingUpdate && (
        <ChangeReviewDialog
          title="Vérifier la mise à jour"
          applyLabel="Appliquer les changements"
          groups={[
            { title: "Changements", rows: pendingUpdate.plan.updates.map((row) => ({
              id: row.id,
              label: row.label,
              fields: row.changes.map(change => change.label),
              detail: row.changes.map(({ label, before, after }) => <span key={label} className="mt-1 grid grid-cols-[1fr_auto_1fr] items-start gap-x-2">
                <strong className="col-span-3 mb-0.5 font-medium">{label}</strong>
                <span><span className="sr-only">Avant : </span>{before || "—"}</span>
                <span aria-hidden="true">→</span>
                <span className={after === "Effacer" || after === "Aucun responsable" ? "font-semibold text-amber-800 dark:text-amber-300" : "font-semibold text-primary-800 dark:text-primary-200"}><span className="sr-only">Après : </span>{after}</span>
              </span>),
            })) },
            { title: "Nouvelles cartes", initiallySelected: false, rows: pendingUpdate.plan.arrivals.map((row) => ({ id: row.id, label: row.label, detail: row.manager ? `Responsable · ${row.manager.label}` : undefined })) },
          ]}
          onCancel={() => setPendingUpdate(null)}
          onApply={(ids) => {
            const { snapshot, file, plan } = pendingUpdate;
            const result = applyPeopleUpdate(file, plan, ids);
            if (snapshot.applyPeopleChanges(snapshot, result)) {
              onCardsChanged(changedCardIds(snapshot.nodes, result.nodes));
              const arrivals = plan.arrivals.filter((row) => ids.has(row.id)).length;
              setNotice(result.skipped.length
                ? `Mise à jour appliquée. Rattachements à vérifier : ${result.skipped.join(", ")}.`
                : arrivals && snapshot.frames.length
                  ? `Mise à jour appliquée. ${arrivals} arrivée(s) à placer sur les pages.`
                  : "Mise à jour appliquée.");
              if (arrivals) requestAnimationFrame(() => fitView({ duration: motionDuration(300), padding: 0.2 }));
            } else {
              setError("Le document a changé. Rouvrez le fichier pour recalculer les écarts.");
            }
            setPendingUpdate(null);
          }}
        >
          <p className="break-all text-sm text-zinc-600 dark:text-zinc-400">{pendingUpdate.fileName}</p>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">{pendingUpdate.plan.updates.length} fiche(s) modifiée(s) · {pendingUpdate.plan.unchanged} inchangée(s) · {pendingUpdate.plan.arrivals.length} nouvelle(s) · {pendingUpdate.plan.ignored} ligne(s) ignorée(s).</p>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">Les valeurs effacées sont indiquées ci-dessous. Les nouvelles cartes sont décochées par défaut ; cochez aussi leur responsable s’il s’agit d’une nouvelle carte.</p>
          {pendingUpdate.plan.missing.length > 0 && (
            <details><summary className="cursor-pointer text-sm font-medium">Absents de la liste · {pendingUpdate.plan.missing.length} conservés</summary>
              <ul className="mt-2 list-inside list-disc text-sm">{pendingUpdate.plan.missing.map((name, index) => <li key={index}>{name}</li>)}</ul>
            </details>
          )}
          {pendingUpdate.plan.warnings.length > 0 && (
            <details><summary className="cursor-pointer text-sm font-medium">À vérifier · {pendingUpdate.plan.warnings.length}</summary>
              <ul className="mt-2 list-inside list-disc text-sm">{pendingUpdate.plan.warnings.map((warning, index) => <li key={index}>{warning}</li>)}</ul>
            </details>
          )}
          {!pendingUpdate.plan.updates.length && !pendingUpdate.plan.arrivals.length && <p className="text-sm">Aucun changement applicable.</p>}
        </ChangeReviewDialog>
      )}
      {diffResult && (
        <OrgChartDiffDialog
          referenceName={diffResult.referenceName}
          diff={diffResult.diff}
          themeMode={themeMode}
          onClose={() => setDiffResult(null)}
        />
      )}
    </div>
  );
}
