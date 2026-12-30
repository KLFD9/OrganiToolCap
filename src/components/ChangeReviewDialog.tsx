import { filterReview } from "../lib/reviewFilter";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";

export interface ReviewRow {
  id: string;
  label: string;
  detail?: ReactNode;
  fields?: string[];
}

export function ChangeReviewDialog({ title, groups, children, applyLabel = "Appliquer", onCancel, onApply }: {
  title: string;
  groups: { title: string; rows: ReviewRow[]; initiallySelected?: boolean }[];
  applyLabel?: string;
  children?: ReactNode;
  onCancel: () => void;
  onApply: (ids: ReadonlySet<string>) => void | Promise<void>;
}) {
  const [selected, setSelected] = useState(() => new Set(groups.flatMap(({ rows, initiallySelected = true }) => initiallySelected ? rows.map(({ id }) => id) : [])));
  const [field, setField] = useState("");
  const { fields, visible, hiddenCount } = filterReview(groups, field, selected);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const hasChanges = groups.some(({ rows }) => rows.length > 0);
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog ref={dialogRef} aria-label={title} onKeyDown={(event) => event.stopPropagation()} onCancel={(event) => {
      event.preventDefault();
      if (!busy) {
        event.currentTarget.close();
        onCancel();
      }
    }} className="fixed inset-0 m-auto max-h-[85dvh] w-[calc(100%-2rem)] max-w-xl overflow-hidden rounded-2xl border border-zinc-200 bg-white text-zinc-900 shadow-xl backdrop:bg-black/50 open:flex open:flex-col dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100">
      <header className="flex items-center justify-between gap-3 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
        <h2 className="font-semibold">{title}</h2>
        <button type="button" aria-label="Fermer" disabled={busy} className="grid size-10 shrink-0 place-items-center rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800" onClick={() => {
          dialogRef.current?.close();
          onCancel();
        }}><X aria-hidden="true" className="size-4" /></button>
      </header>
      <div className="min-h-0 space-y-4 overflow-auto px-4 py-3">
        {children}
        {fields.length > 0 && <label className="flex items-center justify-between gap-2 text-sm">Afficher
          <select className="min-w-0 rounded-lg border border-zinc-500/30 bg-transparent p-2 dark:bg-zinc-950" value={field}
            onChange={event => setField(event.target.value)}>
            <option value="">Tous les changements</option>
            {fields.map(name => <option key={name}>{name}</option>)}
          </select>
        </label>}
        {visible.filter(({ rows }) => rows.length).map((group) => {
          const count = group.rows.filter(({ id }) => selected.has(id)).length;
          const allSelected = count === group.rows.length;
          return (
            <section key={group.title} aria-label={group.title}>
              <div className="mb-1 flex flex-wrap items-center justify-between gap-x-3">
                <h3 className="text-sm font-semibold">{group.title} <span className="font-normal text-zinc-600 dark:text-zinc-400">{count}/{group.rows.length}</span></h3>
                {group.rows.length > 1 && (
                  <button type="button" disabled={busy} aria-label={`${allSelected ? "Désélectionner les lignes visibles" : "Sélectionner les lignes visibles"} · ${group.title}`} className="min-h-8 rounded px-1 text-xs font-medium text-primary-700 hover:underline focus-visible:outline-2 focus-visible:outline-primary-500 dark:text-primary-300" onClick={() => {
                    setSelected((previous) => {
                      const next = new Set(previous);
                      for (const { id } of group.rows) {
                        if (allSelected) next.delete(id);
                        else next.add(id);
                      }
                      return next;
                    });
                  }}>{allSelected ? "Désélectionner" : "Sélectionner"} {field ? "les lignes visibles" : "tout"}</button>
                )}
              </div>
              {group.rows.map(({ id, label, detail }) => (
                <label key={id} className="flex min-h-10 cursor-pointer items-start gap-3 rounded-lg px-2 py-2 hover:bg-zinc-100 dark:hover:bg-zinc-900">
                  <input type="checkbox" className="mt-1 shrink-0 accent-primary-600" checked={selected.has(id)} disabled={busy} onChange={(event) => {
                    const checked = event.currentTarget.checked;
                    setSelected((previous) => {
                      const next = new Set(previous);
                      if (checked) next.add(id);
                      else next.delete(id);
                      return next;
                    });
                  }} />
                  <span className="min-w-0 break-words text-sm">{label}{detail && <span className="mt-0.5 block text-xs text-zinc-600 dark:text-zinc-400">{detail}</span>}</span>
                </label>
              ))}
            </section>
          );
        })}
        {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">L’application a échoué. Réessayez ou fermez cet aperçu.</p>}
      </div>
      <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-zinc-200 px-4 py-3 dark:border-zinc-800">
        <button type="button" disabled={busy} className="min-h-10 rounded-lg px-3 text-sm font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800" onClick={() => {
          dialogRef.current?.close();
          onCancel();
        }}>{hasChanges ? "Annuler" : "Fermer"}</button>
        {hiddenCount > 0 && <button type="button" className="mr-auto text-xs font-medium text-amber-800 underline dark:text-amber-200" onClick={() => setField("")}>{hiddenCount} {hiddenCount === 1 ? "fiche masquée incluse" : "fiches masquées incluses"} · Tout voir</button>}
        {hasChanges && <button type="button" disabled={busy || !selected.size} className="min-h-10 rounded-lg bg-primary-700 px-4 text-sm font-semibold text-white disabled:opacity-50" onClick={async () => {
          setBusy(true);
          setError(false);
          try {
            await onApply(selected);
          } catch {
            setError(true);
          } finally {
            setBusy(false);
          }
        }}>{busy ? "Application…" : `${applyLabel} (${selected.size})`}</button>}
      </footer>
    </dialog>
  );
}
