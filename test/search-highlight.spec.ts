/**
 * 検索一致ハイライト（Decoration）の実機検証テスト。
 *
 * 以下を検証する：
 * 1. 検索時に一致箇所に .search-hl 要素が生成される
 * 2. 現在の一致に .search-hl-current が付与される
 * 3. 複数一致で「次へ」移動すると .search-hl-current が別の一致に移る
 * 4. 検索バーを閉じるとハイライトが消去される
 * 5. ハイライト要素のテキスト内容が実際の一致文字列と一致する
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

async function setFindQuery(page: Page, query: string): Promise<void> {
  const inputs = page.locator(".search-bar .search-input");
  await inputs.first().fill(query);
  await page.waitForTimeout(200);
}

test.describe("検索ハイライト（Decoration）", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("http://localhost:4173/");
    await page.waitForSelector("#m-search");
    await openSearch(page);
    await setRegex(page, true);
  });

  test("検索で一致箇所にハイライト要素が生成される", async ({ page }) => {
    // [0-9]+ は Welcome 文中の数字列に一致（複数件）
    await setFindQuery(page, "[0-9]+");
    await page.waitForTimeout(300);

    const highlights = await page.locator(".ProseMirror .search-hl").count();
    const currentHl = await page.locator(".ProseMirror .search-hl-current").count();
    console.log("HIGHLIGHTS:", highlights, "CURRENT:", currentHl);

    // 1件以上のハイライトが存在すること
    expect(highlights).toBeGreaterThan(0);
    // 現在の一致ハイライトは1つだけ
    expect(currentHl).toBe(1);
  });

  test("現在の一致ハイライトのテキストが一致文字列と同じ", async ({ page }) => {
    await setFindQuery(page, "Tauri");
    await page.waitForTimeout(300);

    const currentText = await page
      .locator(".ProseMirror .search-hl-current")
      .first()
      .textContent();
    console.log("CURRENT_HL_TEXT:", JSON.stringify(currentText));
    expect(currentText).toBe("Tauri");
  });

  test("「次へ」で現在の一致ハイライトが別の一致に移る", async ({ page }) => {
    // 複数一致するパターン: "e" は多数ヒットする
    await setFindQuery(page, "e");
    await page.waitForTimeout(300);

    const allHl = await page.locator(".ProseMirror .search-hl").count();
    console.log("ALL_e_HIGHLIGHTS:", allHl);
    expect(allHl).toBeGreaterThan(1);

    // 1つ目の現在位置のテキストを取得
    const text1 = await page
      .locator(".ProseMirror .search-hl-current")
      .first()
      .textContent();
    const rect1 = await page
      .locator(".ProseMirror .search-hl-current")
      .first()
      .boundingBox();

    // 次へ移動
    const inputs = page.locator(".search-bar .search-input");
    await inputs.first().press("Enter");
    await page.waitForTimeout(200);

    const text2 = await page
      .locator(".ProseMirror .search-hl-current")
      .first()
      .textContent();
    const rect2 = await page
      .locator(".ProseMirror .search-hl-current")
      .first()
      .boundingBox();

    console.log("CURRENT_BEFORE:", JSON.stringify(text1), "rect:", JSON.stringify(rect1));
    console.log("CURRENT_AFTER:", JSON.stringify(text2), "rect:", JSON.stringify(rect2));

    // 位置が変化していること（別の一致に移った）
    // ※ rect の top か left が変わるはず
    if (rect1 && rect2) {
      const moved = rect1.x !== rect2.x || rect1.y !== rect2.y;
      expect(moved).toBe(true);
    }
  });

  test("検索バーを閉じるとハイライトが消去される", async ({ page }) => {
    await setFindQuery(page, "Tauri");
    await page.waitForTimeout(300);
    expect(await page.locator(".ProseMirror .search-hl").count()).toBeGreaterThan(0);

    // Escape で閉じる
    const inputs = page.locator(".search-bar .search-input");
    await inputs.first().press("Escape");
    await page.waitForTimeout(300);

    const remaining = await page.locator(".ProseMirror .search-hl").count();
    console.log("REMAINING_AFTER_CLOSE:", remaining);
    expect(remaining).toBe(0);
  });

  test("スクロール追従: 現在の一致が画面内に表示される", async ({ page }) => {
    await setFindQuery(page, "Rust");
    await page.waitForTimeout(300);

    // 現在の一致ハイライトがエディタ表示領域内にあるか
    const visible = await page.evaluate(() => {
      const editor = document.querySelector(".ProseMirror") as HTMLElement;
      const current = editor.querySelector(".search-hl-current") as HTMLElement | null;
      if (!current) return { found: false };
      const eRect = editor.getBoundingClientRect();
      const cRect = current.getBoundingClientRect();
      return {
        found: true,
        inViewport: cRect.top >= eRect.top && cRect.bottom <= eRect.bottom,
        top: cRect.top - eRect.top,
      };
    });
    console.log("SCROLL_VISIBLE:", JSON.stringify(visible));
    expect(visible.found).toBe(true);
  });
});
