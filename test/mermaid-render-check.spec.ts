/**
 * 全14テンプレートのレンダリング検証テスト。
 *
 * 各テンプレートをMermaidで実際にレンダリングし、エラーが出ないことを確認する。
 * 1テンプレート = 1テストケースとして実行し、タイムアウトを回避する。
 */
import { test, expect, type Page } from "@playwright/test";

/** 検証対象のテンプレートラベル一覧。 */
const TEMPLATE_LABELS = [
  "Flowchart",
  "Sequence Diagram",
  "Class Diagram",
  "State Diagram",
  "Entity Relationship",
  "Gantt Chart",
  "Pie Chart",
  "Git Graph",
  "Mindmap",
  "Timeline",
  "User Journey",
  "Quadrant Chart",
  "Requirement Diagram",
  "XYChart",
];

/**
 * 指定テンプレートを適用し、プレビューのレンダリング結果を確認する。
 * @returns { success, error } エラー時は error にメッセージを含む。
 */
async function checkTemplateRender(page: Page, label: string): Promise<{ success: boolean; error: string | null }> {
  // テキストエリアを空にする（確認ダイアログを回避）
  await page.locator(".mermaid-modal-textarea").fill("");
  await page.waitForTimeout(200);

  // テンプレートを選択
  await page.locator(".mermaid-template-select").selectOption(label);
  await page.waitForTimeout(100);

  // 適用ボタンクリック（evaluate内で直接DOMクリック: viewport外対策）
  await page.evaluate(() => {
    const btn = document.querySelector(".mermaid-template-row .modal-btn") as HTMLButtonElement;
    btn?.click();
  });
  await page.waitForTimeout(2500); // デバウンス500ms + レンダリング待ち

  // プレビュー領域の結果を確認
  const hasError = await page.locator(".mermaid-modal-preview .mermaid-error").count();
  const hasSvg = await page.locator(".mermaid-modal-preview svg").count();
  let errorText: string | null = null;
  if (hasError > 0) {
    errorText = await page.locator(".mermaid-modal-preview .mermaid-error").textContent();
  }

  return { success: hasSvg > 0 && hasError === 0, error: errorText };
}

test.describe("全テンプレートのレンダリング検証", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("http://localhost:4173/");
    await page.waitForSelector("#m-search");
    await page.waitForTimeout(1000);
    // Mermaidダイアログを開く
    await page.locator(".mermaid-edit-btn").first().click();
    await page.waitForTimeout(800);
  });

  for (const label of TEMPLATE_LABELS) {
    test(`${label} がエラーなくレンダリングされる`, async ({ page }) => {
      const result = await checkTemplateRender(page, label);
      if (!result.success) {
        console.log(`❌ ${label}: ${result.error?.slice(0, 300)}`);
      }
      expect(result.success, `${label}のレンダリングエラー: ${result.error ?? ""}`).toBe(true);
    });
  }
});
