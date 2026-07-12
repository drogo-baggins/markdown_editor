/**
 * 検索・置換バー。
 *
 * 設計の要点：
 * - 検索中は編集枠にフォーカスを移さない（`editor.view.focus()` を呼ばない）。
 *   これにより入力フィールドからフォーカスが外れる問題を防ぐ。
 * - 一致は選択ハイライトで示し、画面スクロールで追従する。
 * - 機能: 大文字小文字の区別、正規表現、前へ/次へ、置換/すべて置換。
 *   ※「選択範囲のみ」は ProseMirror の動的範囲制約が複雑なため今回は見送り。
 */

import type { Editor } from "@tiptap/core";
import { TextSelection } from "@tiptap/pm/state";
import type { SearchMatch } from "../editor/search-highlight";

interface Match {
  from: number;
  to: number;
}

export class SearchBar {
  private bar: HTMLDivElement;
  private findInput: HTMLInputElement;
  private replaceInput: HTMLInputElement;
  private matchCount: HTMLSpanElement;
  private caseSensitiveBtn: HTMLButtonElement;
  private regexBtn: HTMLButtonElement;
  private matches: Match[] = [];
  private current = -1;

  private caseSensitive = false;
  private useRegex = false;

  constructor(private readonly editor: Editor) {
    this.bar = document.createElement("div");
    this.bar.className = "search-bar";
    this.bar.hidden = true;

    this.findInput = document.createElement("input");
    this.findInput.type = "search";
    this.findInput.placeholder = "検索";
    this.findInput.className = "search-input";
    this.findInput.spellcheck = false;

    this.caseSensitiveBtn = this.toggleButton("Aa", "大文字と小文字を区別");
    this.regexBtn = this.toggleButton(".*", "正規表現");

    this.matchCount = document.createElement("span");
    this.matchCount.className = "search-count";

    const prevBtn = this.button("▲", "前へ", () => this.goto(this.current - 1));
    const nextBtn = this.button("▼", "次へ", () => this.goto(this.current + 1));
    const closeBtn = this.button("✕", "閉じる", () => this.close());

    const row1 = document.createElement("div");
    row1.className = "search-row";
    row1.append(this.findInput, this.caseSensitiveBtn, this.regexBtn, prevBtn, nextBtn, this.matchCount, closeBtn);

    this.replaceInput = document.createElement("input");
    this.replaceInput.type = "text";
    this.replaceInput.placeholder = "置換";
    this.replaceInput.className = "search-input";
    this.replaceInput.spellcheck = false;

    const replaceBtn = this.button("置換", "現在の一致を置換", () => this.replaceCurrent());
    const replaceAllBtn = this.button("全て", "すべて置換", () => this.replaceAll());

    const row2 = document.createElement("div");
    row2.className = "search-row";
    row2.append(this.replaceInput, replaceBtn, replaceAllBtn);

    this.bar.append(row1, row2);
    document.body.appendChild(this.bar);

    // 入力・設定変更で再検索（フォーカスは保持）。
    this.findInput.addEventListener("input", () => this.runSearch());
    this.caseSensitiveBtn.addEventListener("click", () => {
      this.caseSensitive = !this.caseSensitive;
      this.caseSensitiveBtn.classList.toggle("is-on", this.caseSensitive);
      this.runSearch();
    });
    this.regexBtn.addEventListener("click", () => {
      this.useRegex = !this.useRegex;
      this.regexBtn.classList.toggle("is-on", this.useRegex);
      this.runSearch();
    });
    this.findInput.addEventListener("keydown", (e) => this.onKey(e));
    this.replaceInput.addEventListener("keydown", (e) => this.onKey(e));
  }

  private onKey(e: KeyboardEvent): void {
    if (e.key === "Enter") {
      e.preventDefault();
      this.goto(e.shiftKey ? this.current - 1 : this.current + 1);
    } else if (e.key === "Escape") {
      e.preventDefault();
      this.close();
    }
  }

