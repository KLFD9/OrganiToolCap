import { expect, it } from "vitest";
import { filterReview } from "./reviewFilter";

it("conserve et compte les sélections masquées, y compris les arrivées", () => {
  const groups = [
    { title: "Modifications", rows: [{ id: "a", fields: ["Poste", "Téléphone"] }, { id: "b", fields: ["Poste"] }] },
    { title: "Arrivées", rows: [{ id: "c" }] },
  ];
  const selection = new Set(["a", "b", "c"]);
  const filtered = filterReview(groups, "Téléphone", selection);
  expect(filtered.fields).toEqual(["Poste", "Téléphone"]);
  expect(filtered.visible.flatMap(g => g.rows.map(r => r.id))).toEqual(["a"]);
  expect(filtered.hiddenCount).toBe(2);
  expect(filterReview(groups, "", selection).hiddenCount).toBe(0);
  expect(selection.size).toBe(3);
});
