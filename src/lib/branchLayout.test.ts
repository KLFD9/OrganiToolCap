import { DEFAULT_PAGE } from "./readability";
import { frameSizePx } from "./frames";
import { expect, it } from "vitest";
import { glassCapTheme } from "../templates/themes";
import { planBranch } from "./branchLayout";

const chart = {
  nodes: ["a", "b", "c"].map((id, i) => ({ id, data: { name: id }, position: { x: 100 + i * 500, y: 80 } })),
  edges: [{ id: "ab", source: "a", target: "b" }, { id: "ac", source: "a", target: "c", kind: "dotted" as const }],
  frames: [], collapsedNodeIds: [], theme: glassCapTheme,
};
it("anchors the manager, ignores dotted links and refuses collisions", () => {
  const plan = planBranch(chart, "a");
  if (typeof plan === "string") throw Error(plan);
  expect(plan).toHaveLength(1);
  expect(plan[0].id).toBe("b");
  expect(plan[0].position.x).toBe(100);
  expect(plan[0].position.y).toBeGreaterThan(80);
  const nodes = chart.nodes.map(n => n.id === "c" ? { ...n, position: plan[0].position } : n);
  expect(planBranch({ ...chart, nodes }, "a")).toMatch(/autre carte/);
  expect(planBranch({ ...chart, collapsedNodeIds: ["a"] }, "a")).toMatch(/Dépliez/);
});

it("keeps all members on their original page", () => {
  const frames = [{ id: "p", name: "Page", position: { x: 0, y: 0 }, page: DEFAULT_PAGE }];
  const { width, height } = frameSizePx(DEFAULT_PAGE);
  const split = chart.nodes.map(n => n.id === "b" ? { ...n, position: { x: width + 10, y: 80 } } : n);
  expect(planBranch({ ...chart, frames, nodes: split }, "a")).toMatch(/plusieurs pages/);
  const bottom = chart.nodes.map(n => ({ ...n, position: { ...n.position, y: height - 100 } }));
  expect(planBranch({ ...chart, frames, nodes: bottom }, "a")).toMatch(/insuffisant/);
});
