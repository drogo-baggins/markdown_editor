/**
 * 表のクリップボードコピー機能。
 *
 * 選択中の表を以下の2形式でクリップボードに格納する:
 * - TSV（タブ区切り）: Excel やスプレッドシートにそのまま貼り付けられる
 * - Markdown: 他の Markdown エディタにそのまま貼り付けられる
 *
 * どちらも navigator.clipboard.writeText() を使用する。
 * セル内の改行は TSV/Markdown ともにスペースに正規化して、
 * 行構造が壊れないようにする。
 */

import type { Editor } from "@tiptap/core";
import type { Node as PmNode } from "@tiptap/pm/model";

/**
 * 選択中の表を TSV 形式でクリップボードにコピーする。
 * Excel などのスプレッドシートアプリに直接貼り付け可能。
 */
export async function copyTableAsTSV(editor: Editor): Promise<void> {
  const table = findCurrentTable(editor);
  if (!table) return;
  const tsv = tableToTSV(table);
  await navigator.clipboard.writeText(tsv);
}

/**
 * 選択中の表を Markdown 表形式でクリップボードにコピーする。
 * 他の Markdown エディタに直接貼り付け可能。
 */
export async function copyTableAsMarkdown(editor: Editor): Promise<void> {
  const table = findCurrentTable(editor);
  if (!table) return;
  const md = tableToMarkdown(table);
  await navigator.clipboard.writeText(md);
}

/**
 * 現在選択位置を含む表ノードを取得する。
 * 表の外にいる場合は null を返す。
 */
function findCurrentTable(editor: Editor): PmNode | null {
  let table: PmNode | null = null;
  const { doc, selection } = editor.state;
  doc.nodesBetween(selection.from, selection.to, (node) => {
    if (node.type.name === "table") {
      table = node;
      return false; // 表の内部には降りない
    }
    return true;
  });
  // nodesBetween で見つからなければ from 位置から前方探索
  if (!table) {
    let pos = selection.from;
    doc.nodesBetween(pos, pos, (node) => {
      if (node.type.name === "table") {
        table = node;
        return false;
      }
      return true;
    });
  }
  return table;
}

/**
 * 表ノードを TSV（タブ区切り）文字列に変換する。
 * 各セルのテキストをタブで区切り、行を改行で区切る。
 * セル内の改行・タブはスペースに正規化する。
 */
function tableToTSV(table: PmNode): string {
  const rows: string[] = [];
  table.forEach((rowNode) => {
    // rowNode は tableRow ノード
    const cells: string[] = [];
    rowNode.forEach((cellNode) => {
      // cellNode は tableHeader または tableCell
      // 結合セル（colspan/rowspan）は TSV では表現できないため、
      // 実テキストのみを出力する。
      const text = cellNode.textContent ?? "";
      // セル内の改行とタブをスペースに置換
      const normalized = text.replace(/[\t\n\r]+/g, " ").trim();
      cells.push(normalized);
    });
    rows.push(cells.join("\t"));
  });
  return rows.join("\n");
}

/**
 * 表ノードを Markdown 表形式文字列に変換する。
 * 1行目をヘッダーとし、2行目に区切り行（| --- |）を挿入する。
 */
function tableToMarkdown(table: PmNode): string {
  const rows: string[][] = [];
  table.forEach((rowNode) => {
    const cells: string[] = [];
    rowNode.forEach((cellNode) => {
      const text = cellNode.textContent ?? "";
      // Markdown 表セル内の | と改行をエスケープ/正規化
      const normalized = text
        .replace(/\|/g, "\\|")
        .replace(/[\n\r]+/g, " ")
        .trim();
      cells.push(normalized);
    });
    rows.push(cells);
  });

  if (rows.length === 0) return "";

  const colCount = Math.max(...rows.map((r) => r.length));
  const lines: string[] = [];

  // ヘッダー行
  lines.push("| " + rows[0].concat(Array(colCount - rows[0].length).fill("")).join(" | ") + " |");
  // 区切り行
  lines.push("| " + Array(colCount).fill("---").join(" | ") + " |");
  // データ行
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i].concat(Array(colCount - rows[i].length).fill(""));
    lines.push("| " + r.join(" | ") + " |");
  }

  return lines.join("\n");
}
