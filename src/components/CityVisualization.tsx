"use client";

import { useState, useMemo } from "react";
import type { FileNode } from "@/lib/content";

// --- Isometric math ---

const TILE_W = 60;
const TILE_H = 30;

function toIso(col: number, row: number) {
  return {
    x: (col - row) * (TILE_W / 2),
    y: (col + row) * (TILE_H / 2),
  };
}

interface Faces {
  top: string; left: string; right: string;
  tl: { x: number; y: number }; tr: { x: number; y: number };
  bl: { x: number; y: number }; br: { x: number; y: number };
  h: number;
}

function buildingFaces(col: number, row: number, w: number, d: number, h: number): Faces {
  const tl = toIso(col, row), tr = toIso(col + w, row);
  const bl = toIso(col, row + d), br = toIso(col + w, row + d);
  return {
    top: `${tl.x},${tl.y - h} ${tr.x},${tr.y - h} ${br.x},${br.y - h} ${bl.x},${bl.y - h}`,
    left: `${tl.x},${tl.y - h} ${bl.x},${bl.y - h} ${bl.x},${bl.y} ${tl.x},${tl.y}`,
    right: `${bl.x},${bl.y - h} ${br.x},${br.y - h} ${br.x},${br.y} ${bl.x},${bl.y}`,
    tl, tr, bl, br, h,
  };
}

function floorLine(back: { x: number; y: number }, front: { x: number; y: number }, h: number, f: number) {
  return { x1: back.x, y1: back.y - h * f, x2: front.x, y2: front.y - h * f };
}

// --- Data types ---

interface BuildingData {
  col: number; row: number; w: number; d: number; h: number;
  label: string; id: string; color: string; district: string;
  sortKey: number; animIndex: number;
}

interface DistrictData {
  name: string; color: string;
  centerCol: number; rowStart: number; maxHeight: number;
  groundCol: number; groundRow: number;
}

interface RoadSeg { path: string }

type Detail = "high" | "medium" | "low";

// --- Helpers ---

function gridDims(n: number) {
  const cols = Math.ceil(Math.sqrt(n));
  return { cols, rows: Math.ceil(n / cols) };
}

function formatDistrictName(name: string): string {
  const ACRO = new Set(["sre", "ai", "api", "ci", "cd", "ml"]);
  const parts = name.split("-");
  const fi = parts.indexOf("for");
  if (fi > 0 && fi < parts.length - 1) {
    const l = parts.slice(0, fi).map((p) => ACRO.has(p) ? p.toUpperCase() : p).join(" ");
    const r = parts.slice(fi + 1).map((p) => ACRO.has(p) ? p.toUpperCase() : p).join(" ");
    return `${l}+${r}`;
  }
  return parts.map((p) => ACRO.has(p) ? p.toUpperCase() : p[0].toUpperCase() + p.slice(1)).join(" ");
}

// --- Dynamic color generation ---

const CURATED = ["var(--tag-sre)", "var(--tag-ai)", "var(--tag-ops)", "var(--tag-code)", "var(--accent)"];

function getDistrictColor(folder: FileNode, idx: number): string {
  // Use child tagColor for first 5 districts (curated palette)
  if (idx < CURATED.length) {
    return folder.children?.[0]?.tagColor || CURATED[idx];
  }
  // Generate unique colors via golden angle for additional districts
  const hue = ((idx * 137.5) + 30) % 360;
  return `hsl(${hue}, 50%, 58%)`;
}

// --- MST road computation (Kruskal's) ---

function computeMST(districts: DistrictData[]): [number, number][] {
  if (districts.length <= 1) return [];
  const edges: { i: number; j: number; dist: number }[] = [];
  for (let i = 0; i < districts.length; i++) {
    for (let j = i + 1; j < districts.length; j++) {
      const dx = districts[i].groundCol - districts[j].groundCol;
      const dy = districts[i].groundRow - districts[j].groundRow;
      edges.push({ i, j, dist: dx * dx + dy * dy });
    }
  }
  edges.sort((a, b) => a.dist - b.dist);

  const parent = Array.from({ length: districts.length }, (_, i) => i);
  function find(x: number): number {
    while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; }
    return x;
  }
  const mst: [number, number][] = [];
  for (const e of edges) {
    const pi = find(e.i), pj = find(e.j);
    if (pi !== pj) {
      parent[pi] = pj;
      mst.push([e.i, e.j]);
      if (mst.length === districts.length - 1) break;
    }
  }
  return mst;
}

// --- Layout ---

const GAP_COL = 1.8;
const GAP_ROW = 1.8;
const BASE_W = 1.1;
const BASE_D = 0.9;
const MIN_H = 14;
const MAX_H = 38;

