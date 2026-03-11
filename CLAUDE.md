# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
bun run dev          # Watch mode — rebuilds on changes
bun run start        # Single dev build
bun run build:canary # Production build (outputs to build/canary-macos-arm64/)
```

There are no tests or linter configured.

## Architecture

Scribble is a macOS markdown editor built on **Electrobun** — a Bun-based desktop app framework (similar to Electron but uses Bun as the backend and a system WebView).

### Two-process model

| Process | Entry point | Role |
|---|---|---|
| **Bun (main)** | `src/bun/index.ts` | Native OS APIs, file system, window/menu management |
| **WebView (renderer)** | `src/mainview/index.ts` | UI — all DOM, state, and rendering |

The two processes communicate exclusively via **typed RPC** defined in `ScribbleRPC`. The schema is declared in both files and must be kept in sync manually. Bun exposes `requests` (async request/response) and `messages` (fire-and-forget) to the webview, and vice versa.

### Build output

`electrobun.config.ts` drives the build:
- `src/bun/index.ts` → compiled into the Bun binary
- `src/mainview/index.ts` → bundled to `views/mainview/index.js`
- `src/mainview/index.html` and `index.css` are copied as-is

**Important:** After editing source files, always run a build before testing — the running app reads from `build/canary-macos-arm64/scribble-canary.app/Contents/Resources/app/`. Hot-reload is available via `bun run dev`.

### Key patterns

- **File tree** only shows `.md` files and directories that contain them; hidden files/dirs (`.`) are excluded.
- **State persistence** (last opened folder) lives at `Utils.paths.userData/state.json`, written by the Bun process.
- **Context menus** (new file, rename) are triggered from the webview via RPC message, handled in the Bun process, and the result is sent back via a webview RPC message.
- **WebKit CSS**: use `-webkit-user-select` alongside `user-select` for reliable behaviour in the WebView.
