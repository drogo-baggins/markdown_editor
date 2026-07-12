/**
 * テスト用 Vite 設定（Playwright 実機検証用）。
 *
 * 既存の vite.config.ts は Tauri 専用（ポート1420固定）のため、
 * この設定ファイルで別ポート・別設定を用意する。
 *
 * Tauri IPC を test/mocks 配下のスタブに差し替えることで、
 * Tauri バックエンドなしでフロントエンド単体起動を可能にする。
 * 検索ロジック（SearchBar）は Tauri 非依存なので、
 * この環境での検証結果は本番と等価。
 */
import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";

export default defineConfig({
  clearScreen: false,
  server: {
    // 1420 は Tauri 用なので衝突を避ける。
    port: 4173,
    strictPort: true,
  },
  resolve: {
    alias: {
      "@tauri-apps/api/core": fileURLToPath(
        new URL("./test/mocks/tauri-api-core.ts", import.meta.url),
      ),
      "@tauri-apps/plugin-dialog": fileURLToPath(
        new URL("./test/mocks/tauri-plugin-dialog.ts", import.meta.url),
      ),
      "@tauri-apps/plugin-fs": fileURLToPath(
        new URL("./test/mocks/tauri-plugin-fs.ts", import.meta.url),
      ),
      "@tauri-apps/plugin-opener": fileURLToPath(
        new URL("./test/mocks/tauri-plugin-opener.ts", import.meta.url),
      ),
    },
  },
});
