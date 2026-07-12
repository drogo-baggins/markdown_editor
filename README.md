# Markdown Editor

A standalone WYSIWYG Markdown editor built with **Tauri 2** + **Tiptap v3** + **Rust (comrak)**.

![Version](https://img.shields.io/badge/version-0.10-blue) ![License](https://img.shields.io/badge/license-MIT-green) ![Platform](https://img.shields.io/badge/platform-Windows-lightgrey)

The Rust backend handles Markdown parsing/HTML rendering (via comrak, GFM-compliant),
file I/O and settings persistence, while the WebView frontend provides a rich
Tiptap-based WYSIWYG editing experience.

📖 **[User Manual](docs/USER-MANUAL.md)** | 🔒 **[Security Report](docs/SECURITY-REPORT.md)**

---

## Features

### Editing

- **WYSIWYG editing** with Tiptap v3 (ProseMirror) — headings, bold, italic,
  strikethrough, inline code, links, images, blockquotes, lists.
- **Four editing modes**: Editor (WYSIWYG), Split (editor + live preview),
  Source (raw Markdown), Preview (read-only rendered HTML).
- **GFM extensions**: tables, task lists, strikethrough, autolinks, footnotes.
- **Syntax highlighting** in code blocks (highlight.js / lowlight), with a theme
  that follows the light/dark switch.
- **Math rendering** with KaTeX (inline and display).
- **Outline / TOC** panel with click-to-navigate.

### Tables

- **Grid popup table creator** — hover the table button and select size from an
  8×8 grid (Excel/Notion-style).
- **Row/column operations** — insert, delete, merge, split via floating toolbar
  or right-click context menu.
- **Excel integration** — copy tables as TSV (paste directly into Excel), paste
  Excel ranges as tables.
- **Markdown copy** — copy tables as Markdown pipe syntax for other editors.

### Mermaid Diagrams

- **Live rendering** — ` ```mermaid ` blocks render as SVGs in the editor and preview.
- **Template library** — 14 diagram types with comprehensive templates
  (Flowchart, Sequence, Class, State, ER, Gantt, Pie, Git Graph, Mindmap,
  Timeline, User Journey, Quadrant, Requirement, XYChart).
- **Resizable editor dialog** — drag to resize, size is remembered.
- **Security levels** — Strict (default, safe) or Loose (allows HTML), configurable
  in Settings.

### Search & Replace

- **Find & replace** with regex support (Ctrl+F).
- **Highlight all matches** — current match in orange, others in light yellow.
- **Next/prev navigation** with Enter / Shift+Enter.

### File & Export

- **File operations**: New, Open, Save, Save As, autosave.
- **Recent files** menu.
- **Export**: standalone HTML (self-contained with inline CSS).
- **Print / Save-as-PDF** via the system print dialog.

### Security

- **HTML sanitization** — comrak output is sanitized via ammonia to prevent XSS
  (`<script>`, `onerror`, `javascript:` links are stripped).
- **CSP enabled** — Content Security Policy restricts inline scripts.
- **Filesystem scope** — limited to user directories (home, documents, temp).
- **Path validation** — all file commands validate paths against traversal attacks.

### Appearance

- **Light / Dark / System** themes.
- **Settings dialog**: theme, default mode, font size, autosave, spellcheck,
  Mermaid security level.
- **About dialog** with version info.

---

## Getting Started

### Option A: Download the Windows binary (no build tools needed)

1. Go to the [Releases page](../../releases).
2. Download `Markdown-Editor_0.10.0_x64-setup.exe` (NSIS installer) or
   `Markdown Editor.exe` (portable executable).
3. Run the installer, or just launch the portable `.exe` directly — no installation
   required for the portable version.
4. The app requires **WebView2 Runtime**, which is preinstalled on Windows 10/11.
   If it's missing, download it from
   [Microsoft](https://developer.microsoft.com/microsoft-edge/webview2/).

### Option B: Build from source (for developers)

#### Prerequisites

- **Rust 1.96+** (with MSVC toolchain on Windows) — [install](https://rustup.rs/)
- **Node.js 20+** — [install](https://nodejs.org/)
- **WebView2 Runtime** (preinstalled on Windows 10/11)

#### Steps

```bash
# 1. Clone the repository
git clone https://github.com/YOUR_USERNAME/markdown_editor.git
cd markdown_editor

# 2. Install frontend dependencies
npm install

# 3. Run in development mode
npm run tauri dev
```

#### Production build

```bash
npm run tauri build
```

This produces:

- `src-tauri/target/release/Markdown Editor.exe` — a standalone, portable
  executable (no installer needed).
- `src-tauri/target/release/bundle/nsis/Markdown Editor_0.10.0_x64-setup.exe` —
  an NSIS installer.

---

## Tech Stack

| Layer | Technology | Version |
|---|---|---|
| Desktop shell | Tauri | 2.x |
| Backend | Rust | 1.96+ |
| Markdown processing | comrak + ammonia | 0.53 / 4.x |
| File / dialog plugins | tauri-plugin-dialog, tauri-plugin-fs | 2.x |
| Frontend | Vanilla TypeScript + Vite | 6.x |
| WYSIWYG engine | Tiptap v3 + ProseMirror | 3.27 |
| MD round-trip | tiptap-markdown | 0.9 |
| Syntax highlight | lowlight + highlight.js | 3.x / 11.x |
| Math | @tiptap/extension-mathematics + KaTeX | 3.27 / 0.16 |
| Diagrams | mermaid (custom NodeView) | 11.x |

---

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
│  │  comrak+ammonia (MD↔HTML) / file I/O  │  │
│  │  / config / path validation            │  │
│  └────────────────────────────────────────┘  │
└──────────────────────────────────────────────┘
```

### Backend (`src-tauri/src/`)

- `lib.rs` — Tauri builder, plugin registration, command handlers.
- `markdown.rs` — comrak options + ammonia sanitization + `render_markdown` command.
- `commands/file.rs` — `read_text_file`, `write_text_file` (atomic), `export_html`,
  with path validation.
- `config.rs` — persistent settings (`load_settings`, `save_settings`).

### Frontend (`src/`)

- `editor/` — Tiptap setup, extensions, Mermaid NodeView, search highlight.
- `toolbar/` — main toolbar and floating table operations.
- `modes/` — WYSIWYG / source / preview / split switching.
- `io/` — document store (dirty state, file operations).
- `ui/` — outline, search & replace, settings, about, table clipboard, table grid.
- `ipc.ts` — typed wrappers around Tauri commands.

---

## Keyboard Shortcuts

| Shortcut | Action |
|---|---|
| Ctrl+N | New |
| Ctrl+O | Open… |
| Ctrl+S | Save |
| Ctrl+Shift+S | Save As… |
| Ctrl+F | Find & replace |
| Enter | Search: next match |
| Shift+Enter | Search: previous match |
| Escape | Close dialog / search bar |

---

## Documentation

- 📖 [User Manual](docs/USER-MANUAL.md) — complete usage guide (Japanese)
- 🔒 [Security Report](docs/SECURITY-REPORT.md) — security audit and remediation

---

## Development

### Testing

The project includes E2E tests using Playwright and unit tests in Rust.

```bash
# Run Rust unit tests
cd src-tauri && cargo test

# Run E2E tests (requires the test dev server)
npx playwright test
```

### Type checking

```bash
npx tsc --noEmit
```

---

## License

[MIT](LICENSE)
