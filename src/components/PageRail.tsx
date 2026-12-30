import { useMemo, useRef, useState } from "react";
import { useReactFlow } from "@xyflow/react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  FilePlus2,
  Layers,
  MoreHorizontal,
  PanelLeftClose,
  Pencil,
  Search,
  SlidersHorizontal,
  Trash,
  X,
  Network,
} from "lucide-react";
import { useOrgChartStore } from "../store/useOrgChartStore";
import { directionRoots } from "../lib/hierarchy";
import { frameRectPx, nodesBounds } from "../lib/frames";

/** Navigation compacte : des pages à scanner rapidement, pas une galerie. */
interface PageRailProps {
  themeMode?: "light" | "dark";
  onClose: () => void;
  /** Ouvre le configurateur de la page dans le panneau Propriétés. */
  onConfigure?: () => void;
}

const ENTITY_COLORS = [
  { label: "Violet", value: "#6D4AAE" },
  { label: "Bleu", value: "#2563EB" },
  { label: "Émeraude", value: "#059669" },
  { label: "Ambre", value: "#D97706" },
  { label: "Rose", value: "#DB2777" },
  { label: "Ardoise", value: "#64748B" },
] as const;

export function PageRail({ themeMode = "light", onClose, onConfigure }: PageRailProps) {
  const frames = useOrgChartStore((s) => s.frames);
  const nodes = useOrgChartStore((s) => s.nodes);
  const edges = useOrgChartStore((s) => s.edges);
  const candidates = useMemo(() => directionRoots(nodes, edges), [nodes, edges]);
  const prepareDirectionPages = useOrgChartStore((s) => s.prepareDirectionPages);
  const addFrame = useOrgChartStore((s) => s.addFrame);
  const updateFrame = useOrgChartStore((s) => s.updateFrame);
  const deleteFrame = useOrgChartStore((s) => s.deleteFrame);
  const duplicateFrame = useOrgChartStore((s) => s.duplicateFrame);
  const reorderFrame = useOrgChartStore((s) => s.reorderFrame);
  const selectedFrameId = useOrgChartStore((s) => s.selectedFrameId);
  const selectFrame = useOrgChartStore((s) => s.selectFrame);
  const { fitBounds } = useReactFlow();

  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const directionDialog = useRef<HTMLDialogElement>(null);
  const previewRequest = useRef(0);
  const [directionPreview, setDirectionPreview] = useState<Awaited<ReturnType<typeof prepareDirectionPages>> | null>(null);
  const [selectedDirections, setSelectedDirections] = useState<string[]>([]);
  const [directionError, setDirectionError] = useState("");
  const directionCount = selectedDirections.length;

  const handleDirectionPreview = async () => {
    const request = ++previewRequest.current;
    setDirectionPreview(null);
    setDirectionError("");
    setSelectedDirections([]);
    directionDialog.current?.showModal();
    try {
      const preview = await prepareDirectionPages(candidates.map((candidate) => candidate.id));
      if (request !== previewRequest.current || !directionDialog.current?.open) return;
      setDirectionPreview(preview);
      setSelectedDirections(preview.teams.filter((team) => team.fits).map((team) => team.id));
    } catch {
      if (request === previewRequest.current) setDirectionError("Impossible de préparer les pages.");
    }
  };

  const applyDirectionPages = () => {
    const added = directionPreview?.apply(selectedDirections);
    if (!added?.length) {
      setDirectionError("Le document a changé. Fermez cette fenêtre et relancez la préparation.");
      return;
    }
    directionDialog.current?.close();
    requestAnimationFrame(() => jumpTo(added[0]));
  };

  const dark = themeMode === "dark";
  const reduceMotion =
    typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const visibleFrames = useMemo(
    () => frames.filter((frame) => frame.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())),
    [frames, query]
  );

  const jumpTo = (frameId: string) => {
    const frame = useOrgChartStore.getState().frames.find((candidate) => candidate.id === frameId);
    if (!frame) return;
    selectFrame(frameId);
    fitBounds(frameRectPx(frame), { duration: reduceMotion ? 0 : 300, padding: 0.1 });
  };
  const handleAddFrame = () => {
    const id = addFrame();
    requestAnimationFrame(() => jumpTo(id));
  };
  const commitRename = (frameId: string) => {
    const name = draft.trim();
    const frame = frames.find((candidate) => candidate.id === frameId);
    if (frame && name && name !== frame.name) updateFrame(frameId, { name });
    setRenamingId(null);
  };

  const iconButton = `rounded-lg p-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 ${
    dark ? "text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100" : "text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
  }`;
  const menuSurface = dark ? "border-zinc-700 bg-zinc-900 text-zinc-100 shadow-black/35" : "border-zinc-200 bg-white text-zinc-700 shadow-zinc-900/15";

  return (
    <div className={`flex h-full w-full flex-col ${dark ? "bg-[#0d0d10]" : "bg-[#fbfbfc]"}`}>
      <div className={`flex h-12 shrink-0 items-center justify-between border-b px-3 ${dark ? "border-zinc-800 bg-[#111115]" : "border-zinc-200/80 bg-white"}`}>
        {searchOpen ? (
          <div className="flex min-w-0 flex-1 items-center gap-1.5">
            <Search className={`h-3.5 w-3.5 shrink-0 ${dark ? "text-zinc-500" : "text-zinc-400"}`} />
            <input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Rechercher une page" aria-label="Rechercher une page" className={`min-w-0 flex-1 bg-transparent text-xs outline-none ${dark ? "placeholder:text-zinc-600" : "placeholder:text-zinc-400"}`} />
            <button type="button" aria-label="Fermer la recherche" title="Fermer la recherche" onClick={() => { setQuery(""); setSearchOpen(false); }} className={iconButton}><X className="h-3.5 w-3.5" /></button>
          </div>
        ) : (
          <>
            <span className={`text-xs font-semibold tracking-wide ${dark ? "text-zinc-200" : "text-zinc-800"}`}>Pages</span>
            <div className="flex items-center gap-0.5">
              <button type="button" onClick={() => setSearchOpen(true)} title="Rechercher une page" aria-label="Rechercher une page" className={iconButton}><Search className="h-4 w-4" /></button>
              <button type="button" onClick={handleAddFrame} title="Ajouter une page" aria-label="Ajouter une page" className={iconButton}><FilePlus2 className="h-4 w-4" /></button>
              <button type="button" onClick={onClose} title="Replier le navigateur de pages" aria-label="Replier le navigateur de pages" className={iconButton}><PanelLeftClose className="h-4 w-4" /></button>
            </div>
          </>
        )}
      </div>

      {candidates.length > 0 && (
        <div className="px-2 pt-2">
          <button type="button" onClick={() => void handleDirectionPreview()} className={`${iconButton} flex min-h-9 w-full items-center gap-2 px-2 text-left text-xs font-semibold`}>
            <Network aria-hidden="true" className="size-4" />
            Une page par direction
          </button>
        </div>
      )}

      <dialog ref={directionDialog} onClose={() => { previewRequest.current += 1; }} aria-labelledby="direction-pages-title"
        className="m-auto max-h-[85vh] w-[min(27rem,calc(100%_-_2rem))] overflow-y-auto rounded-xl border border-zinc-200 bg-white p-4 text-zinc-900 shadow-xl backdrop:bg-black/50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100">
        <h2 id="direction-pages-title" className="text-base font-semibold">Une page par direction</h2>
        {!directionPreview && !directionError && <p role="status" className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">Préparation des pages…</p>}
        {directionError && <p role="alert" className="mt-2 text-sm text-red-700 dark:text-red-300">{directionError}</p>}
        {directionPreview && (
          <>
            <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-300">Chaque équipe est copiée dans une page indépendante.</p>
            {directionPreview.overviewBlocked && <p role="alert" className="mt-2 text-sm text-amber-700 dark:text-amber-300">L’organigramme source dépasse le format de page actuel. Créez ou configurez ses pages avant de générer ce lot.</p>}
            <div className="mt-3 divide-y divide-zinc-200 dark:divide-zinc-700">
              {directionPreview.teams.map((team) => (
                <label key={team.id} className="flex min-h-11 items-center gap-2 py-1.5 text-sm">
                  <input type="checkbox" disabled={!team.fits} checked={selectedDirections.includes(team.id)}
                    onChange={(event) => setSelectedDirections((selected) => event.target.checked ? [...selected, team.id] : selected.filter((id) => id !== team.id))}
                    className="size-4 shrink-0 accent-primary-600" />
                  <span>{team.name} <span className="text-xs text-zinc-500 dark:text-zinc-400">· {team.count} cartes{team.fits ? "" : " · Dépasse le format"}</span></span>
                </label>
              ))}
            </div>
          </>
        )}
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <button type="button" onClick={() => directionDialog.current?.close()} className={`${iconButton} min-h-9 px-3 text-sm`}>Fermer</button>
          <button type="button" disabled={directionCount === 0 || directionPreview?.overviewBlocked || Boolean(directionError)} onClick={applyDirectionPages}
            className="min-h-9 rounded-lg bg-primary-700 px-3 text-sm font-semibold text-white hover:bg-primary-600 focus-visible:outline-2 focus-visible:outline-primary-500 disabled:opacity-40">
            Créer {directionCount || "les"} page{directionCount === 1 ? "" : "s"}
          </button>
        </div>
      </dialog>

      {frames.length === 0 ? (
        <div className="flex flex-1 flex-col p-3">
          <button type="button" onClick={() => fitBounds(nodesBounds(nodes) ?? { x: 0, y: 0, width: 800, height: 560 }, { duration: reduceMotion ? 0 : 300, padding: 0.2 })} className={`flex items-center gap-2.5 rounded-lg border px-3 py-3 text-left text-xs font-semibold transition-colors ${dark ? "border-zinc-800 text-zinc-200 hover:bg-zinc-900" : "border-zinc-200 text-zinc-700 hover:bg-zinc-50"}`}><Layers className="h-4 w-4 text-primary-500" />Page 1</button>
          <button type="button" onClick={handleAddFrame} className={`mt-2 flex items-center justify-center gap-1.5 rounded-lg border border-dashed px-3 py-2.5 text-xs font-semibold ${dark ? "border-zinc-800 text-zinc-400 hover:border-primary-400 hover:text-primary-300" : "border-zinc-200 text-zinc-500 hover:border-primary-500 hover:text-primary-700"}`}><FilePlus2 className="h-3.5 w-3.5" />Créer des pages</button>
        </div>
      ) : (
        <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto px-2 py-2">
          <div className="space-y-1">
            {visibleFrames.map((frame) => {
              const index = frames.findIndex((candidate) => candidate.id === frame.id);
              const isSelected = frame.id === selectedFrameId;
              const menuOpen = frame.id === openMenuId;
              const marker = frame.color ?? (dark ? "#71717A" : "#A1A1AA");
              return (
                <div key={frame.id} className={`group relative flex min-h-10 items-center gap-2 rounded-md border px-2 py-1 transition-colors ${isSelected ? dark ? "border-transparent bg-primary-950/60" : "border-transparent bg-primary-50" : dark ? "border-transparent hover:bg-zinc-900" : "border-transparent hover:bg-zinc-100/80"}`}>
                  <span className="h-5 w-1 shrink-0 rounded-full" style={{ backgroundColor: marker }} aria-hidden="true" />
                  {renamingId === frame.id ? (
                    <input autoFocus value={draft} onFocus={e => e.currentTarget.select()}
                      onChange={event => setDraft(event.target.value)}
                      onBlur={() => commitRename(frame.id)}
                      onKeyDown={event => {
                        if (event.nativeEvent.isComposing) return;
                        if (event.key === "Enter") event.currentTarget.blur();
                        if (event.key === "Escape") {
                          event.stopPropagation();
                          setRenamingId(null);
                        }
                      }}
                      aria-label="Nom de la page" className="min-w-0 flex-1 rounded border border-primary-500 bg-transparent px-1 py-1 text-xs font-semibold" />
                  ) : (
                    <button type="button" onClick={() => jumpTo(frame.id)}
                      onDoubleClick={() => { setDraft(frame.name); setRenamingId(frame.id); }}
                      aria-current={isSelected ? "page" : undefined} title={`Aller à « ${frame.name} »`}
                      className="flex min-h-9 min-w-0 flex-1 items-center gap-2 text-left">
                      <span className="text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">{index + 1}</span>
                      <span className="truncate text-xs font-semibold">{frame.name}</span>
                    </button>
                  )}
                  {isSelected && onConfigure && (
                    <button type="button" aria-label="Régler le format de la page" className={`${iconButton} min-h-9 px-2 text-xs font-semibold text-zinc-700 dark:text-zinc-200`} onClick={onConfigure}>Format</button>
                  )}
                  <button type="button" onClick={() => setOpenMenuId(menuOpen ? null : frame.id)} aria-expanded={menuOpen} aria-label={`Actions de la page ${frame.name}`} title="Actions de la page" className={`${iconButton} ${menuOpen || isSelected ? "opacity-100" : "opacity-70 group-hover:opacity-100 focus:opacity-100"}`}><MoreHorizontal className="h-4 w-4" /></button>
                  {menuOpen && (
                    <div role="menu" className={`absolute right-1 top-10 z-30 w-52 rounded-xl border p-1.5 shadow-xl ${menuSurface}`}>
                      <button type="button" role="menuitem" onClick={() => { setDraft(frame.name); setRenamingId(frame.id); setOpenMenuId(null); }} className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-medium ${dark ? "hover:bg-zinc-800" : "hover:bg-zinc-100"}`}><Pencil className="h-3.5 w-3.5" />Renommer</button>
                      <button type="button" role="menuitem" onClick={() => { selectFrame(frame.id); onConfigure?.(); setOpenMenuId(null); }} className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-medium ${dark ? "hover:bg-zinc-800" : "hover:bg-zinc-100"}`}><SlidersHorizontal className="h-3.5 w-3.5" />Configurer la page</button>
                      <div className={`my-1 border-t ${dark ? "border-zinc-700" : "border-zinc-200"}`} />
                      <p className={`px-2 py-1 text-[10px] font-semibold uppercase tracking-wide ${dark ? "text-zinc-500" : "text-zinc-400"}`}>Repère d’entité</p>
                      <div className="flex items-center gap-1 px-2 pb-1.5 pt-0.5">
                        <button type="button" title="Aucune couleur" aria-label="Aucune couleur" onClick={() => { updateFrame(frame.id, { color: undefined }); setOpenMenuId(null); }} className={`flex h-5 w-5 items-center justify-center rounded-full border ${dark ? "border-zinc-600" : "border-zinc-300"}`}>{!frame.color && <Check className="h-3 w-3" />}</button>
                        {ENTITY_COLORS.map((color) => <button key={color.value} type="button" title={color.label} aria-label={`Couleur ${color.label}`} onClick={() => { updateFrame(frame.id, { color: color.value }); setOpenMenuId(null); }} className="flex h-5 w-5 items-center justify-center rounded-full ring-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500" style={{ backgroundColor: color.value }}>{frame.color === color.value && <Check className="h-3 w-3 text-white" />}</button>)}
                      </div>
                      <div className={`my-1 border-t ${dark ? "border-zinc-700" : "border-zinc-200"}`} />
                      <div className="grid grid-cols-2 gap-1">
                        <button type="button" role="menuitem" disabled={index === 0} onClick={() => reorderFrame(frame.id, -1)} className={`flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium disabled:opacity-30 ${dark ? "hover:bg-zinc-800" : "hover:bg-zinc-100"}`}><ChevronUp className="h-3.5 w-3.5" />Monter</button>
                        <button type="button" role="menuitem" disabled={index === frames.length - 1} onClick={() => reorderFrame(frame.id, 1)} className={`flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium disabled:opacity-30 ${dark ? "hover:bg-zinc-800" : "hover:bg-zinc-100"}`}><ChevronDown className="h-3.5 w-3.5" />Descendre</button>
                      </div>
                      <button type="button" role="menuitem" onClick={() => { const cloneId = duplicateFrame(frame.id); setOpenMenuId(null); if (cloneId) requestAnimationFrame(() => jumpTo(cloneId)); }} className={`mt-1 flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-medium ${dark ? "hover:bg-zinc-800" : "hover:bg-zinc-100"}`}><Copy className="h-3.5 w-3.5" />Dupliquer</button>
                      <button type="button" role="menuitem" onClick={() => { deleteFrame(frame.id); setOpenMenuId(null); }} className="mt-1 flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-medium text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30"><Trash className="h-3.5 w-3.5" />Supprimer</button>
                    </div>
                  )}
                </div>
              );
            })}
            {visibleFrames.length === 0 && <p className={`px-2 py-5 text-center text-xs ${dark ? "text-zinc-500" : "text-zinc-400"}`}>Aucune page trouvée.</p>}
          </div>
        </div>
      )}
    </div>
  );
}
