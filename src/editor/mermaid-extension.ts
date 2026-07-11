/**
 * Mermaid diagram support.
 *
 * Implementation strategy: the Markdown source always stores diagrams as fenced
 * ```mermaid blocks, so they survive Markdown round-trips and render via comrak
 * in the preview. In the WYSIWYG editor we extend the standard code block so
 * that when its language is `mermaid`, a NodeView renders the diagram as a live
 * SVG (lazily importing `mermaid` on first use) while keeping the source text
 * editable.
 */

import {
  mergeAttributes,
  type NodeViewRendererProps,
  type NodeView,
  type NodeViewRenderer,
} from "@tiptap/core";
import { Node as PmNode } from "@tiptap/pm/model";

type MermaidModule = typeof import("mermaid");
let mermaidPromise: Promise<MermaidModule> | null = null;
let renderSeq = 0;

/** Lazy-load the mermaid library exactly once. */
function loadMermaid(): Promise<MermaidModule> {
  if (!mermaidPromise) {
    mermaidPromise = import("mermaid").then((mod) => {
      const mermaid = mod.default;
      mermaid.initialize({
        startOnLoad: false,
        theme: currentMermaidTheme(),
        securityLevel: "loose",
      });
      return mod;
    });
  }
  return mermaidPromise;
}

function currentMermaidTheme(): "dark" | "default" {
  return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "default";
}

/** Re-initialise mermaid after a theme switch so diagrams follow the theme. */
export async function refreshMermaidTheme(): Promise<void> {
  if (!mermaidPromise) return;
  const mod = await mermaidPromise;
  mod.default.initialize({
    startOnLoad: false,
    theme: currentMermaidTheme(),
    securityLevel: "loose",
  });
}

/** Render a Mermaid definition to an SVG string. */
async function renderMermaid(source: string): Promise<string> {
  const mod = await loadMermaid();
  const mermaid = mod.default;
  const id = `mmd-${renderSeq++}`;
  const { svg } = await mermaid.render(id, source);
  return svg;
}

/**
 * Extend the standard code block. We only override {@link addNodeView}: when the
 * node's language is `mermaid`, the Mermaid NodeView is used; otherwise we fall
 * back to the parent (lowlight-highlighted) code block view.
 *
 * Usage: register `MermaidCodeBlock` *instead of* `CodeBlockLowlight`. It keeps
 * the same node name (`codeBlock`) so Markdown serialisation is unchanged.
 */
import CodeBlockLowlight from "@tiptap/extension-code-block-lowlight";

interface MermaidViewContext {
  editor: import("@tiptap/core").Editor;
  node: PmNode;
  getPos: () => number | undefined;
}

/** ProseMirror NodeView rendering a live Mermaid diagram. */
class MermaidNodeView {
  dom: HTMLElement;
  private editor: import("@tiptap/core").Editor;
  private node: PmNode;
  private getPos: () => number | undefined;
  private sourceEl: HTMLTextAreaElement;
  private diagramEl: HTMLElement;
  private renderTimer: number | null = null;

  constructor(ctx: MermaidViewContext) {
    this.editor = ctx.editor;
    this.node = ctx.node;
    this.getPos = ctx.getPos;

    this.dom = document.createElement("div");
    this.dom.className = "mermaid-block";

    this.diagramEl = document.createElement("div");
    this.diagramEl.className = "mermaid-diagram";

    this.sourceEl = document.createElement("textarea");
    this.sourceEl.className = "mermaid-source";
    this.sourceEl.spellcheck = false;
    this.sourceEl.value = this.node.textContent ?? "";
    this.sourceEl.placeholder = "graph TD\n  A --> B";

    this.dom.appendChild(this.diagramEl);
    this.dom.appendChild(this.sourceEl);

    // Toggle between diagram-only and editing (source visible).
    this.dom.addEventListener("click", () => {
      this.setEditing(true);
    });
    this.sourceEl.addEventListener("blur", () => {
      this.setEditing(false);
    });
    this.sourceEl.addEventListener("input", () => {
      this.commitSource();
      this.scheduleRender();
    });

    void this.render();
  }

  private setEditing(on: boolean): void {
    this.dom.classList.toggle("is-editing", on);
    if (on) this.sourceEl.focus();
  }

  /** Write the edited source back into the ProseMirror node. */
  private commitSource(): void {
    const pos = this.getPos();
    if (pos === undefined) return;
    const tr = this.editor.state.tr;
    // Replace the text content of the code block node.
    tr.insertText(this.sourceEl.value, pos + 1, pos + 1 + this.node.nodeSize - 2);
    this.editor.view.dispatch(tr);
  }

  private scheduleRender(): void {
    if (this.renderTimer !== null) window.clearTimeout(this.renderTimer);
    this.renderTimer = window.setTimeout(() => void this.render(), 400);
  }

  private async render(): Promise<void> {
    const source = (this.sourceEl.value || (this.node.textContent ?? "")).trim();
    if (!source) {
      this.diagramEl.innerHTML = '<em class="mermaid-empty">Empty diagram</em>';
      return;
    }
    try {
      const svg = await renderMermaid(source);
      this.diagramEl.innerHTML = svg;
    } catch (err) {
      this.diagramEl.innerHTML = `<div class="mermaid-error">⚠ ${escapeHtml(String(err))}</div>`;
    }
  }
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string),
  );
}

export const MermaidCodeBlock = CodeBlockLowlight.extend({
  addNodeView() {
    const parent = this.parent?.();
    const renderer = (props: NodeViewRendererProps) => {
      const language = props.node.attrs.language as string | null;
      // Activate the Mermaid view only for the `mermaid` language.
      if (language === "mermaid") {
        const view = new MermaidNodeView({
          editor: props.editor,
          node: props.node,
          getPos: props.getPos as () => number | undefined,
        });
        return {
          dom: view.dom,
          ignoreMutation: () => true,
        } as unknown as NodeView<never>;
      }
      // Otherwise delegate to the normal lowlight code-block view.
      return parent?.(props as never) ?? null;
    };
    // Tiptap's strict NodeView typing is overly narrow here; cast to satisfy it.
    return renderer as unknown as NodeViewRenderer;
  },
});

// Merge attributes helper retained for potential schema tweaks.
void mergeAttributes;
