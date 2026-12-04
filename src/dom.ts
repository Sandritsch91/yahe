/** DOM helpers shared by the editing commands. */

export const ZWSP = '​';

export const BLOCK_TAGS = new Set([
  'P',
  'DIV',
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6',
  'PRE',
  'BLOCKQUOTE',
  'LI',
  'TD',
  'TH',
  'UL',
  'OL',
  'TABLE',
  'THEAD',
  'TBODY',
  'TFOOT',
  'TR',
  'HR',
  'FIGURE',
  'FIGCAPTION',
  'DL',
  'DT',
  'DD',
  'ADDRESS',
  'SECTION',
  'ARTICLE',
  'HEADER',
  'FOOTER',
  'ASIDE',
  'NAV',
  'MAIN',
  'CAPTION',
]);

/** Blocks that hold text directly (the "lines" commands such as paragraph format act on). */
export const TEXT_BLOCK_TAGS = new Set([
  'P',
  'DIV',
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6',
  'PRE',
  'BLOCKQUOTE',
  'LI',
  'TD',
  'TH',
  'DT',
  'DD',
  'ADDRESS',
  'FIGCAPTION',
  'CAPTION',
]);

/** Elements that are content although they have no text. */
const VOID_CONTENT = new Set(['IMG', 'HR', 'TABLE', 'IFRAME', 'VIDEO']);

export function isElement(node: Node | null | undefined): node is HTMLElement {
  return !!node && node.nodeType === Node.ELEMENT_NODE;
}

export function isText(node: Node | null | undefined): node is Text {
  return !!node && node.nodeType === Node.TEXT_NODE;
}

export function isBlock(node: Node | null | undefined): node is HTMLElement {
  return isElement(node) && BLOCK_TAGS.has(node.tagName);
}

export function isTextBlock(node: Node | null | undefined): node is HTMLElement {
  return isElement(node) && TEXT_BLOCK_TAGS.has(node.tagName);
}

/** The nearest ancestor-or-self of `node` (inside `root`, `root` excluded) matching `test`. */
export function closest(node: Node | null, root: Node, test: (el: HTMLElement) => boolean): HTMLElement | null {
  let n: Node | null = node;
  while (n && n !== root) {
    if (isElement(n) && test(n)) {
      return n;
    }
    n = n.parentNode;
  }
  return null;
}

/** The nearest block ancestor-or-self of `node` inside `root`. */
export function closestBlock(node: Node | null, root: Node): HTMLElement | null {
  return closest(
    node,
    root,
    (el) => BLOCK_TAGS.has(el.tagName) && !['UL', 'OL', 'TABLE', 'TBODY', 'THEAD', 'TFOOT', 'TR'].includes(el.tagName),
  );
}

/** True if the element has visible content: text (other than zero-width spaces), images, tables, rules. */
export function hasContent(node: Node): boolean {
  if (isText(node)) {
    return node.data.replace(new RegExp(ZWSP, 'g'), '').length > 0;
  }
  if (isElement(node)) {
    if (VOID_CONTENT.has(node.tagName)) {
      return true;
    }
    return Array.from(node.childNodes).some(hasContent);
  }
  if (node.nodeType === Node.DOCUMENT_FRAGMENT_NODE) {
    return Array.from(node.childNodes).some(hasContent);
  }
  return false;
}

/** Replaces `el` with its children. */
export function unwrap(el: Element): void {
  const parent = el.parentNode!;
  while (el.firstChild) {
    parent.insertBefore(el.firstChild, el);
  }
  parent.removeChild(el);
}

/**
 * Removes inline styles copied from the editor's own CSS. When WebKit joins blocks (Backspace/Delete at a block
 * boundary, typing over a selection across blocks) it keeps their look by wrapping the moved text in
 * `<span style="font-family: var(--yahe-content-font); ...">`. Spans left without attributes are unwrapped.
 */
