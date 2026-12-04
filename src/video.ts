/**
 * Video embeds: finding and selecting them. Registers nothing: the plugin and commands are in commands/video.ts.
 */
import { setRange } from './selection';
import type { Yahe } from './yahe';

/** The video iframe a range selects (a clicked video is selected as a node), or null. */
export function videoAt(editor: Yahe, range: Range = editor.range()): HTMLIFrameElement | null {
  const container = range.startContainer;
  if (container !== range.endContainer || range.endOffset !== range.startOffset + 1 || !editor.el.contains(container)) {
    return null;
  }
  const node = container.childNodes[range.startOffset];
  return node?.nodeName === 'IFRAME' ? (node as HTMLIFrameElement) : null;
}

/** Selects a video as a node. */
export function selectVideo(editor: Yahe, frame: HTMLIFrameElement): void {
  const range = editor.el.ownerDocument.createRange();
  range.selectNode(frame);
  setRange(range);
}
