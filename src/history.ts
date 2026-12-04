import { unmarkedHtml } from './dom';
import { type SavedSelection, restoreSelection, saveSelection } from './selection';
import { trustedHtml } from './trusted';

interface Step {
  html: string;
  selection: SavedSelection | null;
}

/**
 * Undo/redo history: snapshots of the content's HTML plus the selection. The browser's own undo stack
 * cannot be used once the editor changes the DOM itself, so the editor intercepts Ctrl+Z / Ctrl+Y.
 */
export class History {
  private stack: Step[] = [];
  private index = -1;

  constructor(
    private readonly root: HTMLElement,
    private readonly limit: () => number,
  ) {}

  /**
   * Records the current state if it differs from the last one. Returns true if a step was added. The selected
   * image's or video's class is left out: selecting is not a change, and undo must not bring the class back.
   */
  save(): boolean {
    const html = unmarkedHtml(this.root);
    const current = this.stack[this.index];
    const selection = saveSelection(this.root);
    if (current && current.html === html) {
      // Same content: only remember where the caret is now.
      if (selection) {
        current.selection = selection;
      }
      return false;
    }
    this.stack.splice(this.index + 1);
    this.stack.push({ html, selection });
    const over = this.stack.length - Math.max(1, this.limit());
    if (over > 0) {
      this.stack.splice(0, over);
    }
    this.index = this.stack.length - 1;
    return true;
  }

  canUndo(): boolean {
    return this.index > 0;
  }

  canRedo(): boolean {
    return this.index < this.stack.length - 1;
  }

  undo(): boolean {
    if (!this.canUndo()) {
      return false;
    }
    this.index--;
    this.apply(this.stack[this.index]);
    return true;
  }

  redo(): boolean {
    if (!this.canRedo()) {
      return false;
    }
    this.index++;
    this.apply(this.stack[this.index]);
    return true;
  }

  /** Forgets all steps and starts again from the current state. */
  reset(): void {
    this.stack = [];
    this.index = -1;
    this.save();
  }

  get size(): number {
    return this.stack.length;
  }

  private apply(step: Step): void {
    this.root.innerHTML = trustedHtml(step.html);
    restoreSelection(this.root, step.selection);
  }
}
