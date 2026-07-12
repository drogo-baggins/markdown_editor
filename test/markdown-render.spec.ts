/**
 * Markdownレンダリングとモード切替の回帰テスト。
 *
 * 4つの表示モード（wysiwyg/source/preview/split）の切替と、
 * 各モードでのMarkdown描画が正しく行われることを確認する。
 * セキュリティ修正後にこれらの挙動が崩れないことを保証する。
 */
import { test, expect, type Page } from "@playwright/test";

/** モードタブをクリックして切替する。 */
async function switchMode(page: Page, mode: string): Promise<void> {
  await page.locator(`.mode-tab[data-mode="${mode}"]`).click();
  await page.waitForTimeout(400);
}

/** WYSIWYG編集枠のテキストを全選択して消去し、新しいMarkdownを入力する。 */
async function setEditorContent(page: Page, markdown: string): Promise<void> {
  // source モードで直接 Markdown を入力し、wysiwyg に反映させる
  await switchMode(page, "source");
  const textarea = page.locator("#source-area");
  await textarea.fill(markdown);
  await page.waitForTimeout(300);
  // wysiwyg に戻して内容を反映
  await switchMode(page, "wysiwyg");
  await page.waitForTimeout(300);
}

test.describe("Markdownレンダリングとモード切替", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("http://localhost:4173/");
    await page.waitForSelector("#m-search");
    // モックをリセット
    await page.evaluate(() => window.__testMock?.reset());
    await page.waitForTimeout(500);
  });

  test("4つのモードタブが表示される", async ({ page }) => {
    const tabs = await page.locator(".mode-tab").allTextContents();
    console.log("MODE_TABS:", JSON.stringify(tabs));
    expect(tabs.length).toBe(4);
  });

  test("source モードで Markdown ソースが表示される", async ({ page }) => {
    await switchMode(page, "source");
    const sourceVisible = await page.locator("#source-pane").isVisible();
    const wysiwygHidden = await page.locator("#wysiwyg-pane").isHidden();
    expect(sourceVisible).toBe(true);
    expect(wysiwygHidden).toBe(true);
  });

  test("preview モードで HTML がレンダリングされる", async ({ page }) => {
    // シンプルなMarkdownを入力
    await setEditorContent(page, "# テスト見出し\n\nこれは段落です。");

    await switchMode(page, "preview");
    const previewVisible = await page.locator("#preview-pane").isVisible();
    expect(previewVisible).toBe(true);

    // プレビューにHTML要素が描画されているか
    const h1 = await page.locator("#preview-body h1").count();
    const p = await page.locator("#preview-body p").count();
    console.log(`PREVIEW: h1=${h1}, p=${p}`);
    expect(h1).toBeGreaterThan(0);
    expect(p).toBeGreaterThan(0);
  });

  test("split モードで編集とプレビューが並んで表示される", async ({ page }) => {
    await switchMode(page, "split");
    const wysiwygVisible = await page.locator("#wysiwyg-pane").isVisible();
    const previewVisible = await page.locator("#preview-pane").isVisible();
    expect(wysiwygVisible).toBe(true);
    expect(previewVisible).toBe(true);

    // workspace に split クラスが付与される
    const hasSplitClass = await page.locator("#workspace").evaluate((el) =>
      el.classList.contains("split"),
    );
    expect(hasSplitClass).toBe(true);
  });

  test("source → wysiwyg の往復で内容が保持される", async ({ page }) => {
    const md = "# 往復テスト\n\n**太字**と*斜体*。";
    await setEditorContent(page, md);

    // source モードのテキストエリア内容を確認
    await switchMode(page, "source");
    const sourceText = await page.locator("#source-area").inputValue();
    console.log("SOURCE_TEXT:", JSON.stringify(sourceText.slice(0, 60)));
    expect(sourceText).toContain("往復テスト");
    expect(sourceText).toContain("太字");
  });

  test("見出しレベル1〜4が正しく描画される", async ({ page }) => {
    await setEditorContent(
      page,
      "# H1\n\n## H2\n\n### H3\n\n#### H4",
    );
    await switchMode(page, "preview");
    await page.waitForTimeout(500);

    const h1 = await page.locator("#preview-body h1").count();
    const h2 = await page.locator("#preview-body h2").count();
    const h3 = await page.locator("#preview-body h3").count();
    const h4 = await page.locator("#preview-body h4").count();
    console.log(`HEADINGS: h1=${h1} h2=${h2} h3=${h3} h4=${h4}`);
    expect(h1).toBeGreaterThanOrEqual(1);
    expect(h2).toBeGreaterThanOrEqual(1);
    expect(h3).toBeGreaterThanOrEqual(1);
    expect(h4).toBeGreaterThanOrEqual(1);
  });

  test("リスト（箇条書き・番号付き）が描画される", async ({ page }) => {
    await setEditorContent(
      page,
      "- 項目A\n- 項目B\n- 項目C\n\n1. 第一\n2. 第二\n3. 第三",
    );
    await switchMode(page, "preview");
    await page.waitForTimeout(500);

    const ul = await page.locator("#preview-body ul").count();
    const ol = await page.locator("#preview-body ol").count();
    console.log(`LISTS: ul=${ul}, ol=${ol}`);
    expect(ul).toBeGreaterThanOrEqual(1);
    expect(ol).toBeGreaterThanOrEqual(1);
  });

  test("コードブロックが描画される", async ({ page }) => {
    await setEditorContent(page, "```rust\nfn main() {}\n```");
    await switchMode(page, "preview");
    await page.waitForTimeout(500);

    const pre = await page.locator("#preview-body pre").count();
    console.log(`CODE_BLOCK: pre=${pre}`);
    expect(pre).toBeGreaterThanOrEqual(1);
  });

  test("リンクが描画される", async ({ page }) => {
    await setEditorContent(page, "[Tauri公式](https://tauri.app)");
    await switchMode(page, "preview");
    await page.waitForTimeout(500);

    const link = await page.locator('#preview-body a[href="https://tauri.app"]').count();
    console.log(`LINK: a=${link}`);
    expect(link).toBeGreaterThanOrEqual(1);
  });
});
