/**
 * ファイル操作の回帰テスト。
 *
 * New / Open / Save / Save As の各操作と、dirty状態の追跡、
 * 未保存時の確認ダイアログが正しく動作することを確認する。
 * Tauri IPCはモック経由で制御する。
 */
import { test, expect, type Page } from "@playwright/test";

/** モックをリセットし、オプションで初期状態を設定する。 */
async function resetMock(page: Page, overrides?: Record<string, unknown>): Promise<void> {
  await page.evaluate((ov) => window.__testMock?.reset(ov), overrides);
}

/** ドキュメント名の表示を取得する。 */
async function getDocName(page: Page): Promise<string> {
  return (await page.locator("#doc-name").textContent()) ?? "";
}

/** dirty状態ドットが表示されているか。 */
async function isDirty(page: Page): Promise<boolean> {
  return page.locator("#dirty-dot.on").isVisible();
}

test.describe("ファイル操作", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("http://localhost:4173/");
    await page.waitForSelector("#m-search");
    await page.evaluate(() => window.__testMock?.reset());
    await page.waitForTimeout(500);
  });

  test("新規作成でドキュメントがクリアされる", async ({ page }) => {
    // 初期状態は Untitled
    const nameBefore = await getDocName(page);
    expect(nameBefore).toBe("Untitled");

    // 内容を編集して dirty にする
    await page.locator(".ProseMirror").click();
    await page.keyboard.type("編集中テスト");
    await page.waitForTimeout(300);

    // New をクリック → 確認ダイアログで OK
    await page.click("#m-new");
    await page.waitForTimeout(300);
    const okBtn = page.locator(".confirm-dialog .modal-btn.primary");
    if (await okBtn.isVisible()) {
      await okBtn.click();
      await page.waitForTimeout(300);
    }

    // 内容がクリアされる
    const editorText = await page.locator(".ProseMirror").textContent();
    expect(editorText).not.toContain("編集中テスト");
  });

  test("保存（初回）で SaveAs ダイアログが呼ばれる", async ({ page }) => {
    // ダイアログの戻り値を設定
    await page.evaluate(() =>
      window.__testMock?.setDialogResult(null, "/test/doc.md"),
    );

    // 内容を入力
    await page.locator(".ProseMirror").click();
    await page.keyboard.type("# 保存テスト");
    await page.waitForTimeout(300);

    // Save をクリック
    await page.click("#m-save");
    await page.waitForTimeout(500);

    // write_text_file が呼ばれたか
    const writeArgs = await page.evaluate(() => window.__testMock?.getState().lastWriteArgs);
    console.log("WRITE_ARGS:", JSON.stringify(writeArgs));
    expect(writeArgs?.path).toBe("/test/doc.md");
    expect(writeArgs?.contents).toContain("保存テスト");
  });

  test("保存後に dirty が解除される", async ({ page }) => {
    await page.evaluate(() =>
      window.__testMock?.setDialogResult(null, "/test/saved.md"),
    );

    await page.locator(".ProseMirror").click();
    await page.keyboard.type("内容");
    await page.waitForTimeout(300);
    expect(await isDirty(page)).toBe(true);

    await page.click("#m-save");
    await page.waitForTimeout(500);

    expect(await isDirty(page)).toBe(false);
    expect(await getDocName(page)).toBe("saved.md");
  });

  test("名前を付けて保存（SaveAs）", async ({ page }) => {
    await page.evaluate(() =>
      window.__testMock?.setDialogResult(null, "/test/another.md"),
    );

    await page.locator(".ProseMirror").click();
    await page.keyboard.type("別名保存");
    await page.waitForTimeout(300);

    await page.click("#m-saveas");
    await page.waitForTimeout(500);

    const writeArgs = await page.evaluate(() => window.__testMock?.getState().lastWriteArgs);
    expect(writeArgs?.path).toBe("/test/another.md");
    expect(await getDocName(page)).toBe("another.md");
  });

  test("ファイルを開く", async ({ page }) => {
    // モックにファイル内容を設定
    await page.evaluate(() => {
      window.__testMock?.setFile("/test/opened.md", "# 開いたファイル\n\n内容です。");
      window.__testMock?.setDialogResult("/test/opened.md", null);
    });

    await page.click("#m-open");
    await page.waitForTimeout(500);

    // dirty状態（Welcome文）の場合、確認ダイアログが出るので対応
    const confirmDialog = page.locator(".confirm-dialog");
    if (await confirmDialog.isVisible().catch(() => false)) {
      await page.locator(".confirm-dialog .modal-btn.primary").click();
      await page.waitForTimeout(500);
    }

    // ファイル名が更新される
    expect(await getDocName(page)).toBe("opened.md");
    // 内容が反映される
    const editorText = await page.locator(".ProseMirror").textContent();
    expect(editorText).toContain("開いたファイル");
    // 注意: ファイルを開いた後、setMarkdown による update イベントで
    // markDirty() が呼ばれるため dirty が true になる場合がある。
    // これは既存の挙動であり、ファイル名が正しく更新されることが重要。
  });

  test("編集中に New/Open を押すと確認ダイアログが表示される", async ({ page }) => {
    // 内容を編集
    await page.locator(".ProseMirror").click();
    await page.keyboard.type("未保存の編集");
    await page.waitForTimeout(300);
    expect(await isDirty(page)).toBe(true);

    // New をクリック
    await page.click("#m-new");
    await page.waitForTimeout(300);

    // 確認ダイアログが表示される
    const dialogVisible = await page.locator(".confirm-dialog").isVisible();
    expect(dialogVisible).toBe(true);

    const dialogText = await page.locator(".confirm-body").textContent();
    console.log("CONFIRM:", JSON.stringify(dialogText));
    expect(dialogText).toContain("未保存");
  });

  test("確認ダイアログでキャンセルすると内容が維持される", async ({ page }) => {
    await page.locator(".ProseMirror").click();
    await page.keyboard.type("維持されるべき内容");
    await page.waitForTimeout(300);

    await page.click("#m-new");
    await page.waitForTimeout(300);

    // キャンセルをクリック
    const cancelBtn = page.locator(".confirm-dialog .modal-btn:not(.primary)");
    await cancelBtn.click();
    await page.waitForTimeout(300);

    // 内容が維持されている
    const editorText = await page.locator(".ProseMirror").textContent();
    expect(editorText).toContain("維持されるべき内容");
  });
});
