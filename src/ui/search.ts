/**
 * Find-and-replace bar.
 *
 * A small floating panel that searches the editor document and supports
 * replace/replace-all. Uses ProseMirror's TextSelection for precise matching.
 * Toggled with Ctrl+F (wired in main.ts).
 */

import type { Editor } from "@tiptap/core";
import { TextSelection } from "@tiptap/pm/state";

export class SearchBar {
  private bar: HTMLDivElement;
  private findInput: HTMLInputElement;
  private replaceInput: HTMLInputElement;
  private matchCount: HTMLSpanElement;
  private decorations: number[] = [];
  private current = -1;

  constructor(
    private readonly editor: Editor,
  ) {
    this.bar = document.createElement("div");
    this.bar.className = "search-bar";
    this.bar.hidden = true;

    this.findInput = document.createElement("input");
    this.findInput.type = "search";
    this.findInput.placeholder = "Find";
    this.findInput.className = "search-input";
    this.findInput.spellcheck = false;

    this.replaceInput = document.createElement("input");
    this.replaceInput.type = "text";
    this.replaceInput.placeholder = "Replace";
    this.replaceInput.className = "search-input";
    this.replaceInput.spellcheck = false;

    this.matchCount = document.createElement("span");
    this.matchCount.className = "search-count";

    const replaceBtn = this.button("Replace", () => this.replaceCurrent());
    const replaceAllBtn = this.button("All", () => this.replaceAll());
    const closeBtn = this.button("✕", () => this.close());

    const row1 = document.createElement("div");
    row1.className = "search-row";
    row1.append(this.findInput, this.matchCount, closeBtn);

    const row2 = document.createElement("div");
    row2.className = "search-row";
    row2.append(this.replaceInput, replaceBtn, replaceAllBtn);

    this.bar.append(row1, row2);
    document.body.appendChild(this.bar);

    this.findInput.addEventListener("input", () => this.runSearch());
    this.findInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        if (e.shiftKey) this.goto(this.current - 1);
        else this.goto(this.current + 1);
      } else if (e.key === "Escape") {
        this.close();
      }
    });
    this.replaceInput.addEventListener("keydown", (e) => {
      if (e.key === "Escape") this.close();
    });
  }

  private button(label: string, onClick: () => void): HTMLButtonElement {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "search-btn";
    btn.textContent = label;
    btn.addEventListener("click", onClick);
    return btn;
  }

  /** Show the bar, focus the find field and run an initial search. */
  open(): void {
    this.bar.hidden = false;
    const selected = this.editor.state.selection;
    const { from, to } = selected;
    if (to > from) {
      this.findInput.value = this.editor.state.doc.textBetween(from, to, " ");
    }
    this.findInput.focus();
    this.findInput.select();
    this.runSearch();
  }

  close(): void {
    this.bar.hidden = true;
    this.decorations = [];
    this.current = -1;
    this.editor.commands.focus();
  }

  /** Run a fresh search and jump to the first match. */
  private runSearch(): void {
    const query = this.findInput.value;
    if (!query) {
      this.decorations = [];
      this.current = -1;
      this.matchCount.textContent = "";
      return;
    }
    this.decorations = this.findAll(query);
    this.current = this.decorations.length > 0 ? 0 : -1;
    this.updateCount();
    if (this.current >= 0) this.selectMatch(this.current);
  }

  private findAll(query: string): number[] {
    const positions: number[] = [];
    const text = this.editor.state.doc.textBetween(0, this.editor.state.doc.content.size, "\n");
    // Collect by scanning the flat text then mapping back is fragile for block
    // boundaries; instead scan nodes directly.
    let idx = 0;
    this.editor.state.doc.descendants((node, pos) => {
      if (!node.isText) return true;
      const content = node.text ?? "";
      let from = 0;
      while (from <= content.length) {
        const found = content.indexOf(query, from);
        if (found === -1) break;
        positions.push(pos + found);
        from = found + query.length;
        idx++;
      }
      return false;
    });
    void text;
    return positions;
  }

  private goto(index: number): void {
    if (this.decorations.length === 0) return;
    this.current = (index + this.decorations.length) % this.decorations.length;
    this.selectMatch(this.current);
    this.updateCount();
  }

  private selectMatch(index: number): void {
    const start = this.decorations[index];
    const query = this.findInput.value;
    const end = start + query.length;
    const { tr } = this.editor.state;
    tr.setSelection(TextSelection.create(this.editor.state.doc, start, end));
    this.editor.view.dispatch(tr);
    this.editor.view.focus();
  }

  private updateCount(): void {
    if (this.decorations.length === 0) {
      this.matchCount.textContent = "0/0";
    } else {
      this.matchCount.textContent = `${this.current + 1}/${this.decorations.length}`;
    }
  }

  private replaceCurrent(): void {
    if (this.current < 0) return;
    const query = this.findInput.value;
    const replacement = this.replaceInput.value;
    const start = this.decorations[this.current];
    const end = start + query.length;
    const tr = this.editor.state.tr;
    tr.insertText(replacement, start, end);
    this.editor.view.dispatch(tr);
    // Re-search after the document changes.
    this.runSearch();
  }

  private replaceAll(): void {
    const query = this.findInput.value;
    const replacement = this.replaceInput.value;
    if (!query) return;
    const tr = this.editor.state.tr;
    // Replace from the end to keep earlier offsets valid.
    const positions = [...this.decorations].reverse();
    for (const start of positions) {
      tr.insertText(replacement, start, start + query.length);
    }
    this.editor.view.dispatch(tr);
    this.runSearch();
  }
}
