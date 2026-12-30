import type { OrgNode } from "../types/orgchart";
import { indexPeople, personEmail, personName } from "./peopleUpdate";

export function matchPortraitFiles<T extends { name: string; size: number; type: string }>(nodes: OrgNode[], files: T[]) {
  const emails = indexPeople(nodes, (node) => personEmail(node.data.email));
  const names = indexPeople(nodes, (node) => personName(node.data.name));
  const ids = indexPeople(nodes, (node) => node.id);
  const index = new Map<string, { node: OrgNode; file: T }>();
  const duplicates = new Set<string>();
  const warnings: string[] = [];
  for (const file of files) {
    const stem = file.name.replace(/\.[^.]+$/, "");
    if (!/^image\/(png|jpe?g|webp|avif)$/i.test(file.type) || file.size > 10 * 1024 * 1024) {
      warnings.push(`${file.name} : format non pris en charge ou fichier supérieur à 10 Mo.`);
      continue;
    }
    const matches = ids.get(stem) ?? (stem.includes("@") ? emails.get(personEmail(stem)) : names.get(personName(stem)));
    if (matches?.length !== 1) {
      warnings.push(`${file.name} : ${matches?.length ? "plusieurs correspondances" : "aucune correspondance"}.`);
      continue;
    }
    const node = matches[0];
    if (index.has(node.id)) duplicates.add(node.id);
    index.set(node.id, { node, file });
  }
  for (const id of duplicates) {
    warnings.push(`${index.get(id)?.node.data.name} : plusieurs portraits proposés.`);
    index.delete(id);
  }
  return { matches: [...index.values()], warnings };
}

export async function readPortrait(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  try {
    const ratio = Math.min(1, 320 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
    canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas indisponible.");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/webp", 0.85);
  } finally {
    bitmap.close();
  }
}