export function stripEditorStyles(root: HTMLElement): void {
  for (const el of Array.from(root.querySelectorAll<HTMLElement>('[style*="--yahe-"]'))) {
    const style = (el.getAttribute('style') ?? '')
      .split(';')
      .filter((d) => d.trim() && !d.includes('--yahe-'))
      .join(';')
      .trim();
    if (style) {
      setStyleAttribute(el, style);
    } else {
      el.removeAttribute('style');
    }
    if (el.tagName === 'SPAN' && !el.attributes.length) {
      unwrap(el);
    }
  }
}

/** Wraps `node` in `wrapper` (which takes its place). */
export function wrap(node: Node, wrapper: HTMLElement): HTMLElement {
  node.parentNode!.insertBefore(wrapper, node);
  wrapper.appendChild(node);
  return wrapper;
}

/** Creates an element with the same attributes as `el` but a different tag, moving the children over. */
export function renameElement(el: HTMLElement, tag: string): HTMLElement {
  const out = el.ownerDocument.createElement(tag);
  for (const attr of Array.from(el.attributes)) {
    out.setAttribute(attr.name, attr.value);
  }
  while (el.firstChild) {
    out.appendChild(el.firstChild);
  }
  el.parentNode!.replaceChild(out, el);
  return out;
}

/** Makes an empty block editable (browsers collapse a block with no content to zero height). */
export function fillEmpty(block: HTMLElement): void {
  if (!hasContent(block) && !block.querySelector('br')) {
    block.appendChild(block.ownerDocument.createElement('br'));
  }
}

/**
 * The text of `root` with a line break between blocks and for each <br> (textContent runs the text of two
 * paragraphs together). Editor markers (zero-width spaces) are left out.
 */
export function plainText(root: Node): string {
  let out = '';
  const walk = (node: Node): void => {
    for (let child = node.firstChild; child; child = child.nextSibling) {
      if (isText(child)) {
        out += child.data.replace(new RegExp(ZWSP, 'g'), '');
      } else if (isElement(child)) {
        if (child.tagName === 'BR') {
          out += '\n';
        } else if (isBlock(child)) {
          out += '\n';
          walk(child);
          out += '\n';
        } else {
          walk(child);
        }
      }
    }
  };
  walk(root);
  return out;
}

type WordSegmenter = { segment(text: string): Iterable<{ segment: string; isWordLike?: boolean }> };
let segmenter: WordSegmenter | null | undefined;

/**
 * Number of words in a text. Uses Intl.Segmenter where available, which also counts words in scripts written
 * without spaces (Chinese, Japanese, Thai); otherwise counts runs of letters and digits.
 */
