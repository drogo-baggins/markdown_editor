/**
 * 「About（バージョン情報）」ダイアログ。
 *
 * アプリ名、バージョン、技術スタック、ライセンス、GitHub リンクを表示する。
 * confirm.ts のモーダルパターンに準拠し、OK ボタン・Escape・オーバーレイ
 * クリックで閉じる。
 */

/** パッケージバージョン（package.json / tauri.conf.json / Cargo.toml と同期）。 */
export const APP_VERSION = "0.10.0";

let overlay: HTMLDivElement | null = null;

/** About ダイアログを表示する。 */
export function showAboutDialog(): void {
  ensureOverlay();

  const dialog = document.createElement("div");
  dialog.className = "modal-dialog about-dialog";

  const header = document.createElement("div");
  header.className = "modal-header";
  header.textContent = "Markdown Editor";
  dialog.appendChild(header);

  // バージョン
  const versionRow = document.createElement("div");
  versionRow.className = "about-version";
  versionRow.textContent = `Version ${APP_VERSION}`;
  dialog.appendChild(versionRow);

  // 説明
  const desc = document.createElement("div");
  desc.className = "about-desc";
  desc.textContent = "WYSIWYG Markdown editor built with Tauri 2 + Tiptap v3 + Rust (comrak).";
  dialog.appendChild(desc);

  // 技術スタック
  const techTitle = document.createElement("div");
  techTitle.className = "about-section-title";
  techTitle.textContent = "Powered by";
  dialog.appendChild(techTitle);

  const techList = document.createElement("div");
  techList.className = "about-tech-list";
  const techs = [
    "Tauri 2 (Desktop shell)",
    "Tiptap v3 / ProseMirror (WYSIWYG engine)",
    "Rust + comrak (Markdown processing)",
    "Mermaid 11 (Diagrams)",
    "KaTeX (Math rendering)",
    "highlight.js (Syntax highlighting)",
  ];
  for (const tech of techs) {
    const item = document.createElement("div");
    item.className = "about-tech-item";
    item.textContent = tech;
    techList.appendChild(item);
  }
  dialog.appendChild(techList);

  // ライセンス
  const license = document.createElement("div");
  license.className = "about-license";
  license.textContent = "Released under the MIT License";
  dialog.appendChild(license);

  // OK ボタン
  const actions = document.createElement("div");
  actions.className = "modal-actions";
  const okBtn = document.createElement("button");
  okBtn.type = "button";
  okBtn.className = "modal-btn primary";
  okBtn.textContent = "OK";
  okBtn.addEventListener("click", () => close());
  actions.appendChild(okBtn);
  dialog.appendChild(actions);

  overlay!.replaceChildren(dialog);
  overlay!.hidden = false;
  okBtn.focus();
}

/** オーバーレイ要素を遅延生成する。 */
function ensureOverlay(): void {
  if (overlay && document.body.contains(overlay)) return;
  overlay = document.createElement("div");
  overlay.className = "modal-overlay";
  overlay.hidden = true;
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) close();
  });
  overlay.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      close();
    }
  });
  document.body.appendChild(overlay);
}

/** ダイアログを閉じる。 */
function close(): void {
  if (overlay) overlay.hidden = true;
}
