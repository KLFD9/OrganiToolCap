import { expect, it } from "vitest";
import { importPeopleCsv, importPeopleRows } from "./csvImport";
import { preparePeopleSheet } from "./peopleTable";
import { planPeopleUpdate } from "./peopleUpdate";
import { qualificationColumnLabel } from "./qualifications";
import { cardQualifications } from "./nodeStyle";

it("rapproche les champs séparés même si le nom affiché a un autre ordre", () => {
  const current = { id: "a", position: { x: 0, y: 0 }, data: { name: "Le Gall Camille", givenName: "Camille", familyName: "Le Gall" } };
  const incoming = importPeopleCsv("Prénom;Nom;Poste\nCamille;Le Gall;Direction");
  expect(incoming.nodes[0].data).toMatchObject({ givenName: "Camille", familyName: "Le Gall" });
  const plan = planPeopleUpdate({ nodes: [current], edges: [] }, incoming, false, true);
  expect(plan.updates[0].patch.role).toBe("Direction");
  expect(plan.arrivals).toHaveLength(0);
});

it("importe les blocs répétés de la matrice et distingue les rôles BT et HTA", () => {
  const headers = [
    ["NOM", "MÉCANIQUE", "ÉLECTRIQUE"],
    ["", "", "BT", "", "HTA"],
    ["", "", "Exécutant", "Chargé travaux", "Exécutant"],
  ];
  const sheet = preparePeopleSheet("Matrice", [...headers, ["Alex", "0", "B1V", "BR", "H0V"], ...headers, ["Camille", "M0", "B2V"]]);
  const columns = Object.fromEntries(sheet.rows[sheet.suggestedHeaderRow].flatMap((header, index) => {
    const label = qualificationColumnLabel(header);
    return label ? [[index, label]] : [];
  }));
  const incoming = importPeopleRows(sheet.rows, sheet.suggestedMapping, sheet.suggestedHeaderRow, columns);
  expect(incoming.nodes.map((node) => node.data.name)).toEqual(["Alex", "Camille"]);
  expect(incoming.nodes[0].data.qualifications).toEqual([
    { label: "Mécanique", value: "0" },
    { label: "BT · Exécutant", value: "B1V" },
    { label: "BT · Chargé travaux", value: "BR" },
    { label: "HTA · Exécutant", value: "H0V" },
  ]);
  expect(cardQualifications(incoming.nodes[0], {})).toBe("Méc. : 0\nBT : B1V · BR\nHTA : H0V");
  const alex = { id: "alex", data: { name: "Alex", qualifications: [{ label: "Autre", value: "X" }] }, position: { x: 0, y: 0 } };
  const plan = planPeopleUpdate({ nodes: [alex], edges: [] }, incoming, false, true);
  expect(plan.updates[0].patch.qualifications).toContainEqual({ label: "Autre", value: "X" });
  expect(plan.ignored).toBe(1);
  expect(plan.arrivals).toHaveLength(0);
});
