import { describe, expect, it } from "vitest";
import { CsvFormatError, importPeopleRows } from "./csvImport";
import { preparePeopleCsv, preparePeopleSheet } from "./peopleTable";

describe("préparation commune des tableurs", () => {
  it.each([";", ",", "\t"])("détecte le séparateur %j malgré un préambule et des champs cités", (delimiter) => {
    const sheet = preparePeopleCsv(`\uFEFFExport RH\n\nNom${delimiter}Email${delimiter}Poste\n"Alex; Exemple"${delimiter}alex@example.test${delimiter}Marketing`);
    expect(sheet.suggestedHeaderRow).toBe(2);
    expect(sheet.suggestedMapping).toEqual({ name: 0, email: 1, role: 2 });
    const result = importPeopleRows(sheet.rows, sheet.suggestedMapping, sheet.suggestedHeaderRow);
    expect(result.nodes[0].data.name).toBe("Alex; Exemple");
    expect(result.sourceLines?.[result.nodes[0].id]).toBe(4);
  });

  it("trouve un en-tête au-delà des douze premières lignes", () => {
    const sheet = preparePeopleSheet("Équipe", [...Array.from({ length: 20 }, () => ["Préambule"]), ["Nom", "Identifiant"], ["Alex", "a"]]);
    expect(sheet.suggestedHeaderRow).toBe(20);
    expect(sheet.suggestedMapping).toEqual({ name: 0, id: 1 });
  });

  it("laisse corriger un en-tête inconnu et refuse un fichier vide", () => {
    expect(preparePeopleCsv("Salarié;Courriel pro\nAlex;alex@example.test").rows).toHaveLength(2);
    expect(() => preparePeopleCsv("\uFEFF \n")).toThrow(CsvFormatError);
  });
});
