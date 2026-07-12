/**
 * 検索一致ハイライト拡張（Tiptap Extension + ProseMirror Plugin）。
 *
 * SearchBar が収集した一致位置（matches）と現在のインデックス（current）を
 * ProseMirror の PluginState として保持し、Inline Decoration でハイライトを
 * 表示する。
 *
 * 設計のポイント：
 * - エディタのフォーカスに依存しない。検索入力欄にフォーカスを保持したまま、
 *   一致箇所に背景色ハイライトを表示できる。ProseMirror 標準の選択反転は
 *   view.hasFocus() === false のとき実DOMに反映されないため、Decoration で
 *   代用する。
 * - すべての一致に薄い背景色（search-hl）、現在の一致に濃い背景色
 *   （search-hl-current）を付与する。
 * - 検索バーを閉じるときに setMatches([], -1) でハイライトを消去する。
 */

import { Extension } from "@tiptap/core";
import type { Editor } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import type { Node as PmNode } from "@tiptap/pm/model";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

/** 一致位置。from/to はドキュメント全体のオフセット。 */
export interface SearchMatch {
  from: number;
  to: number;
}

/** PluginState: 一致リストと現在のインデックス。 */
interface SearchState {
  matches: SearchMatch[];
  current: number;
}

const searchKey = new PluginKey<SearchState>("searchHighlight");

/** 空の state。 */
const EMPTY_STATE: SearchState = { matches: [], current: -1 };

/** state と doc から DecorationSet を構築する。 */
function buildDecorations(state: SearchState, doc: PmNode): DecorationSet {
  if (state.matches.length === 0) return DecorationSet.empty;
  const decos: Decoration[] = [];
  const docSize = doc.content.size;
  for (let i = 0; i < state.matches.length; i++) {
    const m = state.matches[i];
    // ドキュメント範囲外は安全のためスキップ。
    if (m.from < 0 || m.to > docSize) continue;
    const isCurrent = i === state.current;
    decos.push(
      Decoration.inline(m.from, m.to, {
        class: isCurrent ? "search-hl search-hl-current" : "search-hl",
      }),
    );
  }
  return DecorationSet.create(doc, decos);
}

/**
 * 検索ハイライト拡張。
 * storage.searchHighlight.setMatches 経由で SearchBar から状態を操作する。
 */
export const SearchHighlight = Extension.create({
  name: "searchHighlight",

  addStorage() {
    return {
      /**
       * matches と current を更新し、トランザクションを発火する。
       * editor インスタンス確定後（onBeforeCreate）に実装を差し替える。
       */
      setMatches(_matches: SearchMatch[], _current: number): void {
        // no-op（onBeforeCreate で差し替え）
      },
    };
  },

  onBeforeCreate() {
    // editor インスタンスが確定した時点で、storage に実装をセットする。
    const editor = this.editor as Editor;
    this.storage.setMatches = (matches: SearchMatch[], current: number) => {
      const { tr } = editor.state;
      tr.setMeta(searchKey, { matches, current } satisfies SearchState);
      editor.view.dispatch(tr);
    };
  },

  addProseMirrorPlugins() {
    return [
      new Plugin<SearchState>({
        key: searchKey,
        state: {
          init: () => EMPTY_STATE,
          apply(tr, oldState) {
            const meta = tr.getMeta(searchKey);
            if (meta) {
              // 明示的な state 更新（SearchBar からの指示）。
              return { matches: meta.matches, current: meta.current };
            }
            if (tr.docChanged && oldState.matches.length > 0) {
              // ドキュメントが変更された（置換など）場合は一旦クリア。
              // SearchBar 側で runSearch() により再検索される。
              return EMPTY_STATE;
            }
            return oldState;
          },
        },
        props: {
          decorations(state) {
            const ss = this.getState(state);
            if (!ss || ss.matches.length === 0) return null;
            return buildDecorations(ss, state.doc);
          },
        },
      }),
    ];
  },
});
