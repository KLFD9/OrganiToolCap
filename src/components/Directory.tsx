import { localImageSource } from "../lib/localImage";
import { entityLabel, capBrand } from "../lib/capBrand";
import { DirectoryExport } from "./DirectoryExport";
import { reviewContacts } from "../lib/directoryEditions";
import { computeFrameMembership } from "../lib/frames";
import { ContactDialog } from "./ContactDialog";
import { matchesPhone } from "../lib/contactCard";
import { QualificationsEditor } from "./QualificationsEditor";
import { ChangeReviewDialog } from "./ChangeReviewDialog";
import { matchPortraitFiles, readPortrait } from "../lib/portraitImport";
import { useEffect, useMemo, useRef, useState } from "react";
import { useReactFlow } from "@xyflow/react";
import { useOrgChartStore } from "../store/useOrgChartStore";
import { isHierarchyEdge } from "../types/orgchart";
import { computeLevels, computeNodeStyle } from "../lib/nodeStyle";
import { buildChildrenMap, computeDescendantCounts, computeDescendants } from "../lib/hierarchy";
import { useCollaboration } from "../collaboration/CollaborationContext";
import {
  Search,
  Plus,
  X,
  FileDown,
  Images,
  UserPlus,
  Eye,
  Trash2,
  ArrowUp,
  ArrowDown,
  FileSpreadsheet,
  QrCode,
} from "lucide-react";

/**
 * Vue annuaire : table triable, filtrable et **éditable** de tous les membres.
 * C'est un vrai poste de travail : clic sur une cellule pour la
 * modifier (y compris le responsable, via un sélecteur avec garde anti-cycle),
 * ajout de membres et de subordonnés, suppression — le tout synchronisé avec
 * le canvas et l'inspecteur.
 */

type SortKey = "name" | "role" | "entity" | "department" | "email" | "phone" | "manager" | "team";

interface DirectoryRow {
  portrait?: string;
  id: string;
  name: string;
  role: string;
  entity: string;
  department: string;
  email: string;
  phone: string;
  qualifications: string;
  managerId?: string;
  manager: string;
  direct: number;
  total: number;
  accentColor: string;
}

interface DirectoryProps {
  changedIds?: Set<string>;
  themeMode: "light" | "dark";
  /** Retour à l'organigramme. */
  onClose: () => void;
  onSpreadsheetClick: () => void;
}

function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function normalize(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

const toolStyle = "inline-flex h-9 min-w-9 items-center justify-center rounded-lg px-2 hover:bg-zinc-500/10 disabled:opacity-40";

const COLUMNS: Array<{ key: SortKey; label: string; className?: string }> = [
  { key: "name", label: "Nom" },
  { key: "role", label: "Poste" },
  { key: "entity", label: "Entité" },
  { key: "department", label: "Pôle" },
  { key: "email", label: "E-mail" },
  { key: "phone", label: "Téléphone" },
  { key: "manager", label: "Responsable" },
  { key: "team", label: "Équipe", className: "text-right" },
];

/** Cellule éditable au clic ou avec Entrée : Échap annule, blur valide. */
function EditableCell({
  value,
  label,
  placeholder,
  mono = false,
  dark,
  onCommit,
  onEditingChange,
}: {
  value: string;
  label: string;
  placeholder: string;
  mono?: boolean;
  dark: boolean;
  onCommit: (value: string) => void;
  onEditingChange?: (editing: boolean) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);

  if (!editing) {
    return (
      <button
        type="button"
        aria-label={label}
        onClick={(e) => {
          e.stopPropagation();
          setDraft(value);
          setEditing(true);
          onEditingChange?.(true);
        }}
        title={value || label}
        className={`w-full cursor-text break-words whitespace-normal rounded px-1 py-0.5 text-left transition-colors hover:bg-black/5 dark:hover:bg-white/5 ${
          mono ? "font-mono text-[10px]" : ""
        } ${value ? "" : "text-zinc-300 dark:text-zinc-650"}`}
      >
        {value || placeholder}
      </button>
    );
  }

  const commit = () => {
    setEditing(false);
    onEditingChange?.(false);
    if (draft !== value) onCommit(draft);
  };

  return (
    <input
      autoFocus
      aria-label={label}
      value={draft}
      placeholder={placeholder}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Enter") commit();
        else if (e.key === "Escape") {
          setEditing(false);
          onEditingChange?.(false);
        }
      }}
      className={`w-full rounded border px-1 py-0.5 text-xs focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 ${
        mono ? "font-mono text-[10px]" : ""
      } ${
        dark
          ? "border-primary-400/50 bg-zinc-900 text-zinc-100"
          : "border-primary-600/50 bg-white text-zinc-800"
      }`}
    />
  );
}

