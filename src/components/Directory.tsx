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
  LayoutGrid,
  Images,
  UserPlus,
  Eye,
  Trash2,
  ArrowUp,
  ArrowDown,
  FileSpreadsheet,
} from "lucide-react";

/**
 * Vue annuaire : table triable, filtrable et **éditable** de tous les membres.
 * C'est un vrai poste de travail : clic sur une cellule pour la
 * modifier (y compris le responsable, via un sélecteur avec garde anti-cycle),
 * ajout de membres et de subordonnés, suppression — le tout synchronisé avec
 * le canvas et l'inspecteur.
 */

type SortKey = "name" | "role" | "department" | "email" | "phone" | "manager" | "team";

interface DirectoryRow {
  id: string;
  name: string;
  role: string;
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

const COLUMNS: Array<{ key: SortKey; label: string; className?: string }> = [
  { key: "name", label: "Nom" },
  { key: "role", label: "Poste" },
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
        title="Cliquer pour modifier"
        className={`w-full cursor-text truncate rounded px-1 py-0.5 text-left transition-colors hover:bg-black/5 dark:hover:bg-white/5 ${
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

export function Directory({ themeMode, onClose, onSpreadsheetClick }: DirectoryProps) {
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
  const [filter, setFilter] = useState("");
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

  const visibleRows = useMemo(() => {
    const q = normalize(filter.trim());
    const filtered = q
      ? rows.filter((r) =>
          q.split(/\s+/).every((term) => [r.name, r.role, r.department, r.email, r.phone, r.manager, r.qualifications].some((field) => normalize(field).includes(term)))
        )
      : rows;

    return [...filtered].sort((a, b) => {
      if (sortKey === "team") return (a.total - b.total) * sortDir;
      return a[sortKey].localeCompare(b[sortKey], "fr", { sensitivity: "base" }) * sortDir;
    });
  }, [rows, filter, sortKey, sortDir]);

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
  const commitData = (id: string) => (field: "name" | "role" | "department" | "email" | "phone") => (value: string) =>
    updateNodeData(id, { [field]: field === "name" ? value.trim() : value.trim() || undefined });

  return (
    <div
      className={`absolute inset-0 z-20 flex flex-col ${
        dark ? "bg-editor-bg-dark text-text-dark" : "bg-editor-bg-light text-text-light"
      }`}
    >
      {editedQualifications && <QualificationsEditor key={editedQualifications.id} node={editedQualifications} onClose={() => setQualificationEditorId(null)} />}
      {portraitReview && (
        <ChangeReviewDialog title="Vérifier les portraits" applyLabel="Importer les portraits" groups={[{
          title: "Associations proposées",
          initiallySelected: false,
          rows: portraitReview.result.matches.map(({ node, file }) => ({ id: node.id, label: node.data.name, detail: `${file.name}${node.data.avatarUrl ? " · remplace le portrait actuel" : ""}` })),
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
          <p className="text-sm text-zinc-600 dark:text-zinc-400">Sélectionnez les portraits à importer. Les fichiers sont associés par e-mail, nom complet ou identifiant.</p>
          {!portraitReview.result.matches.length && <p className="text-sm font-medium">Aucun portrait associé.</p>}
          {portraitReview.result.warnings.length > 0 && <ul className="list-inside list-disc text-sm">
            {portraitReview.result.warnings.map((warning, index) => <li key={index}>{warning}</li>)}
          </ul>}
        </ChangeReviewDialog>
      )}
      {portraitNotice && <p role="status" className="px-6 pt-3 text-sm text-zinc-600 dark:text-zinc-300">{portraitNotice}</p>}
      {/* En-tête : titre, filtre, ajout et retour */}
      <div className="flex flex-wrap items-center gap-3 px-6 pt-5 pb-4">
        <div>
          <h2 className="text-sm font-bold tracking-tight">Annuaire</h2>
          <p className="text-[11px] text-zinc-400 dark:text-zinc-500">
            {visibleRows.length} membre{visibleRows.length > 1 ? "s" : ""}
            {filter.trim() ? ` (sur ${rows.length})` : ""} — cliquez sur une cellule pour la modifier. Faites défiler le tableau pour voir toutes les colonnes.
          </p>
        </div>

        <div className="relative ml-auto">
          <div className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-zinc-400">
            <Search className="h-3.5 w-3.5" />
          </div>
          <input
            type="search"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            aria-label="Filtrer par nom, poste ou habilitation"
            placeholder="Nom, poste, code BT…"
            className={`w-56 rounded-lg border py-1.5 pl-9 pr-3 text-xs transition-all focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 dark:focus:ring-primary-400/20 dark:focus:border-primary-400 ${
              dark
                ? "border-border-dark bg-zinc-900 text-zinc-200 placeholder-zinc-550 focus:border-zinc-700"
                : "border-border-light bg-white text-zinc-700 placeholder-zinc-400 focus:border-zinc-300"
            }`}
          />
        </div>

        <button
          onClick={() => addNode()}
          className={`flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold text-white shadow-sm transition-all cursor-pointer ${
            dark ? "bg-primary-600 hover:bg-primary-500" : "bg-primary-700 hover:bg-primary-600"
          }`}
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Ajouter un membre</span>
        </button>

        <button type="button" disabled={!nodes.length} onClick={() => portraitInputRef.current?.click()} className="flex min-h-8 items-center gap-1.5 rounded-lg border border-zinc-300 px-3 text-xs font-semibold hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-800">
          <Images aria-hidden="true" className="size-3.5" /> Importer des portraits
        </button>
        <button type="button" onClick={onSpreadsheetClick} className="flex min-h-8 items-center gap-1.5 rounded-lg border border-primary-300 px-3 text-xs font-semibold text-primary-800 dark:border-primary-700 dark:text-primary-200"><FileSpreadsheet aria-hidden="true" className="size-3.5" /> Excel / CSV</button>
        <input ref={portraitInputRef} type="file" accept="image/png,image/jpeg,image/webp,image/avif" multiple className="hidden" onChange={(event) => {
          const files = Array.from(event.currentTarget.files ?? []);
          event.currentTarget.value = "";
          if (!files.length) return;
          const snapshot = useOrgChartStore.getState();
          setPortraitNotice("");
          setPortraitReview({ snapshot, result: matchPortraitFiles(snapshot.nodes, files) });
        }} />

        <button
          onClick={onClose}
          title="Retour à l'organigramme (Échap)"
          className={`flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-all cursor-pointer ${
            dark
              ? "border-border-dark bg-zinc-900/40 text-zinc-300 hover:bg-zinc-800"
              : "border-border-light bg-white text-zinc-600 hover:bg-zinc-55"
          }`}
        >
          <LayoutGrid className="h-3.5 w-3.5" />
          <span>Organigramme</span>
          <span className="font-mono text-[9px] opacity-70">(Échap)</span>
        </button>
      </div>

      {/* Table */}
      <div className="min-h-0 flex-1 overflow-auto px-6 pb-6 custom-scrollbar">
        <table className="w-full min-w-[960px] border-separate border-spacing-0 text-xs">
          <thead className="sticky top-0 z-10">
            <tr className={dark ? "bg-editor-bg-dark" : "bg-editor-bg-light"}>
              {COLUMNS.map((col) => (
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
                        : "text-zinc-400 dark:text-zinc-500 hover:text-zinc-650 dark:hover:text-zinc-300"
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
              <th scope="col" className="border-b px-3 py-2 text-left">Habilitations</th>
              <th className={`border-b px-3 py-2 ${dark ? "border-border-dark" : "border-border-light"}`} />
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
                    <span className="flex items-center gap-2.5">
                      <span
                        aria-hidden
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[8px] font-bold text-white"
                        style={{ background: row.accentColor }}
                      >
                        {initials(row.name) || "?"}
                      </span>
                      <span className="min-w-0 flex-1 font-semibold text-zinc-800 dark:text-zinc-100">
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
                  <td className="border-b border-zinc-100 px-3 py-1.5 dark:border-zinc-900">
                    <span className="flex items-center justify-end gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          addNode(row.id);
                        }}
                        title={`Ajouter un subordonné à ${row.name || "ce membre"}`}
                        aria-label={`Ajouter un subordonné à ${row.name || "ce membre"}`}
                        className={`rounded-md p-1 transition-colors cursor-pointer ${
                          dark ? "text-zinc-500 hover:text-primary-300 hover:bg-zinc-800" : "text-zinc-400 hover:text-primary-700 hover:bg-zinc-100"
                        }`}
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleLocate(row.id);
                        }}
                        title="Voir dans l'organigramme"
                        aria-label={`Voir ${row.name || "ce membre"} dans l'organigramme`}
                        className={`rounded-md p-1 transition-colors cursor-pointer ${
                          dark ? "text-zinc-500 hover:text-primary-300 hover:bg-zinc-800" : "text-zinc-400 hover:text-primary-700 hover:bg-zinc-100"
                        }`}
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteNode(row.id);
                        }}
                        title={`Supprimer ${row.name || "ce membre"}`}
                        aria-label={`Supprimer ${row.name || "ce membre"}`}
                        className="rounded-md p-1 text-zinc-450 transition-colors hover:text-red-500 hover:bg-red-500/10 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </span>
                  </td>
                </tr>
              );
            })}
            {visibleRows.length === 0 && (
              <tr>
                <td colSpan={COLUMNS.length + 2} className="px-3 py-8 text-center text-zinc-400 dark:text-zinc-550">
                  Aucun membre ne correspond au filtre.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
