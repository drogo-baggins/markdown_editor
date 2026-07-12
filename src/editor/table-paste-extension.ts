/**
 * TSV（タブ区切り）ペーストを表ノードに変換する Tiptap 拡張。
 *
 * Excel やスプレッドシートでコピーした範囲（タブ区切り + 改行）を
 * エディタにペーストした際、自動的に表ノードとして挿入する。
 *
 * 仕組み:
 * - ProseMirror の handlePaste プラグインプロパティをフック。
 *   handlePaste は clipboardTextParser より先に評価されるため、
 *   tiptap-markdown の MarkdownClipboard に処理を奪われずに
 *   TSV を検出して表ノードに変換できる。
 * - テキストが「タブを含む複数行」の場合は TSV と判定し、表ノードを構築して
 *   トランザクションで挿入。true を返してデフォルトのペースト処理を抑制する。
 * - TSV でない場合は false を返し、通常のペースト処理に委譲。
 *
 * 注意: tiptap-markdown の clipboardTextParser より前に処理する必要があるが、
 * clipboardTextParser はプラグイン登録順に評価され、markdownClipboard が
 * 先に登録されるため、handlePaste で先に処理を完結させる方針をとる。
 */

import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Slice, Fragment } from "@tiptap/pm/model";
import type { EditorView } from "@tiptap/pm/view";

export const TablePasteExtension = Extension.create({
  name: "tablePaste",

  addProseMirrorPlugins() {
    const editor = this.editor;
    return [
      new Plugin({
        key: new PluginKey("tablePaste"),
        props: {
          handlePaste: (view: EditorView, event: ClipboardEvent): boolean => {
            // Shift+ペースト（プレーンテキスト強制）やテキスト以外は委譲
            const text = event.clipboardData?.getData("text/plain");
            if (!text) return false;

            // TSV 形式でなければ委譲
            if (!isTSV(text)) return false;

            // TSV を表ノードの Slice に変換
            const slice = tsvToTableSlice(text, editor);
            if (!slice) return false;

            // 選択範囲を置換して表を挿入
            const tr = view.state.tr;
            tr.replaceSelection(slice);
            tr.scrollIntoView();
            view.dispatch(tr);

            // デフォルトのペースト処理を抑制
            return true;
          },
        },
      }),
    ];
  },
});

/**
 * テキストが TSV 形式（表として解釈可能）か判定する。
 * 条件: タブ文字を含み、かつ複数行ある（1行のみのタブ区切りも表とみなす）。
 */
function isTSV(text: string): boolean {
  if (!text.includes("\t")) return false;
  const lines = text.split(/\r?\n/).filter((l) => l.length > 0);
  return lines.some((l) => l.includes("\t"));
}

/**
 * TSV テキストを表ノードを含む Slice に変換する。
 * @returns 表ノードの Slice。変換に失敗した場合は null。
 */
function tsvToTableSlice(
  text: string,
  editor: import("@tiptap/core").Editor,
): Slice | null {
  const schema = editor.schema;
  const tableType = schema.nodes.table;
  const rowType = schema.nodes.tableRow;
  const cellType = schema.nodes.tableCell;
  const headerType = schema.nodes.tableHeader;
  const paragraphType = schema.nodes.paragraph;

  // スキーマに表ノードが定義されていなければ変換不可
  if (!tableType || !rowType || !cellType) return null;

  // 行に分割（末尾の空行を取り除く: Excel コピー時の末尾改行対応）
  const rawLines = text.replace(/\r\n/g, "\n").split("\n");
  while (rawLines.length > 1 && rawLines[rawLines.length - 1] === "") {
    rawLines.pop();
  }
  if (rawLines.length === 0) return null;

  // 各行をタブで分割してセル配列を作成
  const rowsData = rawLines.map((line) => line.split("\t"));
  // 列数は最大列数に合わせる
  const colCount = Math.max(...rowsData.map((r) => r.length));

  // tableRow ノードを構築
  const rowNodes = rowsData.map((cells, rowIdx) => {
    const isFirstRow = rowIdx === 0;
    const cellNodes = [];
    for (let col = 0; col < colCount; col++) {
      const cellText = cells[col] ?? "";
      // セル内は段落ノードでラップ（Tiptap の表セルの contentSpec に合せる）
      // 空文字でなければ TextNode を作成、空なら空段落。
      const textNode = cellText.length > 0 ? schema.text(cellText) : null;
      const para = paragraphType.create(null, textNode);
      const useHeader = isFirstRow && headerType !== undefined;
      const cellNode = (useHeader ? headerType : cellType).create(null, para);
      cellNodes.push(cellNode);
    }
    return rowType.createChecked(null, cellNodes);
  });

  // table ノードでラップ
  try {
    const tableNode = tableType.createChecked(null, rowNodes);
    return new Slice(Fragment.from(tableNode), 0, 0);
  } catch {
    // ノードの構築に失敗（スキーマ制約違反など）した場合は null
    return null;
  }
}
