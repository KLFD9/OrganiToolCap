import { entityLabel } from "./capBrand";
export function matchesPhone(phone: string, query: string) {
  const digits = query.replace(/\D/g, "");
  return digits.length > 0 && /^[+\d ().-]+$/.test(query) && phone.replace(/\D/g, "").includes(digits);
}

export interface Contact {
  name: string;
  role: string;
  department: string;
  entity?: string;
  phone: string;
  email: string;
}

function escapeField(value: string) {
  return value.trim().replace(/\\/g, "\\\\").replace(/\r\n?|\n/g, "\\n").replace(/[,;]/g, "\\$&");
}

export function vCard(person: Contact) {
  const name = escapeField(person.name);
  if (!name) throw new Error("Nom manquant");
  // L'annuaire ne distingue pas le prénom du nom de famille.
  return [
    "BEGIN:VCARD", "VERSION:3.0", "FN:" + name, "N:" + name + ";;;;",
    person.role.trim() && "TITLE:" + escapeField(person.role),
    "ORG:" + escapeField(entityLabel(person.entity) || "CAP") + (person.department.trim() ? ";" + escapeField(person.department) : ""),
    person.phone.trim() && "TEL;TYPE=WORK,VOICE:" + escapeField(person.phone),
    person.email.trim() && "EMAIL;TYPE=INTERNET,WORK:" + escapeField(person.email),
    "END:VCARD",
  ].filter(Boolean).join("\r\n") + "\r\n";
}

export function cardFilename(name: string, date: Date) {
  const day = [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
  return "CAP-" + name.trim().replace(/[^\p{L}\d-]+/gu, "-").slice(0, 90) + "-" + day;
}

export async function contactKit(filename: string, data: string, image: string, linked = false) {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  zip.file(filename + ".png", image.split(",")[1], { base64: true });
  zip.file(filename + ".vcf", data);
  zip.file("Mode-emploi.txt", [
    "CAP — Votre carte de visite",
    "Enregistrez le PNG dans vos photos et ajoutez-le aux favoris.",
    linked ? "Le QR ouvre la fiche en ligne. Une connexion est nécessaire. Le VCF et l’image restent fixes." : "Présentez le QR en rendez-vous. À distance, envoyez le fichier VCF.",
    "Pour une correction, demandez une nouvelle carte et retirez l’ancienne de vos favoris.",
    "Cette carte ne constitue pas un justificatif d’habilitation.",
  ].join("\r\n"));
  return zip.generateAsync({ type: "blob" });
}

export function profileAddress(value: string): string | null {
  const clean = value.trim();
  if (!/^https:\/\/[^/]/i.test(clean) || /[\s\\]/.test(clean)) return null;
  try {
    const url = new URL(clean);
    if (!url.hostname || url.username || url.password || url.href.length > 1000) return null;
    return url.href;
  } catch {
    return null;
  }
}

// Certains lecteurs anciens ignorent même l’indication ECI du QR.
export function qrPayload(person: Contact, compatibility = false, profile?: string) {
  if (profile !== undefined) {
    const address = profileAddress(profile);
    if (!address) throw new Error("Adresse de fiche invalide");
    return address;
  }
  const data = vCard(person);
  if (!compatibility) return data;
  return data.normalize("NFD").replace(/\p{M}/gu, "")
    .replaceAll("œ", "oe").replaceAll("Œ", "OE").replaceAll("æ", "ae").replaceAll("Æ", "AE")
    .replace(/[’‘]/g, "'").replace(/[–—]/g, "-").replace(/\u00a0/g, " ");
}

export async function cardImage(person: Contact, compatibility = false, batch = false, profile?: string) {
  const bytes = new TextEncoder().encode(qrPayload(person, compatibility, profile));
  if (bytes.length > 1000) throw new Error("Carte trop dense");
  const { default: { QrCode, QrSegment } } = await import("nayuki-qr-code-generator");
  const payload = QrSegment.makeBytes(Array.from(bytes));
  // ECI 26 signale UTF-8. Les QR entièrement ASCII restent lisibles sans ECI.
  const segments = bytes.some(byte => byte >= 128) ? [QrSegment.makeEci(26), payload] : [payload];
  const qr = QrCode.encodeSegments(segments, QrCode.Ecc.MEDIUM);
  const { renderCard } = await import("./renderCard");
  return renderCard(person, qr, batch, profile !== undefined);
}
