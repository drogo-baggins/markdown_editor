/**
 * Application entry point.
 *
 * Wires together the editor, toolbar, mode switcher, file operations and the
 * status bar. Settings (theme/mode) are loaded on startup and persisted on
 * change.
 */

import "./styles.css";
import "katex/dist/katex.min.css";
// highlight.js themes are toggled dynamically (light/dark) via <link> elements.
import hljsLightUrl from "highlight.js/styles/github.css?url";
import hljsDarkUrl from "highlight.js/styles/github-dark.css?url";
import { Editor } from "@tiptap/core";
import { createEditor, getMarkdown, setMarkdown } from "./editor/createEditor";
import { refreshMermaidTheme, setMermaidSecurityLevel } from "./editor/mermaid-extension";
import { buildToolbar } from "./toolbar/toolbar";
import { TableToolbar } from "./toolbar/tableToolbar";
import { Outline } from "./ui/outline";
import { SearchBar } from "./ui/search";
import { SettingsDialog } from "./ui/settings";
import { confirmDialog } from "./ui/confirm";
import { showAboutDialog } from "./ui/about";
import { TableContextMenu } from "./ui/table-context";
import { FrontmatterPanel } from "./ui/frontmatter-panel";
import {
  extractFrontmatter,
  parseFrontmatterYaml,
  buildFrontmatterBlock,
} from "./editor/frontmatter";
import { ModeManager } from "./modes/modeManager";
import { DocStore } from "./io/docStore";
import { loadSettings, saveSettings, renderMarkdown, exportHtml, pickHtmlPath } from "./ipc";
import type { EditorMode, Settings, Theme, MermaidSecurity } from "./types/settings";

const WELCOME_MD = `# Welcome to Markdown Editor

A **WYSIWYG** markdown editor built with **Tauri 2** + **Tiptap v3** + **Rust (comrak)**.

## What you can do

- Write in the editor and see formatted text instantly
- Switch between **Editor**, **Split**, **Source** and **Preview** modes
- Toggle the theme with the button in the top-right

## Markdown features

1. Headings, **bold**, *italic*, ~~strikethrough~~ and \`inline code\`
2. [Links](https://tauri.app), images, blockquotes and tables
3. Task lists:
   - [x] Open the app
   - [ ] Write something great
4. Code blocks with syntax highlighting:

\`\`\`rust
fn main() {
    println!("Hello from Rust!");
}
\`\`\`

5. Mermaid diagrams (click to edit):

\`\`\`mermaid
graph TD
    A[Start] --> B{Choose mode}
    B -->|Editor| C[WYSIWYG]
    B -->|Source| D[Markdown]
    C --> E[Live preview]
    D --> E
\`\`\`

6. Math with KaTeX (preview renders):

$$E = mc^2$$

> Tip: press Ctrl+S to save your work.
`;

/** Resolve "system" theme to the OS preference. */
function resolveTheme(theme: Theme): "light" | "dark" {
  if (theme === "system") {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  return theme;
}

/** Apply a theme to the document root and update the toggle button. */
function applyTheme(theme: Theme): void {
  const resolved = resolveTheme(theme);
  document.documentElement.setAttribute("data-theme", resolved);
  const toggle = document.getElementById("theme-toggle");
  if (toggle) toggle.textContent = resolved === "dark" ? "☀ Light" : "🌙 Dark";
  applyHljsTheme(resolved);
}

/** Toggle the highlight.js stylesheet link to match the theme. */
function applyHljsTheme(resolved: "light" | "dark"): void {
  const id = "hljs-theme";
  let link = document.getElementById(id) as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement("link");
    link.id = id;
    link.rel = "stylesheet";
    document.head.appendChild(link);
  }
  link.href = resolved === "dark" ? hljsDarkUrl : hljsLightUrl;
}

function assertElement<T extends HTMLElement>(id: string, ctor: new () => T): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  if (!(el instanceof ctor)) throw new Error(`#${id} is not a ${ctor.name}`);
  return el;
}

/** Apply font size and spellcheck from settings to the editor and source area. */
function applyEditorPrefs(editor: Editor, settings: Settings): void {
  const pm = editor.view.dom as HTMLElement;
  pm.style.fontSize = `${settings.font_size}px`;
  pm.setAttribute("spellcheck", settings.spellcheck ? "true" : "false");
  const sourceArea = document.getElementById("source-area") as HTMLTextAreaElement | null;
  if (sourceArea) sourceArea.spellcheck = settings.spellcheck;
}

