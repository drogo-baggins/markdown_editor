/**
 * 表機能の実機検証テスト。
 *
 * 以下を検証する:
 * 1. グリッドポップアップから任意サイズの表が作成できる
 * 2. 右クリックメニューにコピー項目が表示される
 * 3. 「Excel形式でコピー」でTSVがクリップボードに入る
 * 4. 「Markdown形式でコピー」でMarkdown表がクリップボードに入る
 * 5. TSV形式テキストをペーストすると表ノードになる
 * 6. 右クリックメニューの行/列追加が動作する
 *
 * 注意: 合成 contextmenu イベントでメニューを開くと、表示位置が
 * viewport 外になる場合がある。Playwright の locator.click() は
 * viewport 外の要素をクリックできないため、メニュー項目の操作は
 * evaluate 内で DOM の click() を直接呼び出す。
 */
import { test, expect, type Page } from "@playwright/test";

/** エディタに3x3表を作成する。 */
async function createTable(page: Page): Promise<void> {
  await page.click('.tb-btn[data-key="table"]');
  await page.waitForTimeout(200);
}

/**
 * 編集枠上で contextmenu イベントを合成発火し、メニューを開く。
 * 表セルにフォーカスを当てた状態で呼ぶこと。
 */
async function openContextMenu(page: Page): Promise<void> {
  await page.evaluate(() => {
    const pm = document.querySelector(".ProseMirror") as HTMLElement;
    const table = pm.querySelector("table");
    if (!table) return;
    const rect = table.getBoundingClientRect();
    pm.dispatchEvent(
      new MouseEvent("contextmenu", {
        bubbles: true,
        cancelable: true,
        clientX: rect.left + 10,
        clientY: rect.top + 20,
        button: 2,
      }),
    );
  });
  await page.waitForTimeout(150);
}

/**
 * 開いているコンテキストメニューの指定ラベル項目をクリックする。
 * viewport 外でも確実にクリックできるよう evaluate 内で DOM click() を呼ぶ。
 */
async function clickMenuInPage(page: Page, text: string): Promise<void> {
  await page.evaluate((label) => {
    const items = document.querySelectorAll(".context-menu:not([hidden]) .context-item");
    for (const item of items) {
      if ((item as HTMLElement).textContent?.includes(label)) {
        (item as HTMLElement).click();
        return;
      }
    }
    throw new Error(`メニュー項目「${label}」が見つかりません`);
  }, text);
  await page.waitForTimeout(300);
}

test.describe("表機能", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("http://localhost:4173/");
    await page.waitForSelector("#m-search");
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  });

  test("ツールバーボタンで表が作成される", async ({ page }) => {
    await createTable(page);
    const tableCount = await page.locator(".ProseMirror table").count();
    console.log("TABLE_COUNT:", tableCount);
    expect(tableCount).toBe(1);
  });

  test("グリッドポップアップが表示される", async ({ page }) => {
    await page.hover('.tb-btn[data-key="table"]');
    await page.waitForTimeout(300);
    const popupVisible = await page.locator("#__table_grid_popup__").isVisible();
    console.log("GRID_POPUP_VISIBLE:", popupVisible);
    expect(popupVisible).toBe(true);
  });

  test("グリッドから2x3の表を作成できる", async ({ page }) => {
    await page.hover('.tb-btn[data-key="table"]');
    await page.waitForTimeout(300);
    await page.locator(".table-grid-cell[data-row='2'][data-col='3']").click();
    await page.waitForTimeout(300);

    const rows = await page.locator(".ProseMirror table tr").count();
    const headerCells = await page.locator(".ProseMirror table th").count();
    const bodyCells = await page.locator(".ProseMirror table td").count();
    console.log(`ROWS: ${rows}, HEADER: ${headerCells}, BODY: ${bodyCells}`);
    expect(rows).toBe(2);
    expect(headerCells + bodyCells).toBe(6);
  });

  test("右クリックメニューにコピー項目が表示される", async ({ page }) => {
    await createTable(page);
    await page.waitForTimeout(200);
    await openContextMenu(page);

    // メニュー項目のテキストを取得
    const items = await page
      .locator(".context-menu:not([hidden]) .context-item")
      .allTextContents();
    console.log("MENU_ITEMS:", JSON.stringify(items));

    expect(items.some((t) => t.includes("Excel形式"))).toBe(true);
    expect(items.some((t) => t.includes("Markdown形式"))).toBe(true);
  });

  test("Excel形式（TSV）でコピーできる", async ({ page }) => {
    await createTable(page);
    await page.waitForTimeout(200);

    // ヘッダーセルに値を入力
    await page.locator(".ProseMirror table th").first().click();
    await page.keyboard.type("Header1");
    await page.keyboard.press("Tab");
    await page.keyboard.type("Header2");
    await page.waitForTimeout(200);

    // 右クリックメニュー → Excel形式でコピー
    await openContextMenu(page);
    await clickMenuInPage(page, "Excel形式");

    const clipText = await page.evaluate(() => navigator.clipboard.readText());
    console.log("CLIPBOARD_TSV:", JSON.stringify(clipText));
    expect(clipText).toContain("\t");
    expect(clipText).toContain("Header1");
    expect(clipText).toContain("Header2");
  });

  test("Markdown形式でコピーできる", async ({ page }) => {
    await createTable(page);
    await page.waitForTimeout(200);

    await page.locator(".ProseMirror table th").first().click();
    await page.keyboard.type("Col1");
    await page.keyboard.press("Tab");
    await page.keyboard.type("Col2");
    await page.waitForTimeout(200);

    await openContextMenu(page);
    await clickMenuInPage(page, "Markdown形式");

    const clipText = await page.evaluate(() => navigator.clipboard.readText());
    console.log("CLIPBOARD_MD:", JSON.stringify(clipText));
    expect(clipText).toContain("|");
    expect(clipText).toContain("---");
    expect(clipText).toContain("Col1");
    expect(clipText).toContain("Col2");
  });

  test("TSVテキストをペーストすると表になる", async ({ page }) => {
    await page.click(".ProseMirror");
    await page.waitForTimeout(200);

    // ProseMirror のペースト処理を直接実行: clipboardData 付き paste イベント
    // を合成して dispatch する。ProseMirror の paste event handler が
    // clipboardData からテキストを取り出し、clipboardTextParser を呼ぶ。
    await page.evaluate(() => {
      const pm = document.querySelector(".ProseMirror") as HTMLElement;
      const tsv = "A\tB\tC\n1\t2\t3\n4\t5\t6";
      const dt = new DataTransfer();
      dt.setData("text/plain", tsv);
      pm.dispatchEvent(
        new ClipboardEvent("paste", {
          clipboardData: dt as unknown as DataTransfer,
          bubbles: true,
          cancelable: true,
        }),
      );
    });
    await page.waitForTimeout(500);

    const tableCount = await page.locator(".ProseMirror table").count();
    const rows = await page.locator(".ProseMirror table tr").count();
    console.log(`PASTE_TABLE: count=${tableCount}, rows=${rows}`);
    expect(tableCount).toBe(1);
    expect(rows).toBe(3);
  });

  test("右クリックメニューで行を追加できる", async ({ page }) => {
    await createTable(page);
    await page.waitForTimeout(200);

    const initialRows = await page.locator(".ProseMirror table tr").count();
    expect(initialRows).toBe(3);

    await openContextMenu(page);
    await clickMenuInPage(page, "下に行を追加");

    const afterRows = await page.locator(".ProseMirror table tr").count();
    console.log(`ROWS: ${initialRows} → ${afterRows}`);
    expect(afterRows).toBe(initialRows + 1);
  });
});
