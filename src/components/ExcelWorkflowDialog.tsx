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
  const updating = mode === "update";
  return <Modal titleId="excel-workflow-title" onCancel={onCancel} className="max-w-md bg-white text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
    <header className="flex items-center justify-between px-5 pt-4">
      <h2 id="excel-workflow-title" className="flex items-center gap-2 font-semibold"><FileSpreadsheet aria-hidden="true" size={19} /> Excel et CSV</h2>
      <button type="button" aria-label="Fermer" onClick={onCancel} className="rounded-lg p-2 hover:bg-zinc-500/10"><X size={18}/></button>
    </header>
    <div className="space-y-4 overflow-auto p-5 text-sm">
      <div role="group" aria-label="Action" className="grid grid-cols-2 border-b border-zinc-500/20">
        {(["create", "update"] as const).map(value =>
          <button key={value} type="button" aria-pressed={mode === value} disabled={value === "update" && !nodes.length} onClick={() => onModeChange(value)}
            className="min-h-10 border-b-2 border-transparent text-sm font-medium aria-pressed:border-primary-600 aria-pressed:text-primary-700 disabled:opacity-40 dark:aria-pressed:text-primary-300">
            {value === "update" ? "Mettre à jour" : "Créer une liste"}
          </button>)}
      </div>
      <button type="button" onClick={updating ? () => downloadPeopleCsv(nodes, edges, title) : downloadPeopleTemplate}
        className="flex min-h-10 w-full items-center gap-2 text-left font-semibold text-primary-800 hover:underline dark:text-primary-200">
        <Download size={17} /> {updating ? "Télécharger l’annuaire" : "Télécharger un modèle"} <span className="ml-auto text-xs font-normal">CSV</span>
      </button>
      {!updating && nodes.length > 0 && <p className="text-xs text-amber-800 dark:text-amber-300">Après validation, cette liste remplacera l’organigramme ouvert. Enregistrez-le avant de continuer.</p>}
      <button type="button" onClick={onChooseFile} className="min-h-11 w-full rounded-lg bg-primary-700 px-4 font-semibold text-white hover:bg-primary-800">Choisir un fichier Excel ou CSV</button>
      <details className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
        <summary className="cursor-pointer font-medium">Comment préparer le fichier ?</summary>
        <p className="mt-2">Une ligne par personne, avec un nom. Vérifiez les colonnes avant de valider. Le fichier reste sur cet appareil.</p>
        {updating && <p>Gardez les identifiants existants. Laissez celui des nouveaux membres vide. Pour changer de responsable, indiquez son identifiant. Sans identifiant, utilisez un e-mail unique.</p>}
      </details>
    </div>
  </Modal>;
}
