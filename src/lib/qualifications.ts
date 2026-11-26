import { personName } from "./peopleUpdate";

/** Reconnaît les blocs de la matrice mécanique / électrique BT / HTA. */
export function flattenQualificationMatrix(rows: string[][]): string[][] {
  const isHeader = (index: number) => {
    const row = rows[index] ?? [];
    const groups = rows[index + 1]?.map(personName) ?? [];
    return personName(row[0] ?? "") === "nom" &&
      personName(row[1] ?? "") === "mecanique" &&
      groups.includes("bt") && groups.includes("hta");
  };
  if (!rows.some((_, index) => isHeader(index))) return rows;
  const result: string[][] = [];
  for (let index = 0; index < rows.length; index += 1) {
    if (!isHeader(index)) {
      result.push(rows[index]);
      continue;
    }
    if (result.some((row) => row[1] === "Habilitation : Mécanique")) {
      result.push([], [], []);
    } else {
      const groups = rows[index + 1];
      const labels = rows[index + 2] ?? [];
      let group = "";
      const electrical = Array.from({ length: Math.max(groups.length, labels.length) - 2 }, (_, offset) => {
        const column = offset + 2;
        if (groups[column]?.trim()) group = groups[column].trim();
        return `Habilitation : ${group} · ${labels[column]?.trim() || `Colonne ${column + 1}`}`;
      });
      result.push([], [], ["Nom", "Habilitation : Mécanique", ...electrical]);
    }
    index += 2;
  }
  return result;
}

export function qualificationColumnLabel(header: string): string | undefined {
  return header.match(/^habilitation\s*:\s*(.+)$/i)?.[1].trim() || undefined;
}
