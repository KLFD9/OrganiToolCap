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
    "ORG:" + escapeField(person.entity?.trim() || "CAP") + (person.department.trim() ? ";" + escapeField(person.department) : ""),
    person.phone.trim() && "TEL;TYPE=WORK,VOICE:" + escapeField(person.phone),
    person.email.trim() && "EMAIL;TYPE=INTERNET,WORK:" + escapeField(person.email),
    "END:VCARD",
  ].filter(Boolean).join("\r\n") + "\r\n";
}

export function cardFilename(name: string, date: Date) {
  const day = [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
  return "CAP-" + name.trim().replace(/[^\p{L}\d-]+/gu, "-").slice(0, 90) + "-" + day;
}

export async function contactKit(filename: string, data: string, image: string) {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  zip.file(filename + ".png", image.split(",")[1], { base64: true });
  zip.file(filename + ".vcf", data);
  zip.file("Mode-emploi.txt", [
    "CAP — Votre carte de visite",
    "Enregistrez le PNG dans vos photos et ajoutez-le aux favoris.",
    "Présentez le QR en rendez-vous. À distance, envoyez le fichier VCF.",
    "Pour une correction, demandez une nouvelle carte et retirez l’ancienne de vos favoris.",
    "Cette carte ne constitue pas un justificatif d’habilitation.",
  ].join("\r\n"));
  return zip.generateAsync({ type: "blob" });
}

export async function cardImage(person: Contact, date = new Date()) {
  const { default: createQR } = await import("qrcode-generator");
  const qr = createQR(0, "M");
  // Le mode Byte de la bibliothèque lit l'octet faible de chaque caractère.
  const bytes = new TextEncoder().encode(vCard(person));
  if (bytes.length > 1000) throw new Error("Carte trop dense");
  qr.addData(String.fromCharCode(...bytes), "Byte");
  qr.make();
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1560;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#472F74";
  ctx.fillRect(0, 0, 1080, 1560);
  ctx.fillStyle = "#fff";
  ctx.font = "bold 46px Arial";
  ctx.fillText(person.entity?.trim() || "CAP", 60, 75, 710);
  ctx.font = "32px Arial";
  ctx.textAlign = "right";
  ctx.fillText(date.toLocaleDateString("fr-FR"), 1020, 70);
  ctx.translate(0, 110);
  ctx.textAlign = "center";
  ctx.font = "bold 62px Arial";
  ctx.fillText(person.name, 540, 115, 920);
  ctx.font = "38px Arial";
  ctx.fillText([person.role, person.department].filter(Boolean).join(" · "), 540, 185, 920);
  ctx.fillRect(60, 240, 960, 960);
  const count = qr.getModuleCount();
  const size = Math.floor(960 / (count + 8));
  const offset = Math.floor((960 - size * count) / 2);
  ctx.fillStyle = "#14111c";
  for (let y = 0; y < count; y++) {
    for (let x = 0; x < count; x++) {
      if (qr.isDark(y, x)) ctx.fillRect(60 + offset + x * size, 240 + offset + y * size, size, size);
    }
  }
  ctx.fillStyle = "#fff";
  ctx.font = "bold 48px Arial";
  ctx.fillText(person.phone, 540, person.email ? 1295 : 1325, 920);
  ctx.font = "40px Arial";
  ctx.fillText(person.email, 540, person.phone ? 1365 : 1325, 920);
  return canvas.toDataURL("image/png");
}
