import { planBranch } from "../lib/branchLayout";
import { capBrands, entityLabel } from "../lib/capBrand";
import { qualificationGroup } from "../lib/qualificationGroup";
import { QualificationsEditor } from "./QualificationsEditor";
import { localImageSource } from "../lib/localImage";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useOrgChartStore } from "../store/useOrgChartStore";
import {
  isHierarchyEdge,
  NodeStyleVariantSchema,
  resolveDisplay,
  type ChromeKey,
  type OrgDisplayOptions,
} from "../types/orgchart";
import { computeOrgStats, computeTeamSize } from "../lib/stats";
import { resolveChromeElement } from "../lib/chromeLayout";
import { useCollaboration } from "../collaboration/CollaborationContext";
import type { PageSetup } from "../lib/readability";
import { PageFormatSelect } from "./PageFormatSelect";
import { SelectionContextHeader } from "./SelectionContextHeader";
import {
  Plus,
  Trash2,
  Camera,
  UserPlus,
  Copy,
  Scissors,
  ChevronDown,
  ChevronUp,
  X,
  Settings,
  Palette,
  Users,
  Briefcase,
  Trash,
  RotateCcw,
  FileText,
  Contact,
  BadgeCheck,
  Link2,
  MoreHorizontal,
  Image,
  ChartNoAxesCombined,
  LayoutGrid,
  UserRound,
  Ruler,
  Layers,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

const NODE_STYLE_LABELS: Record<string, string> = {
  glass: "Verre (glass)",
  flat: "Aplat (flat)",
  card: "Carte",
  outline: "Contour",
  neon: "Néon (sombre)",
  gradient: "Dégradé",
  minimal: "Minimal (accent gauche)",
};

const BRAND_COLORS = [
  { name: "Groupe (Violet)", hex: "#472F74" },
  { name: "CAP Rental Power (Vert)", hex: "#729A37" },
  { name: "Cap Marine Power (Bleu marine)", hex: "#28295E" },
  { name: "Cap Marine Sombre (Bleu clair)", hex: "#3E92D0" },
  { name: "CAP Générateur (Orange)", hex: "#D58018" },
  { name: "T&D Power (Jaune)", hex: "#F2CC15" },
];

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function imageAspect(url: string | undefined): Promise<number> {
  const source = localImageSource(url);
  if (!source) return Promise.resolve(1);
  return new Promise((resolve) => {
    const image = new window.Image();
    image.onload = () =>
      resolve(image.naturalWidth && image.naturalHeight ? image.naturalWidth / image.naturalHeight : 1);
    image.onerror = () => resolve(1);
    image.src = source;
  });
}

const panelClass = "flex h-full min-w-0 flex-col gap-3 overflow-x-hidden overflow-y-auto px-4 pt-12 pb-4 custom-scrollbar xl:pt-4";
const fieldLabel = "text-xs font-medium text-zinc-700 dark:text-zinc-300";
const actionClass = "inline-flex min-h-9 min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-center text-xs font-medium text-zinc-700 hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-primary-500 disabled:cursor-default disabled:opacity-40 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800";

type SectionTone = "violet" | "blue" | "mint" | "peach" | "rose";

const sectionTones: Record<SectionTone, string> = {
  violet: "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200",
  blue: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200",
  mint: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
  peach: "bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-200",
  rose: "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200",
};

function InspectorSection({ title, icon: Icon, tone = "violet", children }: { title: string; icon: LucideIcon; tone?: SectionTone; children: ReactNode }) {
  return (
    <details className="group/section border-t border-zinc-500/15">
      <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2 rounded-md px-1 py-1 text-sm font-medium text-zinc-800 hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-primary-500 dark:text-zinc-100 dark:hover:bg-zinc-800/70 [&::-webkit-details-marker]:hidden">
        <span aria-hidden="true" className={`grid size-6 shrink-0 place-items-center rounded-md ${sectionTones[tone]}`}><Icon className="size-4" /></span>
        <span className="min-w-0 flex-1">{title}</span>
        <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0 text-zinc-500 group-open/section:rotate-180" />
      </summary>
      <div className="space-y-3 px-1 pt-1 pb-2">{children}</div>
    </details>
  );
}

function ImagePicker({
  label,
  value,
  onChange,
  photo = false,
  inherited = false,
  onRestore,
}: {
  label: string;
  value?: string;
  onChange: (dataUrl: string | undefined) => void;
  photo?: boolean;
  inherited?: boolean;
  onRestore?: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const source = localImageSource(value);

  return (
    <div className="grid min-w-0 grid-cols-[2.5rem_minmax(0,1fr)] items-center gap-2.5">
      <div className={`grid size-10 place-items-center overflow-hidden border border-zinc-200 bg-zinc-50 text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 ${photo ? "rounded-full" : "rounded-lg"}`}>
        {source ? <img src={source} alt="" className={`h-full w-full ${photo ? "object-cover" : "object-contain p-1"}`} /> : <Camera aria-hidden="true" className="size-4" />}
      </div>
      <div className="min-w-0 space-y-1">
        <div className={fieldLabel}>{label}{inherited && <span className="ml-1 text-zinc-500 dark:text-zinc-400">· Document</span>}</div>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" onClick={() => inputRef.current?.click()} aria-label={`${value ? "Remplacer" : "Importer"} — ${label}`} className={actionClass}>
            {value ? "Remplacer" : "Importer"}
          </button>
          {onRestore ? (
            <button type="button" onClick={onRestore} aria-label={`Reprendre le logo du document — ${label}`} className={actionClass}>Reprendre</button>
          ) : value && !inherited ? (
            <button type="button" onClick={() => onChange(undefined)} aria-label={`Retirer — ${label}`} className={actionClass}>Retirer</button>
          ) : null}
        </div>
      </div>
      <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={async (event) => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = "";
        if (file) onChange(await fileToDataUrl(file));
      }} />
    </div>
  );
}

function ColorInput({
  label = "Choisir une couleur",
  showValue = true,
  value,
  onChange,
  themeMode,
}: {
  label?: string;
  showValue?: boolean;
  value: string;
  onChange: (color: string) => void;
  themeMode: "light" | "dark";
}) {
  return (
    <div
      className={`relative flex min-h-9 min-w-0 items-center gap-2 rounded-lg border px-2 py-1.5 focus-within:outline-2 focus-within:outline-primary-500 ${
        themeMode === "dark" ? "border-zinc-800 bg-zinc-900/30" : "border-zinc-200 bg-zinc-50/30"
      }`}
    >
      {showValue && <span className="size-5 shrink-0 rounded-full border border-black/10 dark:border-white/10" style={{ backgroundColor: value }} />}
      <span className="truncate text-xs text-zinc-700 dark:text-zinc-200">{showValue ? value.toUpperCase() : label}</span>
      <input type="color" aria-label={label} value={value} onChange={(event) => onChange(event.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
    </div>
  );
}

// Interrupteur compact pour les options d'affichage des cartes
function DisplayToggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-3 min-h-10 rounded-md px-1 text-left text-sm text-zinc-700 dark:text-zinc-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-primary-500 group"
    >
      <span>{label}</span>
      <span
        aria-hidden="true"
        className={`relative h-5 w-9 shrink-0 rounded-full motion-safe:transition-colors ${
          checked ? "bg-primary-600" : "bg-zinc-300 dark:bg-zinc-700 group-hover:bg-zinc-400 dark:group-hover:bg-zinc-600"
        }`}
      >
        <span
          className={`absolute left-0.5 top-0.5 size-4 rounded-full bg-white shadow-sm motion-safe:transition-transform ${
            checked ? "translate-x-4" : "translate-x-0"
          }`}
        />
      </span>
    </button>
  );
}

interface InspectorProps {
  themeMode?: "light" | "dark";
}

export function Inspector({ themeMode = "light" }: InspectorProps) {
  const collaboration = useCollaboration();
  const { updateEditingNode } = collaboration;
  const [inspectorTab, setInspectorTab] = useState<"content" | "style" | "document">("content");
  const nodes = useOrgChartStore((s) => s.nodes);
  const edges = useOrgChartStore((s) => s.edges);
  const theme = useOrgChartStore((s) => s.theme);
  const meta = useOrgChartStore((s) => s.meta);
  const [qualificationEditorId, setQualificationEditorId] = useState<string | null>(null);
  const selectedNodeIds = useOrgChartStore((s) => s.selectedNodeIds);
  const frames = useOrgChartStore((s) => s.frames);
  const selectedFrameId = useOrgChartStore((s) => s.selectedFrameId);
  const selectFrame = useOrgChartStore((s) => s.selectFrame);
  const updateFrame = useOrgChartStore((s) => s.updateFrame);
  const deleteFrame = useOrgChartStore((s) => s.deleteFrame);
  const duplicateFrame = useOrgChartStore((s) => s.duplicateFrame);
  const reorderFrame = useOrgChartStore((s) => s.reorderFrame);
  const updateNodeData = useOrgChartStore((s) => s.updateNodeData);
  const updateNodeStyleOverride = useOrgChartStore((s) => s.updateNodeStyleOverride);
  const updateNodesStyleOverride = useOrgChartStore((s) => s.updateNodesStyleOverride);
  const addNode = useOrgChartStore((s) => s.addNode);
  const duplicateNode = useOrgChartStore((s) => s.duplicateNode);
  const deleteNode = useOrgChartStore((s) => s.deleteNode);
  const deleteNodes = useOrgChartStore((s) => s.deleteNodes);
  const deleteEdge = useOrgChartStore((s) => s.deleteEdge);
  const addDottedEdge = useOrgChartStore((s) => s.addDottedEdge);
  const setTheme = useOrgChartStore((s) => s.setTheme);
  const setSubtitle = useOrgChartStore((s) => s.setSubtitle);
  const setFooter = useOrgChartStore((s) => s.setFooter);
  const resetChromeLayout = useOrgChartStore((s) => s.resetChromeLayout);
  const addFrameElement = useOrgChartStore((s) => s.addFrameElement);
  const pageFieldId = useId();
  const pageElementInputRef = useRef<HTMLInputElement>(null);

  const nameInputRef = useRef<HTMLInputElement>(null);

  const selected = selectedNodeIds.length === 1 ? nodes.find((n) => n.id === selectedNodeIds[0]) : undefined;

  useEffect(
    () => () => updateEditingNode(null),
    [selected?.id, updateEditingNode],
  );

  useEffect(() => {
    if (selected?.data.name !== "Nouveau membre") return;
    nameInputRef.current?.focus();
    nameInputRef.current?.select();
  }, [selected?.id, selected?.data.name]);
  const parentEdge = selected
    ? edges.find((e) => isHierarchyEdge(e) && e.target === selected.id)
    : undefined;

  const display = resolveDisplay(theme);
  const setDisplay = (patch: Partial<OrgDisplayOptions>) =>
    setTheme({ display: { ...theme.display, ...patch } });
  const teamSize = selected ? computeTeamSize(edges, selected.id) : null;

  // Rattachements fonctionnels (liens pointillés, format v2) du membre sélectionné
  const dottedManagers = selected
    ? edges
        .filter((e) => e.kind === "dotted" && e.target === selected.id)
        .map((e) => ({ edge: e, manager: nodes.find((n) => n.id === e.source) }))
    : [];
  const dottedCandidates = selected
    ? nodes.filter(
        (n) =>
          n.id !== selected.id &&
          !edges.some((e) => e.source === n.id && e.target === selected.id)
      )
    : [];

  const inputClass = `min-w-0 w-full rounded-lg border px-2.5 py-2 text-sm transition-all focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 dark:focus:ring-primary-400/20 dark:focus:border-primary-400 ${
    themeMode === "dark"
      ? "border-zinc-800 bg-zinc-900/60 text-zinc-100 placeholder-zinc-500 focus:bg-zinc-950"
      : "border-zinc-200 bg-zinc-50/50 text-zinc-800 placeholder-zinc-400 focus:bg-white"
  }`;

  const selectClass = `min-w-0 w-full rounded-lg border px-2.5 py-2 text-sm transition-all focus:outline-none appearance-none pr-8 focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 dark:focus:ring-primary-400/20 dark:focus:border-primary-400 ${
    themeMode === "dark"
      ? "border-zinc-800 bg-zinc-900/60 text-zinc-100"
      : "border-zinc-200 bg-zinc-50/50 text-zinc-800"
  }`;

  // Rendu : propriétés d'une page (frame) sélectionnée dans le navigateur de pages
  const selectedFrame = selectedFrameId ? frames.find((f) => f.id === selectedFrameId) : undefined;
  if (selectedFrame) {
    const frame = selectedFrame;
    const index = frames.findIndex((f) => f.id === frame.id);

    const setPageOption = (patch: Partial<PageSetup>) => updateFrame(frame.id, { page: { ...frame.page, ...patch } });
    const compactPageMeta = (nextMeta: NonNullable<typeof frame.meta>) =>
      Object.values(nextMeta).every((value) => value === undefined) ? undefined : nextMeta;
    const setPageText = (key: "title" | "subtitle", value: string | undefined) => {
      const nextMeta = { ...frame.meta, [key]: value };
      updateFrame(frame.id, { meta: compactPageMeta(nextMeta) });
    };
    const setPageLogo = async (
      metaKey: "logoUrl" | "secondaryLogoUrl",
      chromeKey: Extract<ChromeKey, "logo" | "secondaryLogo">,
      value: string | undefined
    ) => {
      const currentUrl = frame.meta?.[metaKey] ?? theme[metaKey] ?? value;
      const aspect = await imageAspect(currentUrl);
      const mergedLayout = { ...meta.chromeLayout, ...frame.chromeLayout };
      const currentElement = resolveChromeElement(mergedLayout, chromeKey, frame.page, { logoAspect: aspect });
      const nextMeta = { ...frame.meta, [metaKey]: value };
      updateFrame(frame.id, {
        meta: compactPageMeta(nextMeta),
        // Le premier remplacement matérialise la boîte du logo hérité.
        // Les images suivantes reprennent donc exactement position et taille.
        chromeLayout: {
          ...frame.chromeLayout,
          [chromeKey]: {
            ...currentElement,
            width: currentElement.width ?? currentElement.size * aspect,
          },
        },
      });
    };
    return (
      <div key={frame.id} className={panelClass}>
        <SelectionContextHeader icon={<FileText className="size-4" />} title={frame.name || `Page ${index + 1}`} description={`Page ${index + 1} sur ${frames.length}`} />

        <div className="space-y-3">
          <label className="grid gap-1">
            <span className={fieldLabel}>Nom dans le navigateur</span>
            <input value={frame.name} onChange={(event) => updateFrame(frame.id, { name: event.target.value })} className={inputClass} />
          </label>
          {(["title", "subtitle"] as const).map((key) => {
            const label = key === "title" ? "Titre sur la page" : "Sous-titre sur la page";
            const fieldId = `${pageFieldId}-${key}`;
            const custom = frame.meta?.[key] !== undefined;
            const value = frame.meta?.[key] ?? meta[key] ?? "";
            return (
              <div key={key} className="grid gap-1">
                <div className="flex flex-wrap items-center justify-between gap-x-2">
                  <label htmlFor={fieldId} className={fieldLabel}>{label}</label>
                  {custom && (
                    <button type="button" onClick={() => setPageText(key, undefined)} aria-label={`Reprendre le texte du document — ${label}`} className="min-h-8 rounded text-xs font-medium text-primary-700 hover:underline focus-visible:outline-2 focus-visible:outline-primary-500 dark:text-primary-300">
                      Reprendre
                    </button>
                  )}
                </div>
                <input id={fieldId} value={value} placeholder={custom ? "Masqué" : "Aucun texte"} onChange={(event) => setPageText(key, event.target.value)} className={inputClass} />
              </div>
            );
          })}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className={actionClass} onClick={() => addFrameElement(frame.id, { type: "text", value: "Nouveau texte", x: frame.page.margin, y: frame.page.margin + 24, width: 80, height: 14, fontSize: 12, color: "#27272A" })}><Plus aria-hidden="true" className="size-3.5" /> Texte</button>
            <button type="button" className={actionClass} onClick={() => pageElementInputRef.current?.click()}><Plus aria-hidden="true" className="size-3.5" /> Image</button>
            <input ref={pageElementInputRef} type="file" accept="image/*" className="hidden" onChange={async (event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file) addFrameElement(frame.id, { type: "image", value: await fileToDataUrl(file), x: frame.page.margin, y: frame.page.margin + 24, width: 36, height: 22 });
            }} />
          </div>
        </div>

        <section className="space-y-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
          <h3 className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">Format PDF</h3>
          <PageFormatSelect value={frame.page.format} onChange={(format) => setPageOption({ format })} themeMode={themeMode} ariaLabel="Format PDF" />
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Orientation">
            <button type="button" aria-pressed={frame.page.orientation === "landscape"} onClick={() => setPageOption({ orientation: "landscape" })} className={`${actionClass} aria-pressed:border-primary-500 aria-pressed:bg-primary-100 dark:aria-pressed:bg-primary-900`}>Paysage</button>
            <button type="button" aria-pressed={frame.page.orientation === "portrait"} onClick={() => setPageOption({ orientation: "portrait" })} className={`${actionClass} aria-pressed:border-primary-500 aria-pressed:bg-primary-100 dark:aria-pressed:bg-primary-900`}>Portrait</button>
          </div>
        </section>

        <div>
          <InspectorSection title="Marges et placement" icon={Ruler} tone="blue">
            <label className="grid gap-1">
              <span className={`${fieldLabel} flex justify-between gap-2`}>Marges <output>{frame.page.margin} mm</output></span>
              <input type="range" min={5} max={30} aria-label="Marges" aria-valuetext={`${frame.page.margin} millimètres`} value={frame.page.margin} onChange={(event) => setPageOption({ margin: Number(event.target.value) })} className="h-8 w-full cursor-pointer accent-primary-600" />
            </label>
            <label className="grid gap-1">
              <span className={fieldLabel}>Placement dans le PDF</span>
              <select value={frame.page.placement ?? "fit"} onChange={(event) => setPageOption({ placement: event.target.value === "exact" ? "exact" : "fit" })} className={inputClass}>
                <option value="exact">Garder les positions</option>
                <option value="fit">Centrer et ajuster à la page</option>
              </select>
            </label>
          </InspectorSection>

          <InspectorSection title="Logos" icon={Image} tone="peach">
            {([{ key: "logoUrl", chrome: "logo", label: "Logo principal" }, { key: "secondaryLogoUrl", chrome: "secondaryLogo", label: "Logo secondaire" }] as const).map(({ key, chrome, label }) => (
              <ImagePicker key={key} label={label} value={frame.meta?.[key] ?? theme[key]} inherited={frame.meta?.[key] === undefined && Boolean(theme[key])}
                onChange={(value) => void setPageLogo(key, chrome, value)}
                onRestore={frame.meta?.[key] !== undefined && theme[key] ? () => void setPageLogo(key, chrome, undefined) : undefined}
              />
            ))}
          </InspectorSection>

          <InspectorSection title="Ordre et actions de la page" icon={Layers}>
            <div className="grid grid-cols-2 gap-2" role="group" aria-label="Ordre d’export">
              <button type="button" onClick={() => reorderFrame(frame.id, -1)} disabled={index === 0} className={actionClass}><ChevronUp aria-hidden="true" className="size-4" /> Remonter</button>
              <button type="button" onClick={() => reorderFrame(frame.id, 1)} disabled={index === frames.length - 1} className={actionClass}><ChevronDown aria-hidden="true" className="size-4" /> Descendre</button>
            </div>
            <button type="button" className={`${actionClass} w-full`} onClick={() => {
              const cloneId = duplicateFrame(frame.id);
              if (cloneId) selectFrame(cloneId);
            }}>Dupliquer la page</button>
            <button type="button" onClick={() => deleteFrame(frame.id)} className={`${actionClass} w-full text-red-700 dark:text-red-300`}>Retirer la page</button>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">Les cartes restent sur le canevas.</p>
          </InspectorSection>
        </div>
      </div>
    );
  }

  // Rendu de sélection multiple
  if (selectedNodeIds.length > 1) {
    return (
      <div className={panelClass}>
        <SelectionContextHeader
          icon={<Users className="h-4 w-4" />}
          title={`${selectedNodeIds.length} membres`}
        />

        <div className="space-y-4 border-t border-zinc-500/15 pt-3">
          <div className="flex items-center gap-2 pb-1.5 border-b border-zinc-100 dark:border-zinc-900/50">
            <Palette className="h-4 w-4 text-primary-500" />
            <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
              Couleur des cartes sélectionnées
            </span>
          </div>
          <ColorInput
            label="Appliquer une couleur"
            showValue={false}
            value={theme.palette[0]}
            onChange={(color) => updateNodesStyleOverride(selectedNodeIds, { accentColor: color })}
            themeMode={themeMode}
          />
        </div>

        <div className="mt-auto pt-4 border-t border-zinc-100 dark:border-zinc-900/50">
          <button
            onClick={() => deleteNodes(selectedNodeIds)}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-red-500/10 px-4 py-2.5 text-xs font-semibold text-red-500 hover:bg-red-500 hover:text-white transition-all shadow-sm cursor-pointer"
          >
            <Trash2 className="h-4 w-4" />
            <span>Supprimer les {selectedNodeIds.length} membres</span>
          </button>
        </div>
      </div>
    );
  }

  // Rendu par défaut : Thème Global de l'organigramme
  if (!selected) {
    const stats = computeOrgStats(nodes, edges);
    return (
      <div className={panelClass}>
        <SelectionContextHeader icon={<Settings className="size-4" />} title="Organigramme" />
        <div className={`grid grid-cols-3 rounded-xl p-1 ${themeMode === "dark" ? "bg-zinc-900" : "bg-zinc-100"}`} role="group" aria-label="Propriétés de l’organigramme">
          {([
            { id: "content", label: "Cartes", Icon: LayoutGrid, color: "text-violet-700 dark:text-violet-200", active: "bg-violet-100 dark:bg-violet-950" },
            { id: "style", label: "Style", Icon: Palette, color: "text-sky-700 dark:text-sky-200", active: "bg-sky-100 dark:bg-sky-950" },
            { id: "document", label: "Document", Icon: FileText, color: "text-emerald-700 dark:text-emerald-200", active: "bg-emerald-100 dark:bg-emerald-950" },
          ] as const).map((tab) => (
            <button
              key={tab.id}
              type="button"
              aria-pressed={inspectorTab === tab.id}
              onClick={() => setInspectorTab(tab.id)}
              className={`flex min-h-10 items-center justify-center gap-1 rounded-lg px-1 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-primary-500 ${
                inspectorTab === tab.id
                  ? `${tab.active} ${tab.color} shadow-sm ring-1 ring-inset ring-current`
                  : `${tab.color} hover:bg-white dark:hover:bg-zinc-800`
              }`}
            >
              <tab.Icon aria-hidden="true" className="size-3.5 shrink-0" />{tab.label}
            </button>
          ))}
        </div>

        {/* Groupe 1 : Identité & En-tête */}
        {inspectorTab === "document" && (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">En-tête et pied de page</h3>

          <div className="flex flex-col gap-4">
            <label className="flex flex-col gap-1.5">
              <span className={fieldLabel}>
                Sous-titre
              </span>
              <input
                type="text"
                value={meta.subtitle ?? ""}
                placeholder="ex : Groupe Horizon — Filiale Sud"
                onChange={(e) => setSubtitle(e.target.value)}
                className={inputClass}
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className={fieldLabel}>
                Pied de page (export)
              </span>
              <input
                type="text"
                value={meta.footer ?? ""}
                placeholder="ex : Document confidentiel — usage interne"
                onChange={(e) => setFooter(e.target.value)}
                className={inputClass}
              />
            </label>

            <ImagePicker
              label="Logo principal"
              value={theme.logoUrl}
              onChange={(url) => setTheme({ logoUrl: url })}
            />
            <ImagePicker
              label="Logo secondaire"
              value={theme.secondaryLogoUrl}
              onChange={(url) => setTheme({ secondaryLogoUrl: url })}
            />

            {meta.chromeLayout && (
              <button
                onClick={resetChromeLayout}
                className={`flex w-full items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  themeMode === "dark"
                    ? "border-zinc-800 bg-zinc-900/40 text-zinc-300 hover:bg-zinc-800"
                    : "border-zinc-200 bg-zinc-50/60 text-zinc-600 hover:bg-zinc-100"
                }`}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Réinitialiser la disposition de l'en-tête</span>
              </button>
            )}
          </div>
        </div>
        )}

        {/* Groupe 2 : Design du Graphique */}
        {inspectorTab === "style" && (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">Apparence des cartes</h3>

          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <span className={fieldLabel}>
                Couleur d'accent globale
              </span>
              <ColorInput
                label="Choisir la couleur d’accent"
                value={theme.accent}
                onChange={(color) => setTheme({ accent: color })}
                themeMode={themeMode}
              />
              {/* Swatches de marque CAP */}
              <div className="flex flex-wrap gap-1.5 mt-1">
                {BRAND_COLORS.map((c) => (
                  <button
                    key={c.hex}
                    onClick={() => setTheme({ accent: c.hex })}
                    title={c.name}
                    aria-label={c.name}
                    aria-pressed={theme.accent === c.hex}
                    className={`size-6 rounded-full border border-black/10 shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500 dark:border-white/10 cursor-pointer ${
                      theme.accent === c.hex ? "ring-2 ring-zinc-500 dark:ring-zinc-400" : ""
                    }`}
                    style={{ backgroundColor: c.hex }}
                  />
                ))}
              </div>
            </div>

            <label className="flex flex-col gap-1.5">
              <span className={fieldLabel}>
                Police de caractères
              </span>
              <div className="relative">
                <select
                  value={theme.fontFamily}
                  onChange={(e) => setTheme({ fontFamily: e.target.value })}
                  className={selectClass}
                >
                  <option value="'Inter', system-ui, sans-serif">Inter</option>
                  <option value="'Poppins', system-ui, sans-serif">Poppins</option>
                  <option value="'Playfair Display', Georgia, serif">Playfair Display (Serif)</option>
                  <option value="ui-monospace, monospace">Code Monospace</option>
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-400 dark:text-zinc-500" />
              </div>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className={fieldLabel}>
                Style visuel des nœuds
              </span>
              <div className="relative">
                <select
                  value={theme.nodeStyle}
                  onChange={(e) => setTheme({ nodeStyle: NodeStyleVariantSchema.parse(e.target.value) })}
                  className={selectClass}
                >
                  {NodeStyleVariantSchema.options.map((opt) => (
                    <option key={opt} value={opt}>
                      {NODE_STYLE_LABELS[opt]}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-400 dark:text-zinc-500" />
              </div>
            </label>

            <div className="flex flex-col gap-1.5">
              <span className="flex justify-between text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                <span>Arrondi des coins</span>
                <span className="font-mono text-zinc-500">{theme.cornerRadius}px</span>
              </span>
              <input
                type="range"
                aria-label="Arrondi des coins"
                aria-valuetext={`${theme.cornerRadius} pixels`}
                min={0}
                max={32}
                value={theme.cornerRadius}
                onChange={(e) => setTheme({ cornerRadius: Number(e.target.value) })}
                className="h-8 w-full cursor-pointer accent-primary-600 dark:accent-primary-400"
              />
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 mb-1">
                Palette de couleurs hiérarchique
              </span>
              <div className="grid grid-cols-2 gap-2">
                {theme.palette.map((color, i) => (
                  <div key={i} className="flex flex-col gap-1">
                    <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Niveau {i + 1}</span>
                    <ColorInput
                      label={`Couleur du niveau ${i + 1}`}
                      value={color}
                      onChange={(val) => {
                        const palette = [...theme.palette];
                        palette[i] = val;
                        setTheme({ palette });
                      }}
                      themeMode={themeMode}
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
        )}

        {/* Groupe 3 : Options d'affichage */}
        {inspectorTab === "content" && (
        <>
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">Afficher sur les cartes</h3>

          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            <DisplayToggle
              label="Photos"
              checked={display.showPhotos}
              onChange={(v) => setDisplay({ showPhotos: v })}
            />
            <DisplayToggle
              label="Postes"
              checked={display.showRoles}
              onChange={(v) => setDisplay({ showRoles: v })}
            />
            <DisplayToggle
              label="Habilitations"
              checked={display.showQualifications}
              onChange={(v) => setDisplay({ showQualifications: v })}
            />
            <DisplayToggle
              label="Pôles"
              checked={display.showDepartments}
              onChange={(v) => setDisplay({ showDepartments: v })}
            />
            <DisplayToggle
              label="E-mails"
              checked={display.showEmails}
              onChange={(v) => setDisplay({ showEmails: v })}
            />
            <DisplayToggle
              label="Téléphones"
              checked={display.showPhones}
              onChange={(v) => setDisplay({ showPhones: v })}
            />
          </div>
        </div>

        {/* Groupe 4 : Statistiques */}
        <InspectorSection title="Effectifs et répartition" icon={ChartNoAxesCombined} tone="mint">

          <div className="grid grid-cols-3 gap-2">
            {[
              { label: "Membres", value: stats.total },
              { label: "Encadrants", value: stats.managers },
              { label: "Niveaux", value: stats.depth },
            ].map((stat) => (
              <div
                key={stat.label}
                className="flex flex-col items-center rounded-xl border border-zinc-100 dark:border-zinc-900 bg-zinc-50/50 dark:bg-zinc-900/30 px-2 py-2.5"
              >
                <span className="text-base font-bold tracking-tight text-zinc-800 dark:text-zinc-100 tabular-nums">
                  {stat.value}
                </span>
                <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">{stat.label}</span>
              </div>
            ))}
          </div>

          {stats.byDepartment.length > 0 && (
            <div className="flex flex-col gap-1.5 mt-2.5 pt-2.5 border-t border-zinc-100 dark:border-zinc-900/50">
              {stats.byDepartment.map((dept) => (
                <div key={dept.department} className="flex items-center gap-2">
                  <span className="w-28 truncate text-[10px] text-zinc-500 dark:text-zinc-400" title={dept.department}>
                    {dept.department}
                  </span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-900">
                    <div
                      className="h-full rounded-full bg-primary-500/70 dark:bg-primary-400/70"
                      style={{ width: `${(dept.count / stats.total) * 100}%` }}
                    />
                  </div>
                  <span className="w-5 text-right font-mono text-[10px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                    {dept.count}
                  </span>
                </div>
              ))}
            </div>
          )}
        </InspectorSection>
        </>
        )}

        {/* Ajouter un nœud racine */}
        <div className="mt-auto pt-4 border-t border-zinc-100 dark:border-zinc-900/50">
          <button
            onClick={() => addNode()}
            className={`flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-semibold shadow-sm transition-all hover:scale-102 active:scale-98 cursor-pointer ${
              themeMode === "dark"
                ? "bg-primary-600 text-white hover:bg-primary-500"
                : "bg-primary-700 text-white hover:bg-primary-600"
            }`}
          >
            <Plus className="h-4 w-4" />
            <span>Ajouter un membre sans responsable</span>
          </button>
        </div>
      </div>
    );
  }

  // Rendu : Propriétés du membre sélectionné

  return (
    <div key={selected.id} className={panelClass}>
      <SelectionContextHeader
        icon={<Briefcase className="h-4 w-4" />}
        title={selected.data.name || "Sans nom"}
        description={[selected.data.entity, selected.data.department].filter(Boolean).join(" · ") || "Fiche membre"}
      >
        {teamSize && teamSize.total > 0 && (
          <div className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-white/70 px-2.5 py-1 text-[10px] font-semibold text-primary-700 dark:bg-primary-950/40 dark:text-primary-300">
            <Users className="h-3.5 w-3.5 mr-0.5" />
            <span>Équipe : {teamSize.direct} direct{teamSize.direct > 1 ? "s" : ""} · {teamSize.total} au total</span>
          </div>
        )}
        {teamSize && teamSize.total > 0 && <BranchAction id={selected.id} />}
      </SelectionContextHeader>

      <div className="space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-zinc-800 dark:text-zinc-100"><span aria-hidden="true" className={`grid size-8 place-items-center rounded-lg ${sectionTones.violet}`}><UserRound className="size-4" /></span>Identité et poste</div>
        {(["givenName", "familyName"] as const).map((key) => {
          const legacyName = selected.data.givenName === undefined && selected.data.familyName === undefined;
          const givenName = selected.data.givenName ?? (legacyName ? selected.data.name : "");
          const familyName = selected.data.familyName ?? "";
          const label = key === "givenName" ? (legacyName && selected.data.name !== "Nouveau membre" ? "Prénom(s) ou nom complet existant" : "Prénom(s)") : "Nom de famille";
          return (
            <label key={key} className="flex flex-col gap-1.5">
              <span className={fieldLabel}>{label}</span>
              <input
                ref={key === "givenName" ? nameInputRef : undefined}
                data-org-node-name-input={key === "givenName" ? "true" : undefined}
                className={inputClass}
                value={key === "givenName" ? givenName : familyName}
                onFocus={() => updateEditingNode(selected.id)}
                onBlur={() => updateEditingNode(null)}
                onChange={(event) => {
                  const nextGiven = key === "givenName" ? event.target.value : givenName;
                  const nextFamily = key === "familyName" ? event.target.value : familyName;
                  updateNodeData(selected.id, { givenName: nextGiven, familyName: nextFamily, name: [nextGiven.trim(), nextFamily.trim()].filter(Boolean).join(" ") });
                }}
              />
            </label>
          );
        })}
        <label className="flex flex-col gap-1.5">
          <span className={fieldLabel}>
            Poste
          </span>
          <input
            type="text"
            data-org-node-role-input="true"
            value={selected.data.role ?? ""}
            onFocus={() => updateEditingNode(selected.id)}
            onBlur={() => updateEditingNode(null)}
            onChange={(e) => updateNodeData(selected.id, { role: e.target.value })}
            className={inputClass}
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <span className={fieldLabel}>
            Pôle
          </span>
          <input
            type="text"
            value={selected.data.department ?? ""}
            onFocus={() => updateEditingNode(selected.id)}
            onBlur={() => updateEditingNode(null)}
            onChange={(e) => updateNodeData(selected.id, { department: e.target.value })}
            className={inputClass}
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className={fieldLabel}>
            Entité
          </span>
          <input
            type="text" list="cap-entities"
            value={selected.data.entity ?? ""}
            onFocus={() => updateEditingNode(selected.id)}
            onBlur={(e) => {
              const entity = entityLabel(e.target.value);
              if (entity !== e.target.value) updateNodeData(selected.id, { entity });
              updateEditingNode(null);
            }}
            onChange={(e) => updateNodeData(selected.id, { entity: e.target.value })}
            className={inputClass}
          />
        </label>
        <datalist id="cap-entities">
          {capBrands.map(({ name }) => <option key={name} value={name} />)}
        </datalist>
      </div>
      <button type="button" onClick={() => addNode(selected.id)} className={`${actionClass} border-primary-300 text-primary-700 dark:border-primary-700 dark:text-primary-200`}>
        <UserPlus aria-hidden="true" className="size-4" /> Ajouter un subordonné
      </button>
      <div className="space-y-2">
        <InspectorSection title="Coordonnées" icon={Contact} tone="blue">
          <label className="flex flex-col gap-1.5">
            <span className={fieldLabel}>
              Adresse e-mail
            </span>
            <input
              type="email"
              value={selected.data.email ?? ""}
              onFocus={() => updateEditingNode(selected.id)}
              onBlur={() => updateEditingNode(null)}
              onChange={(e) => updateNodeData(selected.id, { email: e.target.value })}
              className={inputClass}
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className={fieldLabel}>
              Téléphone
            </span>
            <input
              type="tel"
              value={selected.data.phone ?? ""}
              onFocus={() => updateEditingNode(selected.id)}
              onBlur={() => updateEditingNode(null)}
              onChange={(e) => updateNodeData(selected.id, { phone: e.target.value })}
              className={inputClass}
            />
          </label>
        </InspectorSection>
      <InspectorSection title={`Habilitations · ${selected.data.qualifications?.length ?? 0}`} icon={BadgeCheck} tone="peach">
        {qualificationEditorId !== selected.id && (
          <>
        {(["Mécanique", "Électrique · BT", "Électrique · HTA", "Autres"] as const).map((group) => {
          const entries = selected.data.qualifications?.filter(({ label }) => qualificationGroup(label) === group);
          if (!entries?.length) return null;
          return <div key={group} className="space-y-1">
            <h3 className="text-xs font-semibold">{group}</h3>
            {entries.map(({ label, value }, index) => (
              <div key={index} className="flex flex-wrap justify-between gap-x-2 text-sm">
                <span className="min-w-0 break-words">{label.replace(/^(BT|HTA) · /i, "")}</span>
                <strong className="break-all">{value}</strong>
              </div>
            ))}
          </div>;
        })}
          <button type="button" className={actionClass} onClick={() => setQualificationEditorId(selected.id)}>
            <Plus aria-hidden="true" className="size-4" /> {selected.data.qualifications?.length ? "Modifier les habilitations" : "Ajouter une habilitation"}
          </button>
          </>
        )}
        {qualificationEditorId === selected.id && (
          <QualificationsEditor inline key={selected.id} node={selected} onClose={() => setQualificationEditorId(null)} />
        )}
      </InspectorSection>
        <InspectorSection title="Photo" icon={Camera} tone="rose">
          <ImagePicker label="Photo de profil" value={selected.data.avatarUrl} onChange={(avatarUrl) => updateNodeData(selected.id, { avatarUrl })} photo />
        </InspectorSection>
        <InspectorSection title="Couleur de branche" icon={Palette}>
          <div className="flex items-center gap-2">
            <div className="flex-1">
              <ColorInput
                label="Choisir la couleur de branche"
                showValue={Boolean(selected.styleOverride?.accentColor)}
                value={selected.styleOverride?.accentColor ?? theme.palette[0]}
                onChange={(color) => updateNodeStyleOverride(selected.id, { accentColor: color })}
                themeMode={themeMode}
              />
            </div>
            {selected.styleOverride?.accentColor && (
              <button
                onClick={() => updateNodeStyleOverride(selected.id, { ...selected.styleOverride, accentColor: undefined })}
                className="text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-red-200/40 text-red-500 bg-red-500/5 hover:bg-red-500/10 transition-colors cursor-pointer"
              >
                Réinitialiser
              </button>
            )}
          </div>
          {/* Swatches de marque CAP */}
          <div className="flex flex-wrap gap-1.5 mt-1">
            {BRAND_COLORS.map((c) => (
              <button
                key={c.hex}
                onClick={() => updateNodeStyleOverride(selected.id, { accentColor: c.hex })}
                title={c.name}
                aria-label={c.name}
                aria-pressed={selected.styleOverride?.accentColor === c.hex}
                className={`size-6 rounded-full border border-black/10 shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500 dark:border-white/10 cursor-pointer ${
                  selected.styleOverride?.accentColor === c.hex ? "ring-2 ring-zinc-500 dark:ring-zinc-400" : ""
                }`}
                style={{ backgroundColor: c.hex }}
              />
            ))}
          </div>
        </InspectorSection>
        {(dottedManagers.length > 0 || dottedCandidates.length > 0) && <InspectorSection title="Liens fonctionnels" icon={Link2} tone="mint">
          <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">Ces rattachements apparaissent en pointillés et ne changent pas le responsable hiérarchique.</p>
          <div className="flex flex-col gap-2">
            {dottedManagers.map(({ edge, manager }) => (
              <div
                key={edge.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700 px-2.5 py-1.5"
              >
                <span className="truncate text-xs text-zinc-700 dark:text-zinc-300">
                  {manager?.data.name || "Membre supprimé"}
                </span>
                <button
                  type="button"
                  onClick={() => deleteEdge(edge.id)}
                  title="Retirer ce rattachement fonctionnel"
                  aria-label={`Retirer le rattachement fonctionnel à ${manager?.data.name ?? "ce membre"}`}
                  className="grid size-7 shrink-0 place-items-center rounded-md text-zinc-500 transition-colors hover:text-red-500 hover:bg-red-500/10 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            {dottedCandidates.length > 0 && (
              <div className="relative">
                <select
                  value=""
                  aria-label="Ajouter un rattachement fonctionnel"
                  onChange={(e) => {
                    if (e.target.value) addDottedEdge(e.target.value, selected.id);
                  }}
                  className={selectClass}
                >
                  <option value="">Ajouter un rattachement…</option>
                  {dottedCandidates.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.data.name || "Sans nom"}
                      {n.data.role ? ` — ${n.data.role}` : ""}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-400 dark:text-zinc-500" />
              </div>
            )}
          </div>
        </InspectorSection>}
        <InspectorSection title="Autres actions" icon={MoreHorizontal} tone="rose">
          <button
            onClick={() => duplicateNode(selected.id)}
            className={`flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-medium border transition-colors cursor-pointer ${
              themeMode === "dark"
                ? "border-zinc-800 bg-zinc-900/40 text-zinc-300 hover:bg-zinc-800"
                : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50"
            }`}
          >
            <Copy className="h-3.5 w-3.5" />
            <span>Dupliquer le membre</span>
          </button>

          {parentEdge && (
            <button
              onClick={() => deleteEdge(parentEdge.id)}
              className={`flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-medium border transition-colors cursor-pointer ${
                themeMode === "dark"
                  ? "border-zinc-800 bg-zinc-900/40 text-zinc-300 hover:bg-zinc-800"
                  : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50"
              }`}
            >
              <Scissors className="h-3.5 w-3.5" />
              <span>Détacher du responsable</span>
            </button>
          )}

          <button
            onClick={() => deleteNode(selected.id)}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-red-500/10 px-4 py-2.5 text-xs font-semibold text-red-500 hover:bg-red-500 hover:text-white transition-all shadow-sm mt-2 cursor-pointer"
          >
            <Trash className="h-4 w-4" />
            <span>Supprimer ce membre</span>
          </button>
        </InspectorSection>
      </div>
    </div>
  );
}

function BranchAction({ id }: { id: string }) {
  const [notice, setNotice] = useState("");
  return <div className="mt-2 text-xs">
    <button type="button" className="cursor-pointer rounded-md bg-primary-50 px-2.5 py-1.5 font-semibold text-primary-800 hover:bg-primary-100 dark:bg-primary-900 dark:text-primary-100"
      onClick={() => {
        const state = useOrgChartStore.getState();
        const plan = planBranch(state, id);
        if (typeof plan === "string") return setNotice(plan);
        state.setNodePositions(plan);
        setNotice("Branche rangée.");
      }}>Ranger la branche</button>
    <button type="button" className="ml-1 rounded-md px-2 py-1.5 font-semibold hover:bg-zinc-500/10"
      title="Sélectionner toute la branche, puis la déplacer avec la souris ou les flèches"
      onClick={() => {
          useOrgChartStore.getState().selectBranch(id);
          document.querySelector<HTMLElement>("[data-editor-canvas]")?.focus({ preventScroll: true });
        }}>Sélectionner la branche</button>
    <div role="status" className="mt-1 font-normal">{notice}</div>
  </div>;
}
