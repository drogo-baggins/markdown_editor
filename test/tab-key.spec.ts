/**
 * Tab/Shift-Tab キーの挙動を検証するテスト。
 *
 * コンテキストに応じたインテリジェントな動作を確認する:
 * 1. 通常段落で Tab 文字が挿入される
 * 2. リスト項目内で Tab がインデント上げ
 * 3. Tabキーでメニューボタンにフォーカスが移らない
 */
import { test, expect, type Page } from "@playwright/test";

/** エディタにフォーカスを当ててテキストを入力する。 */
async function typeInEditor(page: Page, text: string): Promise<void> {
  await page.locator(".ProseMirror").click();
  await page.keyboard.type(text);
  await page.waitForTimeout(200);
}

test.describe("Tab/Shift-Tab キー挙動", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("http://localhost:4173/");
    await page.waitForSelector("#m-search");
    await page.evaluate(() => window.__testMock?.reset());
    await page.waitForTimeout(500);
  });

  test("通常段落でTabキーを押すとTab文字が挿入される", async ({ page }) => {
    // 空のドキュメントにフォーカス
    await page.locator(".ProseMirror").click();
    // 末尾に移動
    await page.keyboard.press("Control+a");
    await page.keyboard.press("Delete");
    await page.keyboard.type("A");
    await page.keyboard.press("Tab");
    await page.keyboard.type("B");
    await page.waitForTimeout(300);

    // エディタ内容にTab文字が含まれるか
    const text = await page.locator(".ProseMirror").textContent();
    console.log("TAB_TEXT:", JSON.stringify(text?.slice(-20)));
    // "A\tB" になっているはず
    expect(text).toContain("A\tB");
  });

  test("Tabキーでメニューボタンにフォーカスが移らない", async ({ page }) => {
    // エディタにフォーカス
    await page.locator(".ProseMirror").click();
    await page.waitForTimeout(200);

    // エディタがフォーカスを持っていることを確認
    const editorFocused = await page.evaluate(() => {
      const pm = document.querySelector(".ProseMirror") as HTMLElement;
      return pm === document.activeElement || pm.contains(document.activeElement);
    });
    expect(editorFocused).toBe(true);

    // Tabキーを押す
    await page.keyboard.press("Tab");
    await page.waitForTimeout(200);

    // メニューボタンにフォーカスが移っていないか確認
    const menuFocused = await page.evaluate(() => {
      const active = document.activeElement;
      return active?.classList.contains("menu-btn");
    });
    console.log("MENU_FOCUSED:", menuFocused);
    expect(menuFocused).toBe(false);
  });

  test("リスト項目内でTabキーを押すとインデントが上がる", async ({ page }) => {
    // 箇条書きリストを作成
    await page.locator(".ProseMirror").click();
    await page.keyboard.press("Control+a");
    await page.keyboard.press("Delete");
    await page.click('.tb-btn[data-key="bullet"]');
    await page.waitForTimeout(100);
    await page.keyboard.type("項目1");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(100);

    // 2つ目の項目でTabキーを押してインデント上げ
    await page.keyboard.press("Tab");
    await page.waitForTimeout(200);
    await page.keyboard.type("サブ項目");
    await page.waitForTimeout(300);

    // ネストされたリスト構造ができているか確認
    const nestedList = await page.locator(".ProseMirror ul ul").count();
    console.log("NESTED_LIST:", nestedList);
    expect(nestedList).toBeGreaterThanOrEqual(1);
  });
});
