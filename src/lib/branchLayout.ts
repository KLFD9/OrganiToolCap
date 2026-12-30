import { hierarchyEdges, resolveDisplay, type OrgNode, type OrgEdge, type OrgFrame, type OrgTheme } from "../types/orgchart";
import { computeDescendants } from "./hierarchy";
import { layoutCompact } from "./compactLayout";
import { computeFrameMembership, frameRectPx } from "./frames";
import { computeNodeWidth, computeNodeHeight } from "./nodeStyle";

type Chart = { nodes: OrgNode[]; edges: OrgEdge[]; frames: OrgFrame[]; collapsedNodeIds: string[]; theme: OrgTheme };

export function planBranch({ nodes, edges, frames, collapsedNodeIds, theme }: Chart, id: string) {
  const ids = computeDescendants(edges, id);
  const root = nodes.find(n => n.id === id);
  if (!root || !ids.size) return "Aucune équipe à ranger.";
  ids.add(id);
  if (collapsedNodeIds.some(key => ids.has(key))) return "Dépliez toute la branche avant de la ranger.";
  const branch = nodes.filter(n => ids.has(n.id));
  const others = nodes.filter(n => !ids.has(n.id));
  const before = computeFrameMembership(frames, branch).frameOf;
  const page = before.get(id);
  if (branch.some(n => before.get(n.id) !== page)) return "Cette branche occupe plusieurs pages.";
  const frame = frames.find(f => f.id === page);
  const bounds = frame && frameRectPx(frame);
  const display = resolveDisplay(theme);
  const links = hierarchyEdges(edges).filter(e => ids.has(e.source) && ids.has(e.target));
  const arranged = layoutCompact(branch, links, display).nodes;
  const origin = arranged.find(n => n.id === id)!.position;
  const moved = arranged.filter(n => n.id !== id).map(n => ({
    ...n, position: {
      x: root.position.x + (n.position.x - origin.x),
      y: root.position.y + (n.position.y - origin.y),
    },
  }));
  const after = computeFrameMembership(frames, moved).frameOf;
  const box = (n: OrgNode) => ({
    ...n.position, right: n.position.x + computeNodeWidth(n, display.showPhotos),
    bottom: n.position.y + computeNodeHeight(n, display),
  });
  const obstacles = others.map(box);
  for (const n of moved) {
    const b = box(n);
    if (after.get(n.id) !== page || (bounds && (b.x < bounds.x || b.y < bounds.y ||
      b.right > bounds.x + bounds.width || b.bottom > bounds.y + bounds.height))) {
      return "Espace insuffisant sur la page. Rapprochez le responsable du centre.";
    }
    if (obstacles.some(o => o.x < b.right && o.right > b.x && o.y < b.bottom && o.bottom > b.y)) {
      return "Une autre carte gêne le rangement. Libérez de l’espace sous le responsable.";
    }
  }
  return moved.map(({ id, position }) => ({ id, position }));
}
