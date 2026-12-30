import { describe, expect, it, vi } from "vitest";
import JSZip from "jszip";
import { importPeopleCsv } from "./csvImport";
import { buildPeopleCsv } from "./csvExport";
import { buildCardBatch, groupDirectory, reviewContacts } from "./directoryEditions";
import { directoryPdf } from "./directoryPdf";
import * as cards from "./contactCard";

const contact = { name: "Claire Martin", role: "Technicienne", entity: "CAP Rental", department: "Atelier", email: "claire@example.test", phone: "" };

describe("Éditions CAP", () => {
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
    const rows = [contact, { ...contact, entity: "CAP Generator" }];
    expect(directoryPdf(rows, "Groupe", true).getNumberOfPages()).toBe(2);
  });

  it("isole les homonymes dans le ZIP et permet d’annuler le lot", async () => {
    const image = vi.spyOn(cards, "cardImage").mockResolvedValue("data:image/png;base64,QUJD");
    try {
      const controller = new AbortController();
      const zip = await buildCardBatch([contact, contact], vi.fn(), controller.signal);
      const files = await JSZip.loadAsync(await zip.arrayBuffer());
      expect(files.file(/\.vcf$/)).toHaveLength(2);
      expect(files.file(/\.png$/)).toHaveLength(2);
      controller.abort();
      await expect(buildCardBatch([contact], vi.fn(), controller.signal)).rejects.toThrow();
    } finally {
      image.mockRestore();
    }
  });
});
