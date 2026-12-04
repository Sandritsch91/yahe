/**
 * Helpers shared by the built-in commands.
 */
import { closest } from '../dom';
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

/** The alignments of the `align` command and the table cell alignment. */
export const ALIGNMENTS: Record<string, string> = {
  left: 'Align Left',
  center: 'Align Center',
  right: 'Align Right',
  justify: 'Align Justify',
};

/** True if the caret is in an image caption, where block formats and inserted blocks do not belong. */
export function inCaption(editor: Yahe): boolean {
  return !!closest(editor.range().startContainer, editor.el, (el) => el.tagName === 'FIGCAPTION');
}
