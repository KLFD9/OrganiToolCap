import { describe, expect, it } from "vitest";
import { createEmptyChart } from "../templates/blank";
import type { OrgNode } from "../types/orgchart";
import { importPeopleCsv } from "./csvImport";
import { applyPeopleUpdate, planPeopleUpdate } from "./peopleUpdate";
import { buildPeopleCsv } from "./csvExport";

function member(id: string, name: string, email?: string): OrgNode {
  return { id, position: { x: 140, y: 220 }, data: { name, email, role: "Poste historique", avatarUrl: "data:image/png;base64,AAAA" }, styleOverride: { accentColor: "#123456" } };
}

describe("mise à jour depuis un tableur", () => {
  it("actualise séparément les copies d’une personne, même sans e-mail", () => {
    const file = createEmptyChart();
    file.nodes = [member("a", "Alex"), member("copy-a", "Alex")];
    const rows = buildPeopleCsv(file.nodes, [], true).replace("Poste historique", "Nouveau poste");
    const incoming = importPeopleCsv(rows);
    const plan = planPeopleUpdate(file, incoming);
    const result = applyPeopleUpdate(file, plan, new Set(plan.updates.map((row) => row.id)));
    expect(plan.ignored).toBe(0);
    expect(plan.unchanged).toBe(1);
    expect(result.nodes[0].data.role).toBe("Nouveau poste");
    expect(result.nodes[1]).toBe(file.nodes[1]);
    expect(result.nodes[0].position).toBe(file.nodes[0].position);
  });

  it("reconnaît les fiches malgré le changement de nom et d’e-mail", () => {
    const file = createEmptyChart();
    file.nodes = [member("a", "Alex", "old@example.test")];
    const incoming = importPeopleCsv("Nom;Email;Identifiant\nNouveau nom;new@example.test;a");
    const plan = planPeopleUpdate(file, incoming);
    expect(plan.arrivals).toHaveLength(0);
    expect(plan.updates[0].patch).toEqual({ name: "Nouveau nom", email: "new@example.test" });
  });

  it("ignore les identifiants inconnus, répétés et les lignes visant la même fiche", () => {
    const file = createEmptyChart();
    file.nodes = [member("a", "Alex", "alex@example.test")];
    for (const csv of [
      "Nom;Email;Identifiant\nAlex;alex@example.test;inconnu",
      "Nom;Email;Identifiant\nAlex;alex@example.test;a\nAlex;autre@example.test;a",
      "Nom;Email;Identifiant\nAlex;alex@example.test;a\nAlex;alex@example.test;",
    ]) {
      const incoming = importPeopleCsv(csv);
      const plan = planPeopleUpdate(file, incoming);
      expect(plan.updates).toHaveLength(0);
      expect(plan.arrivals).toHaveLength(0);
      expect(plan.ignored).toBe(incoming.nodes.length);
    }
  });

  it("prévisualise l’effacement et le détachement sans toucher aux colonnes absentes ni aux liens fonctionnels", () => {
    const file = createEmptyChart();
    file.nodes = [member("a", "Alex", "alex@example.test"), member("b", "Camille")];
    file.edges = [{ id: "h", source: "b", target: "a" }, { id: "d", source: "b", target: "a", kind: "dotted" }];
    const incoming = importPeopleCsv("Nom;Identifiant;Poste;Responsable\nAlex;a;;");
    const plan = planPeopleUpdate(file, incoming, true);
    expect(plan.updates[0].changes).toContainEqual({ label: "Poste", before: "Poste historique", after: "Effacer" });
    expect(plan.updates[0].changes).toContainEqual({ label: "Responsable", before: "Camille", after: "Aucun responsable" });
    const result = applyPeopleUpdate(file, plan, new Set([incoming.nodes[0].id]));
    expect(result.nodes[0].data.role).toBeUndefined();
    expect(result.nodes[0].data.email).toBe("alex@example.test");
    expect(result.edges).toEqual([file.edges[1]]);
    expect(planPeopleUpdate(file, incoming).updates).toHaveLength(0);
  });

  it("ne détache pas une fiche sur une référence de responsable invalide", () => {
    const file = createEmptyChart();
    file.nodes = [member("a", "Alex"), member("b", "Camille")];
    file.edges = [{ id: "h", source: "b", target: "a" }];
    for (const reference of ["a", "inconnu"]) {
      const incoming = importPeopleCsv(`Nom;Identifiant;Identifiant responsable\nAlex;a;${reference}`);
      const plan = planPeopleUpdate(file, incoming, true);
      expect(plan.updates.every((row) => !row.detachManager)).toBe(true);
      expect(applyPeopleUpdate(file, plan, new Set([incoming.nodes[0].id])).edges).toBe(file.edges);
    }
  });

  it("résout le responsable par identifiant dans un fichier partiel avec homonymes", () => {
    const file = createEmptyChart();
    file.nodes = [member("a", "Alex"), member("b", "Camille"), member("c", "Camille")];
    const incoming = importPeopleCsv("Nom;Identifiant;Identifiant responsable\nAlex;a;c");
    const plan = planPeopleUpdate(file, incoming);
    expect(plan.warnings).toEqual([]);
    const result = applyPeopleUpdate(file, plan, new Set([incoming.nodes[0].id]));
    expect(result.edges[0]).toMatchObject({ source: "c", target: "a" });
  });

  it("conserve les liens si une nouvelle personne responsable n’est pas sélectionnée", () => {
    const file = createEmptyChart();
    file.nodes = [member("a", "Alex", "alex@example.test")];
    const incoming = importPeopleCsv("Nom;Email;Responsable\nAlex;alex@example.test;camille@example.test\nCamille;camille@example.test;");
    const plan = planPeopleUpdate(file, incoming);
    const result = applyPeopleUpdate(file, plan, new Set([incoming.nodes[0].id]));
    expect(result.skipped).toEqual(["Alex"]);
    expect(result.edges).toBe(file.edges);
    expect(result.nodes).toBe(file.nodes);
  });

  it("préserve cartographie, champs vides, portraits, liens fonctionnels et absents", () => {
    const file = createEmptyChart();
    const old = member("1", "Camille", "camille@example.test");
    const missing = member("2", "Morgan", "morgan@example.test");
    file.nodes = [old, missing];
    file.edges = [{ id: "d", source: "2", target: "1", kind: "dotted" }];
    const csv = importPeopleCsv("Nom;E-mail;Poste;Pôle;Responsable\nCamille;CAMILLE@example.test;;Produit;jo@example.test\nJo;jo@example.test;Direction;;");
    const plan = planPeopleUpdate(file, csv);
    expect(plan.missing).toEqual(["Morgan"]);
    let next = 0;
    const updated = applyPeopleUpdate(file, plan, new Set(csv.nodes.map((node) => node.id)), () => `new-${++next}`);
    expect(updated.nodes[0]).toEqual({ ...old, data: { ...old.data, department: "Produit" } });
    expect(updated.nodes[1]).toBe(missing);
    expect(updated.nodes[2].position.x).toBeLessThan(file.frames![0].position.x);
    expect(updated.edges).toContainEqual(file.edges[0]);
    expect(updated.edges).toContainEqual({ id: "new-2", source: "new-1", target: "1", kind: "hierarchy" });
    expect(file.nodes).toHaveLength(2);
  });

  it("n'applique aucun rapprochement ambigu ni responsable homonyme", () => {
    const file = createEmptyChart();
    file.nodes = [
      member("1", "Camille", "camille@example.test"),
      member("2", "Jo", "jo@example.test"),
      member("3", "Jo", "autre-jo@example.test"),
      member("4", "Alex", "alex@example.test"),
    ];
    const csv = importPeopleCsv("Nom;E-mail;Responsable\nCamille;camille@example.test;Jo\nJo;jo@example.test;\nJo;autre-jo@example.test;\nAlex;nouveau@example.test;");
    const plan = planPeopleUpdate(file, csv);
    expect(plan.updates).toHaveLength(0);
    expect(plan.arrivals).toHaveLength(0);
    expect(plan.missing).toHaveLength(0);
    expect(plan.warnings.some((warning) => warning.includes("identité"))).toBe(true);
  });

  it("retrouve par e-mail un responsable existant absent d’un fichier partiel", () => {
    const file = createEmptyChart();
    file.nodes = [member("1", "Camille", "camille@example.test"), member("2", "Jo", "jo@example.test")];
    const csv = importPeopleCsv("Nom;E-mail;Responsable\nCamille;camille@example.test;JO@example.test");
    const plan = planPeopleUpdate(file, csv);
    const result = applyPeopleUpdate(file, plan, new Set(["import-1"]));
    expect(result.edges[0]).toMatchObject({ source: "2", target: "1" });
    expect(plan.warnings).toEqual([]);
    expect(plan.missing).toEqual(["Jo"]);
  });

  it("contrôle ensemble les rattachements qui inversent une partie de l’arbre", () => {
    const file = createEmptyChart();
    file.nodes = [
      member("a", "A", "a@example.test"),
      member("b", "B", "b@example.test"),
      member("c", "C", "c@example.test"),
    ];
    file.edges = [{ id: "h", source: "a", target: "b" }];
    const csv = importPeopleCsv("Nom;E-mail;Responsable\nA;a@example.test;B\nB;b@example.test;C\nC;c@example.test;");
    const result = applyPeopleUpdate(file, planPeopleUpdate(file, csv), new Set(["import-1", "import-2"]));
    expect(result.skipped).toEqual([]);
    expect(result.edges.map(({ source, target }) => [source, target])).toEqual([["b", "a"], ["c", "b"]]);
  });

  it("garde le responsable historique si le nouveau lien créerait un cycle", () => {
    const file = createEmptyChart();
    file.nodes = [member("1", "Camille", "camille@example.test"), member("2", "Jo", "jo@example.test")];
    file.edges = [{ id: "h", source: "1", target: "2" }];
    const csv = importPeopleCsv("Nom;E-mail;Responsable\nCamille;camille@example.test;Jo\nJo;jo@example.test;");
    const plan = planPeopleUpdate(file, csv);
    const result = applyPeopleUpdate(file, plan, new Set(["import-1"]));
    expect(result.edges).toBe(file.edges);
    expect(result.skipped).toEqual(["Camille"]);
  });
});
