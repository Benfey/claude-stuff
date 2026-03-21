"use client";

import { useState, useCallback, useRef, useEffect, useMemo } from "react";
import { FILE_TREE, CONTENT, type FileNode } from "@/lib/content";
import HudVisualization from "@/components/HudVisualization";

const THEMES = [
  { id: "cathode", label: "Warm Cathode", color: "#d4915c" },
  { id: "arctic", label: "Arctic Steel", color: "#5aaed4" },
  { id: "obsidian", label: "Obsidian Lime", color: "#bef264" },
  { id: "violet", label: "Midnight Violet", color: "#b07ce8" },
  { id: "blood", label: "Blood Moon", color: "#e85c5c" },
  { id: "copper", label: "Copper Patina", color: "#4ec9a0" },
  { id: "solar", label: "Solar Flare", color: "#f0a030" },
  { id: "mono", label: "Mono", color: "#c0c0c0" },
] as const;

type ThemeId = (typeof THEMES)[number]["id"];

interface VFSNode {
  type: "file" | "dir";
  content?: string; // file content for cat
  children?: Record<string, VFSNode>;
}

function buildVFS(): VFSNode {
  const root: VFSNode = {
    type: "dir",
    children: {
      "skills.txt": {
        type: "file",
        content:
          "Site Reliability Engineering\nAI Adoption & Strategy\nAgentic Workflows\nPlatform Engineering\nIncident Response",
      },
    },
  };

  function addNode(parent: VFSNode, node: FileNode) {
    if (node.type === "folder") {
      const dir: VFSNode = { type: "dir", children: {} };
      parent.children![node.name] = dir;
      node.children?.forEach((child) => addNode(dir, child));
    } else {
      const page = node.id ? CONTENT[node.id] : null;
      parent.children![node.name] = {
        type: "file",
        content: page
          ? `${page.title}${page.subtitle ? "\n" + page.subtitle : ""}`
          : "",
      };
    }
  }

  const treeRoot = FILE_TREE[0];
  if (treeRoot?.children) {
    treeRoot.children.forEach((child) => addNode(root, child));
  }

  return root;
}

function resolvePath(
  vfs: VFSNode,
  cwd: string[],
  path: string
): { node: VFSNode; resolved: string[] } | null {
  let segments: string[];
  if (path.startsWith("/") || path.startsWith("~")) {
    segments = path.replace(/^~?\/?/, "").split("/").filter(Boolean);
  } else {
    segments = [...cwd, ...path.split("/").filter(Boolean)];
  }

  // Resolve . and ..
  const resolved: string[] = [];
  for (const seg of segments) {
    if (seg === ".") continue;
    if (seg === "..") {
      resolved.pop();
    } else {
      resolved.push(seg);
    }
  }

  let current = vfs;
  for (const seg of resolved) {
    if (current.type !== "dir" || !current.children?.[seg]) return null;
    current = current.children[seg];
  }

  return { node: current, resolved };
}

const COMMANDS = ["help", "ls", "cd", "pwd", "cat", "whoami", "uptime", "theme", "clear"];

function getCompletions(
  input: string,
  vfs: VFSNode,
  cwd: string[]
): { completions: string[]; replaceFrom: number } {
  const trimmed = input.trimStart();
  const parts = trimmed.split(/\s+/);

  // Completing a command (first word)
  if (parts.length <= 1) {
    const partial = parts[0]?.toLowerCase() || "";
    const matches = COMMANDS.filter((c) => c.startsWith(partial) && c !== partial);
    return { completions: matches, replaceFrom: input.length - partial.length };
  }

  // Completing a path argument
  const cmd = parts[0].toLowerCase();
  if (!["ls", "cd", "cat"].includes(cmd)) return { completions: [], replaceFrom: 0 };

  const argRaw = parts.slice(1).join(" ");
  const lastSlash = argRaw.lastIndexOf("/");
  let dirPart: string;
  let partial: string;

  if (lastSlash === -1) {
    dirPart = ".";
    partial = argRaw;
  } else {
    dirPart = argRaw.slice(0, lastSlash) || "/";
    partial = argRaw.slice(lastSlash + 1);
  }

  const resolved = resolvePath(vfs, cwd, dirPart);
  if (!resolved || resolved.node.type !== "dir") return { completions: [], replaceFrom: 0 };

  const entries = Object.keys(resolved.node.children || {});
  const matches = entries.filter((name) => name.startsWith(partial) && name !== partial);

  // For cd, only show directories
  const filtered =
    cmd === "cd"
      ? matches.filter((name) => resolved.node.children![name].type === "dir")
      : matches;

  const completions = filtered.map((name) => {
    const isDir = resolved.node.children![name].type === "dir";
    const prefix = lastSlash === -1 ? "" : argRaw.slice(0, lastSlash + 1);
    return prefix + name + (isDir ? "/" : "");
  });

  const replaceFrom = input.length - argRaw.length;
  return { completions, replaceFrom };
}

