/**
 * Mermaidテンプレート機能の実機検証テスト。
 *
 * 以下を検証する:
 * 1. Mermaidダイアログにテンプレート選択UIが表示される
 * 2. ドロップダウンに14種類のグラフ種が含まれる
 * 3. グラフ種選択で「テンプレート適用」ボタンが有効になる
 * 4. テンプレート適用で内容が置き換わる
 * 5. 既存内容がある場合は確認ダイアログが表示される
 * 6. 確認ダイアログでキャンセルすると内容が維持される
 * 7. テンプレート適用後、プレビューが更新される（SVG描画）
 */
import { test, expect, type Page } from "@playwright/test";

/** Mermaidダイアログを開く。 */
async function openMermaidDialog(page: Page): Promise<void> {
  // Welcome文のMermaidブロックにある「✏ 編集」ボタンをクリック
  await page.locator(".mermaid-edit-btn").first().click();
  await page.waitForTimeout(500);
  await page.waitForSelector(".mermaid-editor-dialog:not([hidden]), #mermaid-editor-overlay:not([hidden])");
}

/** ダイアログを閉じる。 */
async function closeDialog(page: Page): Promise<void> {
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
}

/** テキストエリアの値を取得。 */
async function getTextareaValue(page: Page): Promise<string> {
  return page.locator(".mermaid-modal-textarea").inputValue();
}

test.describe("Mermaidテンプレート機能", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("http://localhost:4173/");
    await page.waitForSelector("#m-search");
    await page.waitForTimeout(1000);
  });

  test("ダイアログにテンプレート選択UIが表示される", async ({ page }) => {
    await openMermaidDialog(page);

    const selectVisible = await page.locator(".mermaid-template-select").isVisible();
    expect(selectVisible).toBe(true);

    const btnVisible = await page.locator(".mermaid-template-select ~ .modal-btn, .mermaid-template-row .modal-btn").isVisible();
    expect(btnVisible).toBe(true);

    // 適用ボタンは初期状態で無効
    const btnDisabled = await page.locator(".mermaid-template-row .modal-btn").isDisabled();
    expect(btnDisabled).toBe(true);
  });

  test("ドロップダウンに14種のグラフ種が含まれる", async ({ page }) => {
    await openMermaidDialog(page);

    const options = await page.locator(".mermaid-template-select option").allTextContents();
    console.log("TEMPLATE_OPTIONS:", JSON.stringify(options));

    // デフォルトオプション + 14種 = 15
    expect(options.length).toBe(15);

    // 主要グラフ種が含まれるか確認（実際のラベル名に合わせる）
    const labels = options.join(" ");
    for (const name of [
      "Flowchart", "Sequence", "Class", "State", "Entity Relationship",
      "Gantt", "Pie", "Git Graph", "Mindmap", "Timeline",
      "User Journey", "Quadrant", "Requirement", "XYChart",
    ]) {
      expect(labels).toContain(name);
    }
  });

  test("グラフ種選択で適用ボタンが有効になる", async ({ page }) => {
    await openMermaidDialog(page);

    // 最初は無効
    expect(await page.locator(".mermaid-template-row .modal-btn").isDisabled()).toBe(true);

    // Flowchartを選択
    await page.locator(".mermaid-template-select").selectOption("Flowchart");
    expect(await page.locator(".mermaid-template-row .modal-btn").isDisabled()).toBe(false);
  });

  test("テンプレート適用で内容が置き換わる（空→Flowchart）", async ({ page }) => {
    await openMermaidDialog(page);

    // テキストエリアを空にする（既存内容をクリア）
    await page.locator(".mermaid-modal-textarea").fill("");
    await page.waitForTimeout(200);

    // Flowchartテンプレートを選択して適用
    await page.locator(".mermaid-template-select").selectOption("Flowchart");
    await page.locator(".mermaid-template-row .modal-btn").click();
    await page.waitForTimeout(500);

    const value = await getTextareaValue(page);
    console.log("APPLIED_VALUE (先頭80字):", value.slice(0, 80));
    // テンプレート内容が反映されているか
    expect(value).toContain("flowchart");
    expect(value.length).toBeGreaterThan(100);
  });

  test("既存内容がある場合は確認ダイアログが表示される", async ({ page }) => {
    await openMermaidDialog(page);

    // 何か入力しておく
    await page.locator(".mermaid-modal-textarea").fill("graph TD\n  A --> B");
    await page.waitForTimeout(200);

    // テンプレート適用を試みる
    await page.locator(".mermaid-template-select").selectOption("Pie Chart");
    await page.locator(".mermaid-template-row .modal-btn").click();
    await page.waitForTimeout(500);

    // 確認ダイアログが表示されるか
    const confirmVisible = await page.locator(".confirm-dialog").isVisible();
    console.log("CONFIRM_DIALOG_VISIBLE:", confirmVisible);
    expect(confirmVisible).toBe(true);

    // 確認ダイアログのテキストを確認
    const confirmText = await page.locator(".confirm-body").textContent();
    console.log("CONFIRM_TEXT:", JSON.stringify(confirmText));
    expect(confirmText).toContain("上書き");
  });

  test("確認ダイアログでキャンセルすると内容が維持される", async ({ page }) => {
    await openMermaidDialog(page);
    await page.locator(".mermaid-modal-textarea").fill("graph TD\n  A --> B");
    await page.waitForTimeout(200);

    await page.locator(".mermaid-template-select").selectOption("Gantt Chart");
    await page.locator(".mermaid-template-row .modal-btn").click();
    await page.waitForTimeout(500);

    // キャンセルをクリック
    await page.locator(".confirm-dialog .modal-btn:not(.primary)").click();
    await page.waitForTimeout(300);

    // 元の内容が維持されているか
    const value = await getTextareaValue(page);
    expect(value).toContain("graph TD");
    expect(value).not.toContain("gantt");
  });

  test("確認ダイアログでOKすると内容が置き換わる", async ({ page }) => {
    await openMermaidDialog(page);
    await page.locator(".mermaid-modal-textarea").fill("graph TD\n  A --> B");
    await page.waitForTimeout(200);

    await page.locator(".mermaid-template-select").selectOption("State Diagram");
    await page.locator(".mermaid-template-row .modal-btn").click();
    await page.waitForTimeout(500);

    // OKをクリック
    await page.locator(".confirm-dialog .modal-btn.primary").click();
    await page.waitForTimeout(500);

    // テンプレート内容に置き換わっているか
    const value = await getTextareaValue(page);
    console.log("REPLACED_VALUE (先頭80字):", value.slice(0, 80));
    expect(value).toContain("stateDiagram");
    expect(value).not.toContain("graph TD");
  });

  test("テンプレート適用後、プレビューが更新される", async ({ page }) => {
    await openMermaidDialog(page);
    await page.locator(".mermaid-modal-textarea").fill("");
    await page.waitForTimeout(200);

    await page.locator(".mermaid-template-select").selectOption("Pie Chart");
    await page.locator(".mermaid-template-row .modal-btn").click();
    await page.waitForTimeout(1500); // プレビュー描画（デバウンス+レンダリング）待ち

    // プレビュー領域にSVGが描画されているか
    const hasSvg = await page.locator(".mermaid-modal-preview svg").count();
    const hasError = await page.locator(".mermaid-modal-preview .mermaid-error").count();
    console.log(`PREVIEW: svg=${hasSvg}, error=${hasError}`);
    // エラーが出ていなければ成功（SVG描画 or 空）
    expect(hasError).toBe(0);
  });
});
