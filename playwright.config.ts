/**
 * Playwright 設定（検索機能の実機検証用）。
 *
 * Vite dev server（テスト用設定・ポート4173）を自動起動し、
 * インストール済みの Chromium で E2E テストを実行する。
 */
import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./test",
  testMatch: /.*\.spec\.ts/,
  timeout: 30000,
  // 既にサーバーが起動している場合はそれを使い、なければ起動しない（手動起動を前提）。
  use: {
    baseURL: "http://localhost:4173",
    headless: true,
  },
  projects: [
    {
      name: "chromium",
      use: {
        // 既にインストール済みの Chromium を使用。
        browserName: "chromium",
      },
    },
  ],
  webServer: {
    command: "npx vite --config vite.test.config.ts",
    url: "http://localhost:4173",
    reuseExistingServer: true,
    timeout: 30000,
  },
});
