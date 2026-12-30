import { useEffect, useRef, useState } from "react";
import { capBrand } from "../lib/capBrand";
import { Eye, FileDown, QrCode, X } from "lucide-react";
import { buildCardBatch, entityName, groupDirectory, reviewContacts } from "../lib/directoryEditions";
import type { Contact } from "../lib/contactCard";

export function DirectoryExport({ rows, title, close }: {
  rows: Contact[]; title: string; close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const controller = useRef<AbortController | null>(null);
  const [preview, setPreview] = useState<{ url: string; pages: number }>();
  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview.url);
  }, [preview]);
  const [batch, setBatch] = useState(false);
  const [compatibility, setCompatibility] = useState(false);
  const [compact, setCompact] = useState(true);
  const [phone, setPhone] = useState(true);
  const [email, setEmail] = useState(true);
  const [department, setDepartment] = useState(true);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState(false);
  const busy = progress !== null;
  const [excluded, setExcluded] = useState<string[]>([]);
  const groups = groupDirectory(rows);
  const contacts = rows.filter(row => !excluded.includes(entityName(row))).map(row => ({
    name: row.name, role: row.role, entity: row.entity,
    department: department ? row.department : "",
    phone: phone ? row.phone : "", email: email ? row.email : "",
  }));
  const review = reviewContacts(contacts);
  const ready = contacts.filter(row => row.name.trim() && row.name.trim() !== "Nouveau membre" && (row.phone.trim() || row.email.trim()));
  const count = batch ? ready.length : contacts.length;
  useEffect(() => {
    dialog.current?.showModal();
    return () => controller.current?.abort();
  }, []);
  async function download(showPreview = false) {
    const task = new AbortController();
    controller.current = task;
    setProgress(0);
    setError(false);
    try {
      if (batch) {
        const blob = await buildCardBatch(ready, setProgress, task.signal, compatibility);
        task.signal.throwIfAborted();
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = "CAP-cartes-interne.zip";
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      } else {
        const { directoryPdf } = await import("../lib/directoryPdf");
        task.signal.throwIfAborted();
        const pdf = directoryPdf(contacts, title, compact);
        if (showPreview) {
          setPreview({ url: URL.createObjectURL(pdf.output("blob")), pages: pdf.getNumberOfPages() });
          return;
        }
        pdf.save("CAP-annuaire.pdf");
      }
      dialog.current?.close();
    } catch {
      if (!task.signal.aborted) setError(true);
    } finally {
      setProgress(null);
    }
  }
  return <dialog ref={dialog} onClose={close} aria-modal="true" aria-labelledby="edition-title"
    style={{ width: preview ? 940 : 440 }} className="m-auto max-w-[94vw] rounded-2xl bg-white p-5 text-sm text-zinc-900 shadow-xl backdrop:bg-black/40 dark:bg-zinc-900 dark:text-white">
    <div className="mb-4 flex items-center justify-between">
      <h2 className="text-base font-semibold" id="edition-title">Diffuser les contacts</h2>
      <button aria-label="Fermer" onClick={() => dialog.current?.close()}><X size={18} /></button>
    </div>
    {preview ? <div className="space-y-3">
      <iframe className="h-[65dvh] w-full rounded-lg" title="Aperçu de l’annuaire" src={preview.url} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button className="rounded-lg border border-zinc-500/25 px-4 py-2" onClick={() => setPreview(undefined)}>Modifier les options</button>
        <a className="rounded-lg bg-primary-700 px-4 py-2 font-semibold text-white" href={preview.url} download="CAP-annuaire.pdf">
          Télécharger le PDF · {preview.pages} page{preview.pages > 1 ? "s" : ""}
        </a>
      </div>
    </div> : <fieldset disabled={busy} className="space-y-4 accent-primary-700">
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-zinc-500/10 p-1">
        {[FileDown, QrCode].map((Icon, i) => <button key={i} aria-pressed={batch === Boolean(i)}
          onClick={() => { setBatch(Boolean(i)); setError(false); }}
          className="flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-semibold aria-pressed:bg-white aria-pressed:shadow-sm dark:aria-pressed:bg-zinc-700">
          <Icon size={16} />{i ? "Cartes de visite" : "Annuaire PDF"}
        </button>)}
      </div>
      <div className="max-h-36 overflow-auto">
        {groups.map(([name, members]) => <label key={name} className="flex items-center gap-3 border-b border-zinc-500/15 py-2">
          {groups.length > 1 && <input type="checkbox" checked={!excluded.includes(name)}
            onChange={() => setExcluded(previous => previous.includes(name) ? previous.filter(n => n !== name) : [...previous, name])} />}
          <span className="flex flex-1 items-center gap-2"><span className="size-2 rounded-full" style={{ backgroundColor: capBrand(name).accent }} />{name}</span><span className="tabular-nums">{batch ? ready.filter(row => entityName(row) === name).length : members.length}</span>
        </label>)}
      </div>
      <div className="flex flex-wrap gap-4 text-xs">
        <label><input type="checkbox" checked={department} onChange={e => setDepartment(e.target.checked)} /> Pôle</label>
        <label><input type="checkbox" checked={phone} onChange={e => setPhone(e.target.checked)} /> Téléphone</label>
        <label><input type="checkbox" checked={email} onChange={e => setEmail(e.target.checked)} /> E-mail</label>
      </div>
      {batch && <label className="block text-xs"><input type="checkbox" checked={compatibility} onChange={e => setCompatibility(e.target.checked)} /> QR sans accents pour les anciens lecteurs</label>}
      {batch ? <div className="space-y-1 text-xs text-amber-800 dark:text-amber-300">
        <p>Un dossier par personne avec son image JPG et son contact VCF. Gardez le ZIP complet en interne.</p>
        {ready.length !== contacts.length && <p>{contacts.length - ready.length} fiche(s) sans nom définitif ou coordonnée disponible exclue(s).</p>}
        {ready.some(r => review.get(r)?.length) && <p>Vérifiez les adresses partagées et les entités manquantes avant remise.</p>}
      </div> : <label className="block text-xs"><input type="checkbox" checked={compact} onChange={e => setCompact(e.target.checked)} /> Format compact · jusqu’à 20 fiches par page</label>}
      {!batch && <button disabled={!count} onClick={() => download(true)}
        className="flex w-full items-center justify-center gap-2 rounded-lg border border-zinc-500/25 py-2.5 font-semibold">
        <Eye size={16} /> Aperçu avant impression
      </button>}
      <button disabled={!count} onClick={() => download()} className="w-full rounded-lg bg-primary-700 py-3 font-semibold text-white disabled:opacity-50">
        {busy ? batch ? `Création · ${progress} / ${count}` : "Préparation…" : `Télécharger le ${batch ? "ZIP" : "PDF"} · ${count}`}
      </button>
    </fieldset>}
    {busy && <button className="mt-3 w-full" onClick={() => dialog.current?.close()}>Annuler</button>}
    {error && <p role="alert">Export impossible. Vérifiez les fiches très longues ou réduisez la sélection.</p>}
  </dialog>;
}
