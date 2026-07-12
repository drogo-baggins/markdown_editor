/**
 * コンテキスト対応 Tab/Shift-Tab 処理拡張。
 *
 * Tab キーのデフォルト挙動（UI 要素へのフォーカス移動）を抑制し、
 * エディタ内でコンテキストに応じたインテリジェントな動作を提供する。
 *
 * 挙動（UX ベストプラクティスに基づく）:
 *
 * | コンテキスト       | Tab                | Shift+Tab          |
 * |--------------------|--------------------|--------------------|
 * | リスト項目内       | インデント上げ     | インデント下げ     |
 * | 表セル内           | 次のセルへ移動     | 前のセルへ移動     |
 * | コードブロック内   | Tab文字挿入        | （無効）           |
 * | 通常段落           | Tab文字挿入        | （無効）           |
 * | テキスト選択時     | 選択範囲をインデント| 選択範囲をアウトデント |
 *
 * リストと表の挙動は Tiptap 標準（ListItem, Table 拡張）のショートカットに
 * 委譲し、それ以外のコンテキストでこの拡張が処理を行う。
 */

import { Extension } from "@tiptap/core";
import type { EditorState, Transaction } from "@tiptap/pm/state";
import { Plugin, PluginKey } from "@tiptap/pm/state";

export const TabKeyExtension = Extension.create({
  name: "tabKey",

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey("tabKey"),
        props: {
          handleKeyDown(view, event) {
            // Tab キーのみ処理
            if (event.key !== "Tab") return false;

            const shift = event.shiftKey;
            const handled = handleTab(
              view.state,
              (tr) => view.dispatch(tr),
              shift,
            );
            if (handled) {
              event.preventDefault();
              return true;
            }
            return false;
          },
        },
      }),
    ];
  },
});

/**
 * Tab/Shift-Tab のコンテキスト別処理。
 * @returns true の場合、デフォルト挙動を抑制して処理完了。
 */
function handleTab(
  state: EditorState,
  dispatch: (tr: Transaction) => void,
  shift: boolean,
): boolean {
  const { selection } = state;
  const { $from } = selection;

  // --- 1. 表セル内: 標準の Table 拡張ショートカットに委譲 ---
  for (let depth = $from.depth; depth > 0; depth--) {
    const node = $from.node(depth);
    if (node.type.name === "tableCell" || node.type.name === "tableHeader") {
      return false; // Table 拡張の Tab ショートカット (goToNextCell) に委譲
    }
  }

  // --- 2. リスト項目内: 標準の ListItem 拡張ショートカットに委譲 ---
  for (let depth = $from.depth; depth > 0; depth--) {
    const node = $from.node(depth);
    if (node.type.name === "listItem" || node.type.name === "taskItem") {
      return false; // ListItem 拡張の Tab (sinkListItem) に委譲
    }
  }

  // --- 3. テキスト選択時: 選択範囲のインデント上げ/下げ ---
  if (!selection.empty && selection.from !== selection.to) {
    if (shift) {
      return outdentSelection(state, dispatch);
    }
    return indentSelection(state, dispatch);
  }

  // --- 4. コードブロック内: Tab文字挿入 ---
  for (let depth = $from.depth; depth > 0; depth--) {
    const node = $from.node(depth);
    if (node.type.name === "codeBlock") {
      if (shift) return false;
      const tr = state.tr;
      tr.insertText("\t", selection.from, selection.to);
      dispatch(tr);
      return true;
    }
  }

  // --- 5. 通常段落: Tab文字挿入 ---
  // ProseMirror のスキーマが code ノードを許可していない場合でも、
  // テキストとして Tab 文字を挿入する。
  {
    const tr = state.tr;
    tr.insertText("\t", selection.from, selection.to);
    dispatch(tr);
    return true;
  }
}

/**
 * 選択範囲を含む各テキストブロックの先頭に Tab を挿入（インデント上げ）。
 */
function indentSelection(
  state: EditorState,
  dispatch: (tr: Transaction) => void,
): boolean {
  const { tr, selection, doc } = state;
  const { from, to } = selection;

  // 選択範囲に含まれるテキストブロックの先頭位置を収集
  const blockStarts = new Set<number>();
  doc.nodesBetween(from, to, (node, pos) => {
    if (node.isTextblock) {
      // テキストブロックのコンテンツ開始位置
      blockStarts.add(pos + 1);
    }
    return true;
  });

  // 後ろから挿入（オフセットずれを防ぐ）
  const positions = Array.from(blockStarts).sort((a, b) => b - a);
  for (const pos of positions) {
    tr.insertText("\t", pos);
  }

  dispatch(tr);
  return true;
}

/**
 * 選択範囲を含む各テキストブロックの先頭の Tab/空白を削除（インデント下げ）。
 */
function outdentSelection(
  state: EditorState,
  dispatch: (tr: Transaction) => void,
): boolean {
  const { tr, selection, doc } = state;
  const { from, to } = selection;

  const blockStarts = new Set<number>();
  doc.nodesBetween(from, to, (node, pos) => {
    if (node.isTextblock) {
      blockStarts.add(pos + 1);
    }
    return true;
  });

  let modified = false;
  const positions = Array.from(blockStarts).sort((a, b) => b - a);
  for (const pos of positions) {
    // 位置 pos の直後1文字が Tab または空白なら削除
    const char = doc.textBetween(pos, pos + 1, "");
    if (char === "\t" || char === " ") {
      tr.delete(pos, pos + 1);
      modified = true;
    }
  }

  if (modified) dispatch(tr);
  return true;
}
