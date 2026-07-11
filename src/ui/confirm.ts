/**
 * 確認ダイアログ（モーダル版）。
 *
 * Tauri の WebView 環境では `window.confirm()` の挙動が不安定なため、
 * 自前のモーダルで代替する。Promise を返し、ユーザーが「OK」を押すと
 * true、「キャンセル」または ✕ で false を解決する。
 */

let overlay: HTMLDivElement | null = null;

/** 確認ダイアログを表示し、結果を待つ。 */
export function confirmDialog(message: string, title = "確認"): Promise<boolean> {
  return new Promise((resolve) => {
    ensureOverlay();

    const dialog = document.createElement("div");
    dialog.className = "modal-dialog confirm-dialog";

    const header = document.createElement("div");
    header.className = "modal-header";
    header.textContent = title;

    const body = document.createElement("div");
    body.className = "confirm-body";
    body.textContent = message;

    const actions = document.createElement("div");
    actions.className = "modal-actions";

    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "modal-btn";
    cancelBtn.textContent = "キャンセル";

    const okBtn = document.createElement("button");
    okBtn.type = "button";
    okBtn.className = "modal-btn primary";
    okBtn.textContent = "OK";

    actions.append(cancelBtn, okBtn);
    dialog.append(header, body, actions);
    overlay!.replaceChildren(dialog);
    overlay!.hidden = false;

    const close = (result: boolean) => {
      overlay!.hidden = true;
      cleanup();
      resolve(result);
    };

    const cleanup = () => {
      okBtn.removeEventListener("click", okHandler);
      cancelBtn.removeEventListener("click", cancelHandler);
      overlay!.removeEventListener("click", overlayHandler);
    };

    const okHandler = () => close(true);
    const cancelHandler = () => close(false);
    const overlayHandler = (e: MouseEvent) => {
      if (e.target === overlay) close(false);
    };

    okBtn.addEventListener("click", okHandler);
    cancelBtn.addEventListener("click", cancelHandler);
    overlay!.addEventListener("click", overlayHandler);

    // フォーカスを当てて Enter/Esc を効かせる
    okBtn.focus();
    dialog.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        close(true);
      } else if (e.key === "Escape") {
        e.preventDefault();
        close(false);
      }
    });
  });
}

/** オーバーレイ要素を遅延生成する。 */
function ensureOverlay(): void {
  if (overlay && document.body.contains(overlay)) return;
  overlay = document.createElement("div");
  overlay.className = "modal-overlay";
  overlay.hidden = true;
  document.body.appendChild(overlay);
}

/** シンプルなプロンプト入力ダイアログ（window.prompt の代替）。 */
export function promptDialog(
  message: string,
  defaultValue = "",
  title = "入力",
): Promise<string | null> {
  return new Promise((resolve) => {
    ensureOverlay();

    const dialog = document.createElement("div");
    dialog.className = "modal-dialog confirm-dialog";

    const header = document.createElement("div");
    header.className = "modal-header";
    header.textContent = title;

    const body = document.createElement("div");
    body.className = "confirm-body";
    body.textContent = message;

    const input = document.createElement("input");
    input.type = "text";
    input.className = "modal-input prompt-input";
    input.value = defaultValue;

    const actions = document.createElement("div");
    actions.className = "modal-actions";

    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "modal-btn";
    cancelBtn.textContent = "キャンセル";

    const okBtn = document.createElement("button");
    okBtn.type = "button";
    okBtn.className = "modal-btn primary";
    okBtn.textContent = "OK";

    actions.append(cancelBtn, okBtn);
    dialog.append(header, body, input, actions);
    overlay!.replaceChildren(dialog);
    overlay!.hidden = false;

    const close = (result: string | null) => {
      overlay!.hidden = true;
      cleanup();
      resolve(result);
    };

    const cleanup = () => {
      okBtn.removeEventListener("click", okHandler);
      cancelBtn.removeEventListener("click", cancelHandler);
      input.removeEventListener("keydown", keyHandler);
    };

    const okHandler = () => close(input.value);
    const cancelHandler = () => close(null);
    const keyHandler = (e: KeyboardEvent) => {
      if (e.key === "Enter") {
        e.preventDefault();
        close(input.value);
      } else if (e.key === "Escape") {
        e.preventDefault();
        close(null);
      }
    };

    okBtn.addEventListener("click", okHandler);
    cancelBtn.addEventListener("click", cancelHandler);
    input.addEventListener("keydown", keyHandler);

    input.focus();
    input.select();
  });
}
