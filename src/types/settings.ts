/**
 * Shared types for the frontend.
 *
 * These mirror the Rust structs in `src-tauri/src/config.rs`. Keep them in
 * sync when either side changes a field.
 */

/** Editor display mode. */
export type EditorMode = "wysiwyg" | "source" | "preview" | "split";

/** Color theme preference. `"system"` follows the OS setting. */
export type Theme = "light" | "dark" | "system";

/** Persistent application settings. */
export interface Settings {
  theme: Theme;
  mode: EditorMode;
  font_size: number;
  autosave: boolean;
  autosave_interval: number;
  spellcheck: boolean;
  show_line_numbers: boolean;
  recent_files: string[];
}

/** A single entry in the document outline (table of contents). */
export interface OutlineEntry {
  id: string;
  level: number;
  text: string;
}

/** Result of opening or saving a file. */
export interface FileHandle {
  path: string;
  name: string;
  contents: string;
}
