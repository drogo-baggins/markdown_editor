/**
 * Editor mode switching.
 *
 * The app has four display modes that share the same document:
 *
 * - `wysiwyg`: Tiptap rich text editor (the default).
 * - `source`: a plain `<textarea>` showing the raw Markdown source.
 * - `preview`: a read-only rendered-HTML view (via the comrak backend).
 * - `split`: the WYSIWYG editor on the left and the live preview on the right.
 *
 * Mode transitions synchronise content between the Tiptap editor and the
 * source textarea so nothing is lost when switching. The split pane hosts a
 * second copy of the preview alongside the editor.
 */

import type { Editor } from "@tiptap/core";
import type { EditorMode } from "../types/settings";
import { getMarkdown, setMarkdown } from "../editor/createEditor";
import { renderMarkdown } from "../ipc";
import { getMermaidSecurityLevel } from "../editor/mermaid-extension";

interface ModeElements {
  /** Container that holds every pane; toggles a `.split` class for layout. */
  workspace: HTMLElement;
  /** Pane holding the Tiptap editor element. */
  wysiwygPane: HTMLElement;
  sourcePane: HTMLElement;
  sourceArea: HTMLTextAreaElement;
  previewPane: HTMLElement;
  previewBody: HTMLElement;
}

/** Controller that owns mode transitions and content synchronisation. */
export class ModeManager {
  /** Tracks whether the source textarea is the active editing surface. */
  private sourceActive = false;

  constructor(
    private readonly editor: Editor,
    private readonly el: ModeElements,
  ) {}

  /** Switch to a mode, syncing content between the editor and textarea. */
  async setMode(mode: EditorMode): Promise<void> {
    // Sync content out of whichever surface was being edited.
    if (this.sourceActive) {
      setMarkdown(this.editor, this.el.sourceArea.value);
      this.sourceActive = false;
    }

    // Layout: in split mode the editor + preview share the workspace side by side.
    this.el.workspace.classList.toggle("split", mode === "split");

    this.el.wysiwygPane.hidden = mode !== "wysiwyg" && mode !== "split";
    this.el.sourcePane.hidden = mode !== "source";
    // Preview is shown in both `preview` and `split` modes.
    this.el.previewPane.hidden = mode !== "preview" && mode !== "split";

    if (mode === "source") {
      this.el.sourceArea.value = getMarkdown(this.editor);
      this.sourceActive = true;
      this.el.sourceArea.focus();
    }

    if (mode === "preview" || mode === "split") {
      await this.refreshPreview();
    }
  }

  /** Re-render the preview from the editor's current Markdown. */
  async refreshPreview(): Promise<void> {
    if (this.el.previewPane.hidden) return;
    const md = getMarkdown(this.editor);
    const html = await renderMarkdown(md);
    this.el.previewBody.innerHTML = html;
    // Render any Mermaid code blocks produced by comrak.
    await this.renderMermaidInPreview();
    // Render KaTeX math spans produced by comrak's math extension.
    await this.renderKatexInPreview();
  }

  /** Find <pre><code class="language-mermaid"> blocks and render them. */
  private async renderMermaidInPreview(): Promise<void> {
    const blocks = this.el.previewBody.querySelectorAll<HTMLElement>(
      "pre code.language-mermaid, code.language-mermaid",
    );
    if (blocks.length === 0) return;
    const { default: mermaid } = await import("mermaid");
    mermaid.initialize({
      startOnLoad: false,
      theme:
        document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "default",
      securityLevel: getMermaidSecurityLevel(),
    });
    for (const code of blocks) {
      const pre = code.parentElement as HTMLPreElement | null;
      if (!pre) continue;
      const source = code.textContent ?? "";
      try {
        const { svg } = await mermaid.render(
          `pv-${Math.random().toString(36).slice(2, 9)}`,
          source,
        );
        const wrapper = document.createElement("div");
        wrapper.className = "mermaid-preview";
        wrapper.innerHTML = svg;
        pre.replaceWith(wrapper);
      } catch {
        // Leave the source visible on error.
      }
    }
  }

  /** Render KaTeX for `<span data-math-style>` elements emitted by comrak. */
  private async renderKatexInPreview(): Promise<void> {
    const spans = this.el.previewBody.querySelectorAll<HTMLElement>(
      "span[data-math-style]",
    );
    if (spans.length === 0) return;
    const katex = (await import("katex")).default;
    for (const span of spans) {
      const style = span.getAttribute("data-math-style");
      const tex = span.textContent ?? "";
      const displayMode = style === "display";
      try {
        span.innerHTML = katex.renderToString(tex, {
          displayMode,
          throwOnError: false,
        });
      } catch {
        // Leave raw tex on error.
      }
    }
  }
}
