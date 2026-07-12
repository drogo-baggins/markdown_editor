/**
 * テスト用 Tauri IPC モック（@tauri-apps/api/core の代替）。
 *
 * ブラウザ単体で Vite dev server を起動する際、Tauri の invoke が
 * 存在しないことによる起動エラーを回避するためのスタブ。
 *
 * テストから動的に戻り値を制御できるよう、window.__testMock に
 * 設定用インターフェースを公開する。
 */

/** テストから設定可能なモック状態。 */
export interface MockState {
  /** read_text_file が返す内容のマップ（path → 内容）。 */
  fileContents: Record<string, string>;
  /** pickOpenPath/pickSavePath が次に返すパス（null = キャンセル）。 */
  nextOpenPath: string | null;
  nextSavePath: string | null;
  /** export_html に渡された引数の記録（最後の1件）。 */
  lastExportArgs: { path: string; title: string; bodyHtml: string; css?: string } | null;
  /** write_text_file に渡された引数の記録（最後の1件）。 */
  lastWriteArgs: { path: string; contents: string } | null;
  /** save_settings に渡された設定の記録（最後の1件）。 */
  lastSettings: unknown | null;
  /** render_markdown のカスタム処理（未設定時は comrak 相当の簡易変換）。 */
  markdownRenderer?: (md: string) => string;
}

/** モックのグローバル状態。 */
const mockState: MockState = {
  fileContents: {},
  nextOpenPath: null,
  nextSavePath: null,
  lastExportArgs: null,
  lastWriteArgs: null,
  lastSettings: null,
};

/** テストからアクセス可能なグローバルインターフェース。 */
export const testMock = {
  /** モック状態を取得する。 */
  getState(): MockState {
    return mockState;
  },
  /** モック状態をリセットする（テストの beforeEach で呼ぶ）。 */
  reset(overrides?: Partial<MockState>): void {
    mockState.fileContents = {};
    mockState.nextOpenPath = null;
    mockState.nextSavePath = null;
    mockState.lastExportArgs = null;
    mockState.lastWriteArgs = null;
    mockState.lastSettings = null;
    mockState.markdownRenderer = undefined;
    if (overrides) Object.assign(mockState, overrides);
  },
  /** ファイル内容を設定する。 */
  setFile(path: string, contents: string): void {
    mockState.fileContents[path] = contents;
  },
  /** 次の open/save ダイアログの戻り値を設定する。 */
  setDialogResult(open: string | null, save: string | null = null): void {
    mockState.nextOpenPath = open;
    mockState.nextSavePath = save;
  },
};

// テストから window.__testMock でアクセスできるようにする。
declare global {
  interface Window {
    __testMock?: typeof testMock;
  }
}
if (typeof window !== "undefined") {
  window.__testMock = testMock;
}

/** invoke のスタブ。コマンド名に応じてモック状態から値を返す。 */
export async function invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  switch (cmd) {
    case "load_settings":
      return {
        theme: "light",
        mode: "wysiwyg",
        font_size: 16,
        autosave: true,
        autosave_interval: 1500,
        spellcheck: false,
        show_line_numbers: true,
        mermaid_security: "strict",
        recent_files: [],
      } as unknown as T;

    case "render_markdown": {
      const md = (args?.markdown as string) ?? "";
      if (mockState.markdownRenderer) {
        return mockState.markdownRenderer(md) as unknown as T;
      }
      // comrak 相当の簡易Markdown→HTML変換（テスト用）。
      return simpleMarkdownToHtml(md) as unknown as T;
    }

    case "read_text_file": {
      const path = args?.path as string;
      const contents = mockState.fileContents[path];
      if (contents === undefined) {
        throw new Error(`Test mock: file not found: ${path}`);
      }
      return contents as unknown as T;
    }

    case "write_text_file": {
      const path = args?.path as string;
      const contents = args?.contents as string;
      mockState.lastWriteArgs = { path, contents };
      // 書き込んだ内容を fileContents にも反映（再読み込み可能にする）。
      mockState.fileContents[path] = contents;
      return undefined as unknown as T;
    }

    case "export_html": {
      mockState.lastExportArgs = {
        path: args?.path as string,
        title: args?.title as string,
        bodyHtml: args?.bodyHtml as string,
        css: args?.css as string | undefined,
      };
      return undefined as unknown as T;
    }

    case "save_settings":
      mockState.lastSettings = args?.settings;
      return undefined as unknown as T;

    default:
      return undefined as unknown as T;
  }
}

/**
 * テスト用の簡易 Markdown→HTML 変換。
 * comrak の完全な再現ではないが、基本的な要素の描画確認には十分。
 * カスタムレンダラーが必要な場合は testMock.reset({ markdownRenderer: ... }) で設定。
 */
function simpleMarkdownToHtml(md: string): string {
  // 生HTMLタグはそのまま通す（現行の comrak unsafe:true と同じ挙動を再現）。
  let html = md;

  // 見出し: # ~ ######
  html = html.replace(/^###### (.+)$/gm, "<h6>$1</h6>");
  html = html.replace(/^##### (.+)$/gm, "<h5>$1</h5>");
  html = html.replace(/^#### (.+)$/gm, "<h4>$1</h4>");
  html = html.replace(/^### (.+)$/gm, "<h3>$1</h3>");
  html = html.replace(/^## (.+)$/gm, "<h2>$1</h2>");
  html = html.replace(/^# (.+)$/gm, "<h1>$1</h1>");

  // 太字・斜体
  html = html.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/\*(.+?)\*/g, "<em>$1</em>");

  // コードブロック（``` ... ```）
  html = html.replace(/```(\w*)\n([\s\S]*?)```/g, (_m, lang, code) => {
    const cls = lang ? ` class="language-${lang}"` : "";
    return `<pre><code${cls}>${code.trim()}</code></pre>`;
  });

  // インラインコード
  html = html.replace(/`([^`]+)`/g, "<code>$1</code>");

  // 水平線
  html = html.replace(/^---$/gm, "<hr>");

  // リンク [text](url)
  html = html.replace(
    /\[([^\]]+)\]\(([^)]+)\)/g,
    '<a href="$2">$1</a>',
  );

  // 段落（空行区切り、他のブロック要素に含まれない行）
  html = html
    .split(/\n\n+/)
    .map((block) => {
      const trimmed = block.trim();
      if (!trimmed) return "";
      // 既にブロックタグで囲まれている場合はそのまま
      if (/^<(h[1-6]|pre|hr|ul|ol|table|blockquote|div)/.test(trimmed)) return trimmed;
      // リスト
      if (/^[-*] /.test(trimmed)) {
        const items = trimmed
          .split("\n")
          .map((l) => l.replace(/^[-*] /, ""))
          .map((l) => `<li>${l}</li>`)
          .join("");
        return `<ul>${items}</ul>`;
      }
      if (/^\d+\. /.test(trimmed)) {
        const items = trimmed
          .split("\n")
          .map((l) => l.replace(/^\d+\. /, ""))
          .map((l) => `<li>${l}</li>`)
          .join("");
        return `<ol>${items}</ol>`;
      }
      return `<p>${trimmed.replace(/\n/g, "<br>")}</p>`;
    })
    .join("\n");

  return html;
}
