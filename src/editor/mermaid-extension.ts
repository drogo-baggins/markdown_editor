/**
 * Mermaid ダイアグラム拡張。
 *
 * 設計方針：
 * - コードブロックの言語が `mermaid` のとき、図（SVG）のみを表示する。
 * - 編集は「ダブルクリック → モーダルエディタ」で行う。
 *   入力のたびに ProseMirror へ dispatch すると NodeView が再生成され
 *   フォーカスが外れる問題があったため、モーダル内で編集し
 *   「適用」ボタン押下時に一度だけノード内容を書き換える。
 * - Markdown の往復変換は ```mermaid コードブロックのまま維持される。
 */

import {
  mergeAttributes,
  type NodeViewRendererProps,
  type NodeView,
  type NodeViewRenderer,
} from "@tiptap/core";
import { Node as PmNode } from "@tiptap/pm/model";
import CodeBlockLowlight from "@tiptap/extension-code-block-lowlight";
import { MERMAID_TEMPLATES } from "./mermaid-templates";
import { confirmDialog } from "../ui/confirm";

type MermaidModule = typeof import("mermaid");
let mermaidPromise: Promise<MermaidModule> | null = null;
let renderSeq = 0;

/** Mermaid のセキュリティレベル（Settings から設定される）。既定は strict。 */
let mermaidSecurityLevel: "strict" | "loose" = "strict";

/**
 * Mermaid のセキュリティレベルを設定する。
 * main.ts が Settings の変更時に呼び出す。
 * "strict" は HTML ラベル・クリックハンドラを無効化し（安全）、
 * "loose" はそれらを許可する（互換性用）。
 */
export function setMermaidSecurityLevel(level: "strict" | "loose"): void {
  mermaidSecurityLevel = level;
  // 既にロード済みの場合は即座に再初期化。
  if (mermaidPromise) {
    void refreshMermaidTheme();
  }
}

/**
 * 現在の Mermaid セキュリティレベルを取得する。
 * modeManager 等の他モジュールから参照される。
 */
export function getMermaidSecurityLevel(): "strict" | "loose" {
  return mermaidSecurityLevel;
}

/** mermaid ライブラリを遅延ロード（初回のみ）。 */
function loadMermaid(): Promise<MermaidModule> {
  if (!mermaidPromise) {
    mermaidPromise = import("mermaid").then((mod) => {
      const mermaid = mod.default;
      mermaid.initialize({
        startOnLoad: false,
        theme: currentMermaidTheme(),
        securityLevel: mermaidSecurityLevel,
      });
      return mod;
    });
  }
  return mermaidPromise;
}

function currentMermaidTheme(): "dark" | "default" {
  return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "default";
}

/** テーマ・セキュリティレベル切替後に mermaid を再初期化し、図が追従するようにする。 */
export async function refreshMermaidTheme(): Promise<void> {
  if (!mermaidPromise) return;
  const mod = await mermaidPromise;
  mod.default.initialize({
    startOnLoad: false,
    theme: currentMermaidTheme(),
    securityLevel: mermaidSecurityLevel,
  });
}

/** Mermaid 定義を SVG 文字列に変換する。 */
async function renderMermaid(source: string): Promise<string> {
  const mod = await loadMermaid();
  const mermaid = mod.default;
  const id = `mmd-${renderSeq++}`;
  const { svg } = await mermaid.render(id, source);
  return svg;
}

interface MermaidViewContext {
  editor: import("@tiptap/core").Editor;
  node: PmNode;
  getPos: () => number | undefined;
}

/**
 * Mermaid ブロックの NodeView。
 * 図のみ表示し、ダブルクリックでモーダルエディタを開く。
 * 編集中は ProseMirror へ一切 dispatch しない（フォーカス問題を回避）。
 */
class MermaidNodeView {
  dom: HTMLElement;
  private editor: import("@tiptap/core").Editor;
  private node: PmNode;
  private getPos: () => number | undefined;
  private diagramEl: HTMLElement;
  private editBtn: HTMLButtonElement;
  private renderedSource = "";

