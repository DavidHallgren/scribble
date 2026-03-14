# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
bun run dev          # Watch mode — rebuilds on changes
bun run start        # Single dev build
bun run build:canary # Production build (outputs to build/canary-macos-arm64/)
```

There are no tests or linter configured.

**Important:** Run `bun run build:canary` to ensure that the app builds after making changes. Do not use `bun run dev` or `bun run start` until all changes in a session have been completed and you want to validate that it also runs correctly.

## Architecture

Scribble is a macOS markdown editor built on **Electrobun** — a Bun-based desktop app framework (similar to Electron but uses Bun as the backend and a system WebView).

### Two-process model

| Process | Entry point | Role |
|---|---|---|
| **Bun (main)** | `src/bun/index.ts` | Native OS APIs, file system, window/menu management |
| **WebView (renderer)** | `src/mainview/index.ts` | UI — DOM, state, and rendering |

The two processes communicate exclusively via **typed RPC** defined by `ScribbleRPC` in `src/shared/types.ts`. Bun exposes `requests` (async request/response) and `messages` (fire-and-forget) to the webview, and vice versa.

### Module structure

```
src/
  shared/types.ts        — FileTreeNode + ScribbleRPC (single source of truth)
  bun/
    index.ts             — RPC handlers, menus, window, event wiring
    state.ts             — AppState persistence (cached in memory, persisted on write)
    fileTree.ts          — buildFileTree()
  mainview/
    index.ts             — RPC setup, event listeners, startup sequence
    state.ts             — shared mutable state object, DOM refs, electrobun ref
    icons.ts             — iconSvg() helper, pre-rendered icon constants
    fileTree.ts          — tree rendering, expand/collapse, refresh
    editor.ts            — file selection, save, auto-save
    rename.ts            — inline rename, toast notifications
    sidebarResize.ts     — drag-resize handler
    settings.ts          — settings modal, applyAccentColor() helper
```

Webview modules share state via the `state` and `dom` objects exported from `mainview/state.ts` (avoids ES module live-binding issues across bundlers). The `refs.electrobun` reference is set once during init via `initRefs()`.

### Build output

`electrobun.config.ts` drives the build:
- `src/bun/index.ts` → compiled into the Bun binary
- `src/mainview/index.ts` → bundled to `views/mainview/index.js`
- `src/mainview/index.html` and `index.css` are copied as-is

### Key patterns

- **File tree** only shows `.md` files and directories; hidden entries (`.`) are excluded.
- **State persistence** lives at `Utils.paths.userData/state.json`, managed by `src/bun/state.ts`. Covers: last folder, font size, sidebar width, accent color, window frame.
- **Context menus** are triggered from the webview via RPC message, handled in the Bun process, and the result is sent back via a webview RPC message.
- **WebKit CSS**: use `-webkit-user-select` alongside `user-select` for reliable behaviour in the WebView.
