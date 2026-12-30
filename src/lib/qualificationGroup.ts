export function qualificationGroup(label: string) {
  const normalized = label.trim().normalize("NFD").replace(/\p{M}/gu, "").toUpperCase();
  if (normalized === "MECANIQUE") return "Mécanique";
  if (/^BT\b/.test(normalized)) return "Électrique · BT";
  if (/^HTA\b/.test(normalized)) return "Électrique · HTA";
  return "Autres";
}
