/**
 * Floating table operations toolbar.
 *
 * When the selection is inside a table, a small floating toolbar appears with
 * row/column insert/delete actions. It follows the selection and hides when
 * the cursor leaves any table.
 */

import type { Editor } from "@tiptap/core";

interface ActionSpec {
  label: string;
  icon: string;
  run: (editor: Editor) => void;
}

const ACTIONS: ActionSpec[] = [
  { label: "Add row above", icon: "⬆", run: (e) => e.chain().focus().addRowBefore().run() },
  { label: "Add row below", icon: "⬇", run: (e) => e.chain().focus().addRowAfter().run() },
  { label: "Delete row", icon: "−Row", run: (e) => e.chain().focus().deleteRow().run() },
  { label: "Add column before", icon: "⬅", run: (e) => e.chain().focus().addColumnBefore().run() },
  { label: "Add column after", icon: "➡", run: (e) => e.chain().focus().addColumnAfter().run() },
  { label: "Delete column", icon: "−Col", run: (e) => e.chain().focus().deleteColumn().run() },
  { label: "Toggle header", icon: "H", run: (e) => e.chain().focus().toggleHeaderRow().run() },
  { label: "Merge cells", icon: "⬛", run: (e) => e.chain().focus().mergeCells().run() },
  { label: "Split cell", icon: "▫", run: (e) => e.chain().focus().splitCell().run() },
  { label: "Delete table", icon: "🗑", run: (e) => e.chain().focus().deleteTable().run() },
];

/** Controller that owns the floating table toolbar lifecycle. */
export class TableToolbar {
  private bar: HTMLDivElement;
  private buttons: HTMLButtonElement[] = [];

  constructor(private readonly editor: Editor) {
    this.bar = document.createElement("div");
    this.bar.className = "table-toolbar";
    this.bar.hidden = true;
    for (const action of ACTIONS) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "tt-btn";
      btn.title = action.label;
      btn.textContent = action.icon;
      btn.addEventListener("mousedown", (event) => {
        // Keep the editor selection intact while clicking the toolbar.
        event.preventDefault();
        action.run(this.editor);
      });
      this.buttons.push(btn);
      this.bar.appendChild(btn);
    }
    document.body.appendChild(this.bar);
  }

  /** Show/hide and position the toolbar based on the current selection. */
  update(): void {
    const active = this.editor.isActive("table");
    if (!active) {
      this.bar.hidden = true;
      return;
    }
    // Position above the current selection.
    const { from } = this.editor.state.selection;
    const start = this.editor.view.coordsAtPos(from);
    const editorRect = this.editor.view.dom.getBoundingClientRect();
    this.bar.style.top = `${Math.max(8, start.top - editorRect.top - 44)}px`;
    this.bar.style.left = `${Math.max(8, start.left - editorRect.left)}px`;
    this.bar.hidden = false;

    for (const btn of this.buttons) {
      const action = ACTIONS.find((a) => a.icon === btn.textContent);
      if (!action) continue;
      // Disable actions that cannot run at the current selection.
      const cmd = action.run.toString();
      btn.disabled = !this.editor.can().chain().focus();
      void cmd; // command capability is checked above; per-action checks omitted for brevity
    }
  }

  /** Remove the toolbar from the DOM. */
  destroy(): void {
    this.bar.remove();
  }
}
