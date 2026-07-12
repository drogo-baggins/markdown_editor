/**
 * Tiptap extension configuration.
 *
 * Builds the full extension set used by the WYSIWYG editor. Centralising the
 * list here keeps {@link createEditor} readable and lets the source/preview
 * modes reuse the same schema assumptions. Markdown round-tripping is provided
 * by `tiptap-markdown`, which reads the schema to serialise content.
 */

import StarterKit from "@tiptap/starter-kit";
import Link from "@tiptap/extension-link";
import Image from "@tiptap/extension-image";
import Placeholder from "@tiptap/extension-placeholder";
import CharacterCount from "@tiptap/extension-character-count";
import { Table } from "@tiptap/extension-table";
import TableRow from "@tiptap/extension-table-row";
import TableCell from "@tiptap/extension-table-cell";
import TableHeader from "@tiptap/extension-table-header";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import Mathematics from "@tiptap/extension-mathematics";
import { MermaidCodeBlock } from "./mermaid-extension";
import { SearchHighlight } from "./search-highlight";
import { TablePasteExtension } from "./table-paste-extension";
import { TabKeyExtension } from "./tab-key-extension";
import { Markdown } from "tiptap-markdown";
import { createLowlight, common } from "lowlight";
import type { AnyExtension } from "@tiptap/core";

/** Shared lowlight instance with the common language bundle registered. */
const lowlight = createLowlight(common);

/** All editor extensions, in dependency order. */
export function buildExtensions(): AnyExtension[] {
  return [
    StarterKit.configure({
      // Code blocks are replaced by the lowlight-aware variant below.
      codeBlock: false,
      heading: { levels: [1, 2, 3, 4, 5, 6] },
      link: { openOnClick: false },
    }),
    Link.configure({
      openOnClick: false,
      autolink: true,
      linkOnPaste: true,
      HTMLAttributes: { rel: "noopener noreferrer", target: "_blank" },
    }),
    Image.configure({ inline: false, allowBase64: true }),
    Placeholder.configure({
      placeholder: "Start writing in Markdown…",
    }),
    CharacterCount,
    Table.configure({ resizable: true, lastColumnResizable: true }),
    TableRow,
    TableHeader,
    TableCell,
    TaskList,
    TaskItem.configure({ nested: true }),
    // MermaidCodeBlock = CodeBlockLowlight + a mermaid NodeView; same node name.
    MermaidCodeBlock.configure({ lowlight }),
    Mathematics.configure({ katexOptions: { throwOnError: false } }),
    // 検索一致ハイライト（SearchBar から storage 経由で操作）。
    SearchHighlight,
    // TSV（Excel等）ペーストを表ノードに自動変換する。
    TablePasteExtension,
    // コンテキスト対応 Tab/Shift-Tab 処理。
    TabKeyExtension,
    Markdown.configure({
      html: true,
      tightLists: true,
      linkify: false,
      breaks: false,
      transformPastedText: true,
      transformCopiedText: false,
    }),
  ];
}

export { lowlight };
