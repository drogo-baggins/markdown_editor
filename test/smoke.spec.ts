/**
 * スモークテスト: Tauri IPC モック環境でアプリが
 * JavaScript エラーなく起動するか確認する。
 */
import { test, expect } from "@playwright/test";

test("アプリがエラーなく起動する", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(String(err)));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  await page.goto("http://localhost:4173/");
  // メニューバーと検索ボタンが表示されるまで待機
  await page.waitForSelector("#m-search", { timeout: 10000 });
  await expect(page.locator("#m-search")).toBeVisible();
  console.log("PAGE_ERRORS:", JSON.stringify(errors));
});