function longestCommonPrefix(strings: string[]): string {
  if (strings.length === 0) return "";
  let prefix = strings[0];
  for (let i = 1; i < strings.length; i++) {
    while (!strings[i].startsWith(prefix)) {
      prefix = prefix.slice(0, -1);
    }
  }
  return prefix;
}

interface TerminalLine {
  type: "input" | "output";
  text: string;
  color?: "dir" | "error" | "accent" | "muted";
  cwd?: string; // stored on input lines for prompt display
}

export default function Home() {
  const [activeFile, setActiveFile] = useState("welcome");
  const [openTabs, setOpenTabs] = useState<string[]>(["welcome"]);
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(
    new Set(["anton-benfey"])
  );

  // Theme state
  const [theme, setTheme] = useState<ThemeId>("cathode");

  // Theme picker state
  const [themePickerOpen, setThemePickerOpen] = useState(false);
  const themePickerRef = useRef<HTMLDivElement>(null);

  // Mobile sidebar state
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Resizable panel widths
  const [sidebarWidth, setSidebarWidth] = useState(280);
  const [terminalWidth, setTerminalWidth] = useState(600);
  const draggingRef = useRef<"sidebar" | "terminal" | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Terminal state
  const [terminalCwd, setTerminalCwd] = useState<string[]>([]);
  const [terminalHistory, setTerminalHistory] = useState<TerminalLine[]>([
    { type: "input", text: "whoami", cwd: "~" },
    { type: "output", text: "Anton Benfey" },
    { type: "output", text: "SRE @ Cvent" },
    { type: "input", text: "cat skills.txt", cwd: "~" },
    { type: "output", text: "Site Reliability Engineering" },
    { type: "output", text: "AI Adoption & Strategy" },
    { type: "output", text: "Agentic Workflows" },
    { type: "output", text: "Platform Engineering" },
    { type: "output", text: "Incident Response" },
    { type: "input", text: "uptime", cwd: "~" },
    { type: "output", text: "3+ years driving AI adoption" },
  ]);
  const [terminalInput, setTerminalInput] = useState("");
  const terminalBodyRef = useRef<HTMLDivElement>(null);
  const vfs = useRef(buildVFS());

  // Load theme from localStorage on mount
  useEffect(() => {
    const saved = localStorage.getItem("portfolio-theme") as ThemeId | null;
    if (saved && THEMES.some((t) => t.id === saved)) {
      setTheme(saved);
    }
  }, []);

  // Apply theme to <html>
  useEffect(() => {
    const html = document.documentElement;
    if (theme === "cathode") {
      html.removeAttribute("data-theme");
    } else {
      html.setAttribute("data-theme", theme);
    }
    localStorage.setItem("portfolio-theme", theme);
  }, [theme]);

  // Auto-scroll terminal
  useEffect(() => {
    if (terminalBodyRef.current) {
      terminalBodyRef.current.scrollTop = terminalBodyRef.current.scrollHeight;
    }
  }, [terminalHistory]);

  // Close theme picker on click outside
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (
        themePickerRef.current &&
        !themePickerRef.current.contains(e.target as Node)
      ) {
        setThemePickerOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Resize drag handling
  useEffect(() => {
    function onMouseMove(e: MouseEvent) {
      if (!draggingRef.current || !containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();

      if (draggingRef.current === "sidebar") {
        const newWidth = Math.min(Math.max(e.clientX - rect.left, 160), 500);
        setSidebarWidth(newWidth);
      } else {
        const newWidth = Math.min(Math.max(rect.right - e.clientX, 200), 600);
        setTerminalWidth(newWidth);
      }
    }

    function onMouseUp() {
      if (draggingRef.current) {
        draggingRef.current = null;
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
        document.querySelectorAll(".resize-handle--active").forEach((el) => {
          el.classList.remove("resize-handle--active");
        });
      }
    }

    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mouseup", onMouseUp);
    return () => {
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseup", onMouseUp);
    };
  }, []);

  const startResize = useCallback(
    (panel: "sidebar" | "terminal", e: React.MouseEvent) => {
      e.preventDefault();
      draggingRef.current = panel;
      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";
      (e.currentTarget as HTMLElement).classList.add("resize-handle--active");
    },
    []
  );

  const cycleTheme = useCallback(() => {
    setTheme((prev) => {
      const idx = THEMES.findIndex((t) => t.id === prev);
      return THEMES[(idx + 1) % THEMES.length].id;
    });
  }, []);

  const openFile = useCallback(
    (id: string) => {
      setActiveFile(id);
      if (!openTabs.includes(id)) {
        setOpenTabs((prev) => [...prev, id]);
      }
      setSidebarOpen(false);
    },
    [openTabs]
  );

  const closeTab = useCallback(
    (id: string, e: React.MouseEvent) => {
      e.stopPropagation();
      const newTabs = openTabs.filter((t) => t !== id);
      if (newTabs.length === 0) {
        setOpenTabs(["welcome"]);
        setActiveFile("welcome");
      } else {
        setOpenTabs(newTabs);
        if (activeFile === id) setActiveFile(newTabs[newTabs.length - 1]);
      }
    },
    [openTabs, activeFile]
  );

  const toggleFolder = useCallback((path: string) => {
    setExpandedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }, []);

  const activeContent = CONTENT[activeFile];

  const handleContentClick = useCallback(
    (e: React.MouseEvent) => {
      const target = (e.target as HTMLElement).closest("[data-nav]");
      if (target) {
        const navId = target.getAttribute("data-nav");
        if (navId && CONTENT[navId]) openFile(navId);
      }
    },
    [openFile]
  );

  // Terminal command handler
  const handleTerminalCommand = useCallback(
    (cmd: string) => {
      const trimmed = cmd.trim();
      if (!trimmed) return;

      const cwdStr = "~" + (terminalCwd.length ? "/" + terminalCwd.join("/") : "");
      const newLines: TerminalLine[] = [{ type: "input", text: trimmed, cwd: cwdStr }];
      const out = (text: string, color?: TerminalLine["color"]) =>
        newLines.push({ type: "output", text, color });
      const err = (text: string) => out(text, "error");

      const parts = trimmed.split(/\s+/);
      const command = parts[0].toLowerCase();
      const arg = parts.slice(1).join(" ");

      switch (command) {
        case "help":
          out("Available commands:", "muted");
          out("  help          show this message");
          out("  ls [dir]      list directory contents");
          out("  cd <dir>      change directory");
          out("  pwd           print working directory");
          out("  cat <file>    read a file");
          out("  whoami        who is this");
          out("  uptime        how long");
          out("  theme         cycle theme palette");
          out("  clear         clear terminal");
          break;

        case "ls": {
          const target = resolvePath(vfs.current, terminalCwd, arg || ".");
          if (!target) {
            err(`ls: ${arg}: No such file or directory`);
            break;
          }
          if (target.node.type === "file") {
            out(arg);
            break;
          }
          const entries = Object.entries(target.node.children || {});
          for (const [name, node] of entries) {
            if (node.type === "dir") {
              out(name + "/", "dir");
            } else {
              out(name);
            }
          }
          break;
        }

        case "cd": {
          if (!arg || arg === "~" || arg === "/") {
            setTerminalCwd([]);
            break;
          }
          const target = resolvePath(vfs.current, terminalCwd, arg);
          if (!target) {
            err(`cd: ${arg}: No such file or directory`);
            break;
          }
          if (target.node.type !== "dir") {
            err(`cd: ${arg}: Not a directory`);
            break;
          }
          setTerminalCwd(target.resolved);
          break;
        }

        case "pwd":
          out("~" + (terminalCwd.length ? "/" + terminalCwd.join("/") : ""));
          break;

        case "cat": {
          if (!arg) {
            err("usage: cat <filename>");
            break;
          }
          const target = resolvePath(vfs.current, terminalCwd, arg);
          if (!target) {
            err(`cat: ${arg}: No such file or directory`);
            break;
          }
          if (target.node.type === "dir") {
            err(`cat: ${arg}: Is a directory`);
            break;
          }
          (target.node.content || "").split("\n").forEach((line) => out(line));
          break;
        }

        case "whoami":
          out("Anton Benfey");
          out("SRE @ Cvent", "muted");
          break;

        case "uptime":
          out("3+ years driving AI adoption");
          break;

        case "theme":
          cycleTheme();
          out("Theme cycled.", "accent");
          break;

        case "clear":
          setTerminalHistory([]);
          setTerminalInput("");
          return;

        default:
          err(`command not found: ${command}`);
          out("Type 'help' for available commands.", "muted");
      }

      setTerminalHistory((prev) => [...prev, ...newLines]);
      setTerminalInput("");
    },
    [cycleTheme, terminalCwd]
  );

  // Inline suggestion
  const suggestion = useMemo(() => {
    if (!terminalInput) return "";
    const { completions, replaceFrom } = getCompletions(
      terminalInput,
      vfs.current,
      terminalCwd
    );
    if (completions.length === 1) {
      return completions[0].slice(terminalInput.length - replaceFrom);
    }
    if (completions.length > 1) {
      const prefix = longestCommonPrefix(completions);
      const rest = prefix.slice(terminalInput.length - replaceFrom);
      if (rest) return rest;
    }
    return "";
  }, [terminalInput, terminalCwd]);

  const handleTerminalKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Enter") {
        handleTerminalCommand(terminalInput);
        return;
      }

      if (e.key === "Tab") {
        e.preventDefault();
        const { completions, replaceFrom } = getCompletions(
          terminalInput,
          vfs.current,
          terminalCwd
        );

        if (completions.length === 1) {
          setTerminalInput(
            terminalInput.slice(0, replaceFrom) + completions[0]
          );
        } else if (completions.length > 1) {
          const prefix = longestCommonPrefix(completions);
          const currentArg = terminalInput.slice(replaceFrom);
          if (prefix.length > currentArg.length) {
            setTerminalInput(terminalInput.slice(0, replaceFrom) + prefix);
          } else {
            // Show all options in terminal
            const cwdStr = "~" + (terminalCwd.length ? "/" + terminalCwd.join("/") : "");
            setTerminalHistory((prev) => [
              ...prev,
              { type: "input", text: terminalInput, cwd: cwdStr },
              ...completions.map((c) => ({
                type: "output" as const,
                text: c,
                color: c.endsWith("/") ? ("dir" as const) : undefined,
              })),
            ]);
          }
        }
      }
    },
    [terminalInput, handleTerminalCommand, terminalCwd]
  );

  const currentTheme =
    THEMES.find((t) => t.id === theme) ?? THEMES[0];

  const cwdDisplay = "~" + (terminalCwd.length ? "/" + terminalCwd.join("/") : "");

  // Counts for sidebar footer
  const fileCounts = useMemo(() => {
    let files = 0;
    let folders = 0;
    function count(nodes: FileNode[]) {
      for (const n of nodes) {
        if (n.type === "folder") {
          folders++;
          if (n.children) count(n.children);
        } else {
          files++;
        }
      }
    }
    count(FILE_TREE);
    return { files, folders };
  }, []);

  return (
    <div className="window-outer">
      <div className="window-inner">
        {/* Title Bar */}
        <div className="panel-header title-bar">
          <button
            className="hamburger"
            onClick={() => setSidebarOpen((p) => !p)}
            aria-label="Toggle sidebar"
          >
            {sidebarOpen ? "✕" : "☰"}
          </button>
          <span className="title-bar-left">
            {activeContent && (
              <span className="title-breadcrumb">
                <span className="title-breadcrumb-dim">anton-benfey</span>
                <span className="title-breadcrumb-sep">/</span>
                <span>{activeContent.title}</span>
              </span>
            )}
          </span>
          <span className="title-bar-center">anton-benfey : portfolio</span>
          <div className="theme-picker" ref={themePickerRef}>
            <button
              className="theme-picker-trigger"
              onClick={() => setThemePickerOpen((p) => !p)}
            >
              <span
                className="theme-picker-dot"
                style={{
                  background: currentTheme.color,
                  boxShadow: `0 0 6px ${currentTheme.color}80`,
                }}
              />
              <span>{currentTheme.label}</span>
            </button>
            {themePickerOpen && (
              <div className="theme-picker-dropdown">
                {THEMES.map((t) => (
                  <button
                    key={t.id}
                    className={`theme-picker-option ${t.id === theme ? "theme-picker-option--active" : ""}`}
                    onClick={() => {
                      setTheme(t.id);
                      setThemePickerOpen(false);
                    }}
                  >
                    <span
                      className="theme-picker-swatch"
                      style={{
                        background: t.color,
                        boxShadow:
                          t.id === theme
                            ? `0 0 6px ${t.color}80`
                            : "none",
                      }}
                    />
                    {t.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Main Layout */}
        <div className="flex flex-1 overflow-hidden" ref={containerRef}>
          {/* Mobile Overlay */}
          <div
            className={`sidebar-overlay ${sidebarOpen ? "sidebar-overlay--visible" : ""}`}
            onClick={() => setSidebarOpen(false)}
          />

          {/* Sidebar */}
          <aside
            className={`sidebar ${sidebarOpen ? "sidebar--open" : ""}`}
            style={{ width: sidebarWidth }}
          >
            <div className="panel-header sidebar-header">Explorer</div>
            <div className="flex-1 overflow-y-auto px-2 pb-4">
              {FILE_TREE.map((node) => (
                <TreeNode
                  key={node.name}
                  node={node}
                  path={node.name}
                  depth={0}
                  expandedFolders={expandedFolders}
                  toggleFolder={toggleFolder}
                  activeFile={activeFile}
                  openFile={openFile}
                />
              ))}
            </div>
            <div className="sidebar-footer">
              <span>{fileCounts.files} files, {fileCounts.folders} folders</span>
              <a
                href="https://github.com/Benfey"
                target="_blank"
                rel="noopener noreferrer"
                className="sidebar-footer-link"
              >
                GitHub ↗
              </a>
            </div>
          </aside>

          {/* Sidebar Resize Handle */}
          <div
            className="resize-handle resize-handle--sidebar"
            onMouseDown={(e) => startResize("sidebar", e)}
          />

          {/* Content Area */}
          <main className="flex-1 flex flex-col overflow-hidden">
            <div className="tab-bar">
              {openTabs.map((tabId) => {
                const tabContent = CONTENT[tabId];
                const isActive = tabId === activeFile;
                return (
                  <button
                    key={tabId}
                    className={`tab ${isActive ? "tab--active" : ""}`}
                    onClick={() => setActiveFile(tabId)}
                  >
                    <span className="tab-dot" />
                    {tabContent?.title || tabId}
                    {openTabs.length > 1 && (
                      <span
                        className="tab-close"
                        onClick={(e) => closeTab(tabId, e)}
                      >
                        ×
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div
              className={`content-scroll flex-1 overflow-y-auto ${activeFile === "welcome" ? "content-scroll--welcome" : ""}`}
              onClick={handleContentClick}
            >
              {activeFile === "welcome" && activeContent ? (
                <div className="welcome-layout">
                  <div className="welcome-header">
                    <h1 className="content-title">{activeContent.title}</h1>
                    {activeContent.subtitle && (
                      <p className="content-subtitle">{activeContent.subtitle}</p>
                    )}
                    <p className="welcome-intro">Site Reliability Engineer driving AI adoption across engineering organizations. I build agentic workflows, experiment with AI tooling, and apply it to make SRE better.</p>
                  </div>
                  <div className="welcome-city">
                    <HudVisualization fileTree={FILE_TREE} onSelect={openFile} />
                  </div>
                  <p className="welcome-hint">Open a file in the sidebar to explore. Each file is a topic.</p>
                </div>
              ) : (
                <div className="content-inner">
                  {activeContent && (
                    <>
                      <h1 className="content-title">{activeContent.title}</h1>
                      {activeContent.subtitle && (
                        <p className="content-subtitle">{activeContent.subtitle}</p>
                      )}
                      <div
                        className="content-body"
                        dangerouslySetInnerHTML={{ __html: activeContent.body }}
                      />
                    </>
                  )}
                </div>
              )}
            </div>
          </main>

          {/* Terminal Resize Handle */}
          <div
            className="resize-handle resize-handle--terminal"
            onMouseDown={(e) => startResize("terminal", e)}
          />

          {/* Terminal Panel */}
          <aside className="terminal-panel" style={{ width: terminalWidth }}>
            <div className="panel-header" style={{ gap: "12px" }}>
              <span className="terminal-header-dot" />
              Terminal
            </div>
            <div
              ref={terminalBodyRef}
              className="flex-1 overflow-y-auto"
              style={{ padding: "1.25rem 1.5rem" }}
            >
              <div className="terminal-body">
                {(() => {
                  const blocks: React.ReactNode[][] = [];
                  let current: React.ReactNode[] = [];
                  terminalHistory.forEach((line, i) => {
                    if (line.type === "input") {
                      if (current.length > 0) blocks.push(current);
                      current = [
                        <div key={i} className="terminal-prompt-line">
                          <span className="terminal-user">anton</span>
                          <span className="terminal-sep">@</span>
                          <span className="terminal-path">portfolio</span>
                          <span className="terminal-sep">:</span>
                          <span className="terminal-path">{line.cwd || "~"}</span>
                          <span className="terminal-dollar">$</span>
                          <span className="terminal-cmd">{line.text}</span>
                        </div>,
                      ];
                    } else {
                      current.push(
                        <div key={i} className={`terminal-output${line.color ? ` terminal-output--${line.color}` : ""}`}>{line.text}</div>
                      );
                    }
                  });
                  if (current.length > 0) blocks.push(current);
                  return blocks.map((block, idx) => (
                    <div className="terminal-block" key={idx}>{block}</div>
                  ));
                })()}
              </div>
            </div>
            <div className="terminal-input-bar">
              <span className="terminal-user">anton</span>
              <span className="terminal-sep">@</span>
              <span className="terminal-path">portfolio</span>
              <span className="terminal-sep">:</span>
              <span className="terminal-path">{cwdDisplay}</span>
              <span className="terminal-dollar">$</span>
              <div className="terminal-input-wrap">
                <input
                  type="text"
                  placeholder="type a command..."
                  className="terminal-input"
                  value={terminalInput}
                  onChange={(e) => setTerminalInput(e.target.value)}
                  onKeyDown={handleTerminalKeyDown}
                />
                {suggestion && (
                  <span className="terminal-ghost">
                    <span className="terminal-ghost-hidden">{terminalInput}</span>
                    <span className="terminal-ghost-text">{suggestion}</span>
                  </span>
                )}
              </div>
            </div>
          </aside>
        </div>

        {/* Status Bar */}
        <div className="status-bar">
          <span className="status-bar-left">
            {activeContent && (
              <>
                <span className="status-item status-item--accent">
                  {activeContent.subtitle || activeContent.title}
                </span>
                <span className="status-sep">|</span>
              </>
            )}
            <span className="status-item">{openTabs.length} open</span>
          </span>
          <span className="status-bar-right">
            <span className="status-item">UTF-8</span>
            <span className="status-sep">|</span>
            <span className="status-item">{currentTheme.label}</span>
          </span>
        </div>
      </div>
    </div>
  );
}

function TreeNode({
  node,
  path,
  depth,
  expandedFolders,
  toggleFolder,
  activeFile,
  openFile,
}: {
  node: FileNode;
  path: string;
  depth: number;
  expandedFolders: Set<string>;
  toggleFolder: (path: string) => void;
  activeFile: string;
  openFile: (id: string) => void;
}) {
  const isFolder = node.type === "folder";
  const isExpanded = expandedFolders.has(path);
  const isActive = node.id === activeFile;

  const icon = isFolder
    ? null
    : node.icon || "☰";

  return (
    <>
      <button
        className={`tree-item ${isActive ? "tree-item--active" : ""}`}
        style={{ paddingLeft: `${12 + depth * 20}px` }}
        onClick={() => {
          if (isFolder) toggleFolder(path);
          else if (node.id) openFile(node.id);
        }}
      >
        {/* Indent guides */}
        {depth > 0 &&
          Array.from({ length: depth }, (_, i) => (
            <span
              key={i}
              className="tree-guide"
              style={{ left: `${12 + i * 20 + 8}px` }}
            />
          ))}
        {isFolder ? (
          <span
            className={`tree-chevron ${isExpanded ? "tree-chevron--open" : ""}`}
          >
            ›
          </span>
        ) : (
          <span className="tree-file-icon" style={{ color: node.tagColor || "var(--text-dim)" }}>
            {icon}
          </span>
        )}
        <span className="flex-1 truncate">{node.name}</span>
        {node.tag && (
          <span
            className="tree-tag"
            style={{
              background: node.tagColor
                ? `color-mix(in srgb, ${node.tagColor} 12%, transparent)`
                : "var(--bg-hover)",
              color: node.tagColor || "var(--text-muted)",
              border: `1px solid ${node.tagColor ? `color-mix(in srgb, ${node.tagColor} 20%, transparent)` : "var(--border)"}`,
            }}
          >
            {node.tag}
          </span>
        )}
      </button>
      {isFolder &&
        isExpanded &&
        node.children?.map((child) => (
          <TreeNode
            key={child.name}
            node={child}
            path={`${path}/${child.name}`}
            depth={depth + 1}
            expandedFolders={expandedFolders}
            toggleFolder={toggleFolder}
            activeFile={activeFile}
            openFile={openFile}
          />
        ))}
    </>
  );
}
