/**
 * YAMLフロントマターの抽出・解析・生成ユーティリティ。
 *
 * 第1段階では簡易的なYAML解析を行う:
 * - `key: value` 形式のみ対応
 * - 配列値は `[a, b, c]` 形式で扱う
 * - ネスト構造は非対応
 *
 * フロントマターブロックは Markdown の先頭に `---` で囲まれた形式で存在する:
 * ```
 * ---
 * title: ドキュメントタイトル
 * tags: [tag1, tag2]
 * date: 2025-01-15
 * ---
 * ```
 */

/** フロントマターのキーと値のペア。 */
export interface FrontmatterEntry {
  key: string;
  value: string;
}

/** フロントマター抽出結果。 */
export interface FrontmatterExtraction {
  /** フロントマターが存在するか。 */
  has: boolean;
  /** フロントマターの生YAMLテキスト（デリミタなし）。 */
  yaml: string;
  /** フロントマターを除去した本文。 */
  body: string;
}

/** フロントマターブロックにマッチする正規表現（先頭のみ）。 */
const FRONTMATTER_RE = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---\r?\n?/;

/**
 * Markdownテキストからフロントマターを抽出し、本文と分離する。
 * @param md 対象のMarkdownテキスト
 * @returns フロントマターと本文の抽出結果
 */
export function extractFrontmatter(md: string): FrontmatterExtraction {
  const match = md.match(FRONTMATTER_RE);
  if (!match) {
    return { has: false, yaml: "", body: md };
  }
  return {
    has: true,
    yaml: match[1],
    body: md.slice(match[0].length),
  };
}

/**
 * YAMLテキストをキーと値のペアの配列に解析する。
 *
 * 対応形式:
 * - `key: value` — 通常のペア
 * - `key: [a, b, c]` — 配列（カンマ区切りを要素に分割）
 * - `key:` のみ — 空文字の値
 * - `# comment` — コメント行（無視）
 * - 空行 — 無視
 *
 * @param yaml YAMLテキスト（デリミタなし）
 * @returns キーと値のペアの配列
 */
export function parseFrontmatterYaml(yaml: string): FrontmatterEntry[] {
  const entries: FrontmatterEntry[] = [];
  const lines = yaml.split(/\r?\n/);

  for (const line of lines) {
    const trimmed = line.trim();
    // 空行・コメントはスキップ
    if (!trimmed || trimmed.startsWith("#")) continue;

    // key: value の分割（最初のコロンで分割）
    const colonIdx = trimmed.indexOf(":");
    if (colonIdx === -1) continue;

    const key = trimmed.slice(0, colonIdx).trim();
    let value = trimmed.slice(colonIdx + 1).trim();

    // クォート除去
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    entries.push({ key, value });
  }

  return entries;
}

/**
 * キーと値のペアの配列からYAMLテキストを生成する。
 * @param entries キーと値のペアの配列
 * @returns YAMLテキスト（デリミタなし）
 */
export function stringifyFrontmatterYaml(entries: FrontmatterEntry[]): string {
  return entries
    .filter((e) => e.key.trim() !== "")
    .map((e) => {
      const key = e.key.trim();
      const value = e.value;
      // 値にコロン・ハッシュ・特殊文字が含まれる場合はクォート
      if (needsQuote(value)) {
        return `${key}: "${escapeYamlString(value)}"`;
      }
      return `${key}: ${value}`;
    })
    .join("\n");
}

/**
 * キーと値のペアの配列から完全なフロントマターブロックを生成する。
 * @param entries キーと値のペアの配列（空の場合は空文字を返す）
 * @returns `---\n...\n---\n` 形式のフロントマターブロック
 */
export function buildFrontmatterBlock(entries: FrontmatterEntry[]): string {
  const valid = entries.filter((e) => e.key.trim() !== "");
  if (valid.length === 0) return "";
  const yaml = stringifyFrontmatterYaml(valid);
  return `---\n${yaml}\n---\n\n`;
}

/**
 * 値がYAMLコンテキストでクォートを必要とするか判定する。
 */
function needsQuote(value: string): boolean {
  if (value === "") return false;
  // コロン・ハッシュ・改行・先頭の特殊文字を含む場合はクォート
  if (/[:#\n\r[{!&*?|>%@`"']/.test(value)) return true;
  // 先頭が空白・マイナスの場合
  if (/^[\s-]/.test(value)) return true;
  // true/false/null/数値のみの場合はクォート不要
  return false;
}

/**
 * YAML文字列値のエスケープ（ダブルクォート内）。
 */
function escapeYamlString(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}
