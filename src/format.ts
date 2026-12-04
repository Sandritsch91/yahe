/**
 * Inline formatting: wrapping the selected text in elements (bold, italic, links, coloured spans, ...) and
 * removing them again. Works on the DOM with ranges; it does not use document.execCommand.
 */
import {
  BLOCK_TAGS,
  ZWSP,
  closest,
  hasContent,
  isElement,
  isText,
  isolate,
  normalizeInline,
  splitRangeText,
  textNodes,
  unwrap,
} from './dom';
import { normalizeText, setRange } from './selection';

export type Matcher = (el: HTMLElement) => boolean;

/** Inline elements that hold formatting (cleared by clearFormatting). Links are kept. */
export const FORMAT_TAGS = new Set([
  'STRONG',
  'B',
  'EM',
  'I',
  'U',
  'S',
  'STRIKE',
  'DEL',
  'INS',
  'SUB',
  'SUP',
  'MARK',
  'SMALL',
  'SPAN',
  'FONT',
  'CODE',
  'KBD',
  'BIG',
  'TT',
]);

/** Inline tags normalizeInline merges and prunes. */
const MERGE_TAGS = new Set([...FORMAT_TAGS, 'A']);

export interface InlineFormat {
  /** Tag created when applying the format. */
  tag: string;
  /** Tags recognised as this format. */
  tags: string[];
  /** Formats removed when this one is applied (subscript ↔ superscript). */
  exclusive?: string;
}

export const INLINE_FORMATS: Record<string, InlineFormat> = {
  bold: { tag: 'strong', tags: ['STRONG', 'B'] },
  italic: { tag: 'em', tags: ['EM', 'I'] },
  underline: { tag: 'u', tags: ['U'] },
  strikeThrough: { tag: 's', tags: ['S', 'STRIKE', 'DEL'] },
  subscript: { tag: 'sub', tags: ['SUB'], exclusive: 'superscript' },
  superscript: { tag: 'sup', tags: ['SUP'], exclusive: 'subscript' },
};

export function tagMatcher(tags: string[]): Matcher {
  return (el) => tags.includes(el.tagName);
}

function isBlockLike(el: HTMLElement): boolean {
  return BLOCK_TAGS.has(el.tagName);
}

/** Text nodes of the range that carry content (whitespace between blocks is left out). */
function selectedText(range: Range, root: HTMLElement): Text[] {
  return splitRangeText(range, root).filter((t) => {
    const parent = t.parentNode as HTMLElement;
    if (parent === root || ['UL', 'OL', 'TABLE', 'TBODY', 'THEAD', 'TFOOT', 'TR'].includes(parent.tagName)) {
      return t.data.trim().length > 0;
    }
    return true;
  });
}

/** Selects from the start of the first node to the end of the last one. */
function selectNodes(nodes: Node[]): Range | null {
  if (!nodes.length) {
    return null;
  }
  const range = nodes[0].ownerDocument!.createRange();
  range.setStart(nodes[0], 0);
  const last = nodes[nodes.length - 1];
  range.setEnd(last, isText(last) ? last.length : last.childNodes.length);
  setRange(range);
  return range;
}

/**
 * Selects the processed text nodes, then merges adjacent text nodes. The selection is a live range, so
 * the merge keeps it on the same characters; the returned range is the current selection.
 */
function finish(root: HTMLElement, nodes: Text[]): Range | null {
  const r = selectNodes(nodes.filter((n) => n.isConnected));
  normalizeText(root);
  const sel = root.ownerDocument.getSelection();
  return sel && sel.rangeCount ? sel.getRangeAt(0) : r;
}

/** True if the selection (or the caret) is entirely inside elements matching `match`. */
export function isFormatted(range: Range, root: HTMLElement, match: Matcher): boolean {
  if (range.collapsed) {
    return !!closest(range.startContainer, root, match);
  }
  const nodes = textNodes(root).filter((t) => {
    if (!t.data.replace(new RegExp(ZWSP, 'g'), '').trim() || !range.intersectsNode(t)) {
      return false;
    }
    if (t === range.startContainer && range.startOffset >= t.length) {
      return false;
    }
    return !(t === range.endContainer && range.endOffset === 0);
  });
  return nodes.length > 0 && nodes.every((t) => !!closest(t, root, match));
}

/** Wraps the selected text in elements made by `create`, skipping text already inside a matching element. */
export function applyInline(root: HTMLElement, range: Range, create: () => HTMLElement, match: Matcher): Range | null {
  if (range.collapsed) {
    // Nothing selected: insert an empty formatted element and put the caret in it, so typing is formatted.
    const el = create();
    const text = root.ownerDocument.createTextNode(ZWSP);
    el.appendChild(text);
    range.insertNode(el);
    const caret = root.ownerDocument.createRange();
    caret.setStart(text, 1);
    caret.collapse(true);
    setRange(caret);
    return caret;
  }
  const nodes = selectedText(range, root);
  const selected = new Set<Node>(nodes);
  const fullySelected = (el: Node): boolean => textNodes(el).every((t) => selected.has(t) || !t.data.length);
  const targets: Node[] = [];
  for (const t of nodes) {
    if (closest(t, root, match)) {
      continue;
    }
    // Wrap the outermost inline element whose text is entirely selected, so one wrapper covers
    // <em>a</em><u>b</u> instead of one per text node.
    let n: Node = t;
    while (
      isElement(n.parentNode) &&
      n.parentNode !== root &&
      !isBlockLike(n.parentNode) &&
      !match(n.parentNode) &&
      fullySelected(n.parentNode)
    ) {
      n = n.parentNode;
    }
    if (!targets.some((x) => x.contains(n))) {
      targets.push(n);
    }
  }
  for (const n of targets) {
    const el = create();
    n.parentNode!.insertBefore(el, n);
    el.appendChild(n);
  }
  normalizeInline(root, MERGE_TAGS);
  return finish(root, nodes);
}