  constructor(ctx: MermaidViewContext) {
    this.editor = ctx.editor;
    this.node = ctx.node;
    this.getPos = ctx.getPos;

    this.dom = document.createElement("div");
    this.dom.className = "mermaid-block";
    this.dom.setAttribute("data-mermaid", "true");
    this.dom.setAttribute("title", "ダブルクリックで編集");

    this.diagramEl = document.createElement("div");
    this.diagramEl.className = "mermaid-diagram";

    this.editBtn = document.createElement("button");
    this.editBtn.type = "button";
    this.editBtn.className = "mermaid-edit-btn";
    this.editBtn.textContent = "✏ 編集";
    this.editBtn.title = "クリックまたはダブルクリックで編集";

    this.dom.append(this.diagramEl, this.editBtn);

    // ダブルクリックとボタンクリックでモーダルを開く。
    this.dom.addEventListener("dblclick", (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.openEditor();
    });
    this.editBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.openEditor();
    });

    // 初期描画。
    void this.render(this.node.textContent ?? "");
  }

  /** 図を描画する。 */
  private async render(source: string): Promise<void> {
    this.renderedSource = source;
    const trimmed = source.trim();
    if (!trimmed) {
      this.diagramEl.innerHTML = '<em class="mermaid-empty">空のダイアグラム — ダブルクリックで編集</em>';
      return;
    }
    try {
      const svg = await renderMermaid(trimmed);
      // 描画完了時にソースが変わっていなければ反映。
      if (this.renderedSource === source) {
        this.diagramEl.innerHTML = svg;
      }
    } catch (err) {
      this.diagramEl.innerHTML =
        `<div class="mermaid-error">⚠ 図の描画エラー: ${escapeHtml(String(err))}<br><span class="mermaid-error-hint">ダブルクリックでソースを編集</span></div>`;
    }
  }

  /** 外部更新（ノード差し替えなど）で呼ばれる描画更新。 */
  update(node: PmNode): boolean {
    if (node.type.name !== "codeBlock") return false;
    const newText = node.textContent ?? "";
    if (newText === this.renderedSource) return true;
    void this.render(newText);
    return true;
  }

  /** モーダルエディタを開く。 */
  private openEditor(): void {
    const initialSource = this.renderedSource || (this.node.textContent ?? "");
    showMermaidEditor(initialSource, (newSource) => {
      this.applySource(newSource);
    });
  }

  /** 編集結果を ProseMirror ノードへ反映（1回だけ dispatch）。 */
  private applySource(newSource: string): void {
    const pos = this.getPos();
    if (pos === undefined) return;
    // コードブロック内のテキストを置換。
    const start = pos + 1;
    const end = pos + this.node.nodeSize - 1;
    const tr = this.editor.state.tr;
    tr.insertText(newSource, start, end);
    this.editor.view.dispatch(tr);
    // 描画も更新。
    void this.render(newSource);
  }

  ignoreMutation(): boolean {
    return true;
  }

  stopEvent(event: Event): boolean {
    // 編集ボタンや図のクリックを ProseMirror に奪われないようにする。
    return event.type === "dblclick" || event.type === "click";
  }
}

/** ダイアログのリサイズ状態を sessionStorage に保存するキー。 */
const MERMAID_DIALOG_SIZE_KEY = "mermaid-dialog-size";

