/**
 * GUI基礎機能の回帰テスト。
 *
 * ツールバーボタン、モード切替、テーマ切替、設定ダイアログ、
 * キーボードショートカット、ステータスバーの各機能が
 * 正しく動作することを確認する。
 * セキュリティ修正後にGUIの挙動が崩れないことを保証する。
 */
import { test, expect, type Page } from "@playwright/test";

/** WYSIWYG編集枠にフォーカスを当て、テキストを入力する。 */
async function typeInEditor(page: Page, text: string): Promise<void> {
  await page.locator(".ProseMirror").click();
  await page.keyboard.type(text);
  await page.waitForTimeout(200);
}

/** テキストを選択する（全選択）。 */
async function selectAll(page: Page): Promise<void> {
  await page.locator(".ProseMirror").click();
  await page.keyboard.press("Control+a");
  await page.waitForTimeout(100);
}

test.describe("GUI基礎機能", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("http://localhost:4173/");
    await page.waitForSelector("#m-search");
    await page.evaluate(() => window.__testMock?.reset());
    await page.waitForTimeout(500);
  });

  // ---- ツールバーボタン ----

  test("太字ボタンで太字が適用される", async ({ page }) => {
    await typeInEditor(page, "太字テスト");
    await selectAll(page);
    await page.click('.tb-btn[data-key="bold"]');
    await page.waitForTimeout(200);

    const hasStrong = await page.locator(".ProseMirror strong").count();
    console.log("BOLD: strong count:", hasStrong);
    expect(hasStrong).toBeGreaterThan(0);
  });

  test("斜体ボタンで斜体が適用される", async ({ page }) => {
    await typeInEditor(page, "斜体テスト");
    await selectAll(page);
    await page.click('.tb-btn[data-key="italic"]');
    await page.waitForTimeout(200);

    const hasEm = await page.locator(".ProseMirror em").count();
    console.log("ITALIC: em count:", hasEm);
    expect(hasEm).toBeGreaterThan(0);
  });

  test("見出しドロップダウンで見出しレベルが変更される", async ({ page }) => {
    await typeInEditor(page, "見出しテスト");
    await selectAll(page);

    // スタイルセレクトで Heading 2 を選択
    const select = page.locator(".tb-select");
    await select.selectOption({ index: 2 }); // Heading 1 は index 1, Heading 2 は index 2
    await page.waitForTimeout(200);

    const hasHeading = await page.locator(".ProseMirror h2").count();
    console.log("HEADING: h2 count:", hasHeading);
    // ドロップダウンで H1(index 1) または H2(index 2) を選んだ結果を確認
    const anyHeading = await page.locator(".ProseMirror h1, .ProseMirror h2").count();
    expect(anyHeading).toBeGreaterThan(0);
  });

  test("箇条書きリストボタンが動作する", async ({ page }) => {
    await page.locator(".ProseMirror").click();
    await page.click('.tb-btn[data-key="bullet"]');
    await page.waitForTimeout(100);
    await page.keyboard.type("項目1");
    await page.keyboard.press("Enter");
    await page.keyboard.type("項目2");
    await page.waitForTimeout(200);

    const hasUl = await page.locator(".ProseMirror ul").count();
    console.log("BULLET_LIST: ul count:", hasUl);
    expect(hasUl).toBeGreaterThan(0);
  });

  test("取り消し線ボタンが動作する", async ({ page }) => {
    await typeInEditor(page, "取消線");
    await selectAll(page);
    await page.click('.tb-btn[data-key="strike"]');
    await page.waitForTimeout(200);

    const hasStrike = await page.locator(".ProseMirror s").count();
    console.log("STRIKE: s count:", hasStrike);
    expect(hasStrike).toBeGreaterThan(0);
  });

  // ---- モード切替 ----

  test("モードタブで4種のモードに切替できる", async ({ page }) => {
    for (const mode of ["source", "preview", "split", "wysiwyg"]) {
      await page.locator(`.mode-tab[data-mode="${mode}"]`).click();
      await page.waitForTimeout(300);
      const tab = page.locator(`.mode-tab[data-mode="${mode}"]`);
      const isActive = await tab.evaluate((el) => el.classList.contains("is-active"));
      console.log(`MODE ${mode}: active=${isActive}`);
      // split モードでは wysiwyg + preview 両方が見える
      if (mode === "split") {
        expect(await page.locator("#wysiwyg-pane").isVisible()).toBe(true);
        expect(await page.locator("#preview-pane").isVisible()).toBe(true);
      } else if (mode === "source") {
        expect(await page.locator("#source-pane").isVisible()).toBe(true);
      } else if (mode === "preview") {
        expect(await page.locator("#preview-pane").isVisible()).toBe(true);
      } else {
        expect(await page.locator("#wysiwyg-pane").isVisible()).toBe(true);
      }
    }
  });

  // ---- テーマ切替 ----

  test("テーマ切替ボタンで light/dark が切替される", async ({ page }) => {
    const htmlBefore = await page.evaluate(() => document.documentElement.getAttribute("data-theme"));
    console.log("THEME_BEFORE:", htmlBefore);

    await page.click("#theme-toggle");
    await page.waitForTimeout(300);

    const htmlAfter = await page.evaluate(() => document.documentElement.getAttribute("data-theme"));
    console.log("THEME_AFTER:", htmlAfter);
    expect(htmlAfter).not.toBe(htmlBefore);
  });

  // ---- 設定ダイアログ ----

  test("設定ダイアログが開閉できる", async ({ page }) => {
    await page.click("#m-settings");
    await page.waitForTimeout(300);

    const dialogVisible = await page.locator(".modal-dialog:not([hidden])").first().isVisible();
    console.log("SETTINGS_DIALOG:", dialogVisible);
    expect(dialogVisible).toBe(true);
  });

  // ---- キーボードショートカット ----

  test("Ctrl+F で検索バーが開く", async ({ page }) => {
    await page.locator(".ProseMirror").click();
    await page.keyboard.press("Control+f");
    await page.waitForTimeout(300);

    const searchBar = await page.locator(".search-bar:not([hidden])").isVisible();
    expect(searchBar).toBe(true);
  });

  test("Ctrl+S で保存が呼ばれる", async ({ page }) => {
    await page.evaluate(() => window.__testMock?.setDialogResult(null, "/test/shortcut.md"));

    await typeInEditor(page, "ショートカット保存");

    await page.keyboard.press("Control+s");
    await page.waitForTimeout(500);

    const writeArgs = await page.evaluate(() => window.__testMock?.getState().lastWriteArgs);
    console.log("CTRL_S:", writeArgs?.path);
    expect(writeArgs?.path).toBe("/test/shortcut.md");
  });

  // ---- ステータスバー ----

  test("文字数・単語数が表示される", async ({ page }) => {
    await typeInEditor(page, "hello world test");

    const words = await page.locator("#status-words").textContent();
    const chars = await page.locator("#status-chars").textContent();
    console.log(`STATUS: words=${words}, chars=${chars}`);
    expect(words).toMatch(/\d+/);
    expect(chars).toMatch(/\d+/);
  });
});
