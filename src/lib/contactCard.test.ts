import { describe, expect, it, vi } from "vitest";
import JSZip from "jszip";
import { qrPayload, cardFilename, contactKit, matchesPhone, vCard, cardImage } from "./contactCard";
import { directoryPdf } from "./directoryPdf";
import { PDFDocument } from "pdf-lib";

const person = { name: "Chloé, Martin", role: "A;B\nNOTE:texte", department: "RH", email: "", phone: "01 23 45 67 89", qualifications: "secret" };

describe("Diffusion des contacts", () => {
  it("ignore les séparateurs sans confondre texte et téléphone", () => {
    expect(matchesPhone(person.phone, "0123-45")).toBe(true);
    expect(matchesPhone(person.phone, "RH 01")).toBe(false);
    expect(matchesPhone(person.phone, "+")).toBe(false);
  });
  it("échappe les données et exclut les champs privés ou vides", () => {
    const data = vCard(person);
    expect(data).toContain("FN:Chloé\\, Martin\r\n");
    expect(data).toContain("TITLE:A\\;B\\nNOTE:texte");
    expect(data).not.toMatch(/secret|EMAIL/);
    expect(vCard({ ...person, phone: "" })).not.toContain("TEL;");
    expect(() => vCard({ ...person, name: " " })).toThrow();
  });
  it("prépare un kit individuel daté sans données internes", async () => {
    const filename = cardFilename("Chloé / Martin", new Date(2026, 0, 9));
    expect(filename).toBe("CAP-Chloé-Martin-2026-01-09");
    const data = vCard({ ...person, department: "", phone: "" });
    expect(data).toContain("ORG:CAP\r\n");
    expect(data).not.toMatch(/secret|RH|TEL;/);
    const kit = await contactKit(filename, data, "data:image/png;base64,QUJD");
    const zip = await JSZip.loadAsync(await kit.arrayBuffer());
    expect(Object.keys(zip.files)).toHaveLength(3);
    expect(await zip.file(filename + ".vcf")!.async("string")).toBe(data);
    expect(await zip.file(filename + ".png")!.async("string")).toBe("ABC");
  });

  it("préserve les accents par défaut et fournit un QR latin de secours", () => {
    const row = { ...person, name: "Chloé D’Œuilly", entity: "CAP Générateur", role: "Études" };
    expect(qrPayload(row)).toBe(vCard(row));
    expect(qrPayload(row, true)).toContain("FN:Chloe D'OEuilly");
    expect(qrPayload(row, true)).toContain("ORG:CAP Generateur");
    expect(vCard(row)).toContain("FN:Chloé D’Œuilly");
  });

  it("signale explicitement UTF-8 aux scanners et omet ECI pour le QR ASCII", async () => {
    const { default: { QrSegment } } = await import("nayuki-qr-code-generator");
    const eci = vi.spyOn(QrSegment, "makeEci");
    const render = vi.spyOn(await import("./renderCard"), "renderCard").mockResolvedValue("image");
    try {
      await cardImage(person);
      expect(eci).toHaveBeenCalledWith(26);
      await cardImage(person, true);
      expect(eci).toHaveBeenCalledTimes(1);
      await cardImage(person, false, false, "https://exemple.fr/contact");
      expect(render).toHaveBeenLastCalledWith(person, expect.anything(), false, true);
      expect(eci).toHaveBeenCalledTimes(1);
    } finally {
      eci.mockRestore();
      render.mockRestore();
    }
  });

  it("limite la densité du QR sans bloquer la vCard", async () => {
    const long = { ...person, name: "É".repeat(600) };
    await expect(cardImage(long)).rejects.toThrow("dense");
    expect(vCard(long)).toContain(long.name);
  });
  it("pagine le PDF et conserve ses métadonnées", async () => {
    const pdf = directoryPdf(Array(32).fill({ ...person, role: "Direction" }), "Société Horizon");
    const result = await PDFDocument.load(pdf.output("arraybuffer"));
    expect(result.getPageCount()).toBe(3);
    expect(result.getTitle()).toBe("Annuaire téléphonique");
    expect(result.getSubject()).toBe("Société Horizon");
  });
});

it("encode uniquement le lien de la fiche et refuse les liens invalides sans repli sur le contact", () => {
  expect(qrPayload(person, true, " https://exemple.fr/élise ")).toBe("https://exemple.fr/%C3%A9lise");
  for (const url of ["", "http://exemple.fr", "https://a:b@exemple.fr", "https://exemple.fr/a b", "https://exemple.fr/" + "a".repeat(1000)]) {
    expect(() => qrPayload(person, false, url)).toThrow();
  }
  expect(qrPayload(person)).toContain("BEGIN:VCARD");
});

it("distingue le guide du kit lié de la carte autonome", async () => {
  const kit = await contactKit("fiche", vCard(person), "data:image/png;base64,QUJD", true);
  const zip = await JSZip.loadAsync(await kit.arrayBuffer());
  expect(await zip.file("Mode-emploi.txt")!.async("string")).toContain("connexion");
  expect(await zip.file("fiche.vcf")!.async("string")).toBe(vCard(person));
});