  private button(label: string, title: string, onClick: () => void): HTMLButtonElement {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "search-btn";
    btn.textContent = label;
    btn.title = title;
    btn.addEventListener("click", onClick);
    return btn;
  }

  private toggleButton(label: string, title: string): HTMLButtonElement {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "search-btn toggle";
    btn.textContent = label;
    btn.title = title;
    return btn;
  }

  /** バーを表示し、検索フィールドにフォーカスを当てる。 */
  open(): void {
    this.bar.hidden = false;
    const { from, to } = this.editor.state.selection;
    if (to > from) {
      this.findInput.value = this.editor.state.doc.textBetween(from, to, " ");
    }
    this.findInput.focus();
    this.findInput.select();
    this.runSearch();
  }

  close(): void {
    this.bar.hidden = true;
    this.matches = [];
    this.current = -1;
    this.updateHighlight();
    // 閉じるときだけ編集枠へフォーカスを戻す。
    this.editor.commands.focus();
  }

  /** 再検索し、最初の一致へ移動する。フォーカスは移動しない。 */
  private runSearch(): void {
    const query = this.findInput.value;
    if (!query) {
      this.matches = [];
      this.current = -1;
      this.updateCount();
      this.updateHighlight();
      return;
    }
    try {
      this.matches = this.findAll(query);
    } catch {
      // 不正な正規表現など。
      this.matches = [];
      this.current = -1;
      this.updateCount();
      this.updateHighlight();
      return;
    }
    this.current = this.matches.length > 0 ? 0 : -1;
    this.updateCount();
    this.updateHighlight();
    if (this.current >= 0) this.selectMatch(this.current);
  }

  /**
   * 一致ハイライトを更新する。
   * SearchHighlight 拡張の storage 経由で ProseMirror Plugin に
   * matches/current を渡し、Inline Decoration を再描画する。
   */
  private updateHighlight(): void {
    // editor.storage は拡張ごとのプロパティを動的に持つため、型アサーションで取り出す。
    const storage = (
      this.editor.storage as unknown as Record<
        string,
        { setMatches?: (matches: SearchMatch[], current: number) => void }
      >
    ).searchHighlight;
    storage?.setMatches?.(this.matches, this.current);
  }

  /** クエリに一致する位置を全て収集する。 */
  private findAll(query: string): Match[] {
    const results: Match[] = [];
    const tester = this.buildTester(query);
    if (!tester) return results;

    // 各テキストノード内で全ての一致を取得し、ドキュメント全体位置に変換。
    // ※ ProseMirror の descendants はコールバックが false を返すと
    //    そのノードの子へ降りない仕様。テキストノードは heading や
    //    paragraph の子にあり、常に false を返すと到達できないため、
    //    子ノードへ降りるよう true を返す。
    this.editor.state.doc.descendants((node, pos) => {
      if (node.isText && node.text) {
        const matches = tester(node.text);
        if (matches) {
          for (const m of matches) {
            results.push({ from: pos + m.start, to: pos + m.end });
          }
        }
      }
      return true;
    });
    return results;
  }

  /** クエリから一致判定関数を構築。正規表現エラー時は null。 */
  private buildTester(query: string): ((text: string) => { start: number; end: number }[] | null) | null {
    if (this.useRegex) {
      let re: RegExp;
      try {
        // 検索全体で1つの正規表現をコンパイルし、テキストごとに全一致を取得。
        re = new RegExp(query, this.caseSensitive ? "g" : "gi");
      } catch {
        return null;
      }
      return (text) => {
        re.lastIndex = 0;
        const out: { start: number; end: number }[] = [];
        let m: RegExpExecArray | null;
        // グローバル正規表現でループし、空一致で停止して無限ループを防ぐ。
        while ((m = re.exec(text)) !== null) {
          if (m[0].length === 0) {
            re.lastIndex++;
            continue;
          }
          out.push({ start: m.index, end: m.index + m[0].length });
        }
        return out;
      };
    }
    // 通常検索: メタ文字をエスケープして部分一致を全て返す。
    const flags = this.caseSensitive ? "g" : "gi";
    const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(escaped, flags);
    return (text) => {
      re.lastIndex = 0;
      const out: { start: number; end: number }[] = [];
      let m: RegExpExecArray | null;
      while ((m = re.exec(text)) !== null) {
        if (m[0].length === 0) {
          re.lastIndex++;
          continue;
        }
        out.push({ start: m.index, end: m.index + m[0].length });
      }
      return out;
    };
  }

