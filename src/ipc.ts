/**
 * Typed wrappers around Tauri IPC commands.
 *
 * Each function maps to a `#[tauri::command]` in the Rust backend. Centralising
 * the calls here keeps argument names (which must match the Rust parameter
 * names exactly) and return types in one place.
 */

import { invoke } from "@tauri-apps/api/core";
import { open as openDialog, save as saveDialog } from "@tauri-apps/plugin-dialog";
import type { Settings } from "./types/settings";

const MD_FILTERS = [
  { name: "Markdown", extensions: ["md", "markdown", "mdx", "txt"] },
];
const HTML_FILTERS = [{ name: "HTML", extensions: ["html", "htm"] }];

/** Render Markdown to HTML using comrak on the backend. */
export async function renderMarkdown(markdown: string): Promise<string> {
  return invoke<string>("render_markdown", { markdown });
}

/** Read a UTF-8 text file from an absolute path. */
export async function readTextFile(path: string): Promise<string> {
  return invoke<string>("read_text_file", { path });
}

/** Write text to a file (atomic write on the backend). */
export async function writeTextFile(path: string, contents: string): Promise<void> {
  await invoke("write_text_file", { path, contents });
}

/** Export a standalone HTML document. */
export async function exportHtml(
  path: string,
  title: string,
  bodyHtml: string,
  css?: string,
): Promise<void> {
  await invoke("export_html", { path, title, bodyHtml, css });
}

/** Load persisted settings (falls back to defaults on first run). */
export async function loadSettings(): Promise<Settings> {
  return invoke<Settings>("load_settings");
}

/** Persist settings to disk. */
export async function saveSettings(settings: Settings): Promise<void> {
  await invoke("save_settings", { settings });
}

/** Show the native open-file dialog and return the chosen path (or null). */
export async function pickOpenPath(): Promise<string | null> {
  const result = await openDialog({
    multiple: false,
    directory: false,
    filters: MD_FILTERS,
  });
  return typeof result === "string" ? result : null;
}

/** Show the native save-file dialog and return the chosen path (or null). */
export async function pickSavePath(defaultName = "Untitled.md"): Promise<string | null> {
  return saveDialog({ defaultPath: defaultName, filters: MD_FILTERS });
}

/** Show a save dialog for HTML export. */
export async function pickHtmlPath(defaultName = "Untitled.html"): Promise<string | null> {
  return saveDialog({ defaultPath: defaultName, filters: HTML_FILTERS });
}
