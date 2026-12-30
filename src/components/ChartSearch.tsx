import { useEffect, useId, useMemo, useRef, useState } from "react";
import { FileText, Search, UserRound, X } from "lucide-react";
import { buildChartSearchIndex, searchChart, type ChartSearchResult } from "../lib/chartSearch";
import { useOrgChartStore } from "../store/useOrgChartStore";

const resultKey = (result: ChartSearchResult) => `${result.kind}-${result.id ?? "implicit"}`;

export function ChartSearch({ onSelect }: { onSelect: (result: ChartSearchResult) => void }) {
  const nodes = useOrgChartStore((s) => s.nodes);
  const frames = useOrgChartStore((s) => s.frames);
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const listId = useId();
  const [query, setQuery] = useState("");
  const [activeKey, setActiveKey] = useState<string>();
  const hasQuery = Boolean(query.trim());
  const index = useMemo(() => hasQuery ? buildChartSearchIndex(nodes, frames) : [], [hasQuery, nodes, frames]);
  const results = useMemo<ChartSearchResult[]>(() => hasQuery ? searchChart(query, index) :
    frames.map((frame, i) => ({ kind: "page", id: frame.id, label: frame.name || `Page ${i + 1}`, context: `Page ${i + 1}` })),
  [frames, hasQuery, query, index]);
  const matchedIndex = results.findIndex((result) => resultKey(result) === activeKey);
  const activeIndex = matchedIndex >= 0 ? matchedIndex : 0;

  const open = () => {
    if (dialog.current?.open) return;
    dialog.current?.showModal();
    input.current?.focus();
  };

  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented || event.repeat || event.altKey || event.shiftKey ||
        !(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k" ||
        document.querySelector('dialog[open], [aria-modal="true"]')
      ) return;
      event.preventDefault();
      open();
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);

  const pick = (result: ChartSearchResult) => {
    dialog.current?.close();
    onSelect(result);
  };

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label="Rechercher un membre ou une page"
        title="Rechercher un membre ou une page (Ctrl/Cmd+K)"
        onClick={open}
        className="flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg px-1.5 text-xs font-medium text-zinc-600 hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-primary-500 dark:text-zinc-300 dark:hover:bg-zinc-800 md:border md:border-zinc-200 md:px-3 dark:md:border-zinc-800"
      >
        <Search aria-hidden="true" className="size-4" />
        <span className="hidden md:inline">Rechercher…</span>
      </button>

      <dialog
        ref={dialog}
        aria-label="Rechercher dans l’organigramme"
        className="fixed inset-x-0 top-[min(12vh,7rem)] mx-auto mt-0 w-[calc(100%-1rem)] max-w-lg overflow-hidden rounded-xl border border-zinc-200 bg-white p-0 text-zinc-900 shadow-xl backdrop:bg-zinc-950/50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
        onClose={() => { setQuery(""); setActiveKey(undefined); }}
        onKeyDown={(event) => event.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-zinc-200 p-2 dark:border-zinc-700">
          <Search aria-hidden="true" className="ml-1 size-4 shrink-0 text-zinc-500 dark:text-zinc-400" />
          <input
            ref={input}
            role="combobox"
            aria-label="Membres et pages"
            aria-autocomplete="list"
            aria-controls={listId}
            aria-expanded={results.length > 0}
            aria-activedescendant={results.length ? `${listId}-${activeIndex}` : undefined}
            autoComplete="off"
            value={query}
            placeholder="Nom, téléphone, e-mail, entité ou page…"
            className="h-10 min-w-0 flex-1 rounded-md px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
            onChange={(event) => { setQuery(event.target.value); setActiveKey(undefined); }}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing || !results.length) return;
              if (event.key === "Enter") {
                event.preventDefault();
                pick(results[activeIndex]);
              } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                const step = event.key === "ArrowDown" ? 1 : -1;
                const start = matchedIndex >= 0 ? matchedIndex : step > 0 ? -1 : 0;
                const next = (start + step + results.length) % results.length;
                setActiveKey(resultKey(results[next]));
                list.current?.children[next]?.scrollIntoView({ block: "nearest" });
              }
            }}
          />
          <button type="button" aria-label="Fermer la recherche" onClick={() => dialog.current?.close()} className="grid size-9 shrink-0 place-items-center rounded-md hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-primary-500 dark:hover:bg-zinc-800">
            <X aria-hidden="true" className="size-4" />
          </button>
        </div>
        {query.trim() && (
          <p role="status" className={results.length ? "sr-only" : "p-3 text-sm text-zinc-600 dark:text-zinc-400"}>
            {results.length ? `${results.length} résultat${results.length > 1 ? "s" : ""}` : "Aucun résultat. Essayez un nom, un poste, un pôle ou un numéro de page."}
          </p>
        )}
        <ul ref={list} id={listId} role="listbox" aria-label="Résultats" hidden={!results.length} className="max-h-[min(55dvh,24rem)] overflow-y-auto p-1">
          {results.map((result, index) => {
            const active = index === activeIndex;
            const Icon = result.kind === "page" ? FileText : UserRound;
            return (
              <li
                key={resultKey(result)}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={active}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => pick(result)}
                className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-zinc-100 dark:hover:bg-zinc-800 ${active ? "bg-primary-50 dark:bg-primary-950" : ""}`}
              >
                <Icon aria-hidden="true" className="size-4 shrink-0 text-zinc-500 dark:text-zinc-400" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{result.label}</span>
                  <span className="block truncate text-xs text-zinc-600 dark:text-zinc-400">{result.context}</span>
                </span>
              </li>
            );
          })}
        </ul>
      </dialog>
    </>
  );
}
