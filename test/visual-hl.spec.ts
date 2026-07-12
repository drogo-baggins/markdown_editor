/**
 * ハイライト表示の視覚的確認用スクリーンショット取得テスト。
 * ユーザーが目視で確認できるよう、検索中の画面をキャプチャする。
 */
import { test, expect, type Page } from "@playwright/test";

async function openSearch(page: Page): Promise<void> {
  await page.click("#m-search");
  await page.waitForSelector(".search-bar:not([hidden])");
}

async function setRegex(page: Page, on: boolean): Promise<void> {
  const btn = page.locator(".search-bar .search-btn.toggle", { hasText: ".*" });
  const isOn = await btn.evaluate((el) => el.classList.contains("is-on"));
  if (isOn !== on) {
    await btn.click();
    await page.waitForTimeout(100);
  }
}

test("視覚確認: 正規表現検索のハイライトをスクリーンショットで記録", async ({
  page,
}) => {
  await page.goto("http://localhost:4173/");
  await page.waitForSelector("#m-search");
  await openSearch(page);
  await setRegex(page, true);

  const inputs = page.locator(".search-bar .search-input");
  await inputs.first().fill("[A-Za-z]+ 2");
  await page.waitForTimeout(400);

  // ハイライト要素数を確認
  const allHl = await page.locator(".ProseMirror .search-hl").count();
  const currentHl = await page.locator(".ProseMirror .search-hl-current").count();
  console.log(`VISUAL: all=${allHl} current=${currentHl}`);

  // スクリーンショット保存
  await page.screenshot({ path: "test-results/search-highlight-visual.png", fullPage: false });
  console.log("SCREENSHOT_SAVED: test-results/search-highlight-visual.png");

  // ハイライトが存在することだけ assertions で担保
  expect(allHl).toBeGreaterThan(0);
  expect(currentHl).toBe(1);
});
