"use client";

import { useState, useMemo, useCallback } from "react";
import type { FileNode } from "@/lib/content";

// --- Layout helpers ---

function formatName(name: string): string {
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

const CURATED = ["var(--tag-sre)", "var(--tag-ai)", "var(--tag-ops)", "var(--tag-code)", "var(--accent)"];
function getColor(folder: FileNode, idx: number): string {
  if (idx < CURATED.length) return folder.children?.[0]?.tagColor || CURATED[idx];
  const hue = ((idx * 137.5) + 30) % 360;
  return `hsl(${hue}, 50%, 58%)`;
}

// --- Data types ---

interface BlipData {
  name: string;
  id: string;
  tag: string;
  angle: number;
  ring: "inner" | "outer";
}

interface ClusterData {
  name: string;
  color: string;
  cx: number;
  cy: number;
  outerR: number;
  innerR: number;
  files: BlipData[];
  animIndex: number;
}

interface Connection {
  from: { x: number; y: number };
  to: { x: number; y: number };
  clusterA: string;
  clusterB: string;
}

interface StandaloneData {
  name: string;
  id: string;
  x: number;
  y: number;
  color: string;
}

// --- Layout algorithm ---

function layoutHud(fileTree: FileNode[], viewW: number, viewH: number) {
  const root = fileTree[0];
  if (!root?.children) return { clusters: [] as ClusterData[], connections: [] as Connection[], standalones: [] as StandaloneData[], totalFiles: 0 };

  const folders: FileNode[] = [];
  const standaloneFiles: FileNode[] = [];
  for (const child of root.children) {
    if (child.type === "folder" && child.children?.length) folders.push(child);
    else if (child.type === "file") standaloneFiles.push(child);
  }

  const dc = folders.length;
  if (dc === 0) return { clusters: [] as ClusterData[], connections: [] as Connection[], standalones: [] as StandaloneData[], totalFiles: 0 };

  const baseR = dc <= 3 ? 100 : dc <= 6 ? 80 : 60;
  const clusters: ClusterData[] = [];
  const centerX = viewW / 2;
  const centerY = viewH / 2 + 20;
  const layoutR = dc <= 2 ? viewW * 0.22 : dc <= 4 ? Math.min(viewW, viewH) * 0.28 : Math.min(viewW, viewH) * 0.32;

  for (let i = 0; i < dc; i++) {
    const folder = folders[i];
    const children = folder.children || [];
    const color = getColor(folder, i);
    const angle = -Math.PI / 2 + (i / dc) * Math.PI * 2;
    const cx = centerX + Math.cos(angle) * layoutR;
    const cy = centerY + Math.sin(angle) * layoutR;
    const fileScale = Math.min(1, 0.6 + children.length * 0.1);
    const outerR = baseR * fileScale;
    const innerR = outerR * 0.7;

    const files: BlipData[] = children.map((file, fi) => ({
      name: file.name.replace(/\.md$/, ""),
      id: file.id || "",
      tag: file.tag || "",
      angle: (fi / children.length) * 360,
      ring: fi % 2 === 0 ? "outer" as const : "inner" as const,
    }));

    const clName = formatName(folder.name);
    clusters.push({ name: clName, color, cx, cy, outerR, innerR, files, animIndex: i });
  }

  // Connections — MST
  const connections: Connection[] = [];
  if (dc >= 2) {
    const edges: { i: number; j: number; dist: number }[] = [];
    for (let i = 0; i < dc; i++) {
      for (let j = i + 1; j < dc; j++) {
        const dx = clusters[i].cx - clusters[j].cx;
        const dy = clusters[i].cy - clusters[j].cy;
        edges.push({ i, j, dist: dx * dx + dy * dy });
      }
    }
    edges.sort((a, b) => a.dist - b.dist);
    const parent = Array.from({ length: dc }, (_, i) => i);
    function find(x: number): number { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; }
    for (const e of edges) {
      const pi = find(e.i), pj = find(e.j);
      if (pi !== pj) {
        parent[pi] = pj;
        connections.push({
          from: { x: clusters[e.i].cx, y: clusters[e.i].cy },
          to: { x: clusters[e.j].cx, y: clusters[e.j].cy },
          clusterA: clusters[e.i].name,
          clusterB: clusters[e.j].name,
        });
        if (connections.length === dc - 1) break;
      }
    }
  }

  const standalones: StandaloneData[] = standaloneFiles.map((file, i) => {
    const spacing = viewW / (standaloneFiles.length + 1);
    return {
      name: file.name.replace(/\.md$/, ""),
      id: file.id || "",
      x: spacing * (i + 1),
      y: viewH - 40,
      color: file.tagColor || "var(--tag-code)",
    };
  });

  const totalFiles = folders.reduce((s, f) => s + (f.children?.length || 0), 0) + standaloneFiles.length;
  return { clusters, connections, standalones, totalFiles };
}

// --- Component ---

const VIEW_W = 900;
const VIEW_H = 550;
const CX = VIEW_W / 2;
const CY = VIEW_H / 2 + 20;

interface HudProps {
  fileTree: FileNode[];
  onSelect?: (fileId: string) => void;
}

export default function HudVisualization({ fileTree, onSelect }: HudProps) {
  const [hovered, setHovered] = useState<string | null>(null);
  const [hoveredCluster, setHoveredCluster] = useState<string | null>(null);
  const { clusters, connections, standalones, totalFiles } = useMemo(() => layoutHud(fileTree, VIEW_W, VIEW_H), [fileTree]);

  const handleSelect = useCallback((id: string) => {
    if (id && onSelect) onSelect(id);
  }, [onSelect]);

  function ticks(cx: number, cy: number, r: number, count: number, len: number) {
    const result: { x1: number; y1: number; x2: number; y2: number }[] = [];
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const cos = Math.cos(a), sin = Math.sin(a);
      result.push({ x1: cx + cos * (r - len), y1: cy + sin * (r - len), x2: cx + cos * r, y2: cy + sin * r });
    }
    return result;
  }

  function wedge(cx: number, cy: number, r: number, startDeg: number, endDeg: number) {
    const a1 = (startDeg * Math.PI) / 180, a2 = (endDeg * Math.PI) / 180;
    const large = endDeg - startDeg > 180 ? 1 : 0;
    return `M ${cx} ${cy} L ${cx + Math.cos(a1) * r} ${cy + Math.sin(a1) * r} A ${r} ${r} 0 ${large} 1 ${cx + Math.cos(a2) * r} ${cy + Math.sin(a2) * r} Z`;
  }

  // Derive hovered file's blip position for info card
  const hoveredBlip = useMemo(() => {
    if (!hovered) return null;
    for (const cl of clusters) {
      for (const file of cl.files) {
        if (`${cl.name}-${file.name}` === hovered) {
          const rad = (file.angle * Math.PI) / 180;
          const r = file.ring === "outer" ? cl.outerR : cl.innerR;
          return {
            x: cl.cx + Math.cos(rad) * r,
            y: cl.cy + Math.sin(rad) * r,
            name: file.name,
            tag: file.tag,
            color: cl.color,
            right: cl.cx + Math.cos(rad) * r > cl.cx,
          };
        }
      }
    }
    return null;
  }, [hovered, clusters]);

  return (
    <svg className="hud-svg" viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} xmlns="http://www.w3.org/2000/svg">
      <defs>
        <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="4" result="b" />
          <feMerge><feMergeNode in="b" /><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
        <filter id="glow-lg" x="-100%" y="-100%" width="300%" height="300%">
          <feGaussianBlur stdDeviation="8" result="b" />
          <feMerge><feMergeNode in="b" /><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
        <filter id="glow-intense" x="-100%" y="-100%" width="300%" height="300%">
          <feGaussianBlur stdDeviation="6" result="b" />
          <feMerge><feMergeNode in="b" /><feMergeNode in="b" /><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
        <linearGradient id="scan-fade" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="var(--accent)" stopOpacity="0" />
          <stop offset="50%" stopColor="var(--accent)" stopOpacity="0.25" />
          <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
        </linearGradient>
        <pattern id="hex-grid" width="36" height="62.35" patternUnits="userSpaceOnUse">
          <circle cx="0" cy="0" r="0.7" fill="var(--text-dim)" opacity="0.12" />
          <circle cx="36" cy="0" r="0.7" fill="var(--text-dim)" opacity="0.12" />
          <circle cx="18" cy="31.18" r="0.7" fill="var(--text-dim)" opacity="0.12" />
          <circle cx="0" cy="62.35" r="0.7" fill="var(--text-dim)" opacity="0.12" />
          <circle cx="36" cy="62.35" r="0.7" fill="var(--text-dim)" opacity="0.12" />
        </pattern>
      </defs>

      {/* Hex grid background */}
      <rect x="0" y="0" width={VIEW_W} height={VIEW_H} fill="url(#hex-grid)" />

      {/* Center range rings */}
      {[100, 190, 280].map((r, i) => (
        <circle key={`rr-${r}`} cx={CX} cy={CY} r={r} fill="none" stroke="var(--accent-dim)" strokeWidth="0.5" strokeDasharray="3 8" opacity="0.06">
          <animate attributeName="opacity" values="0.04;0.09;0.04" dur={`${8 + i * 3}s`} repeatCount="indefinite" begin={`${i * 2}s`} />
        </circle>
      ))}

      {/* Scan lines */}
      <rect x="0" y="0" width={VIEW_W} height="2" fill="url(#scan-fade)" opacity="0.5">
        <animate attributeName="y" from="-10" to={VIEW_H + 10} dur="5s" repeatCount="indefinite" />
      </rect>
      <rect x="0" y="0" width={VIEW_W} height="1" fill="url(#scan-fade)" opacity="0.25">
        <animate attributeName="y" from={VIEW_H + 10} to="-10" dur="7s" repeatCount="indefinite" />
      </rect>

      {/* ===== CONNECTIONS ===== */}
      {connections.map((conn, i) => {
        const dx = conn.to.x - conn.from.x, dy = conn.to.y - conn.from.y;
        const len = Math.sqrt(dx * dx + dy * dy);
        const tickCount = Math.max(2, Math.floor(len / 80));
        const path = `M ${conn.from.x} ${conn.from.y} L ${conn.to.x} ${conn.to.y}`;
        const isHighlighted = hoveredCluster && (conn.clusterA === hoveredCluster || conn.clusterB === hoveredCluster);
        const isDimmed = hoveredCluster && !isHighlighted;
        const connOpacity = isDimmed ? 0.08 : isHighlighted ? 0.4 : 0.15;
        return (
          <g key={`conn-${i}`} style={{ transition: "opacity 0.3s ease" }} opacity={isDimmed ? 0.3 : 1}>
            <line x1={conn.from.x} y1={conn.from.y} x2={conn.to.x} y2={conn.to.y} stroke="var(--accent)" strokeWidth="1.5" opacity={connOpacity} />
            <line x1={conn.from.x} y1={conn.from.y} x2={conn.to.x} y2={conn.to.y} stroke="var(--accent)" strokeWidth="0.8" opacity={isHighlighted ? 0.35 : 0.2} filter="url(#glow)" />
            <line x1={conn.from.x} y1={conn.from.y} x2={conn.to.x} y2={conn.to.y} stroke="var(--accent)" strokeWidth="0.8" opacity="0.3" strokeDasharray="8 16" className="hud-flow" style={{ animationDuration: `${2 + i * 0.5}s` }} />
            {Array.from({ length: tickCount }, (_, t) => {
              const frac = (t + 1) / (tickCount + 1);
              const x = conn.from.x + dx * frac, y = conn.from.y + dy * frac;
              const nx = -dy / len * 5, ny = dx / len * 5;
              return (
                <g key={`tk-${t}`}>
                  <line x1={x + nx} y1={y + ny} x2={x - nx} y2={y - ny} stroke="var(--accent)" strokeWidth="1" opacity="0.25" />
                  <circle cx={x} cy={y} r="1.5" fill="var(--accent)" opacity="0.2" />
                </g>
              );
            })}
            {[0, 1, 2].map(p => (
              <circle key={`p-${p}`} r={3.5 - p * 0.8} fill="var(--accent)" filter="url(#glow)" opacity={0.9 - p * 0.15}>
                <animateMotion dur={`${3.5 + i * 1.2}s`} repeatCount="indefinite" begin={`${i * 1.5 + p * 1.3}s`} path={path} />
              </circle>
            ))}
          </g>
        );
      })}

      {/* ===== CLUSTERS ===== */}
      {clusters.map((cl) => {
        const arc = (r: number, startDeg: number, endDeg: number) => {
          const s = (startDeg * Math.PI) / 180, e = (endDeg * Math.PI) / 180;
          const sx = cl.cx + Math.cos(s) * r, sy = cl.cy + Math.sin(s) * r;
          const ex = cl.cx + Math.cos(e) * r, ey = cl.cy + Math.sin(e) * r;
          const large = endDeg - startDeg > 180 ? 1 : 0;
          return `M ${sx} ${sy} A ${r} ${r} 0 ${large} 1 ${ex} ${ey}`;
        };

        const tickMarks = ticks(cl.cx, cl.cy, cl.outerR + 3, 36, 4);
        const scanArc = arc(cl.outerR, -30, 40);
        const rotDir = cl.animIndex % 2 === 0 ? 360 : -360;
        const rotDur = `${12 + cl.animIndex * 3}s`;
        const isThisHovered = hoveredCluster === cl.name;
        const isSiblingHovered = hoveredCluster !== null && !isThisHovered;

        return (
          <g
            key={cl.name}
            className="hud-cluster"
            style={{ opacity: isSiblingHovered ? 0.25 : 1, transition: "opacity 0.3s ease" }}
            onMouseEnter={() => setHoveredCluster(cl.name)}
            onMouseLeave={() => setHoveredCluster(null)}
          >
            {/* Ambient glow */}
            <circle cx={cl.cx} cy={cl.cy} r={cl.outerR + 25} fill={cl.color} opacity={isThisHovered ? 0.1 : 0.06} />
            <circle cx={cl.cx} cy={cl.cy} r={cl.outerR + 50} fill={cl.color} opacity={isThisHovered ? 0.04 : 0.02} />

            {/* Outer ring */}
            <circle cx={cl.cx} cy={cl.cy} r={cl.outerR} fill="none" stroke={cl.color} strokeWidth={isThisHovered ? "1.8" : "1.2"} opacity={isThisHovered ? 0.5 : 0.3} className="hud-ring" style={{ animationDelay: `${cl.animIndex * 0.3}s`, transition: "opacity 0.3s, stroke-width 0.3s" }} />
            {/* Inner ring */}
            <circle cx={cl.cx} cy={cl.cy} r={cl.innerR} fill="none" stroke={cl.color} strokeWidth="0.8" opacity="0.18" strokeDasharray="6 10" className="hud-ring" style={{ animationDelay: `${cl.animIndex * 0.3 + 0.15}s` }} />

            {/* Tick marks */}
            {tickMarks.map((t, i) => (
              <line key={`tick-${i}`} x1={t.x1} y1={t.y1} x2={t.x2} y2={t.y2} stroke={cl.color} strokeWidth={i % 9 === 0 ? "1" : "0.4"} opacity={i % 9 === 0 ? "0.5" : "0.25"} />
            ))}

            {/* Bearing labels */}
            {[0, 90, 180, 270].map(deg => {
              const rad = (deg * Math.PI) / 180;
              const bx = cl.cx + Math.cos(rad) * (cl.outerR + 13);
              const by = cl.cy + Math.sin(rad) * (cl.outerR + 13);
              const anchor = deg === 0 ? "start" : deg === 180 ? "end" : "middle";
              return (
                <text key={`b-${deg}`} x={bx} y={by + 2} textAnchor={anchor} fill={cl.color} fontFamily="var(--font-mono)" fontSize="6.5" opacity="0.5" letterSpacing="0.05em">
                  {String(deg).padStart(3, "0")}
                </text>
              );
            })}

            {/* Bright arc segments */}
            <path d={arc(cl.outerR, -90, 0)} fill="none" stroke={cl.color} strokeWidth="2.5" opacity="0.55" strokeLinecap="round" />
            <path d={arc(cl.outerR, 90, 150)} fill="none" stroke={cl.color} strokeWidth="1.5" opacity="0.35" strokeLinecap="round" />

            {/* Filled wedge */}
            {(() => {
              const a1 = (-60 * Math.PI) / 180, a2 = (-20 * Math.PI) / 180;
              return <path d={`M ${cl.cx} ${cl.cy} L ${cl.cx + Math.cos(a1) * cl.outerR} ${cl.cy + Math.sin(a1) * cl.outerR} A ${cl.outerR} ${cl.outerR} 0 0 1 ${cl.cx + Math.cos(a2) * cl.outerR} ${cl.cy + Math.sin(a2) * cl.outerR} Z`} fill={cl.color} opacity="0.06" />;
            })()}

            {/* Radar sweep */}
            <g>
              <path d={wedge(cl.cx, cl.cy, cl.outerR, -100, 40)} fill={cl.color} opacity="0.025" />
              <path d={wedge(cl.cx, cl.cy, cl.outerR, -60, 40)} fill={cl.color} opacity="0.035" />
              <path d={wedge(cl.cx, cl.cy, cl.outerR, -30, 40)} fill={cl.color} opacity="0.045" />
              <path d={scanArc} fill="none" stroke={cl.color} strokeWidth="3" opacity="0.7" filter="url(#glow-intense)" strokeLinecap="round" />
              <animateTransform attributeName="transform" type="rotate" from={`0 ${cl.cx} ${cl.cy}`} to={`${rotDir} ${cl.cx} ${cl.cy}`} dur={rotDur} repeatCount="indefinite" />
            </g>

            {/* Pulse wave */}
            <circle cx={cl.cx} cy={cl.cy} r="4" fill="none" stroke={cl.color} strokeWidth="1.5" opacity="0">
              <animate attributeName="r" values={`4;${cl.outerR + 10}`} dur="4s" repeatCount="indefinite" begin={`${cl.animIndex * 1.5}s`} />
              <animate attributeName="opacity" values="0.4;0" dur="4s" repeatCount="indefinite" begin={`${cl.animIndex * 1.5}s`} />
            </circle>

            {/* Center crosshair */}
            <line x1={cl.cx - 16} y1={cl.cy} x2={cl.cx + 16} y2={cl.cy} stroke={cl.color} strokeWidth="1" opacity="0.6" />
            <line x1={cl.cx} y1={cl.cy - 16} x2={cl.cx} y2={cl.cy + 16} stroke={cl.color} strokeWidth="1" opacity="0.6" />

            {/* Center node */}
            <circle cx={cl.cx} cy={cl.cy} r="8" fill={cl.color} opacity="0.2" filter="url(#glow-lg)" />
            <circle cx={cl.cx} cy={cl.cy} r="5" fill={cl.color} opacity="0.8" filter="url(#glow-intense)" />
            <circle cx={cl.cx} cy={cl.cy} r="2" fill="white" opacity="0.95" />

            {/* Label */}
            <text x={cl.cx} y={cl.cy - cl.outerR - 22} textAnchor="middle" fill={cl.color} fontFamily="var(--font-mono)" fontSize="11" fontWeight="600" letterSpacing="0.2em" opacity="0.9">[ {cl.name} ]</text>

            {/* Mini data panel */}
            {(() => {
              const px = cl.cx + cl.outerR + 10, py = cl.cy - cl.outerR + 5;
              return (
                <g opacity="0.9" className="hud-panel">
                  <rect x={px} y={py} width="80" height="28" fill="none" stroke={cl.color} strokeWidth="0.6" opacity="0.5" rx="1" />
                  <text x={px + 6} y={py + 11} fill={cl.color} fontFamily="var(--font-mono)" fontSize="7" opacity="0.85" letterSpacing="0.05em">{cl.files.length} FILES</text>
                  <text x={px + 6} y={py + 22} fill={cl.color} fontFamily="var(--font-mono)" fontSize="7" opacity="0.6" letterSpacing="0.05em">ACTIVE</text>
                </g>
              );
            })()}

            {/* Invisible hover target for the ring area */}
            <circle cx={cl.cx} cy={cl.cy} r={cl.outerR + 5} fill="transparent" />

            {/* File blips */}
            {cl.files.map((file, fi) => {
              const rad = (file.angle * Math.PI) / 180;
              const r = file.ring === "outer" ? cl.outerR : cl.innerR;
              const bx = cl.cx + Math.cos(rad) * r;
              const by = cl.cy + Math.sin(rad) * r;
              const isHov = hovered === `${cl.name}-${file.name}`;
              const labelRight = bx > cl.cx;

              return (
                <g key={`blip-${fi}`}
                  onMouseEnter={() => setHovered(`${cl.name}-${file.name}`)}
                  onMouseLeave={() => setHovered(null)}
                  onClick={() => handleSelect(file.id)}
                  style={{ cursor: file.id ? "pointer" : "default" }}
                  className="hud-blip"
                >
                  {/* Larger invisible hit target */}
                  <circle cx={bx} cy={by} r="12" fill="transparent" />
                  <circle cx={bx} cy={by} r="5" fill={cl.color} opacity="0.2" filter="url(#glow)" />
                  <circle cx={bx} cy={by} r={isHov ? "5" : "3.5"} fill={cl.color} opacity={isHov ? "1" : "0.7"} filter={isHov ? "url(#glow-intense)" : "url(#glow)"} style={{ transition: "r 0.15s ease" }}>
                    {!isHov && <animate attributeName="opacity" values="0.5;0.9;0.5" dur={`${3 + fi * 0.7}s`} repeatCount="indefinite" />}
                  </circle>
                  {/* Leader line + label (non-hovered) */}
                  {!isHov && (
                    <>
                      <line x1={bx} y1={by} x2={bx + (labelRight ? 15 : -15)} y2={by - 10} stroke={cl.color} strokeWidth="0.7" opacity="0.5" />
                      <text x={bx + (labelRight ? 18 : -18)} y={by - 12} textAnchor={labelRight ? "start" : "end"} fill="var(--text-primary)" fontFamily="var(--font-mono)" fontSize="7" opacity="0.5" fontWeight="400">{file.name}</text>
                    </>
                  )}
                </g>
              );
            })}
          </g>
        );
      })}

      {/* ===== HOVER INFO CARD ===== */}
      {hoveredBlip && (
        <g style={{ pointerEvents: "none" }}>
          {(() => {
            const cardW = 120, cardH = 28;
            const offsetX = hoveredBlip.right ? 20 : -(cardW + 20);
            const cx = hoveredBlip.x + offsetX;
            const cy = hoveredBlip.y - cardH / 2;
            return (
              <>
                {/* Leader line from blip to card */}
                <line x1={hoveredBlip.x} y1={hoveredBlip.y} x2={cx + (hoveredBlip.right ? 0 : cardW)} y2={cy + cardH / 2} stroke={hoveredBlip.color} strokeWidth="0.8" opacity="0.6" />
                <rect x={cx} y={cy} width={cardW} height={cardH} fill="var(--bg-elevated)" stroke={hoveredBlip.color} strokeWidth="0.8" opacity="0.95" rx="2" />
                <text x={cx + 8} y={cy + 11} fill={hoveredBlip.color} fontFamily="var(--font-mono)" fontSize="7.5" fontWeight="600" opacity="0.95">{hoveredBlip.name}</text>
                <text x={cx + 8} y={cy + 22} fill="var(--accent)" fontFamily="var(--font-mono)" fontSize="6.5" opacity="0.6">// {hoveredBlip.tag} &nbsp;▸ OPEN</text>
              </>
            );
          })()}
        </g>
      )}

      {/* Standalone nodes */}
      {standalones.map((s, i) => (
        <g key={`sa-${i}`}
          onClick={() => handleSelect(s.id)}
          onMouseEnter={() => setHovered(`sa-${s.name}`)}
          onMouseLeave={() => setHovered(null)}
          style={{ cursor: s.id ? "pointer" : "default", opacity: hoveredCluster ? 0.4 : 1, transition: "opacity 0.3s ease" }}
        >
          <circle cx={s.x} cy={s.y} r="10" fill="transparent" />
          <circle cx={s.x} cy={s.y} r="3" fill={s.color} opacity={hovered === `sa-${s.name}` ? "0.9" : "0.5"} filter={hovered === `sa-${s.name}` ? "url(#glow-intense)" : "url(#glow)"}>
            {hovered !== `sa-${s.name}` && <animate attributeName="opacity" values="0.3;0.6;0.3" dur={`${5 + i}s`} repeatCount="indefinite" />}
          </circle>
          <text x={s.x} y={s.y + 14} textAnchor="middle" fill="var(--text-primary)" fontFamily="var(--font-mono)" fontSize="7" opacity={hovered === `sa-${s.name}` ? "0.9" : "0.5"}>{s.name}</text>
        </g>
      ))}

      {/* Corner brackets */}
      <path d="M 15 15 L 15 55 M 15 15 L 55 15" stroke="var(--accent)" strokeWidth="1.5" opacity="0.4" />
      <path d="M 885 15 L 885 55 M 885 15 L 845 15" stroke="var(--accent)" strokeWidth="1.5" opacity="0.4" />
      <path d="M 15 535 L 15 495 M 15 535 L 55 535" stroke="var(--accent)" strokeWidth="1.5" opacity="0.4" />
      <path d="M 885 535 L 885 495 M 885 535 L 845 535" stroke="var(--accent)" strokeWidth="1.5" opacity="0.4" />

      {/* Corner telemetry — top left */}
      <text x="20" y="68" fill="var(--accent)" fontFamily="var(--font-mono)" fontSize="7" opacity="0.5" letterSpacing="0.04em">
        GRID: 40.71N 74.00W
        <animate attributeName="opacity" values="0.45;0.65;0.45" dur="4s" repeatCount="indefinite" />
      </text>
      <text x="20" y="80" fill="var(--accent)" fontFamily="var(--font-mono)" fontSize="7" opacity="0.4" letterSpacing="0.04em">MODE: PASSIVE SCAN</text>

      {/* Corner telemetry — top right */}
      <text x="880" y="68" textAnchor="end" fill="var(--accent)" fontFamily="var(--font-mono)" fontSize="7" opacity="0.5" letterSpacing="0.04em">
        UPLINK ■■■■■■■■ 98%
        <animate attributeName="opacity" values="0.45;0.65;0.45" dur="5s" repeatCount="indefinite" begin="1s" />
      </text>
      <text x="880" y="80" textAnchor="end" fill="var(--accent)" fontFamily="var(--font-mono)" fontSize="7" opacity="0.4" letterSpacing="0.04em">LATENCY: 12ms</text>

      {/* Corner telemetry — bottom left */}
      <text x="20" y="488" fill="var(--accent)" fontFamily="var(--font-mono)" fontSize="7" opacity="0.4" letterSpacing="0.04em">NET: NOMINAL</text>

      {/* Corner telemetry — bottom right */}
      <text x="880" y="488" textAnchor="end" fill="var(--accent)" fontFamily="var(--font-mono)" fontSize="7" opacity="0.4" letterSpacing="0.04em">
        SIG ■■■■■■■ OK
        <animate attributeName="opacity" values="0.35;0.55;0.35" dur="6s" repeatCount="indefinite" begin="2s" />
      </text>

      {/* Status bar */}
      <text x="25" y="545" fill="var(--accent)" fontFamily="var(--font-mono)" fontSize="8" opacity="0.5" letterSpacing="0.05em">SYS.PORTFOLIO // {clusters.length} DISTRICTS // {totalFiles} NODES</text>
      <text x="875" y="545" textAnchor="end" fill="var(--accent)" fontFamily="var(--font-mono)" fontSize="8" opacity="0.5" letterSpacing="0.05em">STATUS: ACTIVE</text>
    </svg>
  );
}
