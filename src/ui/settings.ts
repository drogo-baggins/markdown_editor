/**
 * Settings dialog.
 *
 * A modal overlay that edits the persistent {@link Settings} object. Each
 * control writes back through an `onSave` callback so the caller can persist
 * to the Rust backend. Closing with the ✕ or Escape discards pending changes.
 */

import type { Settings, Theme, EditorMode, MermaidSecurity } from "../types/settings";

export interface SettingsCallbacks {
  /** Called when the user applies new settings. */
  onSave: (settings: Settings) => void;
  /** Called immediately when the theme should change (for live preview). */
  onThemeChange?: (theme: Theme) => void;
}

/** Build and show the settings modal. */
export class SettingsDialog {
  private overlay: HTMLDivElement;
  private dialog: HTMLDivElement;
  private draft: Settings;

  constructor(initial: Settings, private readonly callbacks: SettingsCallbacks) {
    this.draft = { ...initial };
    this.overlay = document.createElement("div");
    this.overlay.className = "modal-overlay";
    this.overlay.hidden = true;

    this.dialog = document.createElement("div");
    this.dialog.className = "modal-dialog";
    this.overlay.appendChild(this.dialog);
    document.body.appendChild(this.overlay);

    this.overlay.addEventListener("click", (e) => {
      if (e.target === this.overlay) this.close();
    });
  }

  /** Open the dialog seeded with the current settings. */
  open(settings: Settings): void {
    this.draft = { ...settings };
    this.render();
    this.overlay.hidden = false;
  }

  close(): void {
    this.overlay.hidden = true;
  }

  private save(): void {
    this.callbacks.onSave(this.draft);
    this.close();
  }

  private render(): void {
    const d = this.draft;
    this.dialog.innerHTML = "";
    this.dialog.appendChild(this.header("Settings"));

    this.dialog.appendChild(this.field("Theme", this.select(
      [["system", "System"], ["light", "Light"], ["dark", "Dark"]],
      d.theme,
      (v) => { d.theme = v as Theme; this.callbacks.onThemeChange?.(v as Theme); },
    )));

    this.dialog.appendChild(this.field("Default editor mode", this.select(
      [["wysiwyg", "WYSIWYG"], ["split", "Split"], ["source", "Source"], ["preview", "Preview"]] as [string, string][],
      d.mode,
      (v) => { d.mode = v as EditorMode; },
    )));

    this.dialog.appendChild(this.field("Font size", this.number(
      d.font_size, 10, 32, 1, (v) => { d.font_size = v; },
    )));

    this.dialog.appendChild(this.field("Autosave", this.toggle(
      d.autosave, (v) => { d.autosave = v; },
    )));

    this.dialog.appendChild(this.field("Autosave interval (ms)", this.number(
      d.autosave_interval, 500, 10000, 100, (v) => { d.autosave_interval = v; },
    )));

    this.dialog.appendChild(this.field("Spell checking", this.toggle(
      d.spellcheck, (v) => { d.spellcheck = v; },
    )));

    this.dialog.appendChild(this.field("Show line numbers (source)", this.toggle(
      d.show_line_numbers, (v) => { d.show_line_numbers = v; },
    )));

    this.dialog.appendChild(this.field("Mermaid security level", this.select(
      [["strict", "Strict (recommended)"], ["loose", "Loose (allow HTML)"]] as [string, string][],
      d.mermaid_security,
      (v) => { d.mermaid_security = v as MermaidSecurity; },
    )));

    // Action buttons
    const actions = document.createElement("div");
    actions.className = "modal-actions";
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "modal-btn";
    cancel.textContent = "Cancel";
    cancel.addEventListener("click", () => this.close());
    const save = document.createElement("button");
    save.type = "button";
    save.className = "modal-btn primary";
    save.textContent = "Save";
    save.addEventListener("click", () => this.save());
    actions.append(cancel, save);
    this.dialog.appendChild(actions);
  }

  private header(text: string): HTMLElement {
    const h = document.createElement("div");
    h.className = "modal-header";
    h.textContent = text;
    return h;
  }

  private field(label: string, control: HTMLElement): HTMLElement {
    const row = document.createElement("div");
    row.className = "modal-field";
    const lab = document.createElement("label");
    lab.className = "modal-label";
    lab.textContent = label;
    row.append(lab, control);
    return row;
  }

  private select(
    options: [string, string][],
    value: string,
    onChange: (v: string) => void,
  ): HTMLSelectElement {
    const sel = document.createElement("select");
    sel.className = "modal-select";
    for (const [val, label] of options) {
      const opt = document.createElement("option");
      opt.value = val;
      opt.textContent = label;
      if (val === value) opt.selected = true;
      sel.add(opt);
    }
    sel.addEventListener("change", () => onChange(sel.value));
    return sel;
  }

  private number(
    value: number, min: number, max: number, step: number,
    onChange: (v: number) => void,
  ): HTMLInputElement {
    const inp = document.createElement("input");
    inp.type = "number";
    inp.className = "modal-input";
    inp.value = String(value);
    inp.min = String(min);
    inp.max = String(max);
    inp.step = String(step);
    inp.addEventListener("change", () => {
      const n = Number(inp.value);
      if (!Number.isNaN(n)) onChange(n);
    });
    return inp;
  }

  private toggle(value: boolean, onChange: (v: boolean) => void): HTMLInputElement {
    const inp = document.createElement("input");
    inp.type = "checkbox";
    inp.className = "modal-toggle";
    inp.checked = value;
    inp.addEventListener("change", () => onChange(inp.checked));
    return inp;
  }
}
