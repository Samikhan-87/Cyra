/**
 * Automatic Textbook Automaton Layout & SVG Path Geometry
 *
 * Computes spacious, readable node positions and smooth curved SVG edge paths
 * dynamically from ANY MinimizedDFA graph (zero hardcoded coordinates):
 *  - BFS layering from q0 with pure accepting sink states placed in the rightmost layer
 *    (eliminates backward slashing edges when suffix-minimized DFAs share an accept state)
 *  - Barycenter crossing reduction per layer
 *  - Generous adaptive horizontal & vertical spacing so labels never collide
 *  - Teardrop self-loops, symmetric bowed two-way curves, and obstacle-avoiding skip arcs
 */

import type { MinimizedDFA, MinDFAState, MinDFATransition } from './regexToDfa';

export const NODE_RADIUS = 26;
export const ACCEPT_OUTER_RADIUS = 29;
export const ACCEPT_INNER_RADIUS = 22;

export interface LayoutNode {
  state: MinDFAState;
  x: number;
  y: number;
  r: number;
  layer: number;
}

export interface LayoutEdge {
  id: string;
  transition: MinDFATransition;
  d: string;
  labelX: number;
  labelY: number;
  isSelfLoop: boolean;
  isCurved: boolean;
  isBidirectional: boolean;
}

export interface AutomatonLayout {
  nodes: LayoutNode[];
  edges: LayoutEdge[];
  startArrow: { x1: number; y1: number; x2: number; y2: number };
  width: number;
  height: number;
  viewBox: string;
}

function estimateLabelWidth(label: string): number {
  return Math.max(26, label.length * 8 + 18);
}

function pointOnQuadBezier(
  p0x: number,
  p0y: number,
  cx: number,
  cy: number,
  p2x: number,
  p2y: number,
  t: number
): { x: number; y: number } {
  const mt = 1 - t;
  return {
    x: mt * mt * p0x + 2 * mt * t * cx + t * t * p2x,
    y: mt * mt * p0y + 2 * mt * t * cy + t * t * p2y,
  };
}

function pointOnCubicBezier(
  p0x: number,
  p0y: number,
  c1x: number,
  c1y: number,
  c2x: number,
  c2y: number,
  p3x: number,
  p3y: number,
  t: number
): { x: number; y: number } {
  const mt = 1 - t;
  return {
    x:
      mt * mt * mt * p0x +
      3 * mt * mt * t * c1x +
      3 * mt * t * t * c2x +
      t * t * t * p3x,
    y:
      mt * mt * mt * p0y +
      3 * mt * mt * t * c1y +
      3 * mt * t * t * c2y +
      t * t * t * p3y,
  };
}

function segmentNearCircle(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  cx: number,
  cy: number,
  clearance: number
): boolean {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return false;
  const t = Math.max(0, Math.min(1, ((cx - x1) * dx + (cy - y1) * dy) / lenSq));
  if (t <= 0.05 || t >= 0.95) return false;
  const px = x1 + t * dx;
  const py = y1 + t * dy;
  return Math.hypot(cx - px, cy - py) < clearance;
}

