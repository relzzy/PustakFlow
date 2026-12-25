import type { LessonDiagramKind, LessonDiagramEdge } from '@/lib/lesson';

export type LayoutNodeInput = { id: string; label: string };
export type PositionedNode = {
  id: string;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  layer: number;
};

export type DiagramLayout = {
  nodes: PositionedNode[];
  edges: LessonDiagramEdge[];
  width: number;
  height: number;
};

export const NODE_WIDTH = 196;
export const NODE_HEIGHT = 64;
const COL_GAP = 40;
const ROW_GAP = 64;
const PAD = 24;

// Deterministic, DOM-free layered layout for flowcharts and concept maps.
// Keeps nodes readable inside both desktop drawers and mobile sheets without overlaps.
export function layoutDiagram(
  kind: LessonDiagramKind,
  nodes: LayoutNodeInput[],
  edges: LessonDiagramEdge[],
): DiagramLayout {
  if (nodes.length === 0) return { nodes: [], edges, width: 0, height: 0 };

  const nodeIds = new Set(nodes.map((n) => n.id));
  const layerMap = new Map<string, number>();

  if (kind === 'concept_map') {
    const columns = nodes.length <= 2 ? nodes.length : nodes.length <= 4 ? 2 : 3;
    nodes.forEach((node, index) => {
      layerMap.set(node.id, Math.floor(index / columns));
    });
  } else {
    const indegree = new Map<string, number>();
    const outgoing = new Map<string, string[]>();
    for (const n of nodes) {
      indegree.set(n.id, 0);
      outgoing.set(n.id, []);
    }
    for (const e of edges) {
      if (!nodeIds.has(e.from) || !nodeIds.has(e.to) || e.from === e.to) continue;
      outgoing.get(e.from)!.push(e.to);
      indegree.set(e.to, (indegree.get(e.to) ?? 0) + 1);
    }

    // Kahn's topological layering with longest-path depth.
    const queue = nodes.filter((n) => (indegree.get(n.id) ?? 0) === 0).map((n) => n.id);
    for (const id of queue) layerMap.set(id, 0);

    let visited = 0;
    while (queue.length > 0) {
      const current = queue.shift()!;
      visited++;
      const depth = layerMap.get(current) ?? 0;
      for (const next of outgoing.get(current) ?? []) {
        const prev = layerMap.get(next) ?? 0;
        if (depth + 1 > prev) layerMap.set(next, depth + 1);
        const remaining = (indegree.get(next) ?? 1) - 1;
        indegree.set(next, remaining);
        if (remaining === 0) queue.push(next);
      }
    }

    // Graceful fallback if the generated flowchart contains a cycle.
    if (visited < nodes.length) {
      let maxLayer = Math.max(0, ...layerMap.values());
      for (const n of nodes) {
        if (!layerMap.has(n.id)) {
          maxLayer++;
          layerMap.set(n.id, maxLayer);
        }
      }
    }
  }

  // Group nodes by layer preserving source order.
  const rows = new Map<number, LayoutNodeInput[]>();
  for (const node of nodes) {
    const layer = layerMap.get(node.id) ?? 0;
    if (!rows.has(layer)) rows.set(layer, []);
    rows.get(layer)!.push(node);
  }

  const orderedLayers = [...rows.keys()].sort((a, b) => a - b);
  const maxCols = Math.max(1, ...orderedLayers.map((l) => rows.get(l)!.length));
  const innerWidth = maxCols * NODE_WIDTH + (maxCols - 1) * COL_GAP;
  const positioned: PositionedNode[] = [];

  orderedLayers.forEach((layer, rowIndex) => {
    const row = rows.get(layer)!;
    const rowWidth = row.length * NODE_WIDTH + (row.length - 1) * COL_GAP;
    const startX = PAD + (innerWidth - rowWidth) / 2;
    const y = PAD + rowIndex * (NODE_HEIGHT + ROW_GAP);
    row.forEach((node, colIndex) => {
      positioned.push({
        id: node.id,
        label: node.label,
        x: startX + colIndex * (NODE_WIDTH + COL_GAP),
        y,
        width: NODE_WIDTH,
        height: NODE_HEIGHT,
        layer: rowIndex,
      });
    });
  });

  const width = innerWidth + PAD * 2;
  const height =
    orderedLayers.length * NODE_HEIGHT + Math.max(0, orderedLayers.length - 1) * ROW_GAP + PAD * 2;

  return { nodes: positioned, edges, width, height };
}
