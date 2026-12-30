export const capBrands = [
  { name: "CAP Générateur", accent: "#F3921A", logo: "generateur", aliases: ["cap generator", "generateur", "groupes electrogenes", "cap groupes electrogenes"] },
  { name: "CAP Engine Power", accent: "#28295E", logo: "engine", aliases: ["cap engine"] },
  { name: "CAP Marine Power", accent: "#3E92D0", logo: "marine", aliases: ["cap marine", "marine power"] },
  { name: "CAP Rental Power", accent: "#729A37", logo: "rental", aliases: ["cap rental", "rental power", "cap location"] },
  { name: "CAP T&D", accent: "#F2CC15", logo: "td", aliases: ["tableau distribution", "cap tableau distribution (tnd)", "cap tableau distribution", "cap t&d power", "t&d power", "tnd", "cap tnd"] },
] as const;

const key = (name: string) => name.normalize("NFD").replace(/\p{Diacritic}/gu, "").trim().toLowerCase().replace(/\s+/g, " ");

export function capBrand(entity = "") {
  const value = key(entity);
  if (["services generaux", "cap services generaux", "groupe cap", "by cap"].includes(value)) return { name: entity.trim(), accent: "#472F74", logo: "byCap" as const };
  return capBrands.find(b => key(b.name) === value || b.aliases.some(alias => alias === value))
    ?? { name: entity.trim() || "CAP", accent: "#472F74", logo: "group" as const };
}

// Corriger uniquement l'ancien libellé de Générateur, sans renommer les autres sociétés.
export function entityLabel(entity = "") {
  return capBrand(entity).logo === "generateur" ? "CAP Générateur" : entity.trim();
}
