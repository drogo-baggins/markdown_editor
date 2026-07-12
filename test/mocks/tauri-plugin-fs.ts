/**
 * テスト用ファイルシステムモック（@tauri-apps/plugin-fs の代替）。
 *
 * 検索機能の検証ではファイルIOを使わないため、空のスタブ。
 */
export const readFile = async (): Promise<string> => "";
export const writeFile = async (): Promise<void> => undefined;
