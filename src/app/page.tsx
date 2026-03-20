"use client";

import { useState } from "react";

const palette = {
  accent: "#bef264",
  accentBright: "#d9f99d",
  accentDim: "#3d5a1a",
  glow: "132,204,22",
  bg: "#060804",
};

export default function Home() {
  return (
    <div
      className="relative min-h-screen overflow-hidden"
      style={{
        background: `radial-gradient(ellipse at 50% 0%, #1a1f0a 0%, #0d0f06 35%, ${palette.bg} 100%)`,
      }}
    >
      {/* Ambient orbs */}
      <div
        className="absolute w-[700px] h-[700px] rounded-full blur-[180px] opacity-15"
        style={{
          background: `radial-gradient(circle, rgba(${palette.glow}, 0.6), transparent 70%)`,
          top: "-15%",
          left: "30%",
          animation: "float1 20s ease-in-out infinite",
        }}
      />
      <div
        className="absolute w-[500px] h-[500px] rounded-full blur-[140px] opacity-10"
        style={{
          background: `radial-gradient(circle, rgba(${palette.glow}, 0.5), transparent 70%)`,
          bottom: "5%",
          right: "5%",
          animation: "float2 25s ease-in-out infinite",
        }}
      />
      <div
        className="absolute w-[300px] h-[300px] rounded-full blur-[100px] opacity-8"
        style={{
          background: `radial-gradient(circle, rgba(163,163,40,0.4), transparent 60%)`,
          top: "40%",
          left: "10%",
          animation: "float3 18s ease-in-out infinite",
        }}
      />

      {/* Nav bar */}
      <nav
        className="relative z-20 flex items-center justify-between px-10 py-6"
        style={{ borderBottom: `1px solid rgba(${palette.glow}, 0.08)` }}
      >
        <div className="flex items-center gap-3">
          <div
            className="w-2.5 h-2.5 rounded-full"
            style={{
              background: palette.accent,
              boxShadow: `0 0 10px rgba(${palette.glow}, 0.6)`,
            }}
          />
          <span
            className="text-sm font-mono tracking-[0.3em] uppercase"
            style={{ color: palette.accentDim }}
          >
            Claude Stuff
          </span>
        </div>
        <div className="flex gap-8">
          {["About", "Work", "Contact"].map((item) => (
            <NavLink key={item} label={item} />
          ))}
        </div>
      </nav>

      {/* Hero */}
      <div className="relative z-10 max-w-6xl mx-auto px-10 pt-28 pb-20">
        <p
          className="text-[11px] font-mono tracking-[0.5em] uppercase mb-8"
          style={{ color: palette.accentDim }}
        >
          Obsidian Lime
        </p>
        <h1
          className="text-7xl font-extralight tracking-tight leading-[1.05] mb-6"
          style={{ color: palette.accent }}
        >
          Volcanic glass
          <br />
          catching{" "}
          <span
            className="font-bold"
            style={{
              color: palette.accentBright,
              filter: `drop-shadow(0 0 20px rgba(${palette.glow}, 0.4))`,
            }}
          >
            sharp light
          </span>
          <br />
          at its edges.
        </h1>
        <p
          className="text-lg max-w-lg leading-relaxed mb-12"
          style={{ color: `rgba(${palette.glow}, 0.4)` }}
        >
          Near-black surfaces with lime and gold refractions. Light only exists where glass fractures.
        </p>

        {/* CTA buttons */}
        <div className="flex gap-4 mb-24">
          <GlassButton label="Get Started" primary />
          <GlassButton label="Learn More" />
        </div>

        {/* Glass cards grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <GlassCard
            title="Refraction"
            description="Light bends through obsidian layers, splitting into lime and gold spectra at every edge."
            icon="◇"
          />
          <GlassCard
            title="Depth"
            description="Stacked translucent planes create parallax. Each surface reveals and conceals in equal measure."
            icon="◈"
          />
          <GlassCard
            title="Fracture"
            description="Where glass meets glass, bright seams form. Imperfection becomes illumination."
            icon="◆"
          />
        </div>
      </div>

      {/* Feature section */}
      <div className="relative z-10 max-w-6xl mx-auto px-10 py-20">
        <div
          className="rounded-2xl overflow-hidden relative"
          style={{
            background: `linear-gradient(135deg, rgba(${palette.glow}, 0.06), rgba(${palette.glow}, 0.02))`,
            border: `1px solid rgba(${palette.glow}, 0.1)`,
            backdropFilter: "blur(30px)",
          }}
        >
          {/* Top edge glow */}
          <div
            className="absolute top-0 left-[5%] right-[5%] h-px"
            style={{
              background: `linear-gradient(90deg, transparent, rgba(${palette.glow}, 0.3), transparent)`,
              boxShadow: `0 0 20px 2px rgba(${palette.glow}, 0.15)`,
            }}
          />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-0">
            {/* Left - text content */}
            <div className="p-12 flex flex-col justify-center">
              <span
                className="text-[10px] font-mono tracking-[0.4em] uppercase mb-6"
                style={{ color: palette.accentDim }}
              >
                The Surface
              </span>
              <h2
                className="text-4xl font-extralight tracking-tight mb-4 leading-tight"
                style={{ color: palette.accent }}
              >
                Built on
                <br />
                <span className="font-bold" style={{ color: palette.accentBright }}>
                  darkness.
                </span>
              </h2>
              <p
                className="text-sm leading-relaxed max-w-sm"
                style={{ color: `rgba(${palette.glow}, 0.4)` }}
              >
                Every element emerges from near-black depths. The background isn&apos;t empty — it&apos;s obsidian, absorbing everything except what the glass chooses to reveal.
              </p>
            </div>
            {/* Right - glass demo */}
            <div
              className="p-12 relative"
              style={{ borderLeft: `1px solid rgba(${palette.glow}, 0.08)` }}
            >
              <div className="space-y-4">
                {[1, 0.7, 0.45, 0.25, 0.12].map((intensity, i) => (
                  <div
                    key={i}
                    className="h-12 rounded-lg flex items-center px-5"
                    style={{
                      background: `rgba(${palette.glow}, ${intensity * 0.08})`,
                      border: `1px solid rgba(${palette.glow}, ${intensity * 0.25})`,
                      boxShadow:
                        i === 0
                          ? `inset 0 1px 0 rgba(${palette.glow}, 0.15), 0 0 20px -5px rgba(${palette.glow}, 0.15)`
                          : "none",
                    }}
                  >
                    <span
                      className="text-xs font-mono"
                      style={{ color: `rgba(${palette.glow}, ${0.2 + intensity * 0.5})` }}
                    >
                      opacity: {Math.round(intensity * 100)}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Footer */}
      <footer
        className="relative z-10 px-10 py-8 flex items-center justify-between"
        style={{ borderTop: `1px solid rgba(${palette.glow}, 0.06)` }}
      >
        <span
          className="text-xs font-mono tracking-wider"
          style={{ color: `rgba(${palette.glow}, 0.2)` }}
        >
          Obsidian Lime — Claude Stuff
        </span>
        <div className="flex gap-6">
          {["GitHub", "Twitter", "Discord"].map((item) => (
            <span
              key={item}
              className="text-xs font-mono tracking-wider cursor-pointer hover:opacity-100 transition-opacity"
              style={{ color: `rgba(${palette.glow}, 0.25)` }}
            >
              {item}
            </span>
          ))}
        </div>
      </footer>
    </div>
  );
}

function NavLink({ label }: { label: string }) {
  const [hovered, setHovered] = useState(false);
  return (
    <span
      className="text-xs font-mono tracking-[0.2em] uppercase cursor-pointer transition-all duration-300"
      style={{
        color: hovered ? palette.accent : palette.accentDim,
        textShadow: hovered ? `0 0 12px rgba(${palette.glow}, 0.4)` : "none",
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {label}
    </span>
  );
}

function GlassButton({ label, primary }: { label: string; primary?: boolean }) {
  const [hovered, setHovered] = useState(false);
  return (
    <button
      className="relative px-8 py-3.5 rounded-lg text-[13px] font-medium tracking-wider uppercase transition-all duration-500 cursor-pointer overflow-hidden"
      style={{
        background: primary
          ? hovered
            ? `rgba(${palette.glow}, 0.25)`
            : `rgba(${palette.glow}, 0.12)`
          : hovered
            ? `rgba(${palette.glow}, 0.08)`
            : "transparent",
        border: `1px solid rgba(${palette.glow}, ${primary ? (hovered ? 0.6 : 0.35) : hovered ? 0.25 : 0.12})`,
        color: hovered ? palette.accentBright : palette.accent,
        boxShadow: hovered
          ? `0 0 30px -5px rgba(${palette.glow}, ${primary ? 0.35 : 0.15})`
          : "none",
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <div
        className="absolute bottom-0 left-[15%] right-[15%] h-px transition-opacity duration-500"
        style={{
          background: `linear-gradient(90deg, transparent, rgba(${palette.glow}, 0.5), transparent)`,
          opacity: hovered ? 1 : 0,
        }}
      />
      {label}
    </button>
  );
}

function GlassCard({
  title,
  description,
  icon,
}: {
  title: string;
  description: string;
  icon: string;
}) {
  const [hovered, setHovered] = useState(false);
  return (
    <div
      className="rounded-xl relative overflow-hidden transition-all duration-600 cursor-pointer p-7"
      style={{
        background: `linear-gradient(135deg, rgba(${palette.glow}, ${hovered ? 0.1 : 0.04}), rgba(${palette.glow}, ${hovered ? 0.03 : 0.01}))`,
        border: `1px solid rgba(${palette.glow}, ${hovered ? 0.3 : 0.1})`,
        backdropFilter: "blur(20px) saturate(1.5)",
        boxShadow: hovered
          ? `0 0 60px -15px rgba(${palette.glow}, 0.2), inset 0 0 40px -20px rgba(${palette.glow}, 0.08)`
          : "none",
        transform: hovered ? "translateY(-2px)" : "translateY(0)",
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {/* Top edge */}
      <div
        className="absolute top-0 left-[8%] right-[8%] h-px transition-all duration-500"
        style={{
          background: `linear-gradient(90deg, transparent, rgba(${palette.glow}, ${hovered ? 0.5 : 0.15}), transparent)`,
          boxShadow: hovered ? `0 0 12px 1px rgba(${palette.glow}, 0.25)` : "none",
        }}
      />
      {/* Left edge */}
      <div
        className="absolute top-0 left-0 bottom-0 w-px"
        style={{
          background: `linear-gradient(180deg, rgba(${palette.glow}, ${hovered ? 0.35 : 0.1}), transparent 70%)`,
        }}
      />

      <span
        className="text-2xl mb-5 block transition-all duration-500"
        style={{
          filter: hovered ? `drop-shadow(0 0 8px rgba(${palette.glow}, 0.6))` : "none",
          color: palette.accent,
        }}
      >
        {icon}
      </span>
      <h3
        className="text-lg font-semibold tracking-tight mb-3 transition-colors duration-500"
        style={{ color: hovered ? palette.accentBright : palette.accent }}
      >
        {title}
      </h3>
      <p
        className="text-[13px] leading-relaxed"
        style={{ color: `rgba(${palette.glow}, 0.4)` }}
      >
        {description}
      </p>
    </div>
  );
}
