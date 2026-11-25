import { describe, expect, it } from "vitest";
import { createEmptyChart } from "../templates/blank";
import type { OrgNode } from "../types/orgchart";
import { importPeopleCsv } from "./csvImport";
import { applyPeopleUpdate, planPeopleUpdate } from "./peopleUpdate";

function member(id: string, name: string, email?: string): OrgNode {
  return { id, position: { x: 140, y: 220 }, data: { name, email, role: "Poste historique", avatarUrl: "data:image/png;base64,AAAA" }, styleOverride: { accentColor: "#123456" } };
}

describe("mise à jour depuis un tableur", () => {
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
