/**
 * 表の右クリック（コンテキスト）メニュー。
 *
 * 表の上で右クリックした際に、行/列の追加・削除、ヘッダー切替、
 * 表の削除などの操作をメニューから選べるようにする。
 * フローティングツールバーだけでは操作が分かりにくい問題を補完する。
 */

import type { Editor } from "@tiptap/core";
import { copyTableAsTSV, copyTableAsMarkdown } from "./table-clipboard";

interface MenuItem {
  label: string;
  /** 実行するコマンド。表の外や無効な選択では事前に弾く。 */
  run: (editor: Editor) => void;
  /** 区切り線を引くか。 */
  separator?: boolean;
  /** メニュー項目を無効化するか。 */
  disabled?: (editor: Editor) => boolean;
  /** 危険操作（削除系）のスタイルを当てるか。 */
  danger?: boolean;
}

const ITEMS: MenuItem[] = [
  { label: "上に行を追加", run: (e) => e.chain().focus().addRowBefore().run() },
  { label: "下に行を追加", run: (e) => e.chain().focus().addRowAfter().run() },
  { label: "左に列を追加", run: (e) => e.chain().focus().addColumnBefore().run() },
  { label: "右に列を追加", run: (e) => e.chain().focus().addColumnAfter().run() },
  { label: "sep", run: () => {}, separator: true },
  { label: "行を削除", run: (e) => e.chain().focus().deleteRow().run(), danger: true },
  { label: "列を削除", run: (e) => e.chain().focus().deleteColumn().run(), danger: true },
  { label: "sep", run: () => {}, separator: true },
  { label: "📋 Excel形式でコピー（TSV）", run: (e) => { void copyTableAsTSV(e); } },
  { label: "📝 Markdown形式でコピー", run: (e) => { void copyTableAsMarkdown(e); } },
  { label: "sep", run: () => {}, separator: true },
  { label: "セルを結合", run: (e) => e.chain().focus().mergeCells().run() },
  { label: "セルを分割", run: (e) => e.chain().focus().splitCell().run() },
  { label: "sep", run: () => {}, separator: true },
  { label: "ヘッダー行を切替", run: (e) => e.chain().focus().toggleHeaderRow().run() },
  { label: "ヘッダー列を切替", run: (e) => e.chain().focus().toggleHeaderColumn().run() },
  { label: "sep", run: () => {}, separator: true },
  { label: "表を削除", run: (e) => e.chain().focus().deleteTable().run(), danger: true },
];

/** 表のコンテキストメニューを管理するコントローラ。 */
export class TableContextMenu {
  private menu: HTMLDivElement;

  constructor(private readonly editor: Editor) {
    this.menu = document.createElement("div");
    this.menu.className = "context-menu";
    this.menu.hidden = true;
    document.body.appendChild(this.menu);

    // 編集枠内で右クリック時に表の中ならメニューを表示。
    editor.view.dom.addEventListener("contextmenu", (e) => {
      if (this.editor.isActive("table")) {
        e.preventDefault();
        // document の contextmenu リスナーで即座に hide() されるのを防ぐ。
        e.stopPropagation();
        this.show(e.clientX, e.clientY);
      }
    });

    // メニュー外をクリックしたら閉じる。
    document.addEventListener("click", () => this.hide());
    document.addEventListener("contextmenu", (e) => {
      if (!(e.target as HTMLElement)?.closest(".context-menu")) this.hide();
    });
    // Esc で閉じる。
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") this.hide();
    });
  }

  /** 指定座標にメニューを表示する。 */
  private show(x: number, y: number): void {
    this.menu.replaceChildren();
    const inTable = this.editor.isActive("table");
    for (const item of ITEMS) {
      if (item.separator) {
        const sep = document.createElement("div");
        sep.className = "context-sep";
        this.menu.appendChild(sep);
        continue;
      }
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "context-item";
      if (item.danger) btn.classList.add("is-danger");
      btn.textContent = item.label;
      btn.disabled = !inTable || (item.disabled?.(this.editor) ?? false);
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        item.run(this.editor);
        this.hide();
      });
      this.menu.appendChild(btn);
    }
    this.menu.style.left = `${x}px`;
    this.menu.style.top = `${y}px`;
    this.menu.hidden = false;
  }

  private hide(): void {
    this.menu.hidden = true;
  }
}
