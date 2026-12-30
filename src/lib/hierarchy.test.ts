import { describe, expect, it } from "vitest";
import { computeCanvasHiddenNodeIds, directionRoots, buildChildrenMap, computeDescendants, computeDescendantCounts, computeHiddenNodeIds, revealNodeInCollapsedBranches } from "./hierarchy";
import type { OrgEdge, OrgNode } from "../types/orgchart";

// Arbre : a → (b, c) ; b → (d, e) ; d → f
const edges: OrgEdge[] = [
  { id: "1", source: "a", target: "b" },
  { id: "2", source: "a", target: "c" },
  { id: "3", source: "b", target: "d" },
  { id: "4", source: "b", target: "e" },
  { id: "5", source: "d", target: "f" },
];

describe("buildChildrenMap", () => {
  it("regroupe les subordonnés directs par responsable", () => {
    const map = buildChildrenMap(edges);
    expect(map.get("a")).toEqual(["b", "c"]);
    expect(map.get("b")).toEqual(["d", "e"]);
    expect(map.get("c")).toBeUndefined();
  });
});

describe("computeDescendants", () => {
  it("renvoie tous les descendants directs et indirects", () => {
    expect(computeDescendants(edges, "b")).toEqual(new Set(["d", "e", "f"]));
  });

  it("renvoie un ensemble vide pour une feuille", () => {
    expect(computeDescendants(edges, "f").size).toBe(0);
  });
});

describe("computeHiddenNodeIds", () => {
  it("masque les descendants de chaque branche repliée", () => {
    expect(computeHiddenNodeIds(["b"], edges)).toEqual(new Set(["d", "e", "f"]));
  });

  it("cumule plusieurs branches repliées", () => {
    expect(computeHiddenNodeIds(["b", "c"], edges)).toEqual(new Set(["d", "e", "f"]));
    expect(computeHiddenNodeIds(["d", "b"], edges)).toEqual(new Set(["d", "e", "f"]));
  });

  it("ne masque rien sans branche repliée", () => {
    expect(computeHiddenNodeIds([], edges).size).toBe(0);
  });

  it("le nœud replié reste visible (seule sa descendance est masquée)", () => {
    expect(computeHiddenNodeIds(["a"], edges).has("a")).toBe(false);
  });
});

describe("revealNodeInCollapsedBranches", () => {
  it("ouvre tous les ancêtres repliés qui masquent le membre ciblé", () => {
    expect(revealNodeInCollapsedBranches(["a", "b", "c"], edges, "f")).toEqual(["c"]);
  });

  it("conserve les branches repliées sans rapport avec le membre", () => {
    expect(revealNodeInCollapsedBranches(["b", "c"], edges, "c")).toEqual(["b", "c"]);
  });
});

describe("computeDescendantCounts", () => {
  it("compte l'équipe totale de chaque responsable", () => {
    const counts = computeDescendantCounts(edges);
    expect(counts.get("a")).toBe(5);
    expect(counts.get("b")).toBe(3);
    expect(counts.get("d")).toBe(1);
    expect(counts.get("f") ?? 0).toBe(0);
  });

  it("survit à un cycle dans un fichier malformé", () => {
    const cyclic: OrgEdge[] = [
      { id: "1", source: "x", target: "y" },
      { id: "2", source: "y", target: "x" },
    ];
    const counts = computeDescendantCounts(cyclic);
    expect(counts.get("x")).toBeGreaterThanOrEqual(1);
  });
});

const people = ["a", "b", "c", "d", "e", "f"].map(
  (id): OrgNode => ({ id, data: { name: id }, position: { x: 0, y: 0 } })
);
const functional: OrgEdge = { id: "functional", source: "b", target: "c", kind: "dotted" };

describe("vue d’équipe et direction", () => {
  it("ignore les replis des ancêtres et de la racine de la vue, respecte les autres et ignore les pointillés", () => {
    expect(computeCanvasHiddenNodeIds(people, [...edges, functional], ["a", "b", "d"], "b"))
      .toEqual(new Set(["a", "c", "f"]));
    expect(computeCanvasHiddenNodeIds(people, edges, ["a", "b", "d"], null))
      .toEqual(new Set(["b", "c", "d", "e", "f"]));
  });

  it("propose les équipes directement sous la direction générale", () => {
    expect(directionRoots(people, [...edges, functional]).map((node) => node.id)).toEqual(["b"]);
  });

  it("propose les responsables racines d’une forêt, hors membres isolés", () => {
    expect(directionRoots(people, [
      { id: "ab", source: "a", target: "b" },
      { id: "cd", source: "c", target: "d" },
      functional,
    ]).map((node) => node.id)).toEqual(["a", "c"]);
  });
});
