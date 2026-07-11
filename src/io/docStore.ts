/**
 * Document state machine for the active file.
 *
 * Tracks the path and dirty-state of the currently edited document and exposes
 * the four core file operations (new / open / save / save as). The editor
 * subscribes to changes via {@link DocStore.subscribe} so the title bar and
 * toolbar can reflect the current state.
 */

import {
  pickOpenPath,
  pickSavePath,
  readTextFile,
  writeTextFile,
} from "../ipc";

type Listener = (state: DocState) => void;

export interface DocState {
  /** Absolute path of the backing file, or null for an unsaved document. */
  path: string | null;
  /** File name for display. "Untitled" when unsaved. */
  name: string;
  /** Whether the document has unsaved changes. */
  dirty: boolean;
}

const DEFAULT_STATE: DocState = {
  path: null,
  name: "Untitled",
  dirty: false,
};

export class DocStore {
  private state: DocState = { ...DEFAULT_STATE };
  private listeners = new Set<Listener>();

  /** Subscribe to state changes. Returns an unsubscribe function. */
  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => this.listeners.delete(listener);
  }

  get current(): DocState {
    return this.state;
  }

  /** Mark the document as modified. */
  markDirty(): void {
    if (!this.state.dirty) {
      this.setState({ dirty: true });
    }
  }

  /** Replace the document contents (e.g. after loading or starting fresh). */
  reset(name = "Untitled"): void {
    this.setState({ path: null, name, dirty: false });
  }

  /** Load a file from disk by absolute path. */
  async openPath(path: string): Promise<string> {
    const contents = await readTextFile(path);
    const name = path.split(/[/\\]/).pop() ?? path;
    this.setState({ path, name, dirty: false });
    return contents;
  }

  /** Show the open dialog and load the chosen file. Returns null if cancelled. */
  async open(): Promise<string | null> {
    const path = await pickOpenPath();
    if (!path) return null;
    return this.openPath(path);
  }

  /** Save to the backing path, prompting for a path if none is set. */
  async save(contents: string): Promise<boolean> {
    let path = this.state.path;
    if (!path) {
      path = await pickSavePath();
      if (!path) return false;
    }
    await writeTextFile(path, contents);
    const name = path.split(/[/\\]/).pop() ?? path;
    this.setState({ path, name, dirty: false });
    return true;
  }

  /** Always prompt for a new path ("Save As"). */
  async saveAs(contents: string): Promise<boolean> {
    const path = await pickSavePath(this.state.name);
    if (!path) return false;
    await writeTextFile(path, contents);
    const name = path.split(/[/\\]/).pop() ?? path;
    this.setState({ path, name, dirty: false });
    return true;
  }

  private setState(partial: Partial<DocState>): void {
    this.state = { ...this.state, ...partial };
    for (const listener of this.listeners) listener(this.state);
  }
}
