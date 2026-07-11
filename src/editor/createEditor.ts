/**
 * Editor factory and Markdown synchronisation.
 *
 * Wraps a Tiptap {@link Editor} instance so the rest of the app works through a
 * single object. The Markdown helpers read and write Markdown via the
 * `tiptap-markdown` integration, which is what we persist to disk.
 */

import { Editor } from "@tiptap/core";
import { buildExtensions } from "./extensions";

/** Create a configured Tiptap editor bound to the given element. */
export function createEditor(element: HTMLElement, initialMarkdown = ""): Editor {
  const editor = new Editor({
    element,
    extensions: buildExtensions(),
    content: initialMarkdown,
    autofocus: "end",
    editorProps: {
      attributes: {
        class: "prose-editor",
        spellcheck: "false",
      },
    },
  });
  return editor;
}

/** Return the document serialised as Markdown. */
export function getMarkdown(editor: Editor): string {
  // The `markdown` storage is provided by `tiptap-markdown`.
  const md = (editor.storage as unknown as { markdown?: { getMarkdown?: () => string } })
    .markdown;
  return md?.getMarkdown?.() ?? editor.getHTML();
}

/** Replace the document content from a Markdown string. */
export function setMarkdown(editor: Editor, markdown: string): void {
  editor.commands.setContent(markdown, { emitUpdate: true });
}
