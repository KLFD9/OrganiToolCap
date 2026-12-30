import { matchesCommand } from "./chartSearch";
import { describe, expect, it } from "vitest";
import { buildChartSearchIndex, searchChart } from "./chartSearch";
import type { OrgFrame, OrgNode } from "../types/orgchart";

const pages: OrgFrame[] = [
  { id: "one", name: "Équipe commerciale", position: { x: 0, y: 0 }, page: { format: "a4", orientation: "landscape", margin: 10 } },
];
const members: OrgNode[] = [
  { id: "first", position: { x: 20, y: 20 }, data: { name: "Maëlle Martin", department: "Études", role: "Cheffe de pôle" } },
  { id: "second", position: { x: -1000, y: -1000 }, data: { name: "Maëlle Martin", department: "Finance" } },
];

describe("searchChart", () => {
  it("cherche plusieurs mots sans accents et affiche le contexte géométrique", () => {
    expect(searchChart("maelle etudes", buildChartSearchIndex(members, pages))).toEqual([
      { kind: "member", id: "first", label: "Maëlle Martin", context: "Cheffe de pôle · Études · Équipe commerciale" },
    ]);
    expect(searchChart("equipe", buildChartSearchIndex(members, pages))).toEqual([
      { kind: "page", id: "one", label: "Équipe commerciale", context: "Page 1" },
    ]);
  });

  it("préserve l’ordre des homonymes indépendamment des positions", () => {
    const ids = (nodes: OrgNode[]) => searchChart("martin", buildChartSearchIndex(nodes, pages)).map(({ id }) => id);
    expect(ids(members)).toEqual(["first", "second"]);
    expect(ids(members.map((member, index) => ({ ...member, position: members[1 - index].position })))).toEqual(["first", "second"]);
  });

  it("permet de retrouver la page implicite des anciens documents", () => {
    expect(searchChart("page 1", buildChartSearchIndex(members, []))).toEqual([{ kind: "page", id: null, label: "Page 1", context: "Page" }]);
    expect(searchChart("  ", buildChartSearchIndex(members, []))).toEqual([]);
  });
  it("retrouve les coordonnées sans les afficher dans les suggestions", () => {
    const data = { name: "Claire", phone: "01 23 45 67 89", entity: "CAP Generator", email: "claire@example.test" };
    const index = buildChartSearchIndex([{ ...members[0], data }], pages);
    for (const query of ["012345", "generateur claire", "claire@example.test"]) {
      expect(searchChart(query, index)[0].context).toBe("CAP Générateur · Équipe commerciale");
    }
  });

  it("place un nom exact avant un résultat trouvé dans le poste", () => {
    const contextual = { ...members[0], data: { name: "Camille", role: "Maëlle Martin" } };
    const index = buildChartSearchIndex([contextual, members[1]], pages);
    expect(searchChart("maelle martin", index).map(({ id }) => id)).toEqual(["second", "first"]);
  });

});

it("retrouve une commande par mots sans accents ni ordre imposé", () => {
  expect(matchesCommand("Exporter PDF et PowerPoint", "pdf EXP")).toBe(true);
  expect(matchesCommand("Changer de thème", "theme")).toBe(true);
  expect(matchesCommand("Annuaire", "annuaire excel")).toBe(false);
});
