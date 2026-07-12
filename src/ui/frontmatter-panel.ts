/**
 * フロントマターのビジュアルプロパティパネル。
 *
 * WYSIWYG編集枠の最上部に配置され、YAMLフロントマターのキーと値を
 * フォーム形式で編集できる。ユーザーは生のYAMLを書かずに、
 * キーと値の入力欄でメタデータを編集できる。
 *
 * 機能:
 * - 各エントリ（キー・値）の編集
 * - エントリの追加・削除
 * - パネルの折りたたみ（表示/非表示の切替）
 * - 変更時に onChange コールバックを呼び出す
 */

import type { FrontmatterEntry } from "../editor/frontmatter";

/** パネルの状態が変化したときに呼ばれるコールバック。 */
export type FrontmatterChangeCallback = (entries: FrontmatterEntry[]) => void;

/** フロントマタープロパティパネルを管理するクラス。 */
export class FrontmatterPanel {
  private container: HTMLDivElement;
  private header: HTMLDivElement;
  private body: HTMLDivElement;
  private entries: FrontmatterEntry[] = [];
  private visible = false;
  private collapsed = false;

  /** 値が変更されたときに呼ばれるコールバック。 */
  onChange: FrontmatterChangeCallback | null = null;

  constructor() {
    this.container = document.createElement("div");
    this.container.className = "frontmatter-panel";
    this.container.hidden = true;

    // ヘッダー（タイトル + 折りたたみボタン）
    this.header = document.createElement("div");
    this.header.className = "frontmatter-header";
    const title = document.createElement("span");
    title.className = "frontmatter-title";
    title.textContent = "📋 プロパティ";
    const toggleBtn = document.createElement("button");
    toggleBtn.type = "button";
    toggleBtn.className = "frontmatter-toggle";
    toggleBtn.tabIndex = -1;
    toggleBtn.textContent = "▾";
    toggleBtn.title = "折りたたみ";
    toggleBtn.addEventListener("click", () => {
      this.collapsed = !this.collapsed;
      this.body.hidden = this.collapsed;
      toggleBtn.textContent = this.collapsed ? "▸" : "▾";
    });
    this.header.append(title, toggleBtn);

    // ボディ（エントリリスト + 追加ボタン）
    this.body = document.createElement("div");
    this.body.className = "frontmatter-body";

    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className = "frontmatter-add-btn";
    addBtn.tabIndex = -1;
    addBtn.textContent = "+ フィールドを追加";
    addBtn.addEventListener("click", () => {
      this.entries.push({ key: "", value: "" });
      this.render();
      this.notifyChange();
    });
    this.body.appendChild(addBtn);

    this.container.append(this.header, this.body);
  }

  /** パネルのDOM要素を取得する（エディタに挿入するため）。 */
  get element(): HTMLElement {
    return this.container;
  }

  /** パネルを表示する。 */
  show(): void {
    this.visible = true;
    this.container.hidden = false;
  }

  /** パネルを非表示にする。 */
  hide(): void {
    this.visible = false;
    this.container.hidden = true;
  }

  /** パネルが表示中か。 */
  get isVisible(): boolean {
    return this.visible;
  }

  /**
   * エントリを設定してパネルを再描画する。
   * @param entries キーと値のペアの配列
   * @param show パネルを表示するか（エントリ数に関わらず show のみで制御）
   */
  setEntries(entries: FrontmatterEntry[], show = true): void {
    this.entries = entries.map((e) => ({ ...e }));
    if (show) {
      this.show();
    } else {
      this.hide();
    }
    this.render();
  }

  /** 現在のエントリを取得する。 */
  getEntries(): FrontmatterEntry[] {
    return this.entries.map((e) => ({ ...e }));
  }

  /** パネルの内容を再描画する。 */
  private render(): void {
    // 既存のエントリ行をクリア（追加ボタン以外）
    const addBtn = this.body.querySelector(".frontmatter-add-btn");
    this.body.innerHTML = "";

    // 各エントリの行を生成
    for (let i = 0; i < this.entries.length; i++) {
      const row = this.createEntryRow(i);
      this.body.appendChild(row);
    }

    // 追加ボタンを再追加
    this.body.appendChild(addBtn!);
  }

  /**
   * 1つのエントリ行（キー入力・値入力・削除ボタン）を生成する。
   */
  private createEntryRow(index: number): HTMLDivElement {
    const entry = this.entries[index];
    const row = document.createElement("div");
    row.className = "frontmatter-row";

    // キー入力
    const keyInput = document.createElement("input");
    keyInput.type = "text";
    keyInput.className = "frontmatter-key";
    keyInput.value = entry.key;
    keyInput.placeholder = "キー";
    keyInput.tabIndex = -1;
    keyInput.addEventListener("input", () => {
      this.entries[index].key = keyInput.value;
      this.notifyChange();
    });

    // 区切り（コロン）
    const colon = document.createElement("span");
    colon.className = "frontmatter-colon";
    colon.textContent = ":";

    // 値入力
    const valueInput = document.createElement("input");
    valueInput.type = "text";
    valueInput.className = "frontmatter-value";
    valueInput.value = entry.value;
    valueInput.placeholder = "値";
    valueInput.tabIndex = -1;
    valueInput.addEventListener("input", () => {
      this.entries[index].value = valueInput.value;
      this.notifyChange();
    });

    // 削除ボタン
    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "frontmatter-delete-btn";
    deleteBtn.tabIndex = -1;
    deleteBtn.textContent = "✕";
    deleteBtn.title = "このフィールドを削除";
    deleteBtn.addEventListener("click", () => {
      this.entries.splice(index, 1);
      // エントリが0になってもパネルは非表示にしない（表示ON/OFFはトグルと独立）。
      this.render();
      this.notifyChange();
    });

    row.append(keyInput, colon, valueInput, deleteBtn);
    return row;
  }

  /** 変更コールバックを呼び出す。 */
  private notifyChange(): void {
    this.onChange?.(this.getEntries());
  }
}