/** Removes matching elements from the selected text (splitting them where the selection ends). */
export function removeInline(root: HTMLElement, range: Range, match: Matcher): Range | null {
  if (range.collapsed) {
    const el = closest(range.startContainer, root, match);
    if (!el) {
      return range;
    }
    // Split the element at the caret and continue typing outside it.
    const text = root.ownerDocument.createTextNode(ZWSP);
    range.insertNode(text);
    let ancestor = closest(text, root, match);
    while (ancestor) {
      unwrap(isolate(text, ancestor));
      ancestor = closest(text, root, match);
    }
    const caret = root.ownerDocument.createRange();
    caret.setStart(text, 1);
    caret.collapse(true);
    setRange(caret);
    return caret;
  }
  const nodes = selectedText(range, root);
  for (const t of nodes) {
    let ancestor = closest(t, root, match);
    while (ancestor) {
      unwrap(isolate(t, ancestor));
      ancestor = closest(t, root, match);
    }
  }
  normalizeInline(root, MERGE_TAGS);
  return finish(root, nodes);
}

/** Toggles a format: removes it if the whole selection has it, applies it otherwise. */
export function toggleInline(root: HTMLElement, range: Range, name: string): Range | null {
  const fmt = INLINE_FORMATS[name];
  const match = tagMatcher(fmt.tags);
  if (isFormatted(range, root, match)) {
    return removeInline(root, range, match);
  }
  let r: Range | null = range;
  if (fmt.exclusive) {
    r = removeInline(root, range, tagMatcher(INLINE_FORMATS[fmt.exclusive].tags)) ?? range;
  }
  return applyInline(root, r, () => root.ownerDocument.createElement(fmt.tag), match);
}

/**
 * Sets (or with `value` null removes) a CSS property on the selected text, using <span style> elements.
 * Existing spans with the property are split and lose it first, so colours do not nest.
 */
export function applyStyle(root: HTMLElement, range: Range, prop: string, value: string | null): Range | null {
  const match: Matcher = (el) => el.tagName === 'SPAN' && !!el.style.getPropertyValue(prop);
  const create = (): HTMLElement => {
    const span = root.ownerDocument.createElement('span');
    span.style.setProperty(prop, value!);
    return span;
  };
  if (range.collapsed) {
    if (value === null) {
      return removeInline(root, range, match);
    }
    return applyInline(root, range, create, () => false);
  }
  const nodes = selectedText(range, root);
  for (const t of nodes) {
    let span = closest(t, root, match);
    while (span) {
      isolate(t, span);
      span.style.removeProperty(prop);
      if (!span.getAttribute('style')) {
        span.removeAttribute('style');
      }
      if (span.attributes.length === 0) {
        unwrap(span);
      }
      span = closest(t, root, match);
    }
  }
  normalizeInline(root, MERGE_TAGS);
  const kept = nodes.filter((n) => n.isConnected);
  if (value === null) {
    return finish(root, kept);
  }
  const r = selectNodes(kept);
  return r ? applyInline(root, r, create, () => false) : null;
}

/** The value of a CSS property set by a span around the caret, or ''. */
export function styleAt(range: Range, root: HTMLElement, prop: string): string {
  const span = closest(range.startContainer, root, (el) => el.tagName === 'SPAN' && !!el.style.getPropertyValue(prop));
  return span ? span.style.getPropertyValue(prop) : '';
}

/** Removes all inline formatting (bold, colours, spans, ...) from the selection. Links are kept. */
export function clearFormatting(root: HTMLElement, range: Range): Range | null {
  const match: Matcher = (el) => FORMAT_TAGS.has(el.tagName);
  if (range.collapsed) {
    return removeInline(root, range, match);
  }
  const r = removeInline(root, range, match);
  // Inline styles on links and blocks inside the selection go too.
  if (r) {
    for (const el of Array.from(root.querySelectorAll('a[style]'))) {
      if (r.intersectsNode(el)) {
        el.removeAttribute('style');
      }
    }
  }
  return r;
}

/** Removes zero-width spaces and the empty inline elements left around them. */
export function cleanZwsp(root: HTMLElement, keep?: Node | null): void {
  for (const t of textNodes(root)) {
    if (t === keep || !t.data.includes(ZWSP)) {
      continue;
    }
    t.data = t.data.replace(new RegExp(ZWSP, 'g'), '');
    let parent: Node | null = t.parentNode;
    if (!t.data) {
      t.remove();
    }
    while (
      isElement(parent) &&
      parent !== root &&
      FORMAT_TAGS.has(parent.tagName) &&
      !hasContent(parent) &&
      !parent.querySelector('br,img')
    ) {
      const up: Node | null = parent.parentNode;
      parent.remove();
      parent = up;
    }
  }
}
