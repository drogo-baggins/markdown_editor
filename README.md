# Markdown Editor

A standalone WYSIWYG Markdown editor built with **Tauri 2** + **Tiptap v3** + **Rust (comrak)**.

The Rust backend handles Markdown parsing/HTML rendering (via comrak, GFM-compliant),
file I/O and settings persistence, while the WebView frontend provides a rich
Tiptap-based WYSIWYG editing experience.

## Features

- **WYSIWYG editing** with Tiptap v3 (ProseMirror) — headings, bold, italic,
  strikethrough, inline code, links, images, blockquotes, lists, tables.
- **Four editing modes**: Editor (WYSIWYG), Split (editor + live preview),
  Source (raw Markdown), Preview (read-only rendered HTML).
- **GFM extensions**: tables (with row/column operations), task lists,
  strikethrough, autolinks, footnotes.
- **Syntax highlighting** in code blocks (highlight.js / lowlight), with a theme
  that follows the light/dark switch.
- **Math rendering** with KaTeX (inline and display).
- **Mermaid diagrams** — ` ```mermaid ` blocks render as live SVGs in the
  editor and preview (custom NodeView, lazy-loaded).
- **Outline / TOC** panel with click-to-navigate.
- **Find & replace** (Ctrl+F).
- **File operations**: New, Open, Save, Save As, autosave to the open file.
- **Recent files** menu.
- **Settings** dialog: theme, default mode, font size, autosave, spellcheck.
- **Export**: standalone HTML, and Print / Save-as-PDF (via the system print dialog).
- **Light / Dark / System** themes.

## Tech stack

| Layer | Technology | Version |
|---|---|---|
| Desktop shell | Tauri | 2.x |
| Backend | Rust | 1.96+ |
| Markdown processing | comrak | 0.53 (GFM) |
| File / dialog plugins | tauri-plugin-dialog, tauri-plugin-fs | 2.x |
| Frontend | Vanilla TypeScript + Vite | 6.x |
| WYSIWYG engine | Tiptap v3 + ProseMirror | 3.27 |
| MD round-trip | tiptap-markdown | 0.9 |
| Syntax highlight | lowlight + highlight.js | 3.x / 11.x |
| Math | @tiptap/extension-mathematics + KaTeX | 3.27 / 0.16 |
| Diagrams | mermaid (custom NodeView) | 11.x |

## Prerequisites

- Rust 1.96+ (with MSVC toolchain on Windows)
- Node.js 20+
- WebView2 Runtime (preinstalled on Windows 10/11)

## Development

```bash
npm install
npm run tauri dev
```

## Production build (standalone executable)

```bash
npm run tauri build
```

This produces:

- `src-tauri/target/release/Markdown Editor.exe` — a standalone, portable
  executable (no installer needed).
- `src-tauri/target/release/bundle/nsis/*.exe` — an NSIS installer.

## Architecture

```
┌──────────────────────────────────────────────┐
│  Tauri Window (WebView2)                     │
│  ┌────────────────────────────────────────┐  │
│  │ Frontend (TypeScript + Tiptap v3)      │  │
│  │  WYSIWYG / Source / Preview / Split    │  │
│  └──────────────────┬─────────────────────┘  │
│                     │ IPC (invoke)            │
│  ┌──────────────────▼─────────────────────┐  │
│  │ Rust backend                           │  │
│  │  comrak (MD ↔ HTML) / file I/O / config│  │
│  └────────────────────────────────────────┘  │
└──────────────────────────────────────────────┘
```

### Backend (`src-tauri/src/`)

- `lib.rs` — Tauri builder, plugin registration, command handlers.
- `markdown.rs` — comrak options profile + `render_markdown` command.
- `commands/file.rs` — `read_text_file`, `write_text_file` (atomic),
  `export_html`.
- `config.rs` — persistent settings (`load_settings`, `save_settings`).

### Frontend (`src/`)

- `editor/` — Tiptap setup, extensions, Mermaid NodeView.
- `toolbar/` — main toolbar and floating table operations.
- `modes/` — WYSIWYG / source / preview / split switching.
- `io/` — document store (dirty state, file operations).
- `ui/` — outline, search & replace, settings dialog.
- `ipc.ts` — typed wrappers around Tauri commands.

## Keyboard shortcuts

| Shortcut | Action |
|---|---|
| Ctrl+N | New |
| Ctrl+O | Open… |
| Ctrl+S | Save |
| Ctrl+Shift+S | Save As… |
| Ctrl+F | Find & replace |

## License

MIT
