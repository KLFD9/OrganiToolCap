import type { OrgNode } from "../types/orgchart";
import { entityLabel } from "./capBrand";
import { cardFilename, cardImage, vCard, type Contact } from "./contactCard";

export function entityName(person: Contact) {
  return entityLabel(person.entity) || "Sans entité";
}

export function groupDirectory(rows: Contact[]) {
  const groups = new Map<string, Contact[]>();
  for (const row of rows) {
    const key = entityName(row);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(row);
  }
  return [...groups].sort(([a], [b]) => a.localeCompare(b, "fr"));
}

export function reviewContacts<T extends Contact>(rows: T[]) {
  const counts = new Map<string, number>();
  const address = (row: Contact) => row.email.trim().toLowerCase();
  for (const row of rows) {
    const email = address(row);
    if (email) counts.set(email, (counts.get(email) || 0) + 1);
  }
  return new Map(rows.map(row => {
    const issues = [];
    if (!row.name.trim() || row.name.trim() === "Nouveau membre") issues.push("Nom à compléter");
    if (!row.phone.trim() && !address(row)) issues.push("Coordonnées absentes");
    if ((counts.get(address(row)) || 0) > 1) issues.push("E-mail partagé");
    if (!row.entity?.trim()) issues.push("Entité absente");
    return [row, issues];
  }));
}

export async function buildCardBatch(rows: Contact[], progress: (count: number) => void, signal: AbortSignal, compatibility = false) {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  const date = new Date();
  for (const [i, row] of rows.entries()) {
    signal.throwIfAborted();
    const name = cardFilename(row.name, date);
    const path = String(i + 1).padStart(3, "0") + "-" + name + "/" + name;
    const image = await cardImage(row, compatibility, true);
    const extension = image.startsWith("data:image/jpeg") ? ".jpg" : ".png";
    zip.file(path + extension, Uint8Array.from(atob(image.split(",")[1]), c => c.charCodeAt(0)));
    zip.file(path + ".vcf", vCard(row));
    progress(i + 1);
    await new Promise(resolve => setTimeout(resolve, 0));
  }
  signal.throwIfAborted();
  return zip.generateAsync({ type: "blob" });
}

export function changedCardIds(before: OrgNode[], after: OrgNode[]) {
  const prior = new Map(before.map(node => [node.id, node.data]));
  const fields = ["name", "role", "department", "phone", "email", "entity"] as const;
  return new Set(after.filter(({ id, data }) => {
    const old = prior.get(id);
    return !old || fields.some(key => (old[key] ?? "").trim() !== (data[key] ?? "").trim());
  }).map(node => node.id));
}
