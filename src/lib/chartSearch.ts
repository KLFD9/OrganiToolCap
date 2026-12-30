import { entityLabel } from "./capBrand";
import { computeFrameMembership } from "./frames";
import type { OrgFrame, OrgNode } from "../types/orgchart";

export type ChartSearchResult =
  | { kind: "member"; id: string; label: string; context: string }
  | { kind: "page"; id: string | null; label: string; context: string };

const normalize = (value: string) =>
  value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("fr").replaceAll("œ", "oe").replaceAll("æ", "ae");

interface SearchEntry {
  result: ChartSearchResult;
  title: string;
  text: string;
}

export function buildChartSearchIndex(nodes: OrgNode[], frames: OrgFrame[]): SearchEntry[] {
  const pageById = new Map(frames.map((frame, index) => [frame.id, {
    name: frame.name || `Page ${index + 1}`,
    number: `Page ${index + 1}`,
  }]));
  const { frameOf } = computeFrameMembership(frames, nodes);
  const entry = (result: ChartSearchResult, fields: (string | undefined)[]): SearchEntry => ({
    result,
    title: normalize(result.label),
    text: normalize(fields.filter(Boolean).join(" ")),
  });
  const pageEntries = frames.map((frame) => {
    const page = pageById.get(frame.id)!;
    return entry({
      kind: "page", id: frame.id, label: page.name,
      context: page.name === page.number ? "Page" : page.number,
    }, [page.name, page.number]);
  });
  if (!frames.length) pageEntries.push(entry({ kind: "page", id: null, label: "Page 1", context: "Page" }, ["Page 1"]));

  return [...pageEntries, ...nodes.map((node) => {
    const { name, role, department, email, phone } = node.data;
    const entity = entityLabel(node.data.entity);
    const page = pageById.get(frameOf.get(node.id) ?? "")?.name ?? (frames.length ? "Hors page" : "Page 1");
    return entry({
      kind: "member", id: node.id, label: name || "Sans nom",
      context: [role, entity, department, page].filter(Boolean).join(" · "),
    }, [name || "Sans nom", role, department, entity, email, phone, phone?.replace(/\D/g, "")]);
  })];
}

export function searchChart(query: string, entries: SearchEntry[]): ChartSearchResult[] {
  const term = normalize(query).trim().replace(/\s+/g, " ");
  if (!term) return [];
  const words = term.split(" ");
  const groups: ChartSearchResult[][] = [[], [], [], []];
  for (const { result, title, text } of entries) {
    if (!words.every((word) => text.includes(word))) continue;
    const rank = title === term ? 0 : title.startsWith(term) ? 1 : words.every((word) => title.includes(word)) ? 2 : 3;
    groups[rank].push(result);
  }
  return groups.flat();
}

export function matchesCommand(label: string, query: string) {
  const text = normalize(label);
  return normalize(query).trim().split(/\s+/).every(word => text.includes(word));
}