function layoutCity(fileTree: FileNode[]) {
  const empty = { buildings: [] as BuildingData[], districts: [] as DistrictData[], roads: [] as RoadSeg[], agentPaths: [] as { id: string; d: string; dur: number; delay: number }[], detail: "high" as Detail };
  const root = fileTree[0];
  if (!root?.children) return empty;

  const folders: FileNode[] = [];
  const standaloneFiles: FileNode[] = [];
  for (const child of root.children) {
    if (child.type === "folder" && child.children?.length) folders.push(child);
    else if (child.type === "file") standaloneFiles.push(child);
  }

  const dc = folders.length;
  if (dc === 0) return empty;

  // Total building count for detail level
  const totalBuildings = folders.reduce((s, f) => s + (f.children?.length || 0), 0) + standaloneFiles.length;
  const detail: Detail = totalBuildings <= 20 ? "high" : totalBuildings <= 50 ? "medium" : "low";

  // Scale-aware district gap — tighter packing at large scale
  const districtGap = dc <= 3 ? 2.5 : dc <= 6 ? 2 : dc <= 10 ? 1.5 : 1;

  const districtMeta = folders.map((folder) => {
    const n = folder.children?.length || 0;
    const grid = gridDims(n);
    return { folder, n, gridCols: grid.cols, gridRows: grid.rows, width: grid.cols * GAP_COL, depth: grid.rows * GAP_ROW };
  });

  // Position districts
  const positions: { col: number; row: number }[] = [];
  if (dc <= 3) {
    const topCount = Math.min(2, dc);
    const topTotalWidth = districtMeta.slice(0, topCount).reduce((s, d) => s + d.width, 0) + (topCount - 1) * districtGap;
    let cursor = -topTotalWidth / 2;
    for (let i = 0; i < topCount; i++) {
      positions.push({ col: cursor, row: 0 });
      cursor += districtMeta[i].width + districtGap;
    }
    for (let i = topCount; i < dc; i++) {
      const bottomRow = Math.max(...districtMeta.slice(0, topCount).map((d) => d.depth)) + 2;
      positions.push({ col: -districtMeta[i].width / 2, row: bottomRow });
    }
  } else {
    // Use wider grid for many districts
    const cols = dc <= 6 ? 3 : dc <= 12 ? 4 : Math.ceil(Math.sqrt(dc * 1.5));
    const maxW = Math.max(...districtMeta.map((d) => d.width));
    const maxD = Math.max(...districtMeta.map((d) => d.depth));
    for (let i = 0; i < dc; i++) {
      positions.push({
        col: (i % cols) * (maxW + districtGap) - ((cols - 1) * (maxW + districtGap)) / 2,
        row: Math.floor(i / cols) * (maxD + districtGap),
      });
    }
  }

  // Generate buildings + districts
  const buildings: BuildingData[] = [];
  const districts: DistrictData[] = [];
  let globalIdx = 0;

  for (let di = 0; di < dc; di++) {
    const folder = folders[di];
    const children = folder.children || [];
    const pos = positions[di];
    const color = getDistrictColor(folder, di);
    const { cols: gridCols } = gridDims(children.length);
    const meta = districtMeta[di];
    let maxH = 0;

    children.forEach((file, idx) => {
      const localCol = idx % gridCols;
      const localRow = Math.floor(idx / gridCols);
      const col = pos.col + localCol * GAP_COL;
      const row = pos.row + localRow * GAP_ROW;
      const importance = 1 - idx / Math.max(children.length - 1, 1);
      const h = MIN_H + importance * (MAX_H - MIN_H);
      if (h > maxH) maxH = h;
      const w = BASE_W + importance * 0.15;
      buildings.push({ col, row, w, d: BASE_D, h, label: file.name.replace(/\.md$/, ""), id: file.id || "", color, district: folder.name, sortKey: col + row, animIndex: globalIdx++ });
    });

    const groundCol = pos.col + (meta.width - GAP_COL) / 2 + BASE_W / 2;
    const groundRow = pos.row + (meta.depth - GAP_ROW) / 2 + BASE_D / 2;
    districts.push({ name: formatDistrictName(folder.name), color, centerCol: groundCol, rowStart: pos.row, maxHeight: maxH, groundCol, groundRow });
  }

  // Standalone files
  if (standaloneFiles.length > 0) {
    let minC = Infinity, maxC = -Infinity, maxRow = -Infinity;
    for (const b of buildings) { minC = Math.min(minC, b.col); maxC = Math.max(maxC, b.col + b.w); maxRow = Math.max(maxRow, b.row + b.d); }
    const centerCol = (minC + maxC) / 2;
    const totalW = standaloneFiles.length * GAP_COL;
    const startCol = centerCol - totalW / 2;
    const row = maxRow + 2;
    standaloneFiles.forEach((file, idx) => {
      buildings.push({ col: startCol + idx * GAP_COL, row, w: 0.7, d: 0.7, h: MIN_H * 0.75, label: file.name.replace(/\.md$/, ""), id: file.id || "", color: file.tagColor || "var(--tag-code)", district: "standalone", sortKey: (startCol + idx * GAP_COL) + row, animIndex: globalIdx++ });
    });
  }

  buildings.sort((a, b) => a.sortKey - b.sortKey);

  // --- MST roads ---
  const mstEdges = computeMST(districts);
  const roads: RoadSeg[] = mstEdges.map(([i, j]) => {
    const a = districts[i], b = districts[j];
    const from = toIso(a.groundCol, a.groundRow);
    const corner = toIso(a.groundCol, b.groundRow);
    const to = toIso(b.groundCol, b.groundRow);
    return { path: `M ${from.x} ${from.y} L ${corner.x} ${corner.y} L ${to.x} ${to.y}` };
  });

  // --- Agent patrol paths ---
  // Each agent patrols one MST edge (back and forth)
  // Pick up to 4 spread across the MST
  const agentCount = Math.min(4, mstEdges.length);
  const agentStep = Math.max(1, Math.floor(mstEdges.length / agentCount));
  const agentPaths: { id: string; d: string; dur: number; delay: number }[] = [];
  for (let a = 0; a < agentCount; a++) {
    const edgeIdx = Math.min(a * agentStep, mstEdges.length - 1);
    const [i, j] = mstEdges[edgeIdx];
    const da = districts[i], db = districts[j];
    const from = toIso(da.groundCol, da.groundRow);
    const corner = toIso(da.groundCol, db.groundRow);
    const to = toIso(db.groundCol, db.groundRow);
    // Back-and-forth path
    const d = `M ${from.x} ${from.y} L ${corner.x} ${corner.y} L ${to.x} ${to.y} L ${corner.x} ${corner.y} L ${from.x} ${from.y}`;
    agentPaths.push({ id: `agent-${a}`, d, dur: 8 + a * 2, delay: a * 2.5 });
  }

  return { buildings, districts, roads, agentPaths, detail };
}

