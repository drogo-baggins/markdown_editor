/**
 * Toolbar construction and wiring.
 *
 * The toolbar is built declaratively: each button is described by an action
 * descriptor, then rendered into the container element. Active-state tracking
 * (e.g. bold appearing "pressed" when the cursor is inside bold text) is driven
 * by the editor's selection update.
 */

import type { Editor } from "@tiptap/core";
import { promptDialog } from "../ui/confirm";
import { attachTableGridHover } from "../ui/table-grid-popup";

interface ButtonSpec {
  /** Stable key used for the element id and icon title. */
  key: string;
  /** Human-readable tooltip. */
  label: string;
  /** Icon glyph (emoji used as lightweight icons for the MVP). */
  icon: string;
  /** Run the command against the editor. Tiptap commands return boolean. */
  run: (editor: Editor) => void | Promise<void> | boolean;
  /** Whether the command applies to the current selection. */
  active?: (editor: Editor) => boolean;
  /** Whether the command can run at the current selection. */
  enabled?: (editor: Editor) => boolean;
}

const PARAGRAPH_STYLES: { label: string; tag: string; attrs?: { level: number } }[] = [
  { label: "Paragraph", tag: "paragraph" },
  { label: "Heading 1", tag: "heading", attrs: { level: 1 } },
  { label: "Heading 2", tag: "heading", attrs: { level: 2 } },
  { label: "Heading 3", tag: "heading", attrs: { level: 3 } },
  { label: "Heading 4", tag: "heading", attrs: { level: 4 } },
];

/** Build a separator node. */
function separator(): HTMLElement {
  const el = document.createElement("span");
  el.className = "tb-sep";
  return el;
}

/** Build the paragraph-style `<select>` dropdown. */
function buildStyleSelect(editor: Editor): HTMLSelectElement {
  const select = document.createElement("select");
  select.className = "tb-select";
  select.title = "Text style";
  for (const style of PARAGRAPH_STYLES) {
    const option = document.createElement("option");
    option.value = style.label;
    option.textContent = style.label;
    select.add(option);
  }
  select.addEventListener("change", () => {
    const idx = select.selectedIndex;
    const style = PARAGRAPH_STYLES[idx];
    if (!style) return;
    if (style.tag === "paragraph") {
      editor.chain().focus().setParagraph().run();
    } else if (style.attrs) {
      editor.chain().focus().toggleHeading({ level: style.attrs.level as 1 | 2 | 3 | 4 | 5 | 6 }).run();
    }
  });
  return select;
}

const BUTTONS: ButtonSpec[] = [
  { key: "bold", label: "Bold (Ctrl+B)", icon: "B", run: (e) => e.chain().focus().toggleBold().run(), active: (e) => e.isActive("bold") },
  { key: "italic", label: "Italic (Ctrl+I)", icon: "I", run: (e) => e.chain().focus().toggleItalic().run(), active: (e) => e.isActive("italic") },
  { key: "strike", label: "Strikethrough", icon: "S", run: (e) => e.chain().focus().toggleStrike().run(), active: (e) => e.isActive("strike") },
  { key: "code", label: "Inline code", icon: "</>", run: (e) => e.chain().focus().toggleCode().run(), active: (e) => e.isActive("code") },
];

const BLOCK_BUTTONS: ButtonSpec[] = [
  { key: "quote", label: "Blockquote", icon: "❝", run: (e) => e.chain().focus().toggleBlockquote().run(), active: (e) => e.isActive("blockquote") },
  { key: "codeblock", label: "Code block", icon: "⌨", run: (e) => e.chain().focus().toggleCodeBlock().run(), active: (e) => e.isActive("codeBlock") },
  { key: "bullet", label: "Bullet list", icon: "•", run: (e) => e.chain().focus().toggleBulletList().run(), active: (e) => e.isActive("bulletList") },
  { key: "ordered", label: "Ordered list", icon: "1.", run: (e) => e.chain().focus().toggleOrderedList().run(), active: (e) => e.isActive("orderedList") },
  { key: "task", label: "Task list", icon: "☐", run: (e) => e.chain().focus().toggleTaskList().run(), active: (e) => e.isActive("taskList") },
];

const INSERT_BUTTONS: ButtonSpec[] = [
  {
    key: "link",
    label: "リンクを挿入",
    icon: "🔗",
    run: async (e) => {
      const previous = e.getAttributes("link").href as string | undefined;
      const url = await promptDialog("リンクURLを入力", previous ?? "https://", "リンク挿入");
      if (url === null) return;
      if (url === "") {
        e.chain().focus().extendMarkRange("link").unsetLink().run();
      } else {
        e.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
      }
    },
    active: (e) => e.isActive("link"),
  },
  {
    key: "image",
    label: "画像を挿入",
    icon: "🖼",
    run: async (e) => {
      const url = await promptDialog("画像URLを入力", "", "画像挿入");
      if (url) e.chain().focus().setImage({ src: url }).run();
    },
  },
  { key: "hr", label: "Horizontal rule", icon: "―", run: (e) => e.chain().focus().setHorizontalRule().run() },
  {
    key: "table",
    label: "表を挿入",
    icon: "▦",
    // クリック時は3x3を即挿入。ホバー時はグリッドポップアップでサイズ選択可能。
    run: (e) => e.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
  },
];

function renderButton(spec: ButtonSpec, editor: Editor): HTMLButtonElement {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "tb-btn";
  btn.title = spec.label;
  btn.textContent = spec.icon;
  btn.dataset.key = spec.key;
  btn.tabIndex = -1; // Tabキーでツールバーにフォーカスが移らないようにする
  btn.addEventListener("click", () => {
    void Promise.resolve(spec.run(editor));
  });
  return btn;
}

/** Build the whole toolbar into `container` and return an update function. */
export function buildToolbar(container: HTMLElement, editor: Editor): () => void {
  container.replaceChildren();

  container.appendChild(buildStyleSelect(editor));
  container.appendChild(separator());
  for (const spec of BUTTONS) container.appendChild(renderButton(spec, editor));
  container.appendChild(separator());
  for (const spec of BLOCK_BUTTONS) container.appendChild(renderButton(spec, editor));
  container.appendChild(separator());
  for (const spec of INSERT_BUTTONS) {
    const btn = renderButton(spec, editor);
    // 表ボタンはグリッドポップアップ（サイズ選択）をホバーで表示する。
    if (spec.key === "table") {
      attachTableGridHover(editor, btn);
    }
    container.appendChild(btn);
  }

  const allButtons: ButtonSpec[] = [...BUTTONS, ...BLOCK_BUTTONS, ...INSERT_BUTTONS];
  const select = container.querySelector<HTMLSelectElement>(".tb-select")!;

  /** Refresh enabled/active states from the current selection. */
  return function refresh(): void {
    for (const spec of allButtons) {
      const btn = container.querySelector<HTMLButtonElement>(`[data-key="${spec.key}"]`);
      if (!btn) continue;
      if (spec.active) btn.classList.toggle("is-active", spec.active(editor));
      if (spec.enabled) btn.disabled = !spec.enabled(editor);
    }
    // Sync paragraph-style dropdown.
    if (editor.isActive("heading")) {
      const level = editor.getAttributes("heading").level as number | undefined;
      const idx = PARAGRAPH_STYLES.findIndex(
        (s) => s.tag === "heading" && s.attrs?.level === level,
      );
      if (idx >= 0) select.selectedIndex = idx;
    } else {
      select.selectedIndex = 0;
    }
  };
}
