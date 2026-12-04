/**
 * Helpers shared by the built-in commands.
 */
import type { CommandDefinition, Yahe } from '../yahe';

export type Def = CommandDefinition;

/** Runs a change from a popup: restores the selection, records undo steps, fires contentChanged. */
export function act(editor: Yahe, fn: (range: Range) => void): void {
  editor.focus();
  editor.undo.saveStep();
  fn(editor.range(true));
  editor.contentChanged();
}

export const blockEnter = (editor: Yahe): 'p' | 'div' | 'br' => editor.opts.enter;