export function computeAutomatonLayout(dfa: MinimizedDFA): AutomatonLayout {
  const outMap = new Map<string, string[]>();
  const inMap = new Map<string, string[]>();
  const edgeSet = new Set<string>();

  for (const s of dfa.states) {
    outMap.set(s.id, []);
    inMap.set(s.id, []);
  }
  for (const t of dfa.transitions) {
    edgeSet.add(`${t.from}->${t.to}`);
    if (t.from !== t.to) {
      outMap.get(t.from)?.push(t.to);
      inMap.get(t.to)?.push(t.from);
    }
  }

  // 1. BFS layering from start state q0
  const layerOf = new Map<string, number>();
  layerOf.set(dfa.startState, 0);
  const queue: string[] = [dfa.startState];
  while (queue.length > 0) {
    const u = queue.shift()!;
    const lu = layerOf.get(u)!;
    for (const v of outMap.get(u) ?? []) {
      if (!layerOf.has(v)) {
        layerOf.set(v, lu + 1);
        queue.push(v);
      }
    }
  }
  for (const s of dfa.states) {
    if (!layerOf.has(s.id)) layerOf.set(s.id, 0);
  }

  // 2. Push pure accepting sink states (accepting with NO outgoing edges)
  //    to the rightmost layer so suffix-minimized DFAs flow cleanly LEFT -> RIGHT
  //    instead of slashing backward diagonally through middle nodes.
  const sinkAcceptIds = new Set<string>();
  for (const s of dfa.states) {
    if (s.isAccepting && !s.isStart && (outMap.get(s.id)?.length ?? 0) === 0) {
      // Only check self-loops too
      const hasSelfLoop = edgeSet.has(`${s.id}->${s.id}`);
      if (!hasSelfLoop) {
        sinkAcceptIds.add(s.id);
      }
    }
  }

  if (sinkAcceptIds.size > 0 && dfa.states.length > 2) {
    let nonSinkMax = 0;
    for (const s of dfa.states) {
      if (!sinkAcceptIds.has(s.id)) {
        nonSinkMax = Math.max(nonSinkMax, layerOf.get(s.id) ?? 0);
      }
    }
    const rightLayer = nonSinkMax + 1;
    for (const sid of sinkAcceptIds) {
      layerOf.set(sid, rightLayer);
    }
  }

  // Compact empty layers (if pushing sink states left a gap)
  const usedLayers = Array.from(new Set(layerOf.values())).sort((a, b) => a - b);
  const layerRemap = new Map<number, number>();
  usedLayers.forEach((l, idx) => layerRemap.set(l, idx));
  for (const [sid, l] of layerOf.entries()) {
    layerOf.set(sid, layerRemap.get(l)!);
  }

  const maxLayer = Math.max(0, ...Array.from(layerOf.values()));
  const layers: MinDFAState[][] = Array.from({ length: maxLayer + 1 }, () => []);
  for (const s of dfa.states) {
    layers[layerOf.get(s.id)!].push(s);
  }

  // 3. Barycenter ordering (forward + backward passes) to minimize crossings
  const rankInLayer = new Map<string, number>();
  layers.forEach((group) => group.forEach((s, i) => rankInLayer.set(s.id, i)));

  for (let pass = 0; pass < 4; pass++) {
    // Forward pass
    for (let l = 1; l <= maxLayer; l++) {
      layers[l].sort((a, b) => {
        const predsA = (inMap.get(a.id) ?? []).filter((p) => (layerOf.get(p) ?? 0) < l);
        const predsB = (inMap.get(b.id) ?? []).filter((p) => (layerOf.get(p) ?? 0) < l);
        const avgA =
          predsA.length > 0
            ? predsA.reduce((sum, p) => sum + (rankInLayer.get(p) ?? 0), 0) / predsA.length
            : a.index;
        const avgB =
          predsB.length > 0
            ? predsB.reduce((sum, p) => sum + (rankInLayer.get(p) ?? 0), 0) / predsB.length
            : b.index;
        return avgA - avgB || a.index - b.index;
      });
      layers[l].forEach((s, i) => rankInLayer.set(s.id, i));
    }
    // Backward pass
    for (let l = maxLayer - 1; l >= 1; l--) {
      layers[l].sort((a, b) => {
        const succsA = (outMap.get(a.id) ?? []).filter((n) => (layerOf.get(n) ?? 0) > l);
        const succsB = (outMap.get(b.id) ?? []).filter((n) => (layerOf.get(n) ?? 0) > l);
        const avgA =
          succsA.length > 0
            ? succsA.reduce((sum, n) => sum + (rankInLayer.get(n) ?? 0), 0) / succsA.length
            : a.index;
        const avgB =
          succsB.length > 0
            ? succsB.reduce((sum, n) => sum + (rankInLayer.get(n) ?? 0), 0) / succsB.length
            : b.index;
        return avgA - avgB || a.index - b.index;
      });
      layers[l].forEach((s, i) => rankInLayer.set(s.id, i));
    }
  }

  // 4. Generous spacing adapted to graph size & longest edge label
  const maxNodesInAnyLayer = Math.max(1, ...layers.map((l) => l.length));
  const isLargeGraph = dfa.states.length > 10;
  const baseLayerGap = isLargeGraph ? 176 : 156;
  const rowGap = maxNodesInAnyLayer > 8 ? 104 : isLargeGraph ? 116 : 122;

  const gapAfterLayer = new Array<number>(Math.max(1, maxLayer)).fill(baseLayerGap);
  for (const t of dfa.transitions) {
    if (t.from === t.to) continue;
    const lf = layerOf.get(t.from) ?? 0;
    const lt = layerOf.get(t.to) ?? 0;
    if (lt === lf + 1) {
      const needed = Math.max(baseLayerGap, estimateLabelWidth(t.label) + 86);
      gapAfterLayer[lf] = Math.max(gapAfterLayer[lf], needed);
    }
  }

  const xByLayer: number[] = [0];
  for (let l = 0; l < maxLayer; l++) {
    xByLayer.push(xByLayer[l] + gapAfterLayer[l]);
  }

  const nodeMap = new Map<string, LayoutNode>();
  const rawNodes: LayoutNode[] = [];

  for (let l = 0; l <= maxLayer; l++) {
    const group = layers[l];
    const totalH = (group.length - 1) * rowGap;
    group.forEach((state, idx) => {
      const r = state.isAccepting ? ACCEPT_OUTER_RADIUS : NODE_RADIUS;
      const node: LayoutNode = {
        state,
        x: xByLayer[l],
        y: idx * rowGap - totalH / 2,
        r,
        layer: l,
      };
      rawNodes.push(node);
      nodeMap.set(state.id, node);
    });
  }

  // 5. Compute smooth curved edges & exact bounding box
  const edges: LayoutEdge[] = [];
  let minX = -105;
  let maxX = 48;
  let minY = -56;
  let maxY = 56;

  for (const n of rawNodes) {
    minX = Math.min(minX, n.x - n.r - 32);
    maxX = Math.max(maxX, n.x + n.r + 32);
    minY = Math.min(minY, n.y - n.r - 32);
    maxY = Math.max(maxY, n.y + n.r + 32);
  }

  let skipIndex = 0;

  for (const t of dfa.transitions) {
    const fromNode = nodeMap.get(t.from);
    const toNode = nodeMap.get(t.to);
    if (!fromNode || !toNode) continue;

    const edgeId = `${t.from}->${t.to}`;

    // A. Self-loop: crisp teardrop rising above the state
    if (t.from === t.to) {
      const r = fromNode.r;
      const startAngle = (-118 * Math.PI) / 180;
      const endAngle = (-62 * Math.PI) / 180;
      const p0x = fromNode.x + Math.cos(startAngle) * r;
      const p0y = fromNode.y + Math.sin(startAngle) * r;
      const p3x = fromNode.x + Math.cos(endAngle) * (r + 2);
      const p3y = fromNode.y + Math.sin(endAngle) * (r + 2);

      const loopH = 60;
      const loopW = Math.max(46, estimateLabelWidth(t.label) * 0.5);
      const c1x = fromNode.x - loopW;
      const c1y = fromNode.y - r - loopH;
      const c2x = fromNode.x + loopW;
      const c2y = fromNode.y - r - loopH;

      const mid = pointOnCubicBezier(p0x, p0y, c1x, c1y, c2x, c2y, p3x, p3y, 0.5);
      const d = `M ${p0x.toFixed(1)} ${p0y.toFixed(1)} C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p3x.toFixed(1)} ${p3y.toFixed(1)}`;
      const labelY = mid.y - 12;

      edges.push({
        id: edgeId,
        transition: t,
        d,
        labelX: mid.x,
        labelY,
        isSelfLoop: true,
        isCurved: true,
        isBidirectional: false,
      });

      const halfLabel = estimateLabelWidth(t.label) / 2;
      minX = Math.min(minX, mid.x - halfLabel - 14, c1x - 12);
      maxX = Math.max(maxX, mid.x + halfLabel + 14, c2x + 12);
      minY = Math.min(minY, labelY - 20, mid.y - 20);
      continue;
    }

    const dx = toNode.x - fromNode.x;
    const dy = toNode.y - fromNode.y;
    const dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist;
    const uy = dy / dist;

    const isBidirectional = edgeSet.has(`${t.to}->${t.from}`);
    const isBackward = toNode.layer < fromNode.layer;
    const layerSpan = Math.abs(toNode.layer - fromNode.layer);
    const hitsObstacle = rawNodes.some(
      (n) =>
        n.state.id !== t.from &&
        n.state.id !== t.to &&
        segmentNearCircle(fromNode.x, fromNode.y, toNode.x, toNode.y, n.x, n.y, n.r + 20)
    );

    const midX = (fromNode.x + toNode.x) / 2;
    const midY = (fromNode.y + toNode.y) / 2;

    let curveOffset = 0;
    if (isBidirectional) {
      curveOffset = Math.min(58, Math.max(42, dist * 0.28));
    } else if (isBackward || hitsObstacle || (layerSpan > 1 && sinkAcceptIds.has(t.to))) {
      // Gently route long edges away from the center lane based on source row position
      const sourceIsUpper = fromNode.y <= 0;
      if (isLargeGraph && sinkAcceptIds.has(t.to) && layerSpan > 1) {
        const outerMag = Math.min(180, 38 + layerSpan * 12);
        curveOffset = sourceIsUpper ? outerMag : -outerMag;
      } else {
        const side = isBackward ? -1 : skipIndex++ % 2 === 0 ? 1 : -1;
        const baseMag = Math.min(130, 52 + layerSpan * 18);
        curveOffset = (ux >= 0 ? side : -side) * baseMag;
      }
    }

    if (Math.abs(curveOffset) > 1) {
      // Perpendicular normal (uy, -ux) bows upward when going left->right with positive offset
      const nx = uy;
      const ny = -ux;
      const cx = midX + nx * curveOffset;
      const cy = midY + ny * curveOffset;

      const sDx = cx - fromNode.x;
      const sDy = cy - fromNode.y;
      const sDist = Math.hypot(sDx, sDy) || 1;
      const p0x = fromNode.x + (sDx / sDist) * fromNode.r;
      const p0y = fromNode.y + (sDy / sDist) * fromNode.r;

      const eDx = toNode.x - cx;
      const eDy = toNode.y - cy;
      const eDist = Math.hypot(eDx, eDy) || 1;
      const p2x = toNode.x - (eDx / eDist) * (toNode.r + 3);
      const p2y = toNode.y - (eDy / eDist) * (toNode.r + 3);

      const d = `M ${p0x.toFixed(1)} ${p0y.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)}, ${p2x.toFixed(1)} ${p2y.toFixed(1)}`;
      const mid = pointOnQuadBezier(p0x, p0y, cx, cy, p2x, p2y, 0.5);

      const labelX = mid.x;
      const labelY = mid.y;

      edges.push({
        id: edgeId,
        transition: t,
        d,
        labelX,
        labelY,
        isSelfLoop: false,
        isCurved: true,
        isBidirectional,
      });

      const halfLabel = estimateLabelWidth(t.label) / 2;
      minX = Math.min(minX, mid.x - halfLabel - 12, cx - 12);
      maxX = Math.max(maxX, mid.x + halfLabel + 12, cx + 12);
      minY = Math.min(minY, mid.y - 24, labelY - 20);
      maxY = Math.max(maxY, mid.y + 24, labelY + 20);
    } else {
      const p0x = fromNode.x + ux * fromNode.r;
      const p0y = fromNode.y + uy * fromNode.r;
      const p2x = toNode.x - ux * (toNode.r + 3);
      const p2y = toNode.y - uy * (toNode.r + 3);
      const d = `M ${p0x.toFixed(1)} ${p0y.toFixed(1)} L ${p2x.toFixed(1)} ${p2y.toFixed(1)}`;

      // Place label cleanly near the midpoint (offset slightly above horizontal edges)
      const labelRatio = isLargeGraph ? 0.5 : 0.5;
      const labelX = p0x + (p2x - p0x) * labelRatio;
      const labelY = p0y + (p2y - p0y) * labelRatio - (Math.abs(uy) < 0.3 ? 13 : 0);

      edges.push({
        id: edgeId,
        transition: t,
        d,
        labelX,
        labelY,
        isSelfLoop: false,
        isCurved: false,
        isBidirectional: false,
      });

      minY = Math.min(minY, labelY - 20);
      maxY = Math.max(maxY, labelY + 20);
    }
  }

  const startNode = nodeMap.get(dfa.startState)!;
  const startArrow = {
    x1: startNode.x - startNode.r - 62,
    y1: startNode.y,
    x2: startNode.x - startNode.r - 4,
    y2: startNode.y,
  };
  minX = Math.min(minX, startArrow.x1 - 26);

  const padX = 48;
  const padY = 44;
  const vx = minX - padX;
  const vy = minY - padY;
  const width = maxX - minX + padX * 2;
  const height = maxY - minY + padY * 2;

  return {
    nodes: rawNodes,
    edges,
    startArrow,
    width,
    height,
    viewBox: `${vx.toFixed(1)} ${vy.toFixed(1)} ${width.toFixed(1)} ${height.toFixed(1)}`,
  };
}