  private goto(index: number): void {
    if (this.matches.length === 0) return;
    this.current = (index + this.matches.length) % this.matches.length;
    this.selectMatch(this.current);
    this.updateCount();
    this.updateHighlight();
  }

  /** 一致を選択ハイライトし、スクロールする。フォーカスは移動しない。 */
  private selectMatch(index: number): void {
    const m = this.matches[index];
    if (!m) return;
    const { tr } = this.editor.state;
    tr.setSelection(TextSelection.create(this.editor.state.doc, m.from, m.to));
    // フォーカスを移さず、スクロールだけ行う。
    tr.scrollIntoView();
    this.editor.view.dispatch(tr);
    // ProseMirror の scrollIntoView は編集要素自身がスクロールコンテナである
    // ことを前提とするが、本アプリでは親の .pane がスクロールコンテナ。
    // そのため DOM レベルで一致位置を .pane の表示領域内に収める。
    this.scrollMatchIntoPane(m);
  }

  /**
   * 一致位置をスクロールコンテナ（.pane）の表示領域内にスクロールする。
   * ProseMirror 標準の scrollIntoView は編集要素自身がスクロール可能な場合に
   * しか機能しないため、ここで個別に対応する。
   */
  private scrollMatchIntoPane(m: Match): void {
    const view = this.editor.view;
    const pane = view.dom.closest(".pane") as HTMLElement | null;
    if (!pane) return;
    try {
      const start = view.coordsAtPos(m.from);
      const end = view.coordsAtPos(m.to);
      const paneRect = pane.getBoundingClientRect();
      const matchTop = Math.min(start.top, end.top);
      const matchBottom = Math.max(start.bottom, end.bottom);
      // 一致が表示領域より上にある場合: 上端に揃える。
      if (matchTop < paneRect.top) {
        pane.scrollTop -= paneRect.top - matchTop + 24;
      } else if (matchBottom > paneRect.bottom) {
        // 一致が表示領域より下にある場合: 下端に揃える。
        pane.scrollTop += matchBottom - paneRect.bottom + 24;
      }
    } catch {
      // 位置取得失敗時は無視（フォーカスしていないと稀に失敗する）。
    }
  }

  private updateCount(): void {
    if (this.matches.length === 0) {
      this.matchCount.textContent = this.findInput.value ? "該当なし" : "";
    } else {
      this.matchCount.textContent = `${this.current + 1}/${this.matches.length}`;
    }
  }

  private replaceCurrent(): void {
    if (this.current < 0) return;
    const m = this.matches[this.current];
    const replacement = this.replaceInput.value;
    const tr = this.editor.state.tr;
    tr.insertText(replacement, m.from, m.to);
    this.editor.view.dispatch(tr);
    this.runSearch();
  }

  private replaceAll(): void {
    const replacement = this.replaceInput.value;
    if (this.matches.length === 0) return;
    const tr = this.editor.state.tr;
    // 後ろから置換してオフセットを維持。
    for (let i = this.matches.length - 1; i >= 0; i--) {
      const m = this.matches[i];
      tr.insertText(replacement, m.from, m.to);
    }
    this.editor.view.dispatch(tr);
    this.runSearch();
  }
}
