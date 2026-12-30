import { useEffect, useMemo, useRef, useState } from "react";
import { Download, Share2, X, Archive, ContactRound } from "lucide-react";
import { cardFilename, contactKit, cardImage, vCard, type Contact } from "../lib/contactCard";

export function ContactDialog({ person, close }: { person: Contact; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [phone, setPhone] = useState(true);
  const [email, setEmail] = useState(true);
  const [department, setDepartment] = useState(true);
  const [date] = useState(() => new Date());
  const [error, setError] = useState("");
  const contact = useMemo(() => ({
    ...person, department: department ? person.department : "",
    phone: phone ? person.phone : "", email: email ? person.email : "",
  }), [person, phone, email, department]);
  const data = vCard(contact);
  const [preview, setPreview] = useState<{ data: string; url: string }>();
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  useEffect(() => {
    let active = true;
    cardImage(contact, date).catch(() => "").then(url => {
      if (active) setPreview({ data: vCard(contact), url });
    });
    return () => { active = false; };
  }, [contact, date]);
  const filename = cardFilename(person.name, date);
  const image = preview?.data === data ? preview.url : "";
  const file = useMemo(() => {
    if (!image || !navigator.canShare) return null;
    const bytes = Uint8Array.from(atob(image.split(",")[1]), char => char.charCodeAt(0));
    const png = new File([bytes], filename + ".png", { type: "image/png" });
    return navigator.canShare({ files: [png] }) ? png : null;
  }, [image, filename]);

  async function downloadKit() {
    setError("");
    try {
      const url = URL.createObjectURL(await contactKit(filename, data, image));
      const link = document.createElement("a");
      link.href = url;
      link.download = filename + ".zip";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch {
      setError("Archive indisponible. Téléchargez les deux fichiers séparément.");
    }
  }
  const action = "flex items-center justify-center gap-2 rounded-lg border border-zinc-500/25 px-2 py-2.5 text-xs font-semibold hover:bg-zinc-500/10";
  return (
    <dialog ref={dialog} onClose={close} aria-modal="true" aria-labelledby="card-heading"
      className="m-auto w-96 max-w-[95vw] rounded-2xl bg-white p-5 text-sm text-zinc-900 shadow-xl backdrop:bg-black/50 dark:bg-zinc-900 dark:text-white">
      <div className="flex items-center justify-between">
        <h2 id="card-heading" className="font-bold">Carte de visite</h2>
        <button className="rounded-lg p-2 hover:bg-zinc-500/10" aria-label="Fermer" onClick={() => dialog.current?.close()}><X size={18} /></button>
      </div>
      <p className="mb-3 text-xs">QR hors ligne · Après une modification, redistribuez la carte.</p>
      <div className="flex flex-wrap gap-3 text-xs accent-primary-700">
        {person.department && <label><input type="checkbox" checked={department} onChange={e => setDepartment(e.target.checked)} /> Pôle</label>}
        {person.phone && <label><input type="checkbox" checked={phone} onChange={e => setPhone(e.target.checked)} /> Téléphone</label>}
        {person.email && <label><input type="checkbox" checked={email} onChange={e => setEmail(e.target.checked)} /> E-mail</label>}
      </div>
      {!contact.phone.trim() && !contact.email.trim() &&
        <p role="status" className="my-2 text-xs text-amber-800 dark:text-amber-300">Cette carte ne contient ni téléphone ni e-mail. Pour les ajouter, complétez la fiche dans l’annuaire et cochez les champs à partager.</p>}
      {preview?.data !== data ? <p role="status">Création…</p> : preview.url ?
        <div className="my-3 text-center">
          <img className="mx-auto mb-4 max-h-[44vh] rounded-xl" src={preview.url} alt={[contact.name, contact.entity, contact.role, contact.department, contact.phone, contact.email].filter(Boolean).join(", ")} />
          <div className="grid grid-cols-2 gap-2">
            <a className={action} href={image} download={filename + ".png"}><Download size={15} /> Image PNG</a>
            <button type="button" className={action} onClick={downloadKit} title="Image, contact et mode d’emploi pour cette personne"><Archive size={15} /> Kit individuel ZIP</button>
            {file && <button type="button" className="col-span-2 flex items-center justify-center gap-2 rounded-lg bg-primary-700 p-3 font-semibold text-white"
              onClick={() => navigator.share({ files: [file] }).catch(err => {
                if (err.name !== "AbortError") setError("Partage indisponible. Enregistrez l’image PNG.");
              })}><Share2 size={16} /> Partager l’image</button>}
          </div>
        </div> : <p role="alert">QR indisponible. Utilisez le fichier contact.</p>}
      <a className={action} href={"data:text/vcard;charset=utf-8," + encodeURIComponent(data)} download={filename + ".vcf"}>
        <ContactRound size={15} /> Fichier contact VCF
      </a>
      {error && <p role="alert">{error}</p>}
    </dialog>
  );
}
