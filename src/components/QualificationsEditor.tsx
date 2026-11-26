import { useId, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { qualificationCatalog } from "../lib/qualificationCatalog";
import { qualificationGroup } from "../lib/qualificationGroup";
import { useOrgChartStore } from "../store/useOrgChartStore";
import { Modal } from "./Modal";
import type { OrgNode } from "../types/orgchart";

const groups = ["Mécanique", "Électrique · BT", "Électrique · HTA", "Autres"] as const;
const inputClass = "min-w-0 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-primary-500 dark:border-zinc-600 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-400";
const secondaryButton = "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-zinc-300 px-3 text-sm font-medium text-zinc-700 hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-600 dark:text-zinc-200 dark:hover:bg-zinc-800";

export function QualificationsEditor({ node, onClose, inline = false }: { node: OrgNode; onClose: () => void; inline?: boolean }) {
  const titleId = useId();
  const catalogId = useId();
  const nodes = useOrgChartStore((state) => state.nodes);
  const update = useOrgChartStore((state) => state.updateNodeData);
  const [original] = useState(node.data.qualifications);
  const [items, setItems] = useState(original ?? []);
  const [label, setLabel] = useState("");
  const [value, setValue] = useState("");
  const known = nodes.flatMap((item) => item.data.qualifications ?? []);
  const labels = [...new Set([...qualificationCatalog.map((entry) => entry.label), ...known.map((entry) => entry.label)])].sort();
  const codes = [...new Set([
    ...qualificationCatalog.filter((entry) => entry.label === label.trim()).flatMap((entry) => entry.codes),
    ...known.filter((entry) => entry.label === label.trim()).map((entry) => entry.value),
  ])];
  const stale = node.data.qualifications !== original;
  const hasLabel = Boolean(label.trim());
  const hasValue = Boolean(value.trim());
  const incomplete = hasLabel !== hasValue;
  const existing = items.some((item) => item.label === label.trim());

  const fields = <>
    <div className={`min-h-0 space-y-4 text-sm ${inline ? "" : "overflow-y-auto p-4"}`}>
      {items.length === 0 ? (
        <p className="rounded-lg bg-zinc-50 px-3 py-3 text-xs leading-relaxed text-zinc-600 dark:bg-zinc-900 dark:text-zinc-300">Aucune habilitation renseignée.</p>
      ) : groups.map((group) => {
        const entries = items.map((item, index) => ({ item, index })).filter(({ item }) => qualificationGroup(item.label) === group);
        if (!entries.length) return null;
        return <section key={group} className="space-y-2" aria-label={group}>
          <h3 className="text-xs font-semibold text-zinc-600 dark:text-zinc-300">{group}</h3>
          {entries.map(({ item, index }) => (
            <div key={`${item.label}-${index}`} className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 dark:border-zinc-700 dark:bg-zinc-900/60">
              <div className="flex items-start justify-between gap-2">
                <label htmlFor={`${titleId}-${index}`} className="min-w-0 break-words text-sm font-semibold leading-5 text-zinc-800 dark:text-zinc-100">{item.label.replace(/^(BT|HTA) · /i, "")}</label>
                <button type="button" aria-label={`Retirer ${item.label}`} title={`Retirer ${item.label}`} onClick={() => setItems(items.filter((_, i) => i !== index))} className="grid size-9 shrink-0 place-items-center rounded-lg text-zinc-500 hover:bg-red-50 hover:text-red-700 focus-visible:outline-2 focus-visible:outline-primary-500 dark:text-zinc-400 dark:hover:bg-red-950 dark:hover:text-red-300">
                  <Trash2 aria-hidden="true" className="size-4" />
                </button>
              </div>
              <div className="mt-1.5 grid gap-1">
                <span className="text-xs font-medium text-zinc-600 dark:text-zinc-300">Code</span>
                <input id={`${titleId}-${index}`} aria-label={`Code : ${item.label}`} className={inputClass} value={item.value} onChange={(event) => setItems(items.map((entry, i) => i === index ? { ...entry, value: event.target.value } : entry))} />
              </div>
            </div>
          ))}
        </section>;
      })}

      <form className="space-y-2.5 border-t border-zinc-200 pt-3 dark:border-zinc-700" onSubmit={(event) => {
        event.preventDefault();
        if (!hasLabel || !hasValue) return;
        const entry = { label: label.trim(), value: value.trim() };
        setItems([...items.filter((item) => item.label !== entry.label), entry]);
        setLabel("");
        setValue("");
      }}>
        <h3 className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">Ajouter une habilitation</h3>
        <label className="grid gap-1 text-xs font-medium text-zinc-600 dark:text-zinc-300">
          Désignation
          <input list={catalogId} placeholder="Ex. : BT · Exécutant" className={inputClass} value={label} onChange={(event) => setLabel(event.target.value)} />
        </label>
        <datalist id={catalogId}>{labels.map((name) => <option key={name} value={name} />)}</datalist>
        <label className="grid gap-1 text-xs font-medium text-zinc-600 dark:text-zinc-300">
          Code
          <input list={`${catalogId}-codes`} placeholder="Ex. : B1V" className={inputClass} value={value} onChange={(event) => setValue(event.target.value)} />
        </label>
        <datalist id={`${catalogId}-codes`}>{codes.map((code) => <option key={code} value={code} />)}</datalist>
        {existing && hasLabel && <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">Cette désignation existe déjà : son code sera remplacé.</p>}
        <button type="submit" disabled={!hasLabel || !hasValue} className={`${secondaryButton} w-full`}><Plus aria-hidden="true" className="size-4" />{existing ? "Remplacer le code" : "Ajouter à la liste"}</button>
      </form>
      {incomplete && <p className="text-xs leading-relaxed text-amber-800 dark:text-amber-300">Complétez les deux champs ou videz-les avant d’enregistrer.</p>}
      {stale && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900 dark:bg-amber-950 dark:text-amber-200">Cette fiche a changé. Rouvrez ses habilitations pour reprendre la saisie.</p>}
    </div>
    <footer className={`flex flex-wrap justify-end gap-2 border-t border-zinc-200 text-sm dark:border-zinc-700 ${inline ? "pt-3" : "p-4"}`}>
      <button type="button" onClick={onClose} className={secondaryButton}>Annuler</button>
      <button type="button" disabled={stale || incomplete || items.some((item) => !item.value.trim())} className="min-h-10 rounded-lg bg-primary-700 px-4 text-sm font-semibold text-white hover:bg-primary-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500 disabled:cursor-not-allowed disabled:opacity-40" onClick={() => {
        const saved = items.map((item) => ({ ...item, value: item.value.trim() }));
        if (hasLabel && hasValue) {
          const index = saved.findIndex((item) => item.label === label.trim());
          saved.splice(index < 0 ? saved.length : index, index < 0 ? 0 : 1, { label: label.trim(), value: value.trim() });
        }
        update(node.id, { qualifications: saved.length ? saved : undefined });
        onClose();
      }}>Enregistrer</button>
    </footer>
  </>;
  if (inline) return fields;
  return <Modal titleId={titleId} onCancel={onClose} className="max-w-lg border-zinc-200 bg-white text-zinc-900 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100">
    <h2 id={titleId} className="border-b border-zinc-200 p-4 font-semibold dark:border-zinc-800">Habilitations · {node.data.name || "Sans nom"}</h2>
    {fields}
  </Modal>;
}
