/**
 * 表作成用グリッドポップアップ。
 *
 * ツールバーの表ボタンにホバー（またはクリック）すると、8x8 のグリッドが
 * 表示される。マウスを動かすと対応する行/列数がハイライトされ、
 * クリックで確定すると指定サイズの表が挿入される。Excel/Notion 風 UI。
 *
 * 設計のポイント:
 * - アンカーボタン（表ボタン）の下に絶対配置で表示する。
 * - ホバーでリアルタイムにサイズ表示（例: 「3 x 4」）を更新する。
 * - ポップアップ外/アンカー外へのマウス移動で自動的に閉じる。
 */

import type { Editor } from "@tiptap/core";

/** グリッドの最大サイズ（行・列とも）。 */
const MAX_SIZE = 8;

/**
 * グリッドポップアップをアンカーボタンの下に表示し、表サイズ選択を開始する。
 * ユーザーがセルをクリックした時点で表が挿入され、ポップアップは閉じる。
 * @param editor 対象エディタ
 * @param anchor アンカーとなるツールバーボタン要素
 */
export function openTableGrid(editor: Editor, anchor: HTMLElement): void {
  // 既存のポップアップがあれば先に閉じる。
  closeTableGrid();

  const popup = document.createElement("div");
  popup.className = "table-grid-popup";
  popup.id = "__table_grid_popup__";

  // サイズ表示ラベル
  const label = document.createElement("div");
  label.className = "table-grid-label";
  label.textContent = "1 x 1";
  popup.appendChild(label);

  // グリッド本体
  const grid = document.createElement("div");
  grid.className = "table-grid";

  const cells: HTMLDivElement[] = [];
  for (let row = 0; row < MAX_SIZE; row++) {
    for (let col = 0; col < MAX_SIZE; col++) {
      const cell = document.createElement("div");
      cell.className = "table-grid-cell";
      cell.dataset.row = String(row + 1);
      cell.dataset.col = String(col + 1);

      // ホバーでハイライト更新
      cell.addEventListener("mouseenter", () => {
        highlightCells(cells, row + 1, col + 1);
        label.textContent = `${row + 1} x ${col + 1}`;
      });
      // クリックで表作成
      cell.addEventListener("mousedown", (e) => {
        e.preventDefault(); // エディタの選択解除を防ぐ
        editor.chain().focus().insertTable({
          rows: row + 1,
          cols: col + 1,
          withHeaderRow: true,
        }).run();
        closeTableGrid();
      });

      cells.push(cell);
      grid.appendChild(cell);
    }
  }
  popup.appendChild(grid);

  // アンカーボタンの下に配置
  document.body.appendChild(popup);
  positionPopup(popup, anchor);
  popup.hidden = false;
}

/** 現在表示中のグリッドポップアップを閉じる。 */
export function closeTableGrid(): void {
  const existing = document.getElementById("__table_grid_popup__");
  if (existing) existing.remove();
}

/** ポップアップをアンカーボタンの直下に配置する。 */
function positionPopup(popup: HTMLElement, anchor: HTMLElement): void {
  const rect = anchor.getBoundingClientRect();
  const popupHeight = 240; // おおよその高さ（CSS と整合）
  // 画面下端からはみ出す場合は上に表示
  const spaceBelow = window.innerHeight - rect.bottom;
  const top = spaceBelow < popupHeight ? rect.top - popupHeight - 4 : rect.bottom + 4;
  popup.style.top = `${Math.max(4, top)}px`;
  popup.style.left = `${rect.left}px`;
}

/** グリッドセルを指定行/列までハイライトする。 */
function highlightCells(
  cells: HTMLDivElement[],
  rows: number,
  cols: number,
): void {
  for (const cell of cells) {
    const r = Number(cell.dataset.row);
    const c = Number(cell.dataset.col);
    cell.classList.toggle("is-active", r <= rows && c <= cols);
  }
}

/**
 * アンカーボタンに対し、ホバーでポップアップを開くイベントを設定する。
 * マウスがボタンとポップアップの両方から離れたら閉じる。
 * @returns クリーンアップ関数（イベントリスナを削除）
 */
export function attachTableGridHover(
  editor: Editor,
  btn: HTMLElement,
): () => void {
  let hideTimer: number | null = null;

  const cancelHide = (): void => {
    if (hideTimer !== null) {
      clearTimeout(hideTimer);
      hideTimer = null;
    }
  };

  const scheduleHide = (): void => {
    cancelHide();
    // 少し待ってから閉じる（マウスがボタン↔ポップアップ間を移動する余裕を与える）
    hideTimer = window.setTimeout(() => closeTableGrid(), 200);
  };

  const onEnter = (): void => {
    cancelHide();
    openTableGrid(editor, btn);
  };

  btn.addEventListener("mouseenter", onEnter);
  btn.addEventListener("mouseleave", scheduleHide);

  // ポップアップ上でのマウス移動も監視（動的生成されるため document で捕捉）
  const onPopupEnter = (e: MouseEvent): void => {
    if ((e.target as HTMLElement)?.closest(".table-grid-popup")) {
      cancelHide();
    }
  };
  const onPopupLeave = (e: MouseEvent): void => {
    if ((e.target as HTMLElement)?.closest(".table-grid-popup")) {
      scheduleHide();
    }
  };
  document.addEventListener("mouseover", onPopupEnter);
  document.addEventListener("mouseout", onPopupLeave);

  return (): void => {
    cancelHide();
    btn.removeEventListener("mouseenter", onEnter);
    btn.removeEventListener("mouseleave", scheduleHide);
    document.removeEventListener("mouseover", onPopupEnter);
    document.removeEventListener("mouseout", onPopupLeave);
  };
}
