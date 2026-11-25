import { describe, expect, it } from "vitest";
import type { OrgNode } from "../types/orgchart";
import { matchPortraitFiles } from "./portraitImport";

const people: OrgNode[] = [
  { id: "c", position: { x: 0, y: 0 }, data: { name: "Camille Dûpré", email: "camille@example.test" } },
  { id: "j1", position: { x: 0, y: 0 }, data: { name: "Jo" } },
  { id: "j2", position: { x: 0, y: 0 }, data: { name: "Jo" } },
];
const file = (name: string, type = "image/png") => ({ name, type, size: 100 });

describe("association locale des portraits", () => {
  it("rapproche un e-mail unique et signale les homonymes", () => {
    const result = matchPortraitFiles(people, [file("CAMILLE@EXAMPLE.TEST.png"), file("Jo.png")]);
    expect(result.matches.map(({ node }) => node.id)).toEqual(["c"]);
    expect(result.warnings).toEqual(["Jo.png : plusieurs correspondances."]);
  });

  it("n'importe aucun des portraits concurrents et refuse les SVG", () => {
    const result = matchPortraitFiles(people, [file("c.png"), file("Camille Dupre.png"), file("j1.svg", "image/svg+xml")]);
    expect(result.matches).toHaveLength(0);
    expect(result.warnings).toHaveLength(2);
  });
});
