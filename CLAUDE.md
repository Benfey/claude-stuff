@AGENTS.md

## Deployment
- Deploys to Vercel — all code must be Vercel-compatible (no Node APIs that don't work in serverless/edge)

## Design System
- 4 switchable themes via CSS variables + `data-theme` on `<html>`: Warm Cathode (default), Arctic Steel, Obsidian Lime, Midnight Violet
- Theme preference persisted in localStorage
- IDE-style layout: sidebar file tree, tabbed content, interactive terminal panel
- Responsive: terminal hidden <1024px, sidebar becomes overlay <768px with hamburger toggle
- No external UI libraries — pure CSS + React state
