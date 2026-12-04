import { nodeAt, nodePath } from './dom';

/** A selection stored as node paths from the editing root, so it survives replacing the content. */
export interface SavedSelection {
  start: number[];
  startOffset: number;
  end: number[];
  endOffset: number;
}

/** The current selection range if it lies inside `root`. */
export function getRange(root: HTMLElement): Range | null {
  const sel = root.ownerDocument.getSelection();
  if (!sel || sel.rangeCount === 0) {
    return null;
  }
  const range = sel.getRangeAt(0);
  return root.contains(range.commonAncestorContainer) ? range : null;
}

/** Selects `range`. */
export function setRange(range: Range): void {
  const sel = range.startContainer.ownerDocument!.getSelection();
  if (sel) {
    sel.removeAllRanges();
    sel.addRange(range);
  }
}

/** Places a collapsed caret at `offset` inside `node`. */
export function setCaret(node: Node, offset: number): void {
  const range = node.ownerDocument!.createRange();
  range.setStart(node, offset);
  range.collapse(true);
  setRange(range);
}

/** Places the caret at the start (or end) of an element's content. */
export function caretInto(el: Node, atEnd = false): void {
  let target: Node = el;
  // Descend to the first/last text position so typing goes into the right inline element.
  while (target.firstChild && !(target.nodeType === Node.ELEMENT_NODE && (target as Element).tagName === 'BR')) {
    const child: Node = atEnd ? target.lastChild! : target.firstChild;
    if (
      child.nodeType === Node.ELEMENT_NODE &&
      ['BR', 'IMG', 'HR', 'TABLE', 'IFRAME'].includes((child as Element).tagName)
    ) {
      break;
    }
    target = child;
  }
  if (target.nodeType === Node.TEXT_NODE) {
    setCaret(target, atEnd ? (target as Text).length : 0);
  } else {
    setCaret(target, atEnd ? target.childNodes.length : 0);
  }
}

export function saveSelection(root: HTMLElement, range: Range | null = getRange(root)): SavedSelection | null {
  if (!range) {
    return null;
  }
  const start = nodePath(range.startContainer, root);
  const end = nodePath(range.endContainer, root);
  if (!start || !end) {
    return null;
  }
  return { start, startOffset: range.startOffset, end, endOffset: range.endOffset };
}

/** Builds a range from a saved selection; null if the nodes no longer exist. */
export function rangeFromSaved(root: HTMLElement, saved: SavedSelection): Range | null {
  const start = nodeAt(root, saved.start);
  const end = nodeAt(root, saved.end);
  if (!start || !end) {
    return null;
  }
  const len = (n: Node): number => (n.nodeType === Node.TEXT_NODE ? (n as Text).length : n.childNodes.length);
  const range = root.ownerDocument.createRange();
  try {
    range.setStart(start, Math.min(saved.startOffset, len(start)));
    range.setEnd(end, Math.min(saved.endOffset, len(end)));
  } catch {
    return null;
  }
  return range;
}

export function restoreSelection(root: HTMLElement, saved: SavedSelection | null): boolean {
  const range = saved && rangeFromSaved(root, saved);
  if (!range) {
    return false;
  }
  setRange(range);
  return true;
}

/**
 * Merges adjacent text nodes under `root` (like Node.normalize) while keeping the selection on the
 * same characters. Not every DOM implementation moves live ranges on normalize(), so this does it.
 */
export function normalizeText(root: HTMLElement): void {
  const sel = root.ownerDocument.getSelection();
  const range = sel && sel.rangeCount ? sel.getRangeAt(0) : null;
  const anchor = (node: Node, offset: number): { node: Node; offset: number } => {
    if (node.nodeType !== Node.TEXT_NODE) {
      return { node, offset };
    }
    // Walk back to the first non-empty text node of this run of text siblings.
    let first: Node = node;
    let prev = node.previousSibling;
    while (prev && prev.nodeType === Node.TEXT_NODE) {
      if ((prev as Text).length) {
        first = prev;
      }
      prev = prev.previousSibling;
    }
    if (first === node && !(node as Text).length) {
      // An empty node is dropped by normalize: anchor on the next non-empty sibling or the parent.
      let next = node.nextSibling;
      while (next && next.nodeType === Node.TEXT_NODE && !(next as Text).length) {
        next = next.nextSibling;
      }
      if (next && next.nodeType === Node.TEXT_NODE) {
        return { node: next, offset: 0 };
      }
      const parent = node.parentNode!;
      return { node: parent, offset: Array.prototype.indexOf.call(parent.childNodes, node) };
    }
    // Offset = length of the text siblings from `first` up to `node`, plus the offset in `node`.
    let n: Node | null = node.previousSibling;
    let before = 0;
    while (n && n !== first.previousSibling) {
      before += (n as Text).length;
      n = n.previousSibling;
    }
    return { node: first, offset: before + offset };
  };
  if (!range || !root.contains(range.commonAncestorContainer)) {
    root.normalize();
    return;
  }
  const start = anchor(range.startContainer, range.startOffset);
  const end = anchor(range.endContainer, range.endOffset);
  root.normalize();
  const fix = (p: { node: Node; offset: number }): { node: Node; offset: number } => {
    const max = p.node.nodeType === Node.TEXT_NODE ? (p.node as Text).length : p.node.childNodes.length;
    return { node: p.node, offset: Math.min(p.offset, max) };
  };
  if (start.node.isConnected && end.node.isConnected) {
    const s = fix(start);
    const e = fix(end);
    const r = root.ownerDocument.createRange();
    r.setStart(s.node, s.offset);
    r.setEnd(e.node, e.offset);
    sel!.removeAllRanges();
    sel!.addRange(r);
  }
}
