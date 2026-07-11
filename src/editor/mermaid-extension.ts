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

type MermaidModule = typeof import("mermaid");
let mermaidPromise: Promise<MermaidModule> | null = null;
let renderSeq = 0;

/** mermaid ライブラリを遅延ロード（初回のみ）。 */
function loadMermaid(): Promise<MermaidModule> {
  if (!mermaidPromise) {
    mermaidPromise = import("mermaid").then((mod) => {
      const mermaid = mod.default;
      mermaid.initialize({
        startOnLoad: false,
        theme: currentMermaidTheme(),
        securityLevel: "loose",
      });
      return mod;
    });
  }
  return mermaidPromise;
}

function currentMermaidTheme(): "dark" | "default" {
  return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "default";
}

/** テーマ切替後に mermaid を再初期化し、図がテーマに追従するようにする。 */
export async function refreshMermaidTheme(): Promise<void> {
  if (!mermaidPromise) return;
  const mod = await mermaidPromise;
  mod.default.initialize({
    startOnLoad: false,
    theme: currentMermaidTheme(),
    securityLevel: "loose",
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

/** Mermaid 編集モーダルを表示し、適用時にコールバックを呼ぶ。 */
function showMermaidEditor(initialSource: string, onApply: (source: string) => void): void {
  let overlay = document.getElementById("mermaid-editor-overlay") as HTMLDivElement | null;
  if (overlay) overlay.remove();

  overlay = document.createElement("div");
  overlay.id = "mermaid-editor-overlay";
  overlay.className = "modal-overlay";

  const dialog = document.createElement("div");
  dialog.className = "modal-dialog mermaid-editor-dialog";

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
  dialog.append(header, preview, textarea, hint, actions);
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

  const close = () => {
    if (renderTimer !== null) window.clearTimeout(renderTimer);
    overlay!.remove();
  };

  cancelBtn.addEventListener("click", close);
  applyBtn.addEventListener("click", () => {
    onApply(textarea.value);
    close();
  });
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) close();
  });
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
