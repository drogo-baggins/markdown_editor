/**
 * フロントマター機能の検証テスト。
 *
 * 以下を確認する:
 * 1. フロントマター付きMarkdownを開くとパネルが表示される
 * 2. パネルにキーと値が正しく表示される
 * 3. パネルで値を編集できる
 * 4. フィールドを追加・削除できる
 * 5. フロントマターなしのファイルではパネルが非表示
 */
import { test, expect, type Page } from "@playwright/test";

/** source モードでMarkdownを入力してwysiwygに反映する。 */
async function setMarkdownViaSource(page: Page, md: string): Promise<void> {
  await page.locator('.mode-tab[data-mode="source"]').click();
  await page.waitForTimeout(300);
  await page.locator("#source-area").fill(md);
  await page.waitForTimeout(300);
  await page.locator('.mode-tab[data-mode="wysiwyg"]').click();
  await page.waitForTimeout(300);
}

test.describe("フロントマター機能", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("http://localhost:4173/");
    await page.waitForSelector("#m-search");
    await page.evaluate(() => window.__testMock?.reset());
    await page.waitForTimeout(500);
  });

  test("フロントマター付きファイルでパネルが表示される", async ({ page }) => {
    const md = `---
title: テストドキュメント
tags: [markdown, test]
---

# 本文`;

    await setMarkdownViaSource(page, md);
    await page.waitForTimeout(500);

    const panelVisible = await page.locator(".frontmatter-panel:not([hidden])").isVisible();
    console.log("PANEL_VISIBLE:", panelVisible);
    expect(panelVisible).toBe(true);
  });

  test("パネルにキーと値が表示される", async ({ page }) => {
    const md = `---
title: マイドキュメント
author: 山田太郎
---

# 本文`;

    await setMarkdownViaSource(page, md);
    await page.waitForTimeout(500);

    // キー入力欄の値を確認
    const keyLocators = page.locator(".frontmatter-key");
    const valueLocators = page.locator(".frontmatter-value");
    const keyCount = await keyLocators.count();
    const keys: string[] = [];
    const values: string[] = [];
    for (let i = 0; i < keyCount; i++) {
      keys.push(await keyLocators.nth(i).inputValue());
      values.push(await valueLocators.nth(i).inputValue());
    }
    console.log("KEYS:", JSON.stringify(keys));
    console.log("VALUES:", JSON.stringify(values));
    expect(keys).toContain("title");
    expect(values).toContain("マイドキュメント");
    expect(keys).toContain("author");
    expect(values).toContain("山田太郎");
  });

  test("フロントマターなしのファイルではパネルが非表示", async ({ page }) => {
    await setMarkdownViaSource(page, "# 本文のみ");
    await page.waitForTimeout(500);

    const panelHidden = await page.locator(".frontmatter-panel").isHidden();
    console.log("PANEL_HIDDEN:", panelHidden);
    expect(panelHidden).toBe(true);
  });

  test("パネルで値を編集できる", async ({ page }) => {
    const md = `---
title: 元のタイトル
---

# 本文`;

    await setMarkdownViaSource(page, md);
    await page.waitForTimeout(500);

    // 値を編集
    const valueInput = page.locator(".frontmatter-value").first();
    await valueInput.fill("編集後のタイトル");
    await page.waitForTimeout(300);

    // 編集が反映されているか
    const editedValue = await page.locator(".frontmatter-value").first().inputValue();
    console.log("EDITED_VALUE:", editedValue);
    expect(editedValue).toBe("編集後のタイトル");
  });

  test("フィールドを追加できる", async ({ page }) => {
    const md = `---
title: タイトル
---

# 本文`;

    await setMarkdownViaSource(page, md);
    await page.waitForTimeout(500);

    const beforeCount = await page.locator(".frontmatter-row").count();
    console.log("BEFORE_COUNT:", beforeCount);

    // 追加ボタンをクリック
    await page.locator(".frontmatter-add-btn").click();
    await page.waitForTimeout(300);

    const afterCount = await page.locator(".frontmatter-row").count();
    console.log("AFTER_COUNT:", afterCount);
    expect(afterCount).toBe(beforeCount + 1);
  });

  test("フィールドを削除できる", async ({ page }) => {
    const md = `---
title: タイトル
author: 著者
---

# 本文`;

    await setMarkdownViaSource(page, md);
    await page.waitForTimeout(500);

    const beforeCount = await page.locator(".frontmatter-row").count();
    console.log("BEFORE_COUNT:", beforeCount);
    expect(beforeCount).toBe(2);

    // 最初の行の削除ボタンをクリック
    await page.locator(".frontmatter-delete-btn").first().click();
    await page.waitForTimeout(300);

    const afterCount = await page.locator(".frontmatter-row").count();
    console.log("AFTER_COUNT:", afterCount);
    expect(afterCount).toBe(1);
  });
});