function PortraitPreview({ file }: { file: File }) {
  const photo = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const url = URL.createObjectURL(file);
    if (photo.current) photo.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return <img ref={photo} alt="" loading="lazy" className="size-10 shrink-0 rounded-full bg-zinc-500/10 object-cover" />;
}

export function Directory({ changedIds, themeMode, onClose, onSpreadsheetClick }: DirectoryProps) {
  const searchInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const focusSearch = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k" ||
          event.altKey || event.shiftKey || event.defaultPrevented ||
          document.querySelector('dialog[open], [aria-modal="true"]')) return;
      event.preventDefault();
      searchInput.current?.select();
    };
    window.addEventListener("keydown", focusSearch);
    return () => window.removeEventListener("keydown", focusSearch);
  }, []);
  const portraitInputRef = useRef<HTMLInputElement>(null);
  const [portraitNotice, setPortraitNotice] = useState("");
  const [portraitReview, setPortraitReview] = useState<{
    snapshot: ReturnType<typeof useOrgChartStore.getState>;
    result: ReturnType<typeof matchPortraitFiles<File>>;
  } | null>(null);
  const collaboration = useCollaboration();
  const { updateEditingNode } = collaboration;
  const nodes = useOrgChartStore((s) => s.nodes);
  const edges = useOrgChartStore((s) => s.edges);
  const theme = useOrgChartStore((s) => s.theme);
  const selectedNodeIds = useOrgChartStore((s) => s.selectedNodeIds);
  const selectNode = useOrgChartStore((s) => s.selectNode);
  const updateNodeData = useOrgChartStore((s) => s.updateNodeData);
  const setManager = useOrgChartStore((s) => s.setManager);
  const addNode = useOrgChartStore((s) => s.addNode);
  const deleteNode = useOrgChartStore((s) => s.deleteNode);
  const { getNode, setCenter } = useReactFlow();

  const [qualificationEditorId, setQualificationEditorId] = useState<string | null>(null);
  const editedQualifications = nodes.find((node) => node.id === qualificationEditorId);
  const [management, setManagement] = useState(false);
  const [filter, setFilter] = useState("");
  const [cardId, setCardId] = useState<string | null>(null);
  const frames = useOrgChartStore(s => s.frames);
  const title = useOrgChartStore(s => s.meta.title);
  const [entity, setEntity] = useState("");
  const [page, setPage] = useState("");
  const [changesOnly, setChangesOnly] = useState(false);
  const [issuesOnly, setIssuesOnly] = useState(false);
  const [edition, setEdition] = useState<{ rows: DirectoryRow[]; title: string } | null>(null);
  const [sortKey, setSortKey] = useState<SortKey>("name");
  const [sortDir, setSortDir] = useState<1 | -1>(1);
  /** Ligne dont le sélecteur de responsable est ouvert. */
  const [managerEditId, setManagerEditId] = useState<string | null>(null);

  useEffect(() => () => updateEditingNode(null), [updateEditingNode]);

  const rows = useMemo<DirectoryRow[]>(() => {
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const parentOf = new Map(edges.filter(isHierarchyEdge).map((e) => [e.target, e.source]));
    const children = buildChildrenMap(edges);
    const totals = computeDescendantCounts(edges);
    const levels = computeLevels(nodes, edges);

    return nodes.map((n) => {
      const managerId = parentOf.get(n.id);
      const parent = managerId ? byId.get(managerId) : undefined;
      return {
        id: n.id,
        name: n.data.name || "",
        role: n.data.role ?? "",
        portrait: localImageSource(n.data.avatarUrl),
        entity: entityLabel(n.data.entity),
        department: n.data.department ?? "",
        email: n.data.email ?? "",
        phone: n.data.phone ?? "",
        qualifications: n.data.qualifications?.map(({ label, value }) => `${label} ${value}`).join(" · ") ?? "",
        managerId,
        manager: parent ? parent.data.name || parent.data.email || "" : "",
        direct: children.get(n.id)?.length ?? 0,
        total: totals.get(n.id) ?? 0,
        accentColor: computeNodeStyle(theme, levels.get(n.id) ?? 0, n.styleOverride).accentColor,
      };
    });
  }, [nodes, edges, theme]);

  const entities = useMemo(() => [...new Set(rows.map(r => r.entity).filter(Boolean))].sort((a,b) => a.localeCompare(b, "fr")), [rows]);
  const membership = useMemo(() => computeFrameMembership(frames, nodes), [frames, nodes]);
  const review = useMemo(() => reviewContacts(rows), [rows]);
  const scoped = useMemo(() => rows.filter(r =>
    (!entity || (entity === "-" ? !r.entity : r.entity === entity.slice(1))) &&
    (!page || (page === "-" ? membership.orphanIds.has(r.id) : membership.frameOf.get(r.id) === page.slice(1)))
  ), [rows, entity, membership, page]);
  const resetFilters = () => { setEntity(""); setPage(""); setFilter(""); setIssuesOnly(false); setChangesOnly(false); };
  const visibleRows = useMemo(() => {
    const q = normalize(filter.trim());
    const source = scoped.filter(r => (!issuesOnly || review.get(r)?.length) &&
      (!changesOnly || changedIds?.has(r.id)));
    const filtered = q
      ? source.filter((r) =>
          matchesPhone(r.phone, q) || q.split(/\s+/).every((term) => [r.name, r.role, r.entity, r.department, r.email, r.phone, r.manager, r.qualifications].some((field) => normalize(field).includes(term)))
        )
      : source;

    return [...filtered].sort((a, b) => {
      if (sortKey === "team") return (a.total - b.total) * sortDir;
      return a[sortKey].localeCompare(b[sortKey], "fr", { sensitivity: "base" }) * sortDir;
    });
  }, [scoped, review, issuesOnly, changesOnly, changedIds, filter, sortKey, sortDir]);
  const card = rows.find(row => row.id === cardId);
  function exportDirectory() {
    const frame = frames.find(f => ":" + f.id === page);
    setEdition({ rows: visibleRows, title: frame?.name || (page === "-" ? "Hors page" : title || "") });
  }

  const handleSort = (key: SortKey) => {
    if (key === sortKey) {
      setSortDir((d) => (d === 1 ? -1 : 1));
    } else {
      setSortKey(key);
      setSortDir(1);
    }
  };

  const handleLocate = (id: string) => {
    selectNode(id);
    onClose();
    requestAnimationFrame(() => {
      const node = getNode(id);
      if (!node) return;
      const width = node.measured?.width ?? node.width ?? 240;
      const height = node.measured?.height ?? node.height ?? 110;
      const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      setCenter(node.position.x + width / 2, node.position.y + height / 2, {
        zoom: 1.2,
        duration: reduceMotion ? 0 : 400,
      });
    });
  };

  const dark = themeMode === "dark";
  const commitData = (id: string) => (field: "name" | "role" | "entity" | "department" | "email" | "phone") => (value: string) =>
    updateNodeData(id, { [field]: field === "name" ? value.trim() : value.trim() || undefined });

  return (
    <div
      className={`absolute inset-0 z-20 flex flex-col ${
        dark ? "bg-editor-bg-dark text-text-dark" : "bg-editor-bg-light text-text-light"
      }`}
    >
      {card?.name.trim() && <ContactDialog person={card} close={() => setCardId(null)} />}
      {edition && <DirectoryExport {...edition} close={() => setEdition(null)} />}
      {editedQualifications && <QualificationsEditor key={editedQualifications.id} node={editedQualifications} onClose={() => setQualificationEditorId(null)} />}
      {portraitReview && (
        <ChangeReviewDialog title="Vérifier les portraits" applyLabel="Importer les portraits" groups={[{
          title: "Associations proposées",
          initiallySelected: false,
          rows: portraitReview.result.matches.map(({ node, file }) => ({ id: node.id, label: node.data.name, detail: (
              <span className="flex items-center gap-2">
                <PortraitPreview file={file} />
                <span>{file.name}{node.data.avatarUrl && <strong className="block text-amber-700 dark:text-amber-300">Remplace le portrait actuel</strong>}</span>
              </span>
            ) })),
        }]} onCancel={() => setPortraitReview(null)} onApply={async (ids) => {
          const { snapshot, result } = portraitReview;
          const photos = new Map<string, string>();
          const failed: string[] = [];
          for (const { node, file } of result.matches) {
            if (!ids.has(node.id)) continue;
            try {
              photos.set(node.id, await readPortrait(file));
            } catch {
              failed.push(file.name);
            }
          }
          const nodes = photos.size ? snapshot.nodes.map((node) => {
            const avatarUrl = photos.get(node.id);
            return avatarUrl ? { ...node, data: { ...node.data, avatarUrl } } : node;
          }) : snapshot.nodes;
          const applied = snapshot.applyPeopleChanges(snapshot, { nodes, edges: snapshot.edges });
          setPortraitNotice(applied
            ? `${photos.size} portrait(s) importé(s).${failed.length ? ` Fichiers illisibles : ${failed.join(", ")}.` : ""}`
            : "Le document a changé. Sélectionnez à nouveau les portraits.");
          setPortraitReview(null);
        }}>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">Cochez les portraits à importer. Nommez les fichiers avec le nom, l’e-mail ou l’identifiant de la personne.</p>
          {!portraitReview.result.matches.length && <p className="text-sm font-medium">Aucun portrait associé.</p>}
          {portraitReview.result.warnings.length > 0 && <ul className="list-inside list-disc text-sm">
            {portraitReview.result.warnings.map((warning, index) => <li key={index}>{warning}</li>)}
          </ul>}
        </ChangeReviewDialog>
      )}
      {portraitNotice && <p role="status" className="px-6 pt-3 text-sm text-zinc-600 dark:text-zinc-300">{portraitNotice}</p>}
      {/* En-tête : titre, filtre, ajout et retour */}
      <div className="flex flex-wrap items-center gap-2 px-4 py-4 sm:px-6">
        <h2 className="mr-2 flex items-center gap-2 text-base font-semibold tracking-tight">
          Annuaire
          <span className="rounded-md bg-zinc-500/10 px-2 py-1 text-xs tabular-nums" aria-live="polite">
            {visibleRows.length}{visibleRows.length !== rows.length && " / " + rows.length}
          </span>
        </h2>
        <div className="flex rounded-lg bg-zinc-500/10 p-1 text-xs font-medium">
          {["Contacts", "Gestion"].map((label, index) => (
            <button type="button" key={label} aria-pressed={management === Boolean(index)}
              title={index ? "Responsables, équipes et habilitations" : "Coordonnées professionnelles"}
              onClick={() => {
                setManagement(Boolean(index));
                if (!index && (sortKey === "team" || sortKey === "manager")) {
                  setSortKey("name");
                  setSortDir(1);
                }
              }}
              className="rounded-md px-3 py-1.5 aria-pressed:bg-white aria-pressed:shadow-sm dark:aria-pressed:bg-zinc-700">
              {label}
            </button>
          ))}
        </div>
        <div className="relative mr-auto">
          <div className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-zinc-400">
            <Search className="h-3.5 w-3.5" />
          </div>
          <input
            type="search" ref={searchInput} aria-keyshortcuts="Control+k Meta+k"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            onKeyDown={event => {
              if (event.key !== "Escape" || event.nativeEvent.isComposing) return;
              event.preventDefault();
              event.stopPropagation();
              if (filter) setFilter("");
              else event.currentTarget.blur();
            }}
            aria-label="Rechercher un membre, un téléphone, une équipe ou une habilitation"
            placeholder="Rechercher…   Ctrl K"
            className={`w-56 rounded-lg border py-1.5 pl-9 pr-3 text-xs transition-all focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 dark:focus:ring-primary-400/20 dark:focus:border-primary-400 ${
              dark
                ? "border-border-dark bg-zinc-900 text-zinc-200 placeholder-zinc-550 focus:border-zinc-700"
                : "border-border-light bg-white text-zinc-700 placeholder-zinc-400 focus:border-zinc-300"
            }`}
          />
        </div>

        <div className="flex items-center gap-1">
          <button type="button" disabled={!nodes.length} onClick={() => portraitInputRef.current?.click()}
            title="Importer des portraits" aria-label="Importer des portraits" className={toolStyle}>
            <Images aria-hidden="true" size={17} />
          </button>
          <button type="button" onClick={onSpreadsheetClick} className={toolStyle}
            title="Excel et CSV" aria-label="Excel et CSV">
            <FileSpreadsheet aria-hidden="true" size={17} />
          </button>
          <button type="button" disabled={!visibleRows.length} onClick={exportDirectory}
            title="Annuaire PDF ou cartes de visite ZIP" aria-label="Diffuser les contacts"
            className="flex h-9 items-center gap-1.5 rounded-lg bg-primary-800 px-3 text-xs font-semibold text-white hover:bg-primary-700 disabled:opacity-50">
            <FileDown aria-hidden="true" size={16} /> Diffuser
          </button>
        </div>
        <button type="button" onClick={() => { resetFilters(); addNode(); }} aria-label="Ajouter un membre"
          className="flex h-9 items-center gap-1.5 rounded-lg border border-zinc-500/25 px-3 text-xs font-semibold hover:bg-zinc-500/10">
          <Plus aria-hidden="true" size={16} /> Ajouter
        </button>

        <input ref={portraitInputRef} type="file" accept="image/png,image/jpeg,image/webp,image/avif" multiple className="hidden" onChange={(event) => {
          const files = Array.from(event.currentTarget.files ?? []);
          event.currentTarget.value = "";
          if (!files.length) return;
          const snapshot = useOrgChartStore.getState();
          setPortraitNotice("");
          setPortraitReview({ snapshot, result: matchPortraitFiles(snapshot.nodes, files) });
        }} />

        <button type="button" onClick={onClose} className={toolStyle}
          title="Retour à l’organigramme (Échap)" aria-label="Retour à l’organigramme">
          <X aria-hidden="true" size={18} />
        </button>

      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2 px-6 text-xs">
        <select aria-label="Entité" className="max-w-56 rounded-lg border border-zinc-500/25 bg-white px-2 py-2 dark:bg-zinc-900" value={entity} onChange={e => setEntity(e.target.value)}>
          <option value="">Toutes les entités</option>
          <option value="-">Sans entité</option>
          {entities.map(name => <option key={name} value={":" + name}>{name}</option>)}
          {entity.startsWith(":") && !entities.includes(entity.slice(1)) && <option value={entity}>Entité supprimée</option>}
        </select>
        {(frames.length > 0 || page) && <select aria-label="Page de l’organigramme" className="max-w-56 rounded-lg border border-zinc-500/25 bg-white px-2 py-2 dark:bg-zinc-900" value={page} onChange={e => setPage(e.target.value)}>
          <option value="">Toutes les pages</option>
          <option value="-">Hors page</option>
          {frames.map((f,i) => <option key={f.id} value={":" + f.id}>{i + 1} · {f.name}</option>)}
          {page.startsWith(":") && !frames.some(f => ":" + f.id === page) && <option value={page}>Page supprimée</option>}
        </select>}
        <button aria-pressed={issuesOnly} onClick={() => setIssuesOnly(!issuesOnly)}
          className="rounded-lg border border-zinc-500/25 px-3 py-2 aria-pressed:bg-amber-100 aria-pressed:text-amber-900">
          À vérifier · {scoped.filter(r => review.get(r)?.length).length}
        </button>
        {(changesOnly || Boolean(changedIds?.size)) && (
          <button aria-pressed={changesOnly} onClick={() => setChangesOnly(!changesOnly)}
            title="Fiches ajoutées ou coordonnées modifiées lors de la dernière mise à jour Excel ou CSV"
            className="rounded-lg border border-zinc-500/25 px-3 py-2 aria-pressed:bg-primary-100 aria-pressed:text-primary-900">
            Dernier import · {scoped.filter(r => changedIds?.has(r.id)).length}
          </button>
        )}
        {(filter || entity || page || issuesOnly || changesOnly) && <button className="px-2 py-2 underline" onClick={resetFilters}>Réinitialiser</button>}
      </div>
      {/* Table */}
      {visibleRows.length === 0 ? (
        <div className="flex flex-col items-center gap-3 px-4 py-10 text-center text-sm text-zinc-600 dark:text-zinc-300">
          <Search aria-hidden="true" className="size-6 text-zinc-400" />
          <p role="status">{rows.length ? "Aucun membre ne correspond aux filtres." : "Ajoutez un membre ou importez un fichier Excel."}</p>
          {rows.length > 0 && <button type="button" className="rounded-lg border border-zinc-500/30 px-3 py-2 font-semibold hover:bg-zinc-500/10"
            onClick={() => { resetFilters(); searchInput.current?.focus(); }}>Afficher tout l’annuaire</button>}
        </div>
      ) : <div className="min-h-0 flex-1 overflow-auto px-6 pb-6 custom-scrollbar">
        <table className="w-full min-w-[800px] border-separate border-spacing-0 text-[13px]">
          <thead className="sticky top-0 z-10">
            <tr className={dark ? "bg-editor-bg-dark" : "bg-editor-bg-light"}>
              {(management ? COLUMNS : COLUMNS.slice(0, 6)).map((col) => (
                <th
                  key={col.key}
                  aria-sort={sortKey === col.key ? (sortDir === 1 ? "ascending" : "descending") : "none"}
                  className={`border-b px-3 py-2 text-left ${col.className ?? ""} ${
                    dark ? "border-border-dark" : "border-border-light"
                  }`}
                >
                  <button
                    onClick={() => handleSort(col.key)}
                    className={`inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                      sortKey === col.key
                        ? "text-primary-700 dark:text-primary-300"
                        : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-650 dark:hover:text-zinc-300"
                    }`}
                  >
                    <span>{col.label}</span>
                    {sortKey === col.key && (
                      sortDir === 1 ? (
                        <ArrowUp className="h-3 w-3 text-primary-500" />
                      ) : (
                        <ArrowDown className="h-3 w-3 text-primary-500" />
                      )
                    )}
                  </button>
                </th>
              ))}
              {management && <th scope="col" className="border-b px-3 py-2 text-left">Habilitations</th>}
              <th aria-label="Actions" className={`border-b px-3 py-2 ${dark ? "border-border-dark" : "border-border-light"}`} />
            </tr>
          </thead>
          <tbody>
            {visibleRows.map((row) => {
              const selected = selectedNodeIds.includes(row.id);
              const commit = commitData(row.id);
              return (
                <tr
                  key={row.id}
                  onClick={() => selectNode(row.id)}
                  aria-selected={selected}
                  className={`group cursor-pointer transition-colors ${
                    selected
                      ? "bg-primary-50/90 text-primary-950 shadow-[inset_3px_0_0_var(--color-primary-600)] dark:bg-primary-950/30 dark:text-primary-100 dark:shadow-[inset_3px_0_0_var(--color-primary-400)]"
                      : dark
                      ? "hover:bg-zinc-900/60"
                      : "hover:bg-white"
                  }`}
                >
                  <td className={`border-b px-3 py-1.5 ${selected ? "border-primary-100 dark:border-primary-900/50" : "border-zinc-100 dark:border-zinc-900"}`}>
                    <span className="flex items-center gap-1.5">
                      <span
                        aria-hidden
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white"
                        style={{ background: row.accentColor }}
                      >
                        {row.portrait ? <img src={row.portrait} loading="lazy" alt="" className="size-8 rounded-full object-cover" /> : initials(row.name) || "?"}
                      </span>
                      <button type="button" disabled={!row.name.trim()}
                        className="shrink-0 rounded-md p-2 text-primary-700 hover:bg-primary-100 disabled:opacity-40 dark:text-primary-300 dark:hover:bg-primary-950"
                        title={row.name.trim() ? "Carte de visite (QR et vCard)" : "Renseignez le nom pour créer une carte"}
                        aria-label={`Carte de visite de ${row.name || "ce membre"}`}
                        onClick={event => { event.stopPropagation(); setCardId(row.id); }}>
                        <QrCode aria-hidden="true" className="size-4" />
                      </button>
                      <span className="min-w-24 flex-1 font-semibold text-zinc-800 dark:text-zinc-100">
                        <EditableCell
                          value={row.name}
                      label={`Modifier le nom de ${row.name || "ce membre"}`}
                          placeholder="Sans nom"
                          dark={dark}
                          onCommit={commit("name")}
                          onEditingChange={(editing) =>
                            updateEditingNode(editing ? row.id : null)
                          }
                        />
                        {issuesOnly && <span className="block text-[11px] font-normal text-amber-800 dark:text-amber-300">{review.get(row)?.join(" · ")}</span>}
                      </span>
                    </span>
                  </td>
                  <td className="border-b border-zinc-100 px-3 py-1.5 text-zinc-500 dark:border-zinc-900 dark:text-zinc-400">
                    <EditableCell
                      value={row.role}
                      label={`Modifier le poste de ${row.name || "ce membre"}`}
                      placeholder="—"
                      dark={dark}
                      onCommit={commit("role")}
                      onEditingChange={(editing) =>
                        updateEditingNode(editing ? row.id : null)
                      }
                    />
                  </td>
                  <td className="border-b border-zinc-100 px-3 py-1.5 dark:border-zinc-900">
                    <div className="flex items-center gap-1">
                      {row.entity && <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ backgroundColor: capBrand(row.entity).accent }} />}
                      <EditableCell
                        value={row.entity}
                        label={`Modifier l’entité de ${row.name || "ce membre"}`}
                        placeholder="—"
                        dark={dark}
                        onCommit={commit("entity")}
                        onEditingChange={(editing) =>
                          updateEditingNode(editing ? row.id : null)
                        }
                      />
                    </div>
                  </td>
                  <td className="border-b border-zinc-100 px-3 py-1.5 dark:border-zinc-900">
                    <EditableCell
                      value={row.department}
                      label={`Modifier le pôle de ${row.name || "ce membre"}`}
                      placeholder="—"
                      dark={dark}
                      onCommit={commit("department")}
                      onEditingChange={(editing) =>
                        updateEditingNode(editing ? row.id : null)
                      }
                    />
                  </td>
                  <td className="border-b border-zinc-100 px-3 py-1.5 text-zinc-550 dark:border-zinc-900 dark:text-zinc-400">
                    <EditableCell
                      value={row.email}
                      label={`Modifier l’e-mail de ${row.name || "ce membre"}`}
                      placeholder="—"
                      mono
                      dark={dark}
                      onCommit={commit("email")}
                      onEditingChange={(editing) =>
                        updateEditingNode(editing ? row.id : null)
                      }
                    />
                  </td>
                  <td className="border-b border-zinc-100 px-3 py-1.5 dark:border-zinc-900">
                    <EditableCell value={row.phone} label={`Modifier le téléphone de ${row.name || "ce membre"}`} placeholder="—" dark={dark} onCommit={commit("phone")} onEditingChange={(editing) => updateEditingNode(editing ? row.id : null)} />
                  </td>
                  {management && <>
                  <td className="border-b border-zinc-100 px-3 py-1.5 text-zinc-500 dark:border-zinc-900 dark:text-zinc-400">
                    {managerEditId === row.id ? (
                      <select
                        autoFocus
                        value={row.managerId ?? ""}
                        onClick={(e) => e.stopPropagation()}
                        onBlur={() => {
                          setManagerEditId(null);
                          updateEditingNode(null);
                        }}
                        onKeyDown={(e) => {
                          e.stopPropagation();
                          if (e.key === "Escape") {
                            setManagerEditId(null);
                            updateEditingNode(null);
                          }
                        }}
                        onChange={(e) => {
                          setManager(row.id, e.target.value || undefined);
                          setManagerEditId(null);
                          updateEditingNode(null);
                        }}
                        className={`w-full rounded border px-1 py-0.5 text-xs focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 ${
                          dark
                            ? "border-primary-400/50 bg-zinc-900 text-zinc-100"
                            : "border-primary-600/50 bg-white text-zinc-800"
                        }`}
                      >
                        <option value="">Aucun responsable</option>
                        {(() => {
                          // Exclut le membre lui-même et ses subordonnés (anti-cycle)
                          const forbidden = computeDescendants(edges, row.id);
                          forbidden.add(row.id);
                          return nodes
                            .filter((n) => !forbidden.has(n.id))
                            .map((n) => (
                              <option key={n.id} value={n.id}>
                                {n.data.name || "Sans nom"}
                              </option>
                            ));
                        })()}
                      </select>
                    ) : (
                      <button
                        type="button"
                        aria-label={`Modifier le responsable de ${row.name || "ce membre"}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setManagerEditId(row.id);
                          updateEditingNode(row.id);
                        }}
                        title="Cliquer pour changer de responsable"
                        className={`w-full cursor-text truncate rounded px-1 py-0.5 text-left transition-colors hover:bg-black/5 dark:hover:bg-white/5 ${
                          row.manager ? "" : "text-zinc-300 dark:text-zinc-650"
                        }`}
                      >
                        {row.manager || "—"}
                      </button>
                    )}
                  </td>
                  <td className="border-b border-zinc-100 px-3 py-1.5 text-right font-mono text-[10px] text-zinc-500 tabular-nums dark:border-zinc-900 dark:text-zinc-400">
                    {row.total > 0 ? `${row.direct} / ${row.total}` : "—"}
                  </td>
                  <td className="border-b border-zinc-100 px-3 py-1.5 dark:border-zinc-900">
                    <button type="button" onClick={(event) => { event.stopPropagation(); setQualificationEditorId(row.id); }} aria-label={`Modifier les habilitations de ${row.name}`} title={row.qualifications} className="block max-w-48 truncate rounded px-1 py-1 text-left text-primary-700 hover:underline dark:text-primary-300">{row.qualifications || "Ajouter"}</button>
                  </td>
                  </>}
                  <td className="border-b border-zinc-100 px-3 py-1.5 dark:border-zinc-900">
                    <span className="flex items-center justify-end gap-1">
                      {management && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            addNode(row.id);
                          }}
                          title={`Ajouter un subordonné à ${row.name || "ce membre"}`}
                          aria-label={`Ajouter un subordonné à ${row.name || "ce membre"}`}
                          className={`rounded-md p-2 transition-colors cursor-pointer ${
                            dark ? "text-zinc-500 hover:text-primary-300 hover:bg-zinc-800" : "text-zinc-400 hover:text-primary-700 hover:bg-zinc-100"
                          }`}
                        >
                          <UserPlus className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleLocate(row.id);
                        }}
                        title="Voir dans l'organigramme"
                        aria-label={`Voir ${row.name || "ce membre"} dans l'organigramme`}
                        className={`rounded-md p-2 transition-colors cursor-pointer ${
                          dark ? "text-zinc-500 hover:text-primary-300 hover:bg-zinc-800" : "text-zinc-400 hover:text-primary-700 hover:bg-zinc-100"
                        }`}
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                      {management && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteNode(row.id);
                          }}
                          title={`Supprimer ${row.name || "ce membre"}`}
                          aria-label={`Supprimer ${row.name || "ce membre"}`}
                          className="rounded-md p-2 text-zinc-500 transition-colors hover:text-red-500 hover:bg-red-500/10 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </span>
                  </td>
                </tr>
              );
            })}

          </tbody>
        </table>
      </div>}
    </div>
  );
}
