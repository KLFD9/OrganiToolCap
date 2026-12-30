import { useEffect, useMemo, useRef, useState } from "react";
import { Download, Share2, X, Archive, ContactRound } from "lucide-react";
import { profileAddress, cardFilename, contactKit, cardImage, vCard, type Contact } from "../lib/contactCard";

export function ContactDialog({ person, close }: { person: Contact; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [linked, setLinked] = useState(false);
  const [address, setAddress] = useState("");
  const profile = linked ? profileAddress(address) : undefined;
  const [compatibility, setCompatibility] = useState(false);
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
  const previewKey = JSON.stringify([compatibility, data, profile]);
  const [preview, setPreview] = useState<{ data: string; url: string }>();
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  useEffect(() => {
    let active = true;
    if (profile === null) return;
    cardImage(contact, compatibility, false, profile).catch(() => "").then(url => {
      if (active) setPreview({ data: previewKey, url });
    });
    return () => { active = false; };
  }, [contact, compatibility, previewKey, profile]);
  const filename = cardFilename(person.name, date) + (linked ? "-lien" : "");
  const image = preview?.data === previewKey ? preview.url : "";
  const file = useMemo(() => {
    if (!image || !navigator.canShare) return null;
    const bytes = Uint8Array.from(atob(image.split(",")[1]), char => char.charCodeAt(0));
    const png = new File([bytes], filename + ".png", { type: "image/png" });
    return navigator.canShare({ files: [png] }) ? png : null;
  }, [image, filename]);

  async function downloadKit() {
    setError("");
    try {
      const url = URL.createObjectURL(await contactKit(filename, data, image, linked));
      const link = document.createElement("a");
      link.href = url;
      link.download = filename + ".zip";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch {
      setError("Archive indisponible. Téléchargez les deux fichiers séparément.");
    }
  }
  const action = "flex min-h-11 items-center gap-3 rounded-xl border border-zinc-500/25 px-4 py-3 text-left text-sm font-medium hover:bg-zinc-500/10";
  const valid = Boolean(contact.phone.trim() || contact.email.trim());
  return (
    <dialog ref={dialog} onClose={close} aria-modal="true" aria-labelledby="card-heading"
      className="m-auto w-[680px] max-w-[95vw] rounded-2xl bg-white text-sm text-zinc-900 shadow-xl backdrop:bg-black/50 dark:bg-zinc-900 dark:text-white">
      <div className="flex items-center justify-between border-b border-zinc-500/15 px-5 py-3">
        <h2 id="card-heading" className="text-base font-semibold">Carte de visite</h2>
        <button className="rounded-lg p-2 hover:bg-zinc-500/10" aria-label="Fermer" onClick={() => dialog.current?.close()}><X size={18} /></button>
      </div>
      <div className="grid sm:grid-cols-[46%_1fr]">
        <div className="grid place-items-center bg-zinc-100 p-4 sm:p-6 dark:bg-zinc-950">
          {profile === null ? <p className="text-center text-xs">Saisissez le lien de la fiche pour créer la carte.</p> : preview?.data !== previewKey ? <p role="status">Création…</p> : image ?
            <div className="cap-card-preview relative overflow-hidden rounded-xl shadow-lg">
              <img className="max-h-[45dvh] sm:max-h-[68dvh]" width={1080} height={1920}
              style={{ width: "auto" }} src={image} alt={[contact.name, contact.entity, contact.role, contact.department, contact.phone, contact.email].filter(Boolean).join(", ")} />
            </div>
            : <p role="alert">QR indisponible. Utilisez le fichier contact.</p>}
        </div>
        <div className="flex flex-col justify-center gap-3 p-5 sm:p-6">
          <fieldset className="flex flex-wrap gap-x-4 gap-y-2 accent-primary-700">
            <legend className="mb-2 font-semibold">À afficher</legend>
            {person.department && <label><input type="checkbox" checked={department} onChange={e => setDepartment(e.target.checked)} /> Pôle</label>}
            {person.phone && <label><input type="checkbox" checked={phone} onChange={e => setPhone(e.target.checked)} /> Téléphone</label>}
            {person.email && <label><input type="checkbox" checked={email} onChange={e => setEmail(e.target.checked)} /> E-mail</label>}
          </fieldset>
          <label className="flex items-center justify-between gap-2 font-semibold">QR code
            <select className="rounded-lg border border-zinc-500/30 bg-transparent p-2 text-sm font-normal dark:bg-zinc-900"
              value={linked ? "link" : "offline"} onChange={event => setLinked(event.target.value === "link")}>
              <option value="offline">Contact hors ligne</option>
              <option value="link">Fiche en ligne</option>
            </select>
          </label>
          {linked ? <div className="space-y-1.5 text-xs">
            <label className="block">Lien permanent de la fiche
              <input type="url" autoComplete="off" spellCheck={false} placeholder="https://…" value={address}
                aria-invalid={Boolean(address && !profile)} onChange={event => setAddress(event.target.value)}
                className="mt-1 w-full rounded-lg border border-zinc-500/30 bg-transparent p-2 text-sm" />
            </label>
            {address && !profile && <p role="alert">Utilisez une adresse HTTPS valide sans identifiants (1 000 caractères maximum).</p>}
            <p>Utilisez une fiche déjà publiée, sans lien privé ni jeton d’accès. Toute personne qui scanne le QR obtient ce lien. Connexion requise.</p>
          </div> : <details className="text-xs">
            <summary className="cursor-pointer py-1 font-medium">Accents mal lus au scan ?</summary>
            <label className="mt-2 flex items-center gap-2"><input type="checkbox" checked={compatibility} onChange={e => setCompatibility(e.target.checked)} /> QR sans accents · fichier VCF inchangé</label>
          </details>}
          {!valid && <p role="status" className="text-amber-800 dark:text-amber-300">Aucun téléphone ni e-mail sur la carte.</p>}
          {image && <>
            <a className="mt-1 flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary-700 p-3 font-semibold text-white hover:bg-primary-800"
              href={image} download={filename + ".png"}><Download size={17} /> Enregistrer l’image</a>
            {file && <button type="button" className={action}
              onClick={() => navigator.share({ files: [file] }).catch(err => {
                if (err.name !== "AbortError") setError("Partage indisponible. Enregistrez l’image PNG.");
              })}><Share2 size={17} /> Partager l’image</button>}
          </>}
          <a className={action} href={"data:text/vcard;charset=utf-8," + encodeURIComponent(data)} download={filename + ".vcf"}>
            <ContactRound size={18} /><span>Télécharger le contact<span className="block text-xs font-normal opacity-75">VCF pour le carnet d’adresses</span></span>
          </a>
          {image && <button type="button" className={action} onClick={downloadKit}>
            <Archive size={18} /><span>Tout télécharger<span className="block text-xs font-normal opacity-75">ZIP · Image, contact et mode d’emploi</span></span>
          </button>}
          <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">{linked ? "Seule la page peut être mise à jour à la même adresse. L’image et le VCF restent fixes." : "Gardez l’image dans vos favoris. Si vos coordonnées changent, remplacez-la."}</p>
          {error && <p role="alert">{error}</p>}
        </div>
      </div>
    </dialog>
  );
}
