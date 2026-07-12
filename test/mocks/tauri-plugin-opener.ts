/**
 * テスト用オープナーモック（@tauri-apps/plugin-opener の代替）。
 * 検索機能の検証では外部アプリ起動を使わないため、空のスタブ。
 */
export const openUrl = async (): Promise<void> => undefined;
export const openPath = async (): Promise<void> => undefined;
