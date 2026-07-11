/**
 * Document outline (table of contents).
 *
 * Builds a clickable list of headings from the current editor document.
 * Clicking a heading scrolls the editor to it. The panel is toggled with the
 * Outline button and remembers its open/closed state.
 */

import type { Editor } from "@tiptap/core";

interface HeadingEntry {
  id: string;
  level: number;
  text: string;
  pos: number;
}

/** Controller for the outline side panel. */
export class Outline {
  private panel: HTMLElement;
  private list: HTMLUListElement;
  private open = false;

  constructor(
    panel: HTMLElement,
    private readonly editor: Editor,
    private readonly onToggle?: (open: boolean) => void,
  ) {
    panel.classList.add("outline-panel");
    const header = document.createElement("div");
    header.className = "outline-header";
    header.textContent = "Outline";

    this.list = document.createElement("ul");
    this.list.className = "outline-list";

    panel.replaceChildren(header, this.list);
    panel.hidden = true;
    this.panel = panel;
  }

  /** Toggle the panel visibility. */
  toggle(): void {
    this.setOpen(!this.open);
  }

  setOpen(open: boolean): void {
    this.open = open;
    this.panel.hidden = !open;
    if (open) this.refresh();
    this.onToggle?.(open);
  }

  /** Rebuild the outline from the editor document. */
  refresh(): void {
    const headings = this.collectHeadings();
    this.list.replaceChildren();
    if (headings.length === 0) {
      const empty = document.createElement("li");
      empty.className = "outline-empty";
      empty.textContent = "No headings";
      this.list.appendChild(empty);
      return;
    }
    for (const heading of headings) {
      const li = document.createElement("li");
      li.className = `outline-item outline-l${heading.level}`;
      li.textContent = heading.text;
      li.title = heading.text;
      li.addEventListener("click", () => {
        // Scroll the heading into view within the editor.
        const node = this.editor.view.dom.querySelector<HTMLElement>(
          `[data-outline-id="${heading.id}"]`,
        );
        if (node) {
          node.scrollIntoView({ behavior: "smooth", block: "start" });
        } else {
          this.editor.commands.focus();
          this.editor.commands.setTextSelection(heading.pos);
          this.editor.commands.scrollIntoView();
        }
      });
      this.list.appendChild(li);
    }
  }

  /** Walk the doc tree collecting heading nodes with stable ids. */
  private collectHeadings(): HeadingEntry[] {
    const entries: HeadingEntry[] = [];
    let counter = 0;
    this.editor.state.doc.descendants((node, pos) => {
      if (node.type.name === "heading") {
        const id = `h-${counter++}`;
        const text = node.textContent;
        entries.push({ id, level: node.attrs.level as number, text, pos });
      }
      return true;
    });
    return entries;
  }
}
