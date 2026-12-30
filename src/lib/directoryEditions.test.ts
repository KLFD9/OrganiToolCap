import { marks, whiteMark } from "./brandMarks";
import { capBrand, entityLabel } from "./capBrand";
import { describe, expect, it, vi } from "vitest";
import JSZip from "jszip";
import { importPeopleCsv } from "./csvImport";
import { buildPeopleCsv } from "./csvExport";
import { changedCardIds, buildCardBatch, groupDirectory, reviewContacts } from "./directoryEditions";
import { directoryPdf } from "./directoryPdf";
import * as cards from "./contactCard";

const contact = { name: "Claire Martin", role: "Technicienne", entity: "CAP Rental", department: "Atelier", email: "claire@example.test", phone: "" };

describe("Éditions CAP", () => {
  it("corrige le libellé historique sans modifier les noms libres", () => {
    expect(entityLabel("CAP Generator")).toBe("CAP Générateur");
    expect(capBrand("cap generateur").accent).toBe("#F3921A");
    expect(capBrand("CAP Rental").logo).toBe("rental");
    expect(capBrand("CAP Tableau Distribution (TND)").logo).toBe("td");
    expect(capBrand("CAP Marine Power").logo).not.toBe(capBrand("CAP Engine Power").logo);
    expect(entityLabel("CAP Generator International")).toBe("CAP Generator International");
    expect(cards.vCard({ ...contact, entity: "CAP Generator" })).toContain("ORG:CAP Générateur");
  });

  it("cible les nouvelles cartes et les modifications visibles, sans compter les déplacements", () => {
    const node = { id: "1", data: contact, position: { x: 0, y: 0 } };
    expect(changedCardIds([node], [{ ...node, position: { x: 100, y: 0 } }]).size).toBe(0);
    expect([...changedCardIds([node], [{ ...node, data: { ...contact, phone: "0102" } }, { ...node, id: "2" }])]).toEqual(["1", "2"]);
  });

  it("conserve l’entité distincte du pôle à l’aller-retour CSV", () => {
    const { nodes } = importPeopleCsv("Nom;Filiale;Service\nClaire Martin;CAP Rental;Atelier");
    for (const ids of [false, true]) {
      const row = importPeopleCsv(buildPeopleCsv(nodes, [], ids)).nodes[0];
      expect(row.data).toMatchObject({ entity: "CAP Rental", department: "Atelier" });
    }
  });

  it("ne fusionne pas deux entités ou deux homonymes", () => {
    const marine = { ...contact, entity: "CAP Marine Power", email: "CLAIRE@example.test" };
    const engine = { ...contact, entity: "CAP Engine Power" };
    const blank = { ...contact, entity: "", email: "" };
    expect(groupDirectory([engine, marine, blank])).toHaveLength(3);
    const review = reviewContacts([engine, marine, blank]);
    expect(review.get(marine)).toContain("E-mail partagé");
    expect(review.get(blank)).toEqual(["Coordonnées absentes", "Entité absente"]);
    expect(cards.vCard(marine)).toContain("ORG:CAP Marine Power;Atelier");
  });

  it("pagine 200 fiches courtes et commence chaque entité sur une feuille", () => {
    expect(directoryPdf(Array(200).fill(contact), "Groupe", true).getNumberOfPages()).toBe(10);
    const rows = [contact, { ...contact, entity: "CAP Générateur" }];
    expect(directoryPdf(rows, "Groupe", true).getNumberOfPages()).toBe(2);
  });

  it("isole les homonymes dans le ZIP et permet d’annuler le lot", async () => {
    const image = vi.spyOn(cards, "cardImage").mockResolvedValue("data:image/jpeg;base64,QUJD");
    try {
      const controller = new AbortController();
      const zip = await buildCardBatch([contact, contact], vi.fn(), controller.signal);
      const files = await JSZip.loadAsync(await zip.arrayBuffer());
      expect(files.file(/\.vcf$/)).toHaveLength(2);
      expect(files.file(/\.jpg$/)).toHaveLength(2);
      expect(image).toHaveBeenCalledWith(contact, false, true);
      controller.abort();
      await expect(buildCardBatch([contact], vi.fn(), controller.signal)).rejects.toThrow();
    } finally {
      image.mockRestore();
    }
  });
});

it("utilise les tracés fournis, blancs sur les cartes et vectoriels dans le PDF", () => {
  for (const [entity, logo] of [["Groupes électrogènes", "generateur"], ["MARINE POWER", "marine"], ["Rental Power", "rental"], ["Tableau Distribution", "td"], ["Services généraux", "byCap"]] as const) {
    expect(capBrand(entity).logo).toBe(logo);
    expect(decodeURIComponent(whiteMark(logo))).toBe("data:image/svg+xml," + marks[logo].replaceAll("#472F74", "#FFFFFF"));
    const pdf = directoryPdf([{ ...contact, entity, phone: "01 23 45 67 89" }], "").output();
    expect(pdf).not.toContain("/Subtype /Image");
    expect(pdf).toContain("tel:0123456789");
    expect(pdf).toContain("mailto:claire@example.test");
  }
});
it("n’ajoute aucun lien aux coordonnées vides ou invalides", () => {
  expect(directoryPdf([{ ...contact, email: "aucune" }], "").output()).not.toContain("/URI");
});
