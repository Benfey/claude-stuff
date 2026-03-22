"use client";

import { useState, useMemo, useCallback, useRef, useEffect } from "react";
import type { FileNode } from "@/lib/content";

// ────────────────────────────────────────────
// Helpers
// ────────────────────────────────────────────

function hashStr(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
  return h;
}

function seededRandom(seed: number): () => number {
  let s = seed | 0 || 1;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

function formatName(name: string): string {
  const ACRO = new Set(["sre", "ai", "api", "ci", "cd", "ml"]);
  const parts = name.split("-");
  const fi = parts.indexOf("for");
  if (fi > 0 && fi < parts.length - 1) {
    const l = parts.slice(0, fi).map((p) => (ACRO.has(p) ? p.toUpperCase() : p)).join(" ");
    const r = parts.slice(fi + 1).map((p) => (ACRO.has(p) ? p.toUpperCase() : p)).join(" ");
    return `${l} + ${r}`;
  }
  return parts.map((p) => (ACRO.has(p) ? p.toUpperCase() : p[0].toUpperCase() + p.slice(1))).join(" ");
}

const CURATED_COLORS = ["var(--tag-sre)", "var(--tag-ai)", "var(--tag-ops)", "var(--tag-code)", "var(--accent)"];

function getColor(folder: FileNode, idx: number): string {
  if (idx < CURATED_COLORS.length) return folder.children?.[0]?.tagColor || CURATED_COLORS[idx];
  const hue = ((idx * 137.5) + 30) % 360;
  return `hsl(${hue}, 50%, 58%)`;
}

// ────────────────────────────────────────────
// Types
// ────────────────────────────────────────────

interface StarData {
  x: number; y: number; r: number;
  name: string; id: string;
  constellation: string; color: string;
  brightness: number; animDelay: number;
}

interface ConstellationData {
  name: string; color: string;
  cx: number; cy: number;
  stars: StarData[]; linePath: string;
  lineLength: number; nebulaR: number;
  animIndex: number;
}

interface Connection {
  path: string; length: number;
}

interface BgStar {
  x: number; y: number; r: number;
  color: string;
  opacity: number; twinkleDelay: number; twinkleDur: number;
}

interface BrightStar {
  x: number; y: number;
  flareSize: number;
  rotSpeed: number;
  pulseDelay: number;
}

interface AmbientNebula {
  x: number; y: number; r: number;
  color: string; opacity: number;
}

// ────────────────────────────────────────────
// MST (Kruskal's)
// ────────────────────────────────────────────

function computeMST(nodes: { cx: number; cy: number }[]): [number, number][] {
  if (nodes.length <= 1) return [];
  const edges: { i: number; j: number; d: number }[] = [];
  for (let i = 0; i < nodes.length; i++)
    for (let j = i + 1; j < nodes.length; j++) {
      const dx = nodes[i].cx - nodes[j].cx, dy = nodes[i].cy - nodes[j].cy;
      edges.push({ i, j, d: dx * dx + dy * dy });
    }
  edges.sort((a, b) => a.d - b.d);
  const parent = Array.from({ length: nodes.length }, (_, i) => i);
  function find(x: number): number { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; }
  const result: [number, number][] = [];
  for (const e of edges) {
    const pi = find(e.i), pj = find(e.j);
    if (pi !== pj) { parent[pi] = pj; result.push([e.i, e.j]); if (result.length === nodes.length - 1) break; }
  }
  return result;
}

// ────────────────────────────────────────────
// Layout
// ────────────────────────────────────────────

const VIEW_W = 900;
const VIEW_H = 600;
// Extended area for zoom-out: stars/nebulae cover well beyond the viewport
const EXT = 500; // extension beyond viewport in each direction

function layoutConstellations(fileTree: FileNode[]) {
  const empty = { constellations: [] as ConstellationData[], standalones: [] as StarData[], connections: [] as Connection[], bgStars: [] as BgStar[], brightStars: [] as BrightStar[], ambientNebulae: [] as AmbientNebula[] };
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

  const cx = VIEW_W / 2;
  const cy = VIEW_H / 2 + 15;

  // Wider layout — use more of the viewport
  const layoutRx = dc <= 2 ? VIEW_W * 0.25 : dc <= 4 ? VIEW_W * 0.30 : VIEW_W * 0.34;
  const layoutRy = dc <= 2 ? VIEW_H * 0.22 : dc <= 4 ? VIEW_H * 0.27 : VIEW_H * 0.32;
  const baseSpread = dc <= 3 ? 75 : dc <= 6 ? 58 : 42;

  const constellations: ConstellationData[] = [];
  let globalIdx = 0;

  for (let i = 0; i < dc; i++) {
    const folder = folders[i];
    const children = folder.children || [];
    const color = getColor(folder, i);
    const name = formatName(folder.name);

    const angle = -Math.PI / 2 + (i / dc) * Math.PI * 2;
    const conCx = dc === 1 ? cx : cx + Math.cos(angle) * layoutRx;
    const conCy = dc === 1 ? cy : cy + Math.sin(angle) * layoutRy;

    const rng = seededRandom(hashStr(folder.name));
    const spread = baseSpread * Math.min(1.3, 0.6 + children.length * 0.18);
    const stars: StarData[] = [];

    for (let si = 0; si < children.length; si++) {
      const file = children[si];
      const importance = 1 - si / Math.max(children.length - 1, 1);
      const spiralAngle = (si / children.length) * Math.PI * 2 + rng() * 0.9;
      const dist = (0.25 + si * 0.75 / Math.max(children.length - 1, 1)) * spread + (rng() - 0.5) * 20;

      stars.push({
        x: conCx + Math.cos(spiralAngle) * dist,
        y: conCy + Math.sin(spiralAngle) * dist,
        r: 2.8 + importance * 2.8,
        name: file.name.replace(/\.md$/, ""),
        id: file.id || "",
        constellation: name, color, brightness: 0.5 + importance * 0.5,
        animDelay: globalIdx++ * 0.06,
      });
    }

    let linePath = "";
    let lineLength = 0;
    if (stars.length >= 2) {
      linePath = `M ${stars[0].x} ${stars[0].y}`;
      for (let si = 1; si < stars.length; si++) {
        linePath += ` L ${stars[si].x} ${stars[si].y}`;
        const dx = stars[si].x - stars[si - 1].x, dy = stars[si].y - stars[si - 1].y;
        lineLength += Math.sqrt(dx * dx + dy * dy);
      }
    }

    constellations.push({
      name, color, cx: conCx, cy: conCy, stars, linePath,
      lineLength, nebulaR: spread * 1.5, animIndex: i,
    });
  }

  // Standalone stars
  const standalones: StarData[] = standaloneFiles.map((file, i) => {
    const angle = Math.PI * 0.2 + (i / Math.max(standaloneFiles.length - 1, 1)) * Math.PI * 0.6;
    const dist = VIEW_H * 0.36;
    return {
      x: cx + Math.cos(angle) * dist * 1.2,
      y: cy + Math.sin(angle) * dist + 25,
      r: 3.5,
      name: file.name.replace(/\.md$/, ""),
      id: file.id || "",
      constellation: "", color: file.tagColor || "var(--tag-code)",
      brightness: 0.8, animDelay: globalIdx++ * 0.06,
    };
  });

  // Inter-constellation connections (MST) — connect nearest stars between groups
  const mstEdges = computeMST(constellations);
  const connections: Connection[] = mstEdges.map(([i, j]) => {
    const starsA = constellations[i].stars, starsB = constellations[j].stars;
    let bestDist = Infinity, bestA = starsA[0], bestB = starsB[0];
    for (const sa of starsA) {
      for (const sb of starsB) {
        const d = (sa.x - sb.x) ** 2 + (sa.y - sb.y) ** 2;
        if (d < bestDist) { bestDist = d; bestA = sa; bestB = sb; }
      }
    }
    return { path: `M ${bestA.x} ${bestA.y} L ${bestB.x} ${bestB.y}`, length: Math.sqrt(bestDist) };
  });

  // Background stars — Milky Way band distribution
  // Diagonal band runs from top-left to bottom-right. Stars are gaussian-distributed
  // around the band center, creating a dense powdery core that fades to sparse edges.
  const bgRng = seededRandom(42);
  const STAR_COLORS = ["var(--text-primary)", "var(--text-primary)", "var(--text-primary)",
    "color-mix(in srgb, var(--tag-sre) 40%, white)", "color-mix(in srgb, var(--accent) 30%, white)", "white"];

  // Box-Muller gaussian from uniform random pair
  function gaussian(rng: () => number): number {
    const u1 = rng(), u2 = rng();
    return Math.sqrt(-2 * Math.log(u1 || 0.001)) * Math.cos(2 * Math.PI * u2);
  }

  // Band axis: angle ~35° from horizontal, through viewport center
  const bandAngle = 0.6; // radians (~35°)
  const bandCos = Math.cos(bandAngle), bandSin = Math.sin(bandAngle);
  const bandCx = VIEW_W / 2, bandCy = VIEW_H / 2;

  const bgStars: BgStar[] = [];

  // Dense band stars — sub-pixel, packed tight along the band
  for (let i = 0; i < 250; i++) {
    // Position along band axis (uniform, extended)
    const along = (bgRng() - 0.5) * (VIEW_W + EXT * 2) * 1.2;
    // Position perpendicular to band (gaussian, σ ≈ 90)
    const perp = gaussian(bgRng) * 90;
    const x = bandCx + along * bandCos - perp * bandSin;
    const y = bandCy + along * bandSin + perp * bandCos;
    // Stars near band center are smaller and denser (dust), edges are bigger
    const distFromCenter = Math.abs(perp) / 90;
    bgStars.push({
      x, y,
      r: 0.15 + bgRng() * (distFromCenter < 0.5 ? 0.5 : 1.2),
      color: STAR_COLORS[Math.floor(bgRng() * STAR_COLORS.length)],
      opacity: 0.06 + bgRng() * (distFromCenter < 0.3 ? 0.25 : 0.4),
      twinkleDelay: bgRng() * 12,
      twinkleDur: 3 + bgRng() * 6,
    });
  }

  // Scattered field stars — uniform distribution, sparser, larger
  for (let i = 0; i < 120; i++) {
    bgStars.push({
      x: -EXT + bgRng() * (VIEW_W + EXT * 2),
      y: -EXT + bgRng() * (VIEW_H + EXT * 2),
      r: 0.3 + bgRng() * 1.4,
      color: STAR_COLORS[Math.floor(bgRng() * STAR_COLORS.length)],
      opacity: 0.1 + bgRng() * 0.4,
      twinkleDelay: bgRng() * 12,
      twinkleDur: 3 + bgRng() * 6,
    });
  }

  // Bright cross-flare stars
  const brRng = seededRandom(77);
  const brightStars: BrightStar[] = Array.from({ length: 7 }, () => ({
    x: -EXT * 0.5 + brRng() * (VIEW_W + EXT),
    y: -EXT * 0.5 + brRng() * (VIEW_H + EXT),
    flareSize: 8 + brRng() * 18,
    rotSpeed: 25 + brRng() * 50,
    pulseDelay: brRng() * 10,
  }));

  // Ambient nebulae — positioned along/near the Milky Way band for cohesion
  // Alternating turbulent filter (1 or 2) for visual variety
  const ambientNebulae: AmbientNebula[] = [
    // Core band nebulae — larger, along the diagonal
    { x: VIEW_W * 0.2, y: VIEW_H * 0.25, r: 220, color: "var(--tag-sre)", opacity: 0.035 },
    { x: VIEW_W * 0.55, y: VIEW_H * 0.45, r: 260, color: "var(--accent)", opacity: 0.03 },
    { x: VIEW_W * 0.8, y: VIEW_H * 0.65, r: 200, color: "var(--tag-ai)", opacity: 0.03 },
    // Off-band wisps — smaller, add color to sparse areas
    { x: VIEW_W * 0.1, y: VIEW_H * 0.7, r: 160, color: "var(--tag-ops)", opacity: 0.02 },
    { x: VIEW_W * 0.9, y: VIEW_H * 0.2, r: 150, color: "var(--tag-code)", opacity: 0.02 },
  ];

  return { constellations, standalones, connections, bgStars, brightStars, ambientNebulae };
}

// ────────────────────────────────────────────
// Component
// ────────────────────────────────────────────

interface ConstellationMapProps {
  fileTree: FileNode[];
  focusedId?: string | null;
  onSelect?: (id: string) => void;
  onClickBackground?: () => void;
}

export default function ConstellationMap({ fileTree, focusedId, onSelect, onClickBackground }: ConstellationMapProps) {
  const [hovered, setHovered] = useState<string | null>(null);
  const [hoveredGroup, setHoveredGroup] = useState<string | null>(null);

  // ── Mobile detection (skip expensive filters + reduce particles) ──
  const [isMobile, setIsMobile] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    setIsMobile(mq.matches);
    const handler = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  const { constellations, standalones, connections, bgStars, brightStars, ambientNebulae } = useMemo(
    () => layoutConstellations(fileTree), [fileTree]
  );

  // ── Find star by ID ──
  const allStars = useMemo(() => {
    const stars: StarData[] = [];
    constellations.forEach((c) => stars.push(...c.stars));
    stars.push(...standalones);
    return stars;
  }, [constellations, standalones]);

  const focusedStar = useMemo(
    () => (focusedId ? allStars.find((s) => s.id === focusedId) : null),
    [focusedId, allStars]
  );

  // ── Camera state (ref-based for RAF performance) ──
  const svgRef = useRef<SVGSVGElement>(null);
  const viewBoxRef = useRef({ x: 0, y: 0, w: VIEW_W, h: VIEW_H });
  const targetVB = useRef({ x: 0, y: 0, w: VIEW_W, h: VIEW_H });
  const isDragging = useRef(false);
  const dragStart = useRef({ cx: 0, cy: 0, vbx: 0, vby: 0 });
  const dragDist = useRef(0);

  // ── Parallax refs ──
  const bgLayerRef = useRef<SVGGElement>(null);
  const nebulaLayerRef = useRef<SVGGElement>(null);
  const connLayerRef = useRef<SVGGElement>(null);
  const mainLayerRef = useRef<SVGGElement>(null);
  const mouseTarget = useRef({ x: 0, y: 0 });
  const mouseCurrent = useRef({ x: 0, y: 0 });

  // ── Update camera target when focus changes ──
  useEffect(() => {
    if (focusedStar) {
      const scale = 2.8;
      const zw = VIEW_W / scale, zh = VIEW_H / scale;
      if (isMobile) {
        // Mobile: content panel is bottom drawer — center star in top 40% of view
        targetVB.current = { x: focusedStar.x - zw * 0.5, y: focusedStar.y - zh * 0.35, w: zw, h: zh };
      } else {
        // Desktop: content panel is right overlay — center star in left 55%
        targetVB.current = { x: focusedStar.x - zw * 0.35, y: focusedStar.y - zh * 0.5, w: zw, h: zh };
      }
    } else {
      targetVB.current = { x: 0, y: 0, w: VIEW_W, h: VIEW_H };
    }
  }, [focusedStar, isMobile]);

  // ── RAF loop: viewBox lerp + parallax ──
  useEffect(() => {
    let raf: number;
    const vb = viewBoxRef.current;

    function tick() {
      // Lerp viewBox toward target (skipped during drag — user is in control)
      if (!isDragging.current) {
        const lerp = 0.06;
        const t = targetVB.current;
        vb.x += (t.x - vb.x) * lerp;
        vb.y += (t.y - vb.y) * lerp;
        vb.w += (t.w - vb.w) * lerp;
        vb.h += (t.h - vb.h) * lerp;
      }
      svgRef.current?.setAttribute("viewBox", `${vb.x} ${vb.y} ${vb.w} ${vb.h}`);

      // Parallax (pauses during drag)
      if (!isDragging.current) {
        const lp = 0.06;
        const mc = mouseCurrent.current, mt = mouseTarget.current;
        mc.x += (mt.x - mc.x) * lp;
        mc.y += (mt.y - mc.y) * lp;
      }
      const mc = mouseCurrent.current;
      bgLayerRef.current?.setAttribute("transform", `translate(${mc.x * -3}, ${mc.y * -2})`);
      nebulaLayerRef.current?.setAttribute("transform", `translate(${mc.x * -6}, ${mc.y * -4})`);
      connLayerRef.current?.setAttribute("transform", `translate(${mc.x * -8}, ${mc.y * -5})`);
      mainLayerRef.current?.setAttribute("transform", `translate(${mc.x * -10}, ${mc.y * -7})`);

      raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  // ── Interaction: drag, scroll-zoom, parallax, touch ──
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;

    function onMouseDown(e: MouseEvent) {
      if (e.button !== 0) return;
      isDragging.current = true;
      dragDist.current = 0;
      dragStart.current = { cx: e.clientX, cy: e.clientY, vbx: viewBoxRef.current.x, vby: viewBoxRef.current.y };
      svg!.classList.add("is-dragging");
    }

    function onMouseMove(e: MouseEvent) {
      const r = svg!.getBoundingClientRect();

      if (isDragging.current) {
        const vb = viewBoxRef.current;
        const dx = (e.clientX - dragStart.current.cx) * (vb.w / r.width);
        const dy = (e.clientY - dragStart.current.cy) * (vb.h / r.height);
        vb.x = dragStart.current.vbx - dx;
        vb.y = dragStart.current.vby - dy;
        targetVB.current.x = vb.x;
        targetVB.current.y = vb.y;
        dragDist.current += Math.abs(e.movementX) + Math.abs(e.movementY);
      } else {
        // Parallax tracking
        mouseTarget.current.x = (e.clientX - r.left) / r.width - 0.5;
        mouseTarget.current.y = (e.clientY - r.top) / r.height - 0.5;
      }
    }

    function onMouseUp() {
      if (isDragging.current) {
        isDragging.current = false;
        svg!.classList.remove("is-dragging");
      }
    }

    function onMouseLeave() {
      mouseTarget.current.x = 0;
      mouseTarget.current.y = 0;
      if (isDragging.current) {
        isDragging.current = false;
        svg!.classList.remove("is-dragging");
      }
    }

    function onWheel(e: WheelEvent) {
      e.preventDefault();
      const r = svg!.getBoundingClientRect();
      const vb = viewBoxRef.current;
      // Cursor in SVG coords
      const mx = vb.x + ((e.clientX - r.left) / r.width) * vb.w;
      const my = vb.y + ((e.clientY - r.top) / r.height) * vb.h;
      // Zoom
      const factor = e.deltaY > 0 ? 1.08 : 1 / 1.08;
      const newW = Math.max(VIEW_W / 5, Math.min(VIEW_W * 2, vb.w * factor));
      const newH = Math.max(VIEW_H / 5, Math.min(VIEW_H * 2, vb.h * factor));
      const ratio = newW / vb.w;
      vb.x = mx - (mx - vb.x) * ratio;
      vb.y = my - (my - vb.y) * ratio;
      vb.w = newW;
      vb.h = newH;
      targetVB.current = { x: vb.x, y: vb.y, w: vb.w, h: vb.h };
    }

    // ── Touch: 1-finger pan, 2-finger pinch ──
    let lastPinchDist = 0;

    function onTouchStart(e: TouchEvent) {
      if (e.touches.length === 1) {
        isDragging.current = true;
        dragDist.current = 0;
        dragStart.current = { cx: e.touches[0].clientX, cy: e.touches[0].clientY, vbx: viewBoxRef.current.x, vby: viewBoxRef.current.y };
      } else if (e.touches.length === 2) {
        isDragging.current = false;
        const dx = e.touches[1].clientX - e.touches[0].clientX;
        const dy = e.touches[1].clientY - e.touches[0].clientY;
        lastPinchDist = Math.sqrt(dx * dx + dy * dy);
      }
    }

    function onTouchMove(e: TouchEvent) {
      e.preventDefault();
      const r = svg!.getBoundingClientRect();
      const vb = viewBoxRef.current;

      if (e.touches.length === 1 && isDragging.current) {
        const dx = (e.touches[0].clientX - dragStart.current.cx) * (vb.w / r.width);
        const dy = (e.touches[0].clientY - dragStart.current.cy) * (vb.h / r.height);
        vb.x = dragStart.current.vbx - dx;
        vb.y = dragStart.current.vby - dy;
        targetVB.current.x = vb.x;
        targetVB.current.y = vb.y;
      } else if (e.touches.length === 2 && lastPinchDist > 0) {
        const dx = e.touches[1].clientX - e.touches[0].clientX;
        const dy = e.touches[1].clientY - e.touches[0].clientY;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const mid = { x: (e.touches[0].clientX + e.touches[1].clientX) / 2, y: (e.touches[0].clientY + e.touches[1].clientY) / 2 };
        const mx = vb.x + ((mid.x - r.left) / r.width) * vb.w;
        const my = vb.y + ((mid.y - r.top) / r.height) * vb.h;
        const factor = lastPinchDist / dist;
        const newW = Math.max(VIEW_W / 5, Math.min(VIEW_W * 2, vb.w * factor));
        const newH = Math.max(VIEW_H / 5, Math.min(VIEW_H * 2, vb.h * factor));
        const ratio = newW / vb.w;
        vb.x = mx - (mx - vb.x) * ratio;
        vb.y = my - (my - vb.y) * ratio;
        vb.w = newW;
        vb.h = newH;
        targetVB.current = { x: vb.x, y: vb.y, w: vb.w, h: vb.h };
        lastPinchDist = dist;
      }
    }

    function onTouchEnd() { isDragging.current = false; lastPinchDist = 0; }

    svg.addEventListener("mousedown", onMouseDown);
    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mouseup", onMouseUp);
    svg.addEventListener("mouseleave", onMouseLeave);
    svg.addEventListener("wheel", onWheel, { passive: false });
    svg.addEventListener("touchstart", onTouchStart, { passive: false });
    svg.addEventListener("touchmove", onTouchMove, { passive: false });
    svg.addEventListener("touchend", onTouchEnd);

    return () => {
      svg.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseup", onMouseUp);
      svg.removeEventListener("mouseleave", onMouseLeave);
      svg.removeEventListener("wheel", onWheel);
      svg.removeEventListener("touchstart", onTouchStart);
      svg.removeEventListener("touchmove", onTouchMove);
      svg.removeEventListener("touchend", onTouchEnd);
    };
  }, []);

  const handleSelect = useCallback(
    (id: string) => { if (id && onSelect) onSelect(id); },
    [onSelect]
  );

  // Suppress click after drag (>4px movement = drag, not click)
  const handleBgClick = useCallback(
    (e: React.MouseEvent) => {
      if (dragDist.current > 4) return;
      if ((e.target as Element).tagName === "rect" && onClickBackground) onClickBackground();
    },
    [onClickBackground]
  );

  const wasDrag = useCallback(() => dragDist.current > 4, []);

  // Double-click resets view to overview
  const handleDoubleClick = useCallback(() => {
    targetVB.current = { x: 0, y: 0, w: VIEW_W, h: VIEW_H };
    if (onClickBackground) onClickBackground();
  }, [onClickBackground]);

  // ── Hovered star for tooltip ──
  const hoveredStar = useMemo(() => {
    if (!hovered) return null;
    for (const c of constellations) {
      const s = c.stars.find((s) => `${c.name}-${s.name}` === hovered);
      if (s) return s;
    }
    return standalones.find((s) => `standalone-${s.name}` === hovered) || null;
  }, [hovered, constellations, standalones]);

  const isFocused = !!focusedStar;

  return (
    <svg
      ref={svgRef}
      className="constellation-svg"
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
      xmlns="http://www.w3.org/2000/svg"
      onClick={handleBgClick}
      onDoubleClick={handleDoubleClick}
    >
      <defs>
        <filter id="star-glow" x="-200%" y="-200%" width="500%" height="500%">
          <feGaussianBlur stdDeviation="3" result="b" />
          <feMerge><feMergeNode in="b" /><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
        <filter id="star-glow-intense" x="-200%" y="-200%" width="500%" height="500%">
          <feGaussianBlur stdDeviation="6" result="b" />
          <feMerge><feMergeNode in="b" /><feMergeNode in="b" /><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
        <filter id="nebula-blur" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="45" />
        </filter>
        <filter id="line-glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="2.5" result="b" />
          <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
        <filter id="flare-glow" x="-100%" y="-100%" width="300%" height="300%">
          <feGaussianBlur stdDeviation="1.5" result="b" />
          <feMerge><feMergeNode in="b" /><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>

        {/* Multi-layer background gradient — band-aligned warmth */}
        <radialGradient id="bg-warmth" cx="40%" cy="35%" r="60%">
          <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.04" />
          <stop offset="50%" stopColor="var(--accent)" stopOpacity="0.015" />
          <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="bg-cool" cx="75%" cy="70%" r="50%">
          <stop offset="0%" stopColor="var(--tag-sre)" stopOpacity="0.025" />
          <stop offset="100%" stopColor="var(--tag-sre)" stopOpacity="0" />
        </radialGradient>
        {/* Milky Way band glow — elongated gradient along the diagonal */}
        <radialGradient id="band-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="var(--text-primary)" stopOpacity="0.025" />
          <stop offset="40%" stopColor="var(--text-primary)" stopOpacity="0.012" />
          <stop offset="100%" stopColor="var(--text-primary)" stopOpacity="0" />
        </radialGradient>

        <pattern id="hex-dots" width="30" height="52" patternUnits="userSpaceOnUse">
          <circle cx="0" cy="0" r="0.4" fill="var(--text-dim)" opacity="0.05" />
          <circle cx="30" cy="0" r="0.4" fill="var(--text-dim)" opacity="0.05" />
          <circle cx="15" cy="26" r="0.4" fill="var(--text-dim)" opacity="0.05" />
          <circle cx="0" cy="52" r="0.4" fill="var(--text-dim)" opacity="0.05" />
          <circle cx="30" cy="52" r="0.4" fill="var(--text-dim)" opacity="0.05" />
        </pattern>

        {/* Ambient nebula gradients */}
        {ambientNebulae.map((n, i) => (
          <radialGradient key={`aneb-${i}`} id={`aneb-${i}`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={n.color} stopOpacity={n.opacity * 2} />
            <stop offset="50%" stopColor={n.color} stopOpacity={n.opacity} />
            <stop offset="100%" stopColor={n.color} stopOpacity="0" />
          </radialGradient>
        ))}

        {/* Constellation nebula gradients — richer multi-stop */}
        {constellations.map((c, i) => (
          <radialGradient key={`neb-${i}`} id={`nebula-${i}`} cx="50%" cy="50%" r="60%">
            <stop offset="0%" stopColor={c.color} stopOpacity="0.12" />
            <stop offset="25%" stopColor={c.color} stopOpacity="0.07" />
            <stop offset="60%" stopColor={c.color} stopOpacity="0.03" />
            <stop offset="100%" stopColor={c.color} stopOpacity="0" />
          </radialGradient>
        ))}
      </defs>

      {/* Click target — extended area */}
      <rect x={-EXT} y={-EXT} width={VIEW_W + EXT * 2} height={VIEW_H + EXT * 2} fill="transparent" />

      {/* ─── Layer 1: Background texture + gradients + band glow ─── */}
      <rect x={-EXT} y={-EXT} width={VIEW_W + EXT * 2} height={VIEW_H + EXT * 2} fill="url(#hex-dots)" />
      <rect x={-EXT} y={-EXT} width={VIEW_W + EXT * 2} height={VIEW_H + EXT * 2} fill="url(#bg-warmth)" />
      <rect x={-EXT} y={-EXT} width={VIEW_W + EXT * 2} height={VIEW_H + EXT * 2} fill="url(#bg-cool)" />
      {/* Milky Way band glow — stretched ellipse along the diagonal */}
      <ellipse cx={VIEW_W / 2} cy={VIEW_H / 2} rx={VIEW_W * 0.9} ry={VIEW_H * 0.18} fill="url(#band-glow)" transform={`rotate(34 ${VIEW_W / 2} ${VIEW_H / 2})`} />

      {/* ─── Layer 2: Ambient nebulae (turbulent organic clouds on desktop) ─── */}
      <g ref={bgLayerRef}>
        {ambientNebulae.map((n, i) => (
          <ellipse key={`aneb-${i}`} cx={n.x} cy={n.y} rx={n.r * 1.3} ry={n.r * 0.8} fill={`url(#aneb-${i})`} filter={isMobile ? undefined : "url(#nebula-blur)"} className="constellation-nebula" style={{ animationDelay: `${i * 3}s` }} />
        ))}

        {/* ─── Layer 3: Background star field ─── */}
        {bgStars.map((s, i) => (
          <circle key={`bg-${i}`} cx={s.x} cy={s.y} r={s.r} fill={s.color} className="constellation-bg-star" style={{ animationDelay: `${s.twinkleDelay}s`, animationDuration: `${s.twinkleDur}s` }} opacity={s.opacity} />
        ))}

        {/* ─── Layer 4: Bright cross-flare stars (skip flares on mobile for perf) ─── */}
        {brightStars.map((bs, i) => (
          <g key={`bright-${i}`}>
            {!isMobile && (
              <g>
                <rect x={bs.x - bs.flareSize} y={bs.y - 0.4} width={bs.flareSize * 2} height={0.8} rx="0.4" fill="white" opacity="0.3" filter="url(#flare-glow)" />
                <rect x={bs.x - 0.4} y={bs.y - bs.flareSize * 0.7} width={0.8} height={bs.flareSize * 1.4} rx="0.4" fill="white" opacity="0.25" filter="url(#flare-glow)" />
                <animateTransform attributeName="transform" type="rotate" from={`0 ${bs.x} ${bs.y}`} to={`360 ${bs.x} ${bs.y}`} dur={`${bs.rotSpeed}s`} repeatCount="indefinite" />
                <animate attributeName="opacity" values="0.5;0.9;0.5" dur={`${7 + i * 2}s`} repeatCount="indefinite" begin={`${bs.pulseDelay}s`} />
              </g>
            )}
            <circle cx={bs.x} cy={bs.y} r={isMobile ? "1.2" : "1.8"} fill="white" opacity="0.8" filter={isMobile ? undefined : "url(#star-glow-intense)"} />
          </g>
        ))}
      </g>

      {/* ─── Layer 5: Constellation nebulae (medium parallax) ─── */}
      <g ref={nebulaLayerRef}>
        {constellations.map((c, i) => (
          <circle key={`neb-${i}`} cx={c.cx} cy={c.cy} r={c.nebulaR} fill={`url(#nebula-${i})`} filter={isMobile ? undefined : "url(#nebula-blur)"} className="constellation-nebula" style={{ animationDelay: `${i * 2.5}s` }} />
        ))}
      </g>

      {/* ─── Layer 6: Inter-constellation connections ─── */}
      <g ref={connLayerRef}>
        {connections.map((conn, i) => (
          <g key={`conn-${i}`} opacity={isFocused ? 0.1 : 1} style={{ transition: "opacity 0.5s ease" }}>
            <path d={conn.path} fill="none" stroke="var(--accent)" strokeWidth="0.5" strokeDasharray="3 8" opacity="0.15" />
            <path id={`conn-p-${i}`} d={conn.path} fill="none" stroke="none" />
            {(isMobile ? [0] : [0, 1]).map((p) => (
              <circle key={`cp-${p}`} r={1.8 - p * 0.5} fill="var(--accent)" opacity={0.5 - p * 0.15} filter={isMobile ? undefined : "url(#star-glow)"}>
                <animateMotion dur={`${Math.max(4, conn.length / 30)}s`} repeatCount="indefinite" begin={`${i * 2.5 + p * 3}s`}>
                  <mpath href={`#conn-p-${i}`} />
                </animateMotion>
              </circle>
            ))}
          </g>
        ))}
      </g>

      {/* ─── Layer 7: Constellations (main parallax) ─── */}
      <g ref={mainLayerRef}>
        {constellations.map((c, ci) => {
          const isGroupHovered = hoveredGroup === c.name;
          const isSiblingHovered = hoveredGroup !== null && !isGroupHovered;
          const isFocusedGroup = focusedStar?.constellation === c.name;
          const dimmed = isFocused ? !isFocusedGroup : isSiblingHovered;

          return (
            <g key={c.name} className="constellation-group" style={{ opacity: dimmed ? 0.15 : 1 }}>
              {/* Constellation lines + traveling particles */}
              {c.linePath && (
                <>
                  <path d={c.linePath} fill="none" stroke={c.color} strokeWidth="1.2" opacity={isGroupHovered || isFocusedGroup ? 0.65 : 0.28} filter={isMobile ? undefined : "url(#line-glow)"} className="constellation-line"
                    style={{ strokeDasharray: c.lineLength, strokeDashoffset: c.lineLength, animationDelay: `${0.3 + ci * 0.2}s`, transition: "opacity 0.3s ease" }} />
                  <path id={`cline-${ci}`} d={c.linePath} fill="none" stroke="none" />
                  {(isMobile ? [0] : [0, 1, 2]).map((p) => (
                    <circle key={`lp-${ci}-${p}`} r={1.4 - p * 0.3} fill={c.color} opacity={0.7 - p * 0.15} filter={isMobile ? undefined : "url(#star-glow)"}>
                      <animateMotion dur={`${Math.max(3, c.lineLength / 35)}s`} repeatCount="indefinite" begin={`${1 + ci * 0.6 + p * 1.5}s`}>
                        <mpath href={`#cline-${ci}`} />
                      </animateMotion>
                    </circle>
                  ))}
                </>
              )}

              {/* Stars */}
              {c.stars.map((star, si) => {
                const key = `${c.name}-${star.name}`;
                const isHov = hovered === key;
                const isThis = focusedStar?.id === star.id;
                const active = isHov || isThis;
                const glowR = star.r * (active ? 4 : 2.2);

                return (
                  <g key={`star-${si}`} className={`constellation-star ${isHov ? "constellation-star--hovered" : ""}`} style={{ animationDelay: `${star.animDelay}s` }}
                    onMouseEnter={() => { setHovered(key); setHoveredGroup(c.name); }}
                    onMouseLeave={() => { setHovered(null); setHoveredGroup(null); }}
                    onClick={(e) => { if (wasDrag()) return; e.stopPropagation(); handleSelect(star.id); }}>
                    <circle cx={star.x} cy={star.y} r="16" fill="transparent" style={{ cursor: star.id ? "pointer" : "default" }} />
                    {/* Breathing halo */}
                    <circle cx={star.x} cy={star.y} r={glowR} fill={star.color} opacity={active ? 0.35 : star.brightness * 0.12} filter={isMobile ? undefined : "url(#star-glow)"}>
                      {!active && !isMobile && <animate attributeName="opacity" values={`${star.brightness * 0.08};${star.brightness * 0.18};${star.brightness * 0.08}`} dur={`${4 + si * 0.7}s`} repeatCount="indefinite" begin={`${si * 0.5}s`} />}
                    </circle>
                    {/* Core */}
                    <circle cx={star.x} cy={star.y} r={active ? star.r * 1.5 : star.r} fill={star.color} opacity={active ? 1 : star.brightness * 0.9} filter={active && !isMobile ? "url(#star-glow-intense)" : isMobile ? undefined : "url(#star-glow)"} />
                    {/* Hot center */}
                    <circle cx={star.x} cy={star.y} r={active ? star.r * 0.5 : star.r * 0.35} fill="white" opacity={active ? 0.95 : star.brightness * 0.65} />
                  </g>
                );
              })}

              {/* Constellation label */}
              <g className="constellation-label" style={{ animationDelay: `${0.8 + ci * 0.15}s` }}>
                <text x={c.cx} y={c.cy - c.nebulaR * 0.65} textAnchor="middle" fill={c.color} fontFamily="var(--font-mono)" fontSize="10" fontWeight="600" letterSpacing="0.25em" opacity={isGroupHovered || isFocusedGroup ? 0.95 : 0.55} style={{ transition: "opacity 0.3s ease" }}>
                  [ {c.name} ]
                </text>
                <text x={c.cx} y={c.cy - c.nebulaR * 0.65 + 14} textAnchor="middle" fill={c.color} fontFamily="var(--font-mono)" fontSize="7" letterSpacing="0.08em" opacity={isGroupHovered || isFocusedGroup ? 0.45 : 0.2} style={{ transition: "opacity 0.3s ease" }}>
                  {c.stars.length} NODES
                </text>
              </g>
            </g>
          );
        })}

        {/* Standalone stars */}
        {standalones.map((star, i) => {
          const key = `standalone-${star.name}`;
          const isHov = hovered === key;
          const isThis = focusedStar?.id === star.id;
          const active = isHov || isThis;
          const dimmed = isFocused && !isThis;

          return (
            <g key={`sa-${i}`} className={`constellation-star ${isHov ? "constellation-star--hovered" : ""}`}
              style={{ animationDelay: `${star.animDelay}s`, opacity: dimmed ? 0.15 : (hoveredGroup && !isHov ? 0.3 : 1) }}
              onMouseEnter={() => setHovered(key)} onMouseLeave={() => setHovered(null)}
              onClick={(e) => { if (wasDrag()) return; e.stopPropagation(); handleSelect(star.id); }}>
              <circle cx={star.x} cy={star.y} r="16" fill="transparent" style={{ cursor: star.id ? "pointer" : "default" }} />
              <polygon points={`${star.x},${star.y - star.r * 2.2} ${star.x + star.r * 1.6},${star.y} ${star.x},${star.y + star.r * 2.2} ${star.x - star.r * 1.6},${star.y}`} fill={star.color} opacity={active ? 0.3 : 0.1} filter="url(#star-glow)" />
              <circle cx={star.x} cy={star.y} r={active ? star.r * 1.3 : star.r} fill={star.color} opacity={active ? 1 : star.brightness * 0.85} filter={active ? "url(#star-glow-intense)" : "url(#star-glow)"} />
              <circle cx={star.x} cy={star.y} r={star.r * 0.35} fill="white" opacity={active ? 0.95 : star.brightness * 0.6} />
              <text x={star.x} y={star.y + star.r * 3 + 8} textAnchor="middle" fill={star.color} fontFamily="var(--font-mono)" fontSize="8" letterSpacing="0.1em" opacity={isHov ? 0.9 : 0.35} style={{ transition: "opacity 0.3s ease" }}>{star.name}</text>
            </g>
          );
        })}
      </g>

      {/* ─── Layer 8: Tooltip (not parallaxed) ─── */}
      {hoveredStar && !isFocused && (() => {
        const s = hoveredStar;
        const cardW = s.name.length * 6 + 30;
        const cardH = s.id ? 30 : 22;
        const above = s.y > VIEW_H * 0.3;
        const tx = Math.max(cardW / 2 + 5, Math.min(VIEW_W - cardW / 2 - 5, s.x));
        const ty = above ? s.y - s.r * 2 - cardH - 14 : s.y + s.r * 2 + 14;
        return (
          <g className="constellation-tooltip" style={{ pointerEvents: "none" }}>
            <line x1={s.x} y1={above ? s.y - s.r * 2 : s.y + s.r * 2} x2={tx} y2={above ? ty + cardH : ty} stroke={s.color} strokeWidth="0.6" opacity="0.4" />
            <polygon points={above ? `${tx - 4},${ty + cardH} ${tx + 4},${ty + cardH} ${tx},${ty + cardH + 5}` : `${tx - 4},${ty} ${tx + 4},${ty} ${tx},${ty - 5}`} fill="var(--bg-elevated)" />
            <rect x={tx - cardW / 2} y={ty} width={cardW} height={cardH} rx="4" fill="var(--bg-elevated)" stroke={s.color} strokeWidth="0.7" opacity="0.95" />
            <text x={tx} y={ty + 13} textAnchor="middle" fill="var(--text-primary)" fontFamily="var(--font-mono)" fontSize="9" fontWeight="500">{s.name}</text>
            {s.id && <text x={tx} y={ty + 24} textAnchor="middle" fill={s.color} fontFamily="var(--font-mono)" fontSize="7" opacity="0.7">▸ OPEN</text>}
          </g>
        );
      })()}

      {/* ─── Layer 9: Status text ─── */}
      {!isFocused && (
        <>
          <text x="25" y={VIEW_H - 15} fill="var(--accent)" fontFamily="var(--font-mono)" fontSize="7.5" opacity="0.25" letterSpacing="0.06em">
            {constellations.length} CONSTELLATIONS // {allStars.length} STARS
          </text>
          <text x={VIEW_W - 25} y={VIEW_H - 15} textAnchor="end" fill="var(--accent)" fontFamily="var(--font-mono)" fontSize="7.5" opacity="0.25" letterSpacing="0.06em">
            CLICK TO EXPLORE
          </text>
        </>
      )}
    </svg>
  );
}