/** リサイズ後の寸法を sessionStorage から読み込む。 */
function loadDialogSize(): { width: string; height: string } | null {
  try {
    const raw = sessionStorage.getItem(MERMAID_DIALOG_SIZE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { width?: string; height?: string };
    if (parsed.width && parsed.height) return { width: parsed.width, height: parsed.height };
  } catch {
    // パース失敗時は無視。
  }
  return null;
}

/** リサイズ後の寸法を sessionStorage に保存する。 */
function saveDialogSize(width: string, height: string): void {
  try {
    sessionStorage.setItem(MERMAID_DIALOG_SIZE_KEY, JSON.stringify({ width, height }));
  } catch {
    // 保存失敗時は無視。
  }
}

/** Mermaid 編集モーダルを表示し、適用時にコールバックを呼ぶ。 */
function showMermaidEditor(initialSource: string, onApply: (source: string) => void): void {
  let overlay = document.getElementById("mermaid-editor-overlay") as HTMLDivElement | null;
  if (overlay) overlay.remove();

  overlay = document.createElement("div");
  overlay.id = "mermaid-editor-overlay";
  overlay.className = "modal-overlay";

  const dialog = document.createElement("div");
  dialog.className = "modal-dialog mermaid-editor-dialog";

  // 前回のリサイズ寸法を復元。
  const savedSize = loadDialogSize();
  if (savedSize) {
    dialog.style.width = savedSize.width;
    dialog.style.height = savedSize.height;
  }

  const header = document.createElement("div");
  header.className = "modal-header";
  header.textContent = "Mermaid ダイアグラムを編集";

  const preview = document.createElement("div");
  preview.className = "mermaid-modal-preview";

  const textarea = document.createElement("textarea");
  textarea.className = "mermaid-modal-textarea";
  textarea.spellcheck = false;
  textarea.value = initialSource;
  textarea.placeholder = "graph TD\n  A --> B";

  const hint = document.createElement("div");
  hint.className = "mermaid-modal-hint";
  hint.textContent = "入力後、「プレビュー更新」で図を確認できます。";

  // --- テンプレート選択バー ---
  const tplRow = document.createElement("div");
  tplRow.className = "mermaid-template-row";

  const tplSelect = document.createElement("select");
  tplSelect.className = "mermaid-template-select";
  const defaultOpt = document.createElement("option");
  defaultOpt.value = "";
  defaultOpt.textContent = "テンプレートを選択…";
  tplSelect.appendChild(defaultOpt);
  for (const tpl of MERMAID_TEMPLATES) {
    const opt = document.createElement("option");
    opt.value = tpl.label;
    opt.textContent = tpl.label;
    tplSelect.appendChild(opt);
  }

  const tplBtn = document.createElement("button");
  tplBtn.type = "button";
  tplBtn.className = "modal-btn";
  tplBtn.textContent = "テンプレート適用";
  tplBtn.disabled = true;

  tplRow.append(tplSelect, tplBtn);

  // テンプレート選択で適用ボタンを有効化
  tplSelect.addEventListener("change", () => {
    tplBtn.disabled = tplSelect.value === "";
  });

  // テンプレート適用処理
  tplBtn.addEventListener("click", async () => {
    const tpl = MERMAID_TEMPLATES.find((t) => t.label === tplSelect.value);
    if (!tpl) return;

    // 既存内容がある場合は上書き確認ダイアログを表示
    const current = textarea.value.trim();
    if (current) {
      const ok = await confirmDialog(
        "テキストエリアに既存の内容があります。テンプレートで上書きしますか？",
        "テンプレートの適用",
      );
      if (!ok) return;
    }

    // テンプレートを反映し、プレビューを更新
    textarea.value = tpl.source;
    tplSelect.value = "";
    tplBtn.disabled = true;
    textarea.focus();
    void renderPreview();
  });

  const actions = document.createElement("div");
  actions.className = "modal-actions";

  const renderBtn = document.createElement("button");
  renderBtn.type = "button";
  renderBtn.className = "modal-btn";
  renderBtn.textContent = "プレビュー更新";

  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.className = "modal-btn";
  cancelBtn.textContent = "キャンセル";

  const applyBtn = document.createElement("button");
  applyBtn.type = "button";
  applyBtn.className = "modal-btn primary";
  applyBtn.textContent = "適用";

  actions.append(renderBtn, cancelBtn, applyBtn);
  dialog.append(header, preview, textarea, hint, tplRow, actions);
  overlay.append(dialog);
  document.body.append(overlay);
  overlay.hidden = false;

  let renderTimer: number | null = null;

  const renderPreview = async (): Promise<void> => {
    const src = textarea.value.trim();
    if (!src) {
      preview.innerHTML = '<em class="mermaid-empty">空</em>';
      return;
    }
    try {
      const svg = await renderMermaid(src);
      preview.innerHTML = svg;
    } catch (err) {
      preview.innerHTML = `<div class="mermaid-error">⚠ ${escapeHtml(String(err))}</div>`;
    }
  };

  // 入力中はプレビューを遅延更新（dispatch しないのでフォーカスは保たれる）。
  textarea.addEventListener("input", () => {
    if (renderTimer !== null) window.clearTimeout(renderTimer);
    renderTimer = window.setTimeout(() => void renderPreview(), 500);
  });

  renderBtn.addEventListener("click", () => void renderPreview());

  let close = () => {
    if (renderTimer !== null) window.clearTimeout(renderTimer);
    overlay!.remove();
  };

  cancelBtn.addEventListener("click", close);
  applyBtn.addEventListener("click", () => {
    onApply(textarea.value);
    close();
  });

  // --- オーバーレイ背景クリックで閉じる（リサイズとの競合を防止）---
  // CSS resize のドラッグ操作中にマウスがオーバーレイ上に出ると、
  // mouseup が click として判定されて誤って閉じてしまう問題を防ぐため、
  // mousedown 位置から mouseup 位置までの移動距離が閾値以下の場合のみ
  // クリックとみなして閉じる。
  let mouseDownPos: { x: number; y: number } | null = null;
  overlay.addEventListener("mousedown", (e) => {
    if (e.target === overlay) {
      mouseDownPos = { x: e.clientX, y: e.clientY };
    } else {
      mouseDownPos = null;
    }
  });
  overlay.addEventListener("mouseup", (e) => {
    if (e.target !== overlay || !mouseDownPos) {
      mouseDownPos = null;
      return;
    }
    const dx = Math.abs(e.clientX - mouseDownPos.x);
    const dy = Math.abs(e.clientY - mouseDownPos.y);
    mouseDownPos = null;
    // 移動距離が小さい（=本当のクリック）場合のみ閉じる。
    // リサイズドラッグ（移動距離が大きい）の場合は閉じない。
    if (dx < 5 && dy < 5) close();
  });

  // --- リサイズ後の寸法を保存 ---
  // ResizeObserver でダイアログの寸法変化を監視し、sessionStorage に保存。
  const resizeObserver = new ResizeObserver((entries) => {
    for (const entry of entries) {
      const { width, height } = entry.contentRect;
      // 最初のサイズは無視しないため、常に保存。
      saveDialogSize(`${Math.round(width)}px`, `${Math.round(height)}px`);
    }
  });
  resizeObserver.observe(dialog);
  // close 時に ResizeObserver を切断。
  const originalClose = close;
  close = () => {
    resizeObserver.disconnect();
    originalClose();
  };

  textarea.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      close();
    }
  });

  textarea.focus();
  void renderPreview();
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string),
  );
}

/**
 * MermaidCodeBlock = CodeBlockLowlight を拡張し、
 * language=mermaid のときだけ MermaidNodeView を使う。
 * ノード名は `codeBlock` のまま（Markdown の ```mermaid ブロックと整合）。
 */
export const MermaidCodeBlock = CodeBlockLowlight.extend({
  addNodeView() {
    const parent = this.parent?.();
    const renderer = (props: NodeViewRendererProps) => {
      const language = props.node.attrs.language as string | null;
      if (language === "mermaid") {
        const view = new MermaidNodeView({
          editor: props.editor,
          node: props.node,
          getPos: props.getPos as () => number | undefined,
        });
        return {
          dom: view.dom,
          update: (node: PmNode) => view.update(node),
          ignoreMutation: () => true,
          stopEvent: (event: Event) => view.stopEvent(event),
        } as unknown as NodeView<never>;
      }
      // mermaid 以外は通常の lowlight コードブロック表示へ。
      return parent?.(props as never) ?? null;
    };
    return renderer as unknown as NodeViewRenderer;
  },
});

// 将来のスキーマ調整で使う可能性のあるヘルパ。
void mergeAttributes;
