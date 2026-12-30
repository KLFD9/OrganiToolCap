import { Download, FileSpreadsheet, X } from "lucide-react";
import { Modal } from "./Modal";
import { downloadPeopleCsv, downloadPeopleTemplate } from "../lib/csvExport";
import { useOrgChartStore } from "../store/useOrgChartStore";

export type SpreadsheetMode = "create" | "update";

export function ExcelWorkflowDialog({ mode, onModeChange, onCancel, onChooseFile }: {
  mode: SpreadsheetMode;
  onModeChange: (mode: SpreadsheetMode) => void;
  onCancel: () => void;
  onChooseFile: () => void;
}) {
  const nodes = useOrgChartStore((state) => state.nodes);
  const edges = useOrgChartStore((state) => state.edges);
  const title = useOrgChartStore((state) => state.meta.title);
  return <Modal titleId="excel-workflow-title" onCancel={onCancel} className="max-w-xl border-zinc-200 bg-white text-zinc-900 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100">
    <header className="flex items-center justify-between gap-3 border-b border-zinc-200 px-5 py-4 dark:border-zinc-800">
      <h2 id="excel-workflow-title" className="flex items-center gap-2 font-bold"><FileSpreadsheet className="size-5 text-primary-600" /> Travailler avec Excel</h2>
      <button type="button" aria-label="Fermer le parcours Excel" onClick={onCancel} className="rounded-lg p-2 hover:bg-zinc-100 dark:hover:bg-zinc-800"><X className="size-4" /></button>
    </header>
    <div className="space-y-4 overflow-auto px-5 py-4 text-sm">
      <div role="group" aria-label="Utilisation du tableur" className="grid grid-cols-2 gap-2">
        {([{ value: "create", label: "Créer depuis une liste" }, { value: "update", label: "Actualiser ce document" }] as const).map(({ value, label }) =>
          <button key={value} type="button" aria-pressed={mode === value} disabled={value === "update" && !nodes.length} onClick={() => onModeChange(value)} className={`rounded-xl border px-3 py-3 text-left text-sm font-semibold disabled:opacity-40 ${mode === value ? "border-primary-600 bg-primary-50 text-primary-800 dark:bg-primary-950 dark:text-primary-200" : "border-zinc-200 dark:border-zinc-700"}`}>{label}</button>)}
      </div>
      {mode === "update" ? <>
        <p>Le plus simple : téléchargez cet annuaire, modifiez-le dans Excel, puis sélectionnez le fichier modifié ici.</p>
        <button type="button" onClick={() => downloadPeopleCsv(nodes, edges, title)} className="flex min-h-10 items-center gap-2 rounded-lg border border-primary-300 px-3 py-2 font-semibold text-primary-800 dark:border-primary-700 dark:text-primary-200"><Download className="size-4" /> Télécharger mon annuaire (.csv)</button>
        <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">Conservez les colonnes « Identifiant » et « Identifiant responsable » : elles permettent de reconnaître chaque fiche, même sans e-mail ou après duplication de page. Pour ajouter une personne, laissez son identifiant vide. Pour changer un responsable, modifiez son identifiant ; le nom sert de repère.</p>
        <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">Vous avez déjà un autre fichier ? Il est accepté aussi. Sans identifiant, un e-mail unique est nécessaire. Les cas ambigus sont signalés, jamais fusionnés automatiquement.</p>
      </> : <>
        <p>Utilisez votre liste ou partez de notre exemple : une personne par ligne, avec une colonne « Nom ». Les autres colonnes sont facultatives.</p>
        <button type="button" onClick={downloadPeopleTemplate} className="flex min-h-10 items-center gap-2 rounded-lg border border-zinc-300 px-3 py-2 font-semibold dark:border-zinc-700"><Download className="size-4" /> Télécharger un modèle (.csv)</button>
        <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900 dark:bg-amber-950/50 dark:text-amber-200">La création remplace le document ouvert après vérification. Enregistrez-le d’abord si vous souhaitez le conserver.</p>
      </>}
      <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">Le CSV s’ouvre dans Excel. Au retour, choisissez un fichier .xlsx ou .csv. Vous pourrez régler les colonnes et vérifier le résultat avant toute modification.</p>
      <p className="text-xs text-zinc-600 dark:text-zinc-400">Lecture locale, sans envoi du fichier. Aucun classeur n’est surveillé automatiquement. Le fichier .orgchart.json reste votre sauvegarde complète.</p>
    </div>
    <footer className="flex flex-wrap justify-end gap-2 border-t border-zinc-200 px-5 py-4 dark:border-zinc-800">
      <button type="button" onClick={onCancel} className="min-h-10 rounded-lg px-3 text-sm">Annuler</button>
      <button type="button" onClick={onChooseFile} className="min-h-10 rounded-lg bg-primary-700 px-4 text-sm font-semibold text-white">{mode === "update" ? "Choisir le fichier à actualiser" : "Choisir une liste"}</button>
    </footer>
  </Modal>;
}