function assertEl(id: string): HTMLElement {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el;
}

/**
 * メニューボタンにハンドラを紐付ける。
 * クリックイベントを確実に捕捉し、ハンドラ内の例外をコンソールに出力する。
 * async ハンドラの reject も握りつぶさないようラップする。
 */
function bindMenu(id: string, handler: () => Promise<void> | void): void {
  const el = document.getElementById(id);
  if (!el) {
    console.warn(`Menu element #${id} not found`);
    return;
  }
  el.addEventListener("click", () => {
    Promise.resolve()
      .then(() => handler())
      .catch((err) => {
        console.error(`Menu #${id} handler error:`, err);
        void confirmDialog(`操作に失敗しました: ${err}`, "エラー");
      });
  });
}

/** Main bootstrap, run once the DOM is ready. */
async function main(): Promise<void> {
  const wysiwygPane = assertEl("wysiwyg-pane");
  const sourcePane = assertEl("source-pane");
  const previewPane = assertEl("preview-pane");
  const sourceArea = assertElement("source-area", HTMLTextAreaElement);
  const previewBody = assertEl("preview-body");
  const workspace = assertEl("workspace");
  const toolbarEl = assertEl("toolbar");

  // Load persisted settings first so the theme is correct before paint.
  const loaded = await loadSettings().catch(() => null);
  const settings = loaded ?? {
    theme: "system" as Theme,
    mode: "wysiwyg" as EditorMode,
    font_size: 16,
    autosave: true,
    autosave_interval: 1500,
    spellcheck: false,
    show_line_numbers: true,
    mermaid_security: "strict" as MermaidSecurity,
    recent_files: [],
  };
  applyTheme(settings.theme);
  // Mermaid のセキュリティレベルを設定に反映。
  setMermaidSecurityLevel(settings.mermaid_security);

  // Build editor + supporting controllers.
  const editor: Editor = createEditor(wysiwygPane, WELCOME_MD);

  // フロントマターパネルを作成し、編集枠の最上部に挿入。
  // onChange の設定は docStore/modes/currentMode の宣言後に行う。
  const frontmatterPanel = new FrontmatterPanel();
  wysiwygPane.insertBefore(frontmatterPanel.element, wysiwygPane.firstChild);

  const docStore = new DocStore();
  const modes = new ModeManager(editor, {
    workspace,
    wysiwygPane,
    sourcePane,
    sourceArea,
    previewPane,
    previewBody,
  });

  const refreshToolbar = buildToolbar(toolbarEl, editor);

  // フロントマターパネルの表示切替トグルボタンをツールバーに追加。
  const fmToggleBtn = document.createElement("button");
  fmToggleBtn.type = "button";
  fmToggleBtn.className = "tb-btn";
  fmToggleBtn.title = "フロントマター パネルの表示/非表示";
  fmToggleBtn.textContent = "{ }";
  fmToggleBtn.tabIndex = -1;
  fmToggleBtn.addEventListener("click", () => {
    if (frontmatterPanel.isVisible) {
      frontmatterPanel.hide();
    } else {
      // パネルを表示する（エントリの有無に関係なく表示のみ行う）。
      // エントリの追加はユーザーが「+ フィールドを追加」ボタンで行う。
      frontmatterPanel.show();
    }
    // トグルボタンのアクティブ状態を更新。
    fmToggleBtn.classList.toggle("is-active", frontmatterPanel.isVisible);
  });
  toolbarEl.appendChild(fmToggleBtn);

  const tableToolbar = new TableToolbar(editor);
  // 表の右クリックメニュー（内部でイベントリスナを登録するため保持する）。
  const tableContext = new TableContextMenu(editor);
  void tableContext;

  const outlinePane = assertEl("outline-pane");
  const outline = new Outline(outlinePane, editor);
  const search = new SearchBar(editor);

  // ---- Status bar updates ----
  const statusWords = assertEl("status-words");
  const statusChars = assertEl("status-chars");
  const statusFile = assertEl("status-file");
  const dirtyDot = assertEl("dirty-dot");
  const docName = assertEl("doc-name");

  function updateCounts(): void {
    const chars = editor.storage.characterCount?.characters() ?? 0;
    const words = editor.storage.characterCount?.words() ?? 0;
    statusWords.textContent = `${words} words`;
    statusChars.textContent = `${chars} chars`;
  }

  docStore.subscribe((state) => {
    statusFile.textContent = state.name + (state.dirty ? " •" : "");
    docName.textContent = state.name;
    dirtyDot.classList.toggle("on", state.dirty);
  });

  editor.on("update", () => {
    docStore.markDirty();
    updateCounts();
    if (currentMode === "split") modes.refreshPreview();
    outline.refresh();
  });
  editor.on("selectionUpdate", refreshToolbar);
  editor.on("transaction", () => {
    refreshToolbar();
    tableToolbar.update();
  });
  applyEditorPrefs(editor, settings);
  updateCounts();

  // ---- Mode switching ----
  let currentMode: EditorMode = settings.mode;

  // フロントマターパネルの変更ハンドラを設定（docStore/modes/currentMode 宣言後）。
  frontmatterPanel.onChange = () => {
    docStore.markDirty();
    if (currentMode === "split") modes.refreshPreview();
  };

  const modeTabs = document.querySelectorAll<HTMLButtonElement>(".mode-tab");

  async function switchMode(mode: EditorMode): Promise<void> {
    // source モードから切り替える際、テキストエリアの内容から
    // フロントマターを抽出してパネルに反映する。
    if (currentMode === "source" && mode !== "source") {
      const fullMd = sourceArea.value;
      const { has, yaml, body } = extractFrontmatter(fullMd);
      if (has) {
        // フロントマターをパネルに設定し、本文のみをテキストエリアに戻す。
        // これにより modes.setMode が本文のみをエディタに読み込む。
        sourceArea.value = body;
        frontmatterPanel.setEntries(parseFrontmatterYaml(yaml), true);
      } else {
        // フロントマターがない場合はエントリを空にする。
        // パネルの表示状態は維持（トグルと連動）。
        frontmatterPanel.setEntries([], frontmatterPanel.isVisible);
      }
    }

    // source モードへ切り替える際のフロントマター結合は、
    // 下の setMode 呼び出し後の処理で行う。

    currentMode = mode;
    modeTabs.forEach((tab) =>
      tab.classList.toggle("is-active", tab.dataset.mode === mode),
    );
    workspace.classList.toggle("split", mode === "split");
    await modes.setMode(mode);

    // source モードへの切り替え後、テキストエリアの先頭にフロントマターを付加。
    if (mode === "source") {
      const fmBlock = buildFrontmatterBlock(frontmatterPanel.getEntries());
      if (fmBlock) {
        sourceArea.value = fmBlock + sourceArea.value;
      }
    }

    settings.mode = mode;
    void saveSettings(settings);
  }

  modeTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      const mode = tab.dataset.mode as EditorMode;
      void switchMode(mode);
    });
  });

  // Source textarea edits reflect back into the editor + dirty state.
  sourceArea.addEventListener("input", () => {
    docStore.markDirty();
    if (currentMode === "split") modes.refreshPreview();
  });

  // ---- Theme toggle ----
  assertEl("outline-toggle").addEventListener("click", () => outline.toggle());
  assertEl("theme-toggle").addEventListener("click", () => {
    const current = resolveTheme(settings.theme);
    settings.theme = current === "dark" ? "light" : "dark";
    applyTheme(settings.theme);
    void refreshMermaidTheme();
    void saveSettings(settings);
  });

  // ---- Settings dialog ----
  const settingsDialog = new SettingsDialog(settings, {
    onThemeChange: (theme) => {
      settings.theme = theme;
      applyTheme(theme);
    },
    onSave: (next) => {
      const prevMermaidSec = settings.mermaid_security;
      Object.assign(settings, next);
      applyTheme(settings.theme);
      applyEditorPrefs(editor, settings);
      // Mermaid セキュリティレベルが変更された場合は反映。
      if (settings.mermaid_security !== prevMermaidSec) {
        setMermaidSecurityLevel(settings.mermaid_security);
      }
      void saveSettings(settings);
    },
  });
  assertEl("m-settings").addEventListener("click", () => settingsDialog.open(settings));
  assertEl("m-about").addEventListener("click", () => showAboutDialog());

  // ---- Recent files dropdown ----
  const recentMenu = buildDropdown(assertEl("m-recent"));
  assertEl("m-recent").addEventListener("click", (e) => {
    e.stopPropagation();
    const items: { label: string; action: () => void }[] = settings.recent_files.map((path) => {
      const name = path.split(/[/\\]/).pop() ?? path;
      return { label: name, action: () => { void openFromPath(path); } };
    });
    if (items.length === 0) items.push({ label: "No recent files", action: () => {} });
    recentMenu.toggle(items);
  });

  /**
   * Markdownテキストを読み込み、フロントマターをパネルに、本文をエディタに設定する。
   * パネルの表示/非表示はユーザーがトグルボタンで制御するため、
   * フロントマターがない場合でもパネルを強制的に隠さない。
   */
  function loadMarkdownWithFrontmatter(md: string): void {
    const { has, yaml, body } = extractFrontmatter(md);
    if (has) {
      const entries = parseFrontmatterYaml(yaml);
      // パネルが既に表示中なら表示を維持、非表示なら表示する。
      frontmatterPanel.setEntries(entries, true);
    } else {
      // フロントマターがない場合はエントリを空にする。
      // パネルの表示状態は現在のまま維持（トグルと連動）。
      frontmatterPanel.setEntries([], frontmatterPanel.isVisible);
    }
    setMarkdown(editor, body);
    updateCounts();
    // トグルボタンのアクティブ状態をパネルの表示状態に同期。
    fmToggleBtn.classList.toggle("is-active", frontmatterPanel.isVisible);
  }

  /**
   * エディタの本文Markdownとパネルのフロントマターを結合して返す。
   * 保存・エクスポート・印刷時に使用する。
   */
  function getFullMarkdown(): string {
    const bodyMd = getMarkdown(editor);
    const entries = frontmatterPanel.getEntries();
    const fmBlock = buildFrontmatterBlock(entries);
    return fmBlock + bodyMd;
  }

  async function openFromPath(path: string): Promise<void> {
    try {
      const contents = await docStore.openPath(path);
      loadMarkdownWithFrontmatter(contents);
      trackRecent(path);
    } catch (err) {
      window.alert(`Failed to open ${path}: ${err}`);
    }
  }

  // ---- File menu actions ----
  // window.confirm/window.alert は Tauri の WebView で挙動が不安定なため、
  // 自前のモーダル (confirmDialog / promptDialog) で代替する。
  async function confirmDiscardIfDirty(): Promise<boolean> {
    if (!docStore.current.dirty) return true;
    return confirmDialog("未保存の変更があります。破棄して続行しますか？", "確認");
  }

  async function notifyError(message: string): Promise<void> {
    await confirmDialog(message, "エラー");
  }

  // メニューイベントが確実に発火するよう、クリックはラップして例外を捕捉する。
  bindMenu("m-new", async () => {
    if (!(await confirmDiscardIfDirty())) return;
    setMarkdown(editor, "");
    // 新規ドキュメントではエントリを空にする。
    // パネルの表示状態は維持（トグルと連動）。
    frontmatterPanel.setEntries([], frontmatterPanel.isVisible);
    docStore.reset();
    updateCounts();
  });

  bindMenu("m-open", async () => {
    if (!(await confirmDiscardIfDirty())) return;
    try {
      const contents = await docStore.open();
      if (contents !== null) {
        loadMarkdownWithFrontmatter(contents);
        // Track recently opened files.
        if (docStore.current.path) {
          trackRecent(docStore.current.path);
        }
      }
    } catch (err) {
      await notifyError(`ファイルを開けませんでした: ${err}`);
    }
  });

  bindMenu("m-save", async () => {
    try {
      await docStore.save(getFullMarkdown());
    } catch (err) {
      await notifyError(`保存できませんでした: ${err}`);
    }
  });

  bindMenu("m-saveas", async () => {
    try {
      await docStore.saveAs(getFullMarkdown());
    } catch (err) {
      await notifyError(`保存できませんでした: ${err}`);
    }
  });

  bindMenu("m-export-html", async () => {
    const path = await pickHtmlPath(docStore.current.name.replace(/\.\w+$/, "") + ".html");
    if (!path) return;
    const md = getFullMarkdown();
    const bodyHtml = await renderMarkdown(md);
    const css = await fetchPreviewCss();
    await exportHtml(path, docStore.current.name, bodyHtml, css);
  });

  bindMenu("m-print", async () => {
    // Render into a hidden iframe and print it, so the editor UI is excluded.
    const md = getFullMarkdown();
    const bodyHtml = await renderMarkdown(md);
    const css = await fetchPreviewCss();
    const iframe = document.createElement("iframe");
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "0";
    iframe.srcdoc = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${
      docStore.current.name
    }</title><style>${css}</style></head><body>${bodyHtml}</body></html>`;
    iframe.onload = () => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => iframe.remove(), 1000);
    };
    document.body.appendChild(iframe);
  });

  bindMenu("m-search", () => {
    search.open();
  });

  function trackRecent(path: string): void {
    const recent = [path, ...settings.recent_files.filter((p) => p !== path)].slice(0, 10);
    settings.recent_files = recent;
    void saveSettings(settings);
  }

  // ---- Keyboard shortcuts ----
  document.addEventListener("keydown", (e) => {
    const mod = e.ctrlKey || e.metaKey;
    if (!mod) return;
    const key = e.key.toLowerCase();
    if (key === "s") {
      e.preventDefault();
      if (e.shiftKey) {
        void docStore.saveAs(getFullMarkdown());
      } else {
        void docStore.save(getFullMarkdown());
      }
    } else if (key === "o") {
      e.preventDefault();
      assertEl("m-open").click();
    } else if (key === "n") {
      e.preventDefault();
      assertEl("m-new").click();
    } else if (key === "f") {
      e.preventDefault();
      search.open();
    }
  });

  // ---- Autosave ----
  let autosaveTimer: number | null = null;
  editor.on("update", () => {
    if (!settings.autosave || !docStore.current.path) return;
    if (autosaveTimer) window.clearTimeout(autosaveTimer);
    autosaveTimer = window.setTimeout(() => {
      void docStore.save(getFullMarkdown()).catch(() => {
        /* silent autosave failure */
      });
    }, settings.autosave_interval);
  });

  // Initial mode.
  await switchMode(settings.mode);
  refreshToolbar();
}

/** Build a small dropdown anchored under an element. Returns a toggle handle. */
function buildDropdown(anchor: HTMLElement): { toggle: (items: { label: string; action: () => void }[]) => void } {
  const menu = document.createElement("div");
  menu.className = "dropdown-menu";
  menu.hidden = true;
  document.body.appendChild(menu);

  const close = () => { menu.hidden = true; };
  document.addEventListener("click", close);

  const toggle = (items: { label: string; action: () => void }[]) => {
    if (!menu.hidden) { close(); return; }
    menu.replaceChildren();
    for (const item of items) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "dropdown-item";
      btn.textContent = item.label;
      btn.title = item.label;
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        close();
        item.action();
      });
      menu.appendChild(btn);
    }
    const rect = anchor.getBoundingClientRect();
    menu.style.top = `${rect.bottom}px`;
    menu.style.left = `${rect.left}px`;
    menu.hidden = false;
  };
  return { toggle };
}

/**
 * Build a self-contained CSS string for the preview/export/print views by
 * inlining the variables and content styles from the main stylesheet. We keep
 * a compact copy here so exports are standalone.
 */
async function fetchPreviewCss(): Promise<string> {
  return `
    :root { color-scheme: light dark; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans JP", sans-serif; line-height: 1.7; color: #1f2328; max-width: 780px; margin: 40px auto; padding: 0 24px; }
    h1 { font-size: 1.9em; border-bottom: 1px solid #e2e5ea; padding-bottom: 0.3em; }
    h2 { font-size: 1.5em; border-bottom: 1px solid #e2e5ea; padding-bottom: 0.3em; }
    code { font-family: "SFMono-Regular", Consolas, monospace; background: #f6f7f9; padding: 0.15em 0.4em; border-radius: 4px; font-size: 0.88em; }
    pre { background: #f6f7f9; border: 1px solid #e2e5ea; border-radius: 6px; padding: 14px 16px; overflow-x: auto; }
    pre code { background: none; padding: 0; }
    blockquote { border-left: 3px solid #2563eb; padding-left: 16px; color: #59636e; }
    table { border-collapse: collapse; width: 100%; }
    th, td { border: 1px solid #c9ced6; padding: 6px 12px; }
    th { background: #f6f7f9; }
    img { max-width: 100%; }
    a { color: #2563eb; }
  `;
}

window.addEventListener("DOMContentLoaded", () => {
  void main().catch((err) => {
    console.error(err);
    document.body.innerHTML = `<div style="padding:24px;font-family:sans-serif">Failed to start: ${String(
      err,
    )}</div>`;
  });
});
