@AGENTS.md

## Commands
```bash
npm run dev    # Start dev server (port 3000)
npm run build  # Production build — run before deploying
npm run lint   # ESLint
```

## Deployment
- Deploys to Vercel — all code must be Vercel-compatible (no Node APIs that don't work in serverless/edge)
- Production: https://claude-stuff.vercel.app

## Key Files
- `src/app/page.tsx` — Entire app: sidebar, tabs, content, terminal, theme picker. Single-page architecture.
- `src/lib/content.ts` — All data: `FILE_TREE` (sidebar structure + file IDs) and `CONTENT` (page HTML keyed by ID)
- `src/components/HudVisualization.tsx` — Welcome page tactical display. Takes `fileTree` + `onSelect` callback.
- `src/app/globals.css` — Theme definitions (CSS vars per `data-theme`), layout, all global styles
- `src/app/city.css` — HUD visualization animations and responsive rules
- `src/app/content.css` — Content page styling (articles, contact cards, etc.)

## Design System
- 8 switchable themes via CSS variables + `data-theme` on `<html>`: Warm Cathode (default), Arctic Steel, Obsidian Lime, Midnight Violet, Blood, Copper, Solar, Mono
- Theme preference persisted in localStorage
- IDE-style layout: sidebar file tree, tabbed content, interactive terminal panel
- Welcome page: interactive HUD/tactical display visualization (HudVisualization.tsx) — click file blips to navigate, cluster hover focus
- Responsive: terminal hidden <1024px, sidebar becomes overlay <768px with hamburger toggle
- No external UI libraries — pure CSS + React state

## Gotchas
- Adding new content pages: add entry to both `FILE_TREE` (with `id`) and `CONTENT` record in `content.ts`
- All CSS uses `var(--*)` tokens — never hardcode colors. Use `--accent` (bright) not `--accent-dim` (already dark) for text/strokes at moderate opacity.
