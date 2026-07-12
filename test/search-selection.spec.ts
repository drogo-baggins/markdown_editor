/**
 * 検索時の「選択・カーソル移動・スクロール」を検証するテスト。
 *
 * ProseMirror の内部 selection 状態と、Decoration ハイライトの表示、
 * スクロール追従が正しく機能するかを確認する。
 *
 * 注意: ProseMirror は view.hasFocus() === false のとき TextSelection を
 * 実DOM に反映しない。そのため、ユーザーに見える強調は Decoration ハイライト
 * （search-hl / search-hl-current）で実現している。ハイライト自体の検証は
 * search-highlight.spec.ts で行い、ここでは内部 selection 状態・スクロール・
 * フォーカス保持に焦点を当てる。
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

test.describe("検索時の選択・スクロール挙動", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("http://localhost:4173/");
    await page.waitForSelector("#m-search");
    await openSearch(page);
    await setRegex(page, true);
  });

  test("一致位置が editor.state.selection に反映される", async ({ page }) => {
    await setFindQuery(page, "Tauri");

    // ProseMirror の内部選択状態を取得
    const sel = await page.evaluate(() => {
      const pm = document.querySelector(".ProseMirror") as any;
      const editor = pm?.editor;
      if (!editor) return null;
      const { from, to } = editor.state.selection;
      const doc = editor.state.doc;
      return {
        from,
        to,
        selectedText: doc.textBetween(from, to, " "),
      };
    });

    console.log("SELECTION:", JSON.stringify(sel));
    expect(sel).not.toBeNull();
    expect(sel!.selectedText).toBe("Tauri");
    expect(sel!.to).toBeGreaterThan(sel!.from);
  });

  test("次へ移動で選択位置が変わる（複数一致パターン）", async ({ page }) => {
    // "e" は Welcome 文中に多数存在。
    await setFindQuery(page, "e");
    const sel1 = await page.evaluate(() => {
      const pm = document.querySelector(".ProseMirror") as any;
      const { from } = pm.editor.state.selection;
      return { from };
    });

    const inputs = page.locator(".search-bar .search-input");
    await inputs.first().press("Enter");
    await page.waitForTimeout(200);

    const sel2 = await page.evaluate(() => {
      const pm = document.querySelector(".ProseMirror") as any;
      const { from, to } = pm.editor.state.selection;
      const doc = pm.editor.state.doc;
      return { from, to, text: doc.textBetween(from, to, " ") };
    });

    console.log("BEFORE_NEXT:", JSON.stringify(sel1));
    console.log("AFTER_NEXT:", JSON.stringify(sel2));
    expect(sel2.from).not.toBe(sel1.from);
  });

  test("スクロール追従: 現在の一致ハイライトが表示領域内にある", async ({
    page,
  }) => {
    // ページ下部にある内容を検索し、スクロール追従を確認。
    await setFindQuery(page, "Rust");
    await page.waitForTimeout(300);

    const visible = await page.evaluate(() => {
      const editor = document.querySelector(".ProseMirror") as HTMLElement;
      const current = editor.querySelector(".search-hl-current") as HTMLElement | null;
      if (!current) return { found: false };
      // スクロールコンテナ .pane の表示領域を基準に判定。
      const pane = editor.closest(".pane") as HTMLElement;
      const paneRect = pane.getBoundingClientRect();
      const cRect = current.getBoundingClientRect();
      return {
        found: true,
        text: current.textContent,
        inPane: cRect.top >= paneRect.top - 4 && cRect.bottom <= paneRect.bottom + 4,
        relativeTop: cRect.top - paneRect.top,
      };
    });
    console.log("SCROLL_VISIBLE:", JSON.stringify(visible));
    expect(visible.found).toBe(true);
    expect(visible.inPane).toBe(true);
  });

  test("検索入力欄にフォーカスが保持される", async ({ page }) => {
    await setFindQuery(page, "Tauri");
    await page.waitForTimeout(200);

    const focused = await page.evaluate(() => {
      const active = document.activeElement;
      return {
        tag: active?.tagName,
        type: (active as HTMLInputElement)?.type,
        cls: active?.className,
      };
    });
    console.log("FOCUSED_ELEMENT:", JSON.stringify(focused));
    expect(focused.cls).toContain("search-input");
  });
});