// --- Component ---

export default function CityVisualization({ fileTree, onSelect }: { fileTree: FileNode[]; onSelect?: (id: string) => void }) {
  const [hovered, setHovered] = useState<string | null>(null);
  const { buildings, districts, roads, agentPaths, detail } = useMemo(() => layoutCity(fileTree), [fileTree]);

  // Animation stagger — cap total animation time at ~2s
  const stagger = useMemo(() => Math.min(0.06, 2 / Math.max(buildings.length, 1)), [buildings.length]);

  // ViewBox
  const viewBox = useMemo(() => {
    if (buildings.length === 0) return "-200 -150 400 300";
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const b of buildings) {
      for (const c of [toIso(b.col, b.row), toIso(b.col + b.w, b.row), toIso(b.col, b.row + b.d), toIso(b.col + b.w, b.row + b.d)]) {
        minX = Math.min(minX, c.x); maxX = Math.max(maxX, c.x);
        minY = Math.min(minY, c.y - b.h); maxY = Math.max(maxY, c.y);
      }
    }
    const padX = 45, padTop = 55, padBot = 35;
    return `${minX - padX} ${minY - padTop} ${maxX - minX + padX * 2} ${maxY - minY + padTop + padBot}`;
  }, [buildings]);

  // Ground plane
  const ground = useMemo(() => {
    if (buildings.length === 0) return "";
    let minC = Infinity, maxC = -Infinity, minR = Infinity, maxR = -Infinity;
    for (const b of buildings) { minC = Math.min(minC, b.col); maxC = Math.max(maxC, b.col + b.w); minR = Math.min(minR, b.row); maxR = Math.max(maxR, b.row + b.d); }
    const p = 1.2;
    return [toIso(minC - p, minR - p), toIso(maxC + p, minR - p), toIso(maxC + p, maxR + p), toIso(minC - p, maxR + p)].map((pt) => `${pt.x},${pt.y}`).join(" ");
  }, [buildings]);

  // Grid lines — skip when scene is too large
  const gridLines = useMemo(() => {
    if (buildings.length === 0 || buildings.length > 60) return [];
    let minC = Infinity, maxC = -Infinity, minR = Infinity, maxR = -Infinity;
    for (const b of buildings) { minC = Math.min(minC, b.col); maxC = Math.max(maxC, b.col + b.w); minR = Math.min(minR, b.row); maxR = Math.max(maxR, b.row + b.d); }
    const lines: { x1: number; y1: number; x2: number; y2: number }[] = [];
    const cS = Math.floor(minC - 1), cE = Math.ceil(maxC + 1);
    const rS = Math.floor(minR - 1), rE = Math.ceil(maxR + 1);
    // Cap grid line count
    if ((cE - cS) + (rE - rS) > 40) return [];
    for (let c = cS; c <= cE; c++) { const s = toIso(c, rS), e = toIso(c, rE); lines.push({ x1: s.x, y1: s.y, x2: e.x, y2: e.y }); }
    for (let r = rS; r <= rE; r++) { const s = toIso(cS, r), e = toIso(cE, r); lines.push({ x1: s.x, y1: s.y, x2: e.x, y2: e.y }); }
    return lines;
  }, [buildings]);

  const hoveredBuilding = useMemo(
    () => (hovered ? buildings.find((b) => b.label === hovered) : null),
    [hovered, buildings]
  );

  function getFloorFractions(h: number): number[] {
    const count = Math.max(1, Math.floor(h / 10));
    const fracs: number[] = [];
    for (let i = 1; i <= count; i++) fracs.push(i / (count + 1));
    return fracs;
  }

  // Scale-aware label font size
  const labelFont = districts.length <= 6 ? 8 : districts.length <= 12 ? 7 : 6;

  return (
    <svg className="city-svg" viewBox={viewBox} xmlns="http://www.w3.org/2000/svg">
      <defs>
        <filter id="city-glow" x="-50%" y="-50%" width="200%" height="200%">
          <feDropShadow dx="0" dy="0" stdDeviation="4" floodColor="var(--accent)" floodOpacity="0.5" />
        </filter>
        <filter id="agent-glow" x="-100%" y="-100%" width="300%" height="300%">
          <feGaussianBlur stdDeviation="4" result="blur" />
          <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
        <filter id="light-glow" x="-200%" y="-200%" width="500%" height="500%">
          <feGaussianBlur stdDeviation="2" result="blur" />
          <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>

      {/* Ground plane */}
      {ground && <polygon points={ground} fill="var(--bg-deep)" stroke="var(--border-subtle)" strokeWidth="0.5" />}

      {/* Grid lines (hidden at large scale) */}
      {gridLines.map((l, i) => (
        <line key={`g-${i}`} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} stroke="var(--border-subtle)" strokeWidth="0.3" opacity="0.3" />
      ))}

      {/* Roads (MST only) */}
      {roads.map((road, i) => (
        <g key={`road-${i}`}>
          <path d={road.path} fill="none" stroke="var(--border-accent)" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" opacity="0.35" />
          <path d={road.path} fill="none" stroke="var(--accent-dim)" strokeWidth="0.6" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="4 4" opacity="0.5" />
        </g>
      ))}

      {/* Street lights at district centers */}
      {districts.map((d, i) => {
        const pt = toIso(d.groundCol, d.groundRow);
        return <circle key={`sl-${i}`} cx={pt.x} cy={pt.y} r="2" fill={d.color} opacity="0.4" filter="url(#light-glow)" />;
      })}

      {/* District labels */}
      {districts.map((dl) => {
        const pos = toIso(dl.centerCol, dl.rowStart);
        const labelY = pos.y - dl.maxHeight - 18;
        const textW = dl.name.length * (labelFont * 0.65) + 16;
        return (
          <g key={dl.name} className="city-district-label">
            <rect x={pos.x - textW / 2} y={labelY - 10} width={textW} height={16} rx="8" fill="var(--bg-deep)" stroke={dl.color} strokeWidth="0.5" opacity="0.8" />
            <text x={pos.x} y={labelY + 1} textAnchor="middle" fill={dl.color} fontFamily="var(--font-mono)" fontSize={labelFont} fontWeight="600" letterSpacing="0.18em">{dl.name}</text>
            <line x1={pos.x} y1={labelY + 6} x2={pos.x} y2={pos.y - dl.maxHeight - 2} stroke={dl.color} strokeWidth="0.5" opacity="0.2" strokeDasharray="2 2" />
          </g>
        );
      })}

      {/* Buildings */}
      {buildings.map((b) => {
        const f = buildingFaces(b.col, b.row, b.w, b.d, b.h);
        const isHov = hovered === b.label;
        const showDetail = detail === "high" || (detail === "medium" && isHov);
        const showFloors = detail !== "low";
        const floors = showFloors ? getFloorFractions(b.h) : [];

        return (
          <g
            key={b.label}
            className={`city-building ${isHov ? "city-building--hovered" : ""}`}
            style={{ animationDelay: `${b.animIndex * stagger}s`, cursor: b.id ? "pointer" : "default" } as React.CSSProperties}
            onMouseEnter={() => setHovered(b.label)}
            onMouseLeave={() => setHovered(null)}
            onClick={() => b.id && onSelect?.(b.id)}
          >
            {/* Ground shadow */}
            <polygon points={`${f.tl.x},${f.tl.y} ${f.tr.x},${f.tr.y} ${f.br.x},${f.br.y} ${f.bl.x},${f.bl.y}`} fill="rgba(0,0,0,0.2)" />

            {/* Left face */}
            <polygon points={f.left} fill={`color-mix(in srgb, ${b.color} 35%, var(--bg-deep))`} stroke="var(--border)" strokeWidth="0.5" />
            {floors.map((frac, i) => {
              const fl = floorLine(f.tl, f.bl, b.h, frac);
              return <line key={`lf-${i}`} x1={fl.x1} y1={fl.y1} x2={fl.x2} y2={fl.y2} stroke="var(--border)" strokeWidth="0.3" opacity="0.35" />;
            })}

            {/* Right face */}
            <polygon points={f.right} fill={`color-mix(in srgb, ${b.color} 60%, var(--bg-deep))`} stroke="var(--border)" strokeWidth="0.5" />
            {floors.map((frac, i) => {
              const fl = floorLine(f.bl, f.br, b.h, frac);
              return <line key={`rf-${i}`} x1={fl.x1} y1={fl.y1} x2={fl.x2} y2={fl.y2} stroke="var(--border)" strokeWidth="0.3" opacity="0.35" />;
            })}

            {/* Windows (high detail only, or on hover at medium) */}
            {showDetail && floors.map((frac, fi) => {
              const fl = floorLine(f.bl, f.br, b.h, frac);
              return [0.3, 0.7].map((p, wi) => {
                const wx = fl.x1 + p * (fl.x2 - fl.x1), wy = fl.y1 + p * (fl.y2 - fl.y1) - 2;
                return <rect key={`w-${fi}-${wi}`} x={wx - 1.5} y={wy - 1.5} width="3" height="3" fill={`color-mix(in srgb, ${b.color} 85%, white)`} rx="0.5" className="city-window" style={{ animationDelay: `${((fi * 1.7 + wi * 3.1) % 5).toFixed(1)}s` }} />;
              });
            })}

            {/* Top face */}
            <polygon points={f.top} className="city-building-top" fill={b.color} stroke="var(--border)" strokeWidth="0.5" />

          </g>
        );
      })}

      {/* Tooltip overlay */}
      {hoveredBuilding && (() => {
        const b = hoveredBuilding;
        const topCenter = toIso(b.col + b.w / 2, b.row + b.d / 2);
        const cardH = b.id ? 28 : 20;
        const tx = topCenter.x, ty = topCenter.y - b.h - cardH - 8;
        const textLen = b.label.length * 5.5 + 24;
        return (
          <g className="city-tooltip" style={{ pointerEvents: "none" }}>
            <polygon points={`${tx - 4},${ty + cardH + 2} ${tx + 4},${ty + cardH + 2} ${tx},${ty + cardH + 7}`} fill="var(--bg-elevated)" />
            <rect x={tx - textLen / 2} y={ty - 2} width={textLen} height={cardH + 4} rx="4" fill="var(--bg-elevated)" stroke={b.color} strokeWidth="0.7" />
            <text x={tx} y={ty + 12} textAnchor="middle" fill="var(--text-primary)" fontFamily="var(--font-mono)" fontSize="9" fontWeight="500">{b.label}</text>
            {b.id && <text x={tx} y={ty + 24} textAnchor="middle" fill={b.color} fontFamily="var(--font-mono)" fontSize="7" opacity="0.7">▸ OPEN</text>}
          </g>
        );
      })()}

      {/* Agents patrolling MST edges */}
      {agentPaths.map((agent) => (
        <g key={agent.id}>
          <path id={agent.id} d={agent.d} fill="none" stroke="none" />
          <circle className="city-agent" r="3" fill="var(--accent)" filter="url(#agent-glow)">
            <animateMotion dur={`${agent.dur}s`} repeatCount="indefinite" begin={`${agent.delay}s`}>
              <mpath href={`#${agent.id}`} />
            </animateMotion>
          </circle>
        </g>
      ))}
    </svg>
  );
}
