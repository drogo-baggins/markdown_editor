/**
 * テスト用ダイアログモック（@tauri-apps/plugin-dialog の代替）。
 *
 * tauri-api-core.ts の testMock.getState() から nextOpenPath/nextSavePath を
 * 取得して返す。テストは testMock.setDialogResult() で戻り値を制御する。
 */

// 循環参照を避けるため、動的にグローバル状態から取得する。
function getMockState() {
  const w = typeof window !== "undefined" ? (window as unknown as { __testMock?: { getState: () => { nextOpenPath: string | null; nextSavePath: string | null } } }) : undefined;
  return w?.__testMock?.getState() ?? { nextOpenPath: null, nextSavePath: null };
}

export async function open(): Promise<string | string[] | null> {
  return getMockState().nextOpenPath;
}

export async function save(): Promise<string | null> {
  return getMockState().nextSavePath;
}