export function countWords(text: string): number {
  if (segmenter === undefined) {
    const Segmenter = (
      Intl as unknown as { Segmenter?: new (locale?: string, options?: { granularity: string }) => WordSegmenter }
    ).Segmenter;
    segmenter = Segmenter ? new Segmenter(undefined, { granularity: 'word' }) : null;
  }
  if (segmenter) {
    // Words joined by a hyphen or an apostrophe ("well-known", "e-mail") count once, as in word processors.
    let n = 0;
    let afterWord = false;
    let joined = false;
    for (const s of segmenter.segment(text)) {
      if (s.isWordLike) {
        if (!joined) {
          n++;
        }
        afterWord = true;
        joined = false;
      } else {
        joined = afterWord && /^[-‐'’]$/.test(s.segment);
        afterWord = false;
      }
    }
    return n;
  }
  return text.match(/[\p{L}\p{N}]+(?:['’\-.][\p{L}\p{N}]+)*/gu)?.length ?? 0;
}

/** Text nodes of `root` in document order. */
export function textNodes(root: Node): Text[] {
  const out: Text[] = [];
  const walker = root.ownerDocument!.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let n = walker.nextNode();
  while (n) {
    out.push(n as Text);
    n = walker.nextNode();
  }
  return out;
}

/** True if `node` lies (at least partly) inside `range`. */
export function rangeIntersects(range: Range, node: Node): boolean {
  try {
    return range.intersectsNode(node);
  } catch {
    return false;
  }
}

/**
 * Splits the text nodes at the range boundaries so the range starts and ends on node edges, and returns
 * the text nodes now fully inside the range (empty ones left out).
 */
export function splitRangeText(range: Range, root: Node): Text[] {
  let { startContainer, startOffset, endContainer, endOffset } = range;
  if (isText(endContainer) && endOffset > 0 && endOffset < endContainer.length) {
    endContainer.splitText(endOffset);
  }
  if (isText(startContainer) && startOffset > 0 && startOffset < startContainer.length) {
    const tail = startContainer.splitText(startOffset);
    if (endContainer === startContainer) {
      endContainer = tail;
      endOffset -= startOffset;
    }
    startContainer = tail;
    startOffset = 0;
  }
  range.setStart(startContainer, startOffset);
  range.setEnd(endContainer, endOffset);
  return textNodes(root).filter((t) => {
    if (!t.data.length || !rangeIntersects(range, t)) {
      return false;
    }
    // Exclude text nodes that only touch the range at an edge.
    if (t === range.startContainer && range.startOffset >= t.length) {
      return false;
    }
    if (t === range.endContainer && range.endOffset === 0) {
      return false;
    }
    return true;
  });
}

/**
 * Splits `ancestor` so that `node` (a descendant) ends up in its own copy of `ancestor`: content before
 * and after `node` goes into clones of `ancestor` placed before and after it. Returns the copy that holds
 * `node` (which is `ancestor` itself).
 */
export function isolate(node: Node, ancestor: HTMLElement): HTMLElement {
  const doc = ancestor.ownerDocument;
  const before = doc.createRange();
  before.setStart(ancestor, 0);
  before.setEndBefore(node);
  const left = before.extractContents();
  if (hasContent(left) || left.querySelector?.('br')) {
    const clone = ancestor.cloneNode(false) as HTMLElement;
    clone.appendChild(left);
    ancestor.parentNode!.insertBefore(clone, ancestor);
  }
  const after = doc.createRange();
  after.setStartAfter(node);
  after.setEnd(ancestor, ancestor.childNodes.length);
  const right = after.extractContents();
  if (hasContent(right) || right.querySelector?.('br')) {
    const clone = ancestor.cloneNode(false) as HTMLElement;
    clone.appendChild(right);
    ancestor.parentNode!.insertBefore(clone, ancestor.nextSibling);
  }
  return ancestor;
}

/** Path of child indexes from `root` to `node`. */
export function nodePath(node: Node, root: Node): number[] | null {
  const path: number[] = [];
  let n: Node | null = node;
  while (n && n !== root) {
    const parent: Node | null = n.parentNode;
    if (!parent) {
      return null;
    }
    path.unshift(Array.prototype.indexOf.call(parent.childNodes, n));
    n = parent;
  }
  return n === root ? path : null;
}

/** The node at `path` below `root`, or null. */
export function nodeAt(root: Node, path: number[]): Node | null {
  let n: Node | null = root;
  for (const i of path) {
    n = n?.childNodes[i] ?? null;
  }
  return n;
}

/**
 * Merges adjacent siblings with the same tag and attributes, and drops empty inline elements.
 * Text nodes are not merged here (callers keep references to them); see `finish` in format.ts.
 */
export function normalizeInline(root: HTMLElement, tags: Set<string>): void {
  for (const el of Array.from(root.querySelectorAll('*')).reverse() as HTMLElement[]) {
    if (!tags.has(el.tagName) || !el.parentNode) {
      continue;
    }
    if (!el.firstChild) {
      el.remove();
      continue;
    }
    const next = el.nextSibling;
    if (isElement(next) && sameElement(el, next)) {
      while (next.firstChild) {
        el.appendChild(next.firstChild);
      }
      next.remove();
    }
  }
}

/** True if both elements have the same tag and the same attributes. */
export function sameElement(a: HTMLElement, b: HTMLElement): boolean {
  if (a.tagName !== b.tagName || a.attributes.length !== b.attributes.length) {
    return false;
  }
  return Array.from(a.attributes).every((attr) => b.getAttribute(attr.name) === attr.value);
}

/** Escapes text for use in HTML. */
export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

/** Creates an element with attributes and children. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number | boolean | null | undefined> = {},
  ...children: Array<Node | string>
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) {
    if (value === false || value === null || value === undefined) {
      continue;
    }
    el.setAttribute(name, value === true ? '' : String(value));
  }
  for (const child of children) {
    el.append(child);
  }
  return el;
}

/** The alignment of an image, video or figure set by `setAlignment`: `left`, `right`, `center` or `''`. */
export function alignmentOf(el: HTMLElement): string {
  if (el.style.float === 'left' || el.style.float === 'right') return el.style.float;
  if (el.tagName === 'FIGURE') return el.style.textAlign === 'center' ? 'center' : '';
  return el.style.display === 'block' ? 'center' : '';
}

/** Floats an image, video or figure left/right, centers it, or (`''`) removes the alignment. */
export function setAlignment(el: HTMLElement, value: string): void {
  for (const prop of ['float', 'display', 'margin', 'margin-left', 'margin-right', 'text-align']) {
    el.style.removeProperty(prop);
  }
  if (value === 'left' || value === 'right') {
    el.style.float = value;
    el.style.margin = value === 'left' ? '0 1em 1em 0' : '0 0 1em 1em';
  } else if (value === 'center') {
    if (el.tagName === 'FIGURE') {
      el.style.textAlign = 'center';
    } else {
      el.style.display = 'block';
      el.style.margin = '0 auto';
    }
  }
  if (!el.getAttribute('style')) el.removeAttribute('style');
}

/** Classes the editor puts on the selected image or video. They are not content. */
const SELECTION_MARKS = ['yahe-img-selected', 'yahe-video-selected'];

/** Removes the selection classes from the elements under `root` (and empty class attributes they leave). */
export function removeSelectionMarks(root: ParentNode): void {
  for (const el of Array.from(root.querySelectorAll(SELECTION_MARKS.map((c) => `.${c}`).join(', ')))) {
    el.classList.remove(...SELECTION_MARKS);
    if (!el.getAttribute('class')) {
      el.removeAttribute('class');
    }
  }
}

/** The inner HTML of `root` without the selection classes. */
export function unmarkedHtml(root: HTMLElement): string {
  if (!root.querySelector(SELECTION_MARKS.map((c) => `.${c}`).join(', '))) {
    return root.innerHTML;
  }
  const clone = root.cloneNode(true) as HTMLElement;
  removeSelectionMarks(clone);
  return clone.innerHTML;
}

/**
 * Sets CSS declarations through the CSSOM, one property at a time. A page whose Content Security Policy forbids
 * style attributes makes Firefox block `setAttribute('style')` and `cssText`, but not `setProperty`.
 */
export function applyCss(style: CSSStyleDeclaration, css: string): void {
  for (const declaration of css.split(';')) {
    const colon = declaration.indexOf(':');
    if (colon < 1) continue;
    const value = declaration.slice(colon + 1).trim();
    const important = /!\s*important$/i.test(value);
    style.setProperty(
      declaration.slice(0, colon).trim(),
      important ? value.replace(/!\s*important$/i, '').trim() : value,
      important ? 'important' : '',
    );
  }
}

/**
 * Sets a style attribute, but only if it changes. Where the page's Content Security Policy makes the browser
 * block the write (Firefox, also in an inert document), the style is set through the CSSOM instead.
 */
export function setStyleAttribute(el: Element, css: string): void {
  if (el.getAttribute('style') === css) return;
  el.setAttribute('style', css);
  const style = (el as HTMLElement).style;
  if (style && css.trim() && !style.length) applyCss(style, css);
}
