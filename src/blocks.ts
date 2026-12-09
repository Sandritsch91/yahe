/**
 * Block commands: paragraph format, lists, indent/outdent, alignment, block quotes, Enter handling.
 */
import {
  BLOCK_TAGS,
  ZWSP,
  closest,
  closestBlock,
  fillEmpty,
  hasContent,
  isBlock,
  isElement,
  isText,
  renameElement,
  unwrap,
} from './dom';
import { caretInto, setCaret } from './selection';
import type { EnterMode } from './options';

/** Text blocks a command acts on. */
const LINE_TAGS = new Set([
  'P',
  'DIV',
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6',
  'PRE',
  'LI',
  'TD',
  'TH',
  'BLOCKQUOTE',
  'DT',
  'DD',
  'ADDRESS',
]);
const CONTAINER_TAGS = new Set(['UL', 'OL', 'TABLE', 'TBODY', 'THEAD', 'TFOOT', 'TR', 'BLOCKQUOTE']);

/** The block a node belongs to, for line-level commands. Text directly in root yields null. */
export function lineOf(node: Node, root: HTMLElement): HTMLElement | null {
  return closest(
    node,
    root,
    (el) =>
      LINE_TAGS.has(el.tagName) &&
      !(el.tagName === 'BLOCKQUOTE' && hasBlockChild(el)) &&
      !(['LI', 'TD', 'TH'].includes(el.tagName) && hasBlockChild(el)),
  );
}

function hasBlockChild(el: HTMLElement): boolean {
  return Array.from(el.children).some((c) => isBlock(c) && !['UL', 'OL'].includes(c.tagName));
}

/**
 * Wraps inline content lying directly in `root` (or a container such as a list item with block children)
 * into blocks of `tag`, so every line is a block. Runs between <br>s become separate blocks if `splitBr`.
 */
export function wrapLooseInline(root: HTMLElement, tag: string): void {
  let run: Node[] = [];
  const flush = (before: Node | null): void => {
    if (run.length && run.some((n) => hasContent(n) || (isElement(n) && n.tagName === 'BR'))) {
      const block = root.ownerDocument.createElement(tag);
      root.insertBefore(block, before);
      for (const n of run) {
        block.appendChild(n);
      }
      // A trailing <br> in a block is only a placeholder.
      if (
        block.lastChild &&
        isElement(block.lastChild) &&
        block.lastChild.tagName === 'BR' &&
        block.childNodes.length > 1
      ) {
        block.lastChild.remove();
      }
      fillEmpty(block);
    } else {
      for (const n of run) {
        if (isText(n)) {
          n.remove();
        }
      }
    }
    run = [];
  };
  for (const node of Array.from(root.childNodes)) {
    if (isBlock(node)) {
      flush(node);
    } else {
      run.push(node);
    }
  }
  flush(null);
}

/** The lines touched by a range, in document order. Inline content in root is wrapped first (unless br mode). */
export function selectedLines(root: HTMLElement, range: Range, defaultTag: string): HTMLElement[] {
  if (Array.from(root.childNodes).some((n) => !isBlock(n) && (hasContent(n) || (isElement(n) && n.tagName === 'BR')))) {
    wrapLooseInline(root, defaultTag);
  }
  const start =
    lineOf(
      range.startContainer.nodeType === Node.ELEMENT_NODE && range.startContainer.childNodes[range.startOffset]
        ? range.startContainer.childNodes[range.startOffset]
        : range.startContainer,
      root,
    ) ?? lineOf(range.startContainer, root);
  const lines: HTMLElement[] = [];
  const all = Array.from(root.querySelectorAll('*')).filter((el) => lineOf(el, root) === el) as HTMLElement[];
  for (const el of all) {
    if (range.intersectsNode(el) && ownContentSelected(el, range, root)) {
      // A range ending at offset 0 of a line does not select that line.
      if (
        !range.collapsed &&
        range.endContainer !== root &&
        el.contains(range.endContainer) &&
        range.endOffset === 0 &&
        !el.contains(range.startContainer) &&
        isAtStart(el, range.endContainer)
      ) {
        continue;
      }
      lines.push(el);
    }
  }
  if (!lines.length && start) {
    lines.push(start);
  }
  return lines;
}

/**
 * True if the range touches the line's own content, not only a nested line inside it (a list item whose
 * nested list holds the caret is not itself selected).
 */
function ownContentSelected(el: HTMLElement, range: Range, root: HTMLElement): boolean {
  const own = Array.from(el.childNodes).filter(
    (c) => !(isElement(c) && (['UL', 'OL'].includes(c.tagName) || (lineOf(c, root) !== el && isBlock(c)))),
  );
  if (!own.length) {
    return true;
  }
  if (own.some((c) => range.intersectsNode(c))) {
    return true;
  }
  // A caret between the line's own children (e.g. at offset 0 of an empty item).
  return (
    range.collapsed && range.startContainer === el && !el.childNodes[range.startOffset]?.nodeName.match(/^(UL|OL)$/)
  );
}

/** Remembers the range boundaries so the selection can be put back after blocks were moved around. */
function keepSelection(range: Range): () => void {
  const { startContainer, startOffset, endContainer, endOffset } = range;
  return () => {
    if (!startContainer.isConnected || !endContainer.isConnected) {
      return;
    }
    const r = startContainer.ownerDocument!.createRange();
    try {
      r.setStart(startContainer, startOffset);
      r.setEnd(endContainer, endOffset);
    } catch {
      return;
    }
    const sel = startContainer.ownerDocument!.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(r);
  };
}

function isAtStart(block: HTMLElement, node: Node): boolean {
  let n: Node | null = node;
  while (n && n !== block) {
    if (n.previousSibling && hasContent(n.previousSibling)) {
      return false;
    }
    n = n.parentNode;
  }
  return true;
}

/** Changes the selected lines to `tag` (`N` or the default tag for normal paragraphs). */
export function setParagraphFormat(root: HTMLElement, range: Range, tag: string, enter: EnterMode): HTMLElement[] {
  const defaultTag = enter === 'div' ? 'DIV' : 'P';
  const target = tag.toUpperCase() === 'N' ? defaultTag : tag.toUpperCase();
  const lines = selectedLines(root, range, defaultTag);
  const out: HTMLElement[] = [];
  for (const line of lines) {
    if (['LI', 'TD', 'TH', 'DT', 'DD'].includes(line.tagName)) {
      // Format inside the cell/item: wrap its inline content.
      if (target === defaultTag) {
        const inner = Array.from(line.children).find((c) => /^(H[1-6]|PRE|P|DIV)$/.test(c.tagName)) as
          | HTMLElement
          | undefined;
        if (inner) {
          unwrap(inner);
        }
        out.push(line);
        continue;
      }
      const block = line.ownerDocument.createElement(target);
      for (const child of Array.from(line.childNodes)) {
        if (!(isElement(child) && ['UL', 'OL'].includes(child.tagName))) {
          block.appendChild(child);
        }
      }
      line.insertBefore(block, line.firstChild);
      fillEmpty(block);
      out.push(block);
      continue;
    }
    if (line.tagName === target) {
      out.push(line);
      continue;
    }
    const holder = line.parentElement;
    if (
      target === defaultTag &&
      holder &&
      ['LI', 'TD', 'TH'].includes(holder.tagName) &&
      Array.from(holder.children).filter((c) => !['UL', 'OL'].includes(c.tagName)).length === 1
    ) {
      // The only block of a list item or cell: "normal" means plain content again.
      unwrap(line);
      out.push(holder);
      continue;
    }
    if (line.tagName === 'PRE') {
      // Line breaks of preformatted text become <br>s.
      for (const t of Array.from(line.childNodes).filter(isText)) {
        const parts = t.data.split('\n');
        if (parts.length > 1) {
          const frag = line.ownerDocument.createDocumentFragment();
          parts.forEach((p, i) => {
            if (i) {
              frag.appendChild(line.ownerDocument.createElement('br'));
            }
            frag.appendChild(line.ownerDocument.createTextNode(p));
          });
          t.replaceWith(frag);
        }
      }
    }
    if (target === 'PRE') {
      for (const br of Array.from(line.querySelectorAll('br'))) {
        if (br !== line.lastChild) {
          br.replaceWith(line.ownerDocument.createTextNode('\n'));
        }
      }
    }
    out.push(renameElement(line, target));
  }
  if (out.length) {
    selectLines(out);
  }
  return out;
}

/** Selects the content of a sequence of blocks. */
function selectLines(lines: HTMLElement[]): void {
  const range = lines[0].ownerDocument.createRange();
  range.setStart(lines[0], 0);
  const last = lines[lines.length - 1];
  range.setEnd(last, last.childNodes.length);
  const sel = lines[0].ownerDocument.getSelection();
  sel?.removeAllRanges();
  sel?.addRange(range);
}

/** The paragraph format tag of the line at the start of the range (e.g. `H1`), or `N` for normal. */
export function paragraphFormatAt(root: HTMLElement, range: Range): string {
  const line = lineOf(range.startContainer, root);
  if (!line) {
    return 'N';
  }
  if (['LI', 'TD', 'TH'].includes(line.tagName)) {
    return 'N';
  }
  const inner = closest(range.startContainer, root, (el) => /^(H[1-6]|PRE)$/.test(el.tagName));
  if (inner) {
    return inner.tagName;
  }
  return ['P', 'DIV'].includes(line.tagName) ? 'N' : line.tagName;
}

/** The list type (`UL`/`OL`) around the start of the range, or null. */
export function listTypeAt(root: HTMLElement, range: Range): string | null {
  const li = closest(range.startContainer, root, (el) => el.tagName === 'LI');
  return li?.parentElement && ['UL', 'OL'].includes(li.parentElement.tagName) ? li.parentElement.tagName : null;
}

/** Toggles a list (`UL` or `OL`) for the selected lines. */
export function toggleList(root: HTMLElement, range: Range, type: 'UL' | 'OL', enter: EnterMode): void {
  const defaultTag = enter === 'div' ? 'DIV' : 'P';
  const lines = selectedLines(root, range, defaultTag);
  const items = lines.map((l) => (l.tagName === 'LI' ? l : (closest(l, root, (el) => el.tagName === 'LI') ?? l)));
  const unique = items.filter((el, i) => items.indexOf(el) === i);
  const allInType = unique.every((el) => el.tagName === 'LI' && el.parentElement?.tagName === type);
  if (allInType) {
    removeList(root, unique, defaultTag, enter);
    return;
  }
  const doc = root.ownerDocument;
  // Items already in a list of the other type: change the list type.
  const changed = new Set<HTMLElement>();
  for (const el of unique) {
    if (
      el.tagName === 'LI' &&
      el.parentElement &&
      el.parentElement.tagName !== type &&
      !changed.has(el.parentElement)
    ) {
      changed.add(renameElement(el.parentElement, type));
    }
  }
  // Other lines: group consecutive siblings into new lists.
  let list: HTMLElement | null = null;
  let firstLi: HTMLElement | null = null;
  let lastLi: HTMLElement | null = null;
  for (const el of unique) {
    if (el.tagName === 'LI') {
      firstLi ??= el;
      lastLi = el;
      list = null;
      continue;
    }
    const block = el;
    if (['TD', 'TH'].includes(block.tagName)) {
      // Inside a table cell: the list goes inside the cell.
      const ul = doc.createElement(type);
      const li = doc.createElement('li');
      while (block.firstChild) {
        li.appendChild(block.firstChild);
      }
      fillEmpty(li);
      ul.appendChild(li);
      block.appendChild(ul);
      firstLi ??= li;
      lastLi = li;
      continue;
    }
    const li = doc.createElement('li');
    while (block.firstChild) {
      li.appendChild(block.firstChild);
    }
    const style = block.getAttribute('style');
    if (style && /text-align/.test(style)) {
      li.style.textAlign = block.style.textAlign;
    }
    fillEmpty(li);
    if (list && list.nextSibling === block) {
      list.appendChild(li);
      block.remove();
    } else {
      const prev: Element | null = block.previousElementSibling;
      if (isElement(prev) && prev.tagName === type) {
        list = prev as HTMLElement;
        list.appendChild(li);
        block.remove();
      } else {
        list = doc.createElement(type);
        list.appendChild(li);
        block.replaceWith(list);
      }
    }
    // Merge with a following list of the same type.
    const next: Element | null = list.nextElementSibling;
    if (next && next.tagName === type && next !== list) {
      while (next.firstChild) {
        list.appendChild(next.firstChild);
      }
      next.remove();
    }
    firstLi ??= li;
    lastLi = li;
  }
  if (firstLi && lastLi) {
    const r = doc.createRange();
    r.setStart(firstLi, 0);
    r.setEnd(lastLi, lastLi.childNodes.length);
    const sel = doc.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(r);
  }
}

/** Turns list items back into paragraphs, splitting their list. */
function removeList(root: HTMLElement, items: HTMLElement[], defaultTag: string, enter: EnterMode): void {
  const doc = root.ownerDocument;
  const blocks: Node[] = [];
  for (const li of items) {
    const list = li.parentElement!;
    // Split the list: items after li go to a new list after it.
    const after = Array.from(list.children).slice(Array.from(list.children).indexOf(li) + 1);
    let tail: HTMLElement | null = null;
    if (after.length) {
      tail = list.cloneNode(false) as HTMLElement;
      for (const a of after) {
        tail.appendChild(a);
      }
      list.after(tail);
    }
    const nested = Array.from(li.children).filter((c) => ['UL', 'OL'].includes(c.tagName));
    let replacement: Node[];
    if (enter === 'br' && !closest(list, root, (el) => el.tagName === 'LI')) {
      const frag: Node[] = Array.from(li.childNodes).filter((n) => !nested.includes(n as Element));
      frag.push(doc.createElement('br'));
      replacement = frag;
    } else {
      const block = doc.createElement(closest(list, root, (el) => el.tagName === 'LI') ? 'li' : defaultTag);
      for (const child of Array.from(li.childNodes)) {
        if (!nested.includes(child as Element)) {
          block.appendChild(child);
        }
      }
      if (li.style.textAlign) {
        block.style.textAlign = li.style.textAlign;
      }
      fillEmpty(block);
      replacement = [block];
    }
    const parentLi = closest(list, root, (el) => el.tagName === 'LI');
    if (parentLi) {
      // A nested item moves up one level, after the parent item.
      const block = replacement[0] as HTMLElement;
      parentLi.after(block);
      for (const n of nested) {
        block.appendChild(n);
      }
      if (tail) {
        block.appendChild(tail);
      }
    } else {
      list.after(...replacement, ...nested);
    }
    li.remove();
    if (!list.children.length) {
      list.remove();
    }
    blocks.push(...replacement);
  }
  const first = blocks[0];
  const last = blocks[blocks.length - 1];
  if (first) {
    const r = doc.createRange();
    r.setStartBefore(first);
    r.setEndAfter(last);
    if (isElement(first) && first.tagName !== 'BR') {
      r.setStart(first, 0);
    }
    if (isElement(last) && last.tagName !== 'BR') {
      r.setEnd(last, last.childNodes.length);
    }
    const sel = doc.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(r);
  }
}

/** Indents the selected lines: list items become nested, other blocks get a left margin. */
export function indent(root: HTMLElement, range: Range, step: number, enter: EnterMode, outdentDir = false): void {
  const defaultTag = enter === 'div' ? 'DIV' : 'P';
  const restore = keepSelection(range);
  const lines = selectedLines(root, range, defaultTag);
  const done = new Set<HTMLElement>();
  for (const line of lines) {
    const li = line.tagName === 'LI' ? line : closest(line, root, (el) => el.tagName === 'LI');
    if (li) {
      if (done.has(li)) {
        continue;
      }
      done.add(li);
      if (outdentDir) {
        outdentItem(root, li, defaultTag);
      } else {
        indentItem(li);
      }
      continue;
    }
    if (['TD', 'TH'].includes(line.tagName)) {
      continue;
    }
    const prop = isRtl(line) ? 'marginRight' : 'marginLeft';
    const current = parseInt(line.style[prop] || '0', 10) || 0;
    const next = Math.max(0, current + (outdentDir ? -step : step));
    line.style[prop] = next ? `${next}px` : '';
    if (!line.getAttribute('style')) {
      line.removeAttribute('style');
    }
  }
  restore();
}

function isRtl(el: HTMLElement): boolean {
  return el.closest('[dir]')?.getAttribute('dir') === 'rtl';
}

function indentItem(li: HTMLElement): void {
  const prev = li.previousElementSibling as HTMLElement | null;
  if (prev?.tagName !== 'LI') {
    return; // the first item cannot be indented
  }
  const type = li.parentElement!.tagName;
  let sub = Array.from(prev.children)
    .reverse()
    .find((c) => c.tagName === type) as HTMLElement | undefined;
  if (!sub || sub !== prev.lastElementChild) {
    sub = li.ownerDocument.createElement(type.toLowerCase());
    prev.appendChild(sub);
  }
  sub.appendChild(li);
  // Children of li's own nested list of the same type stay attached.
  const own = Array.from(li.children).find((c) => c.tagName === type) as HTMLElement | undefined;
  if (own && own === li.lastElementChild) {
    while (own.firstChild) {
      sub.appendChild(own.firstChild);
    }
    own.remove();
  }
}

/** Moves a list item one level up; returns the element now holding its content. */
function outdentItem(root: HTMLElement, li: HTMLElement, defaultTag: string): HTMLElement {
  const list = li.parentElement!;
  const parentLi = closest(list, root, (el) => el.tagName === 'LI');
  // Following siblings become children of li.
  const after = Array.from(list.children).slice(Array.from(list.children).indexOf(li) + 1);
  if (after.length) {
    const sub = list.cloneNode(false) as HTMLElement;
    for (const a of after) {
      sub.appendChild(a);
    }
    li.appendChild(sub);
  }
  let out = li;
  if (parentLi) {
    parentLi.after(li);
  } else {
    const block = li.ownerDocument.createElement(defaultTag);
    const nested: Element[] = [];
    for (const child of Array.from(li.childNodes)) {
      if (isElement(child) && ['UL', 'OL'].includes(child.tagName)) {
        nested.push(child);
      } else {
        block.appendChild(child);
      }
    }
    fillEmpty(block);
    list.after(block, ...nested);
    li.remove();
    out = block;
  }
  if (!list.children.length) {
    list.remove();
  }
  return out;
}

/** Sets text-align on the selected lines (`left` removes it in LTR text). */
export function align(root: HTMLElement, range: Range, value: string, enter: EnterMode): void {
  const lines = selectedLines(root, range, enter === 'div' ? 'DIV' : 'P');
  for (const line of lines) {
    const natural = isRtl(line) ? 'right' : 'left';
    line.style.textAlign = value === natural ? '' : value;
    if (!line.getAttribute('style')) {
      line.removeAttribute('style');
    }
  }
}

/** The alignment of the line at the start of the range. */
export function alignAt(root: HTMLElement, range: Range): string {
  const line = lineOf(range.startContainer, root);
  const aligned = line && closest(line, root, (el) => !!el.style.textAlign);
  return aligned ? aligned.style.textAlign : 'left';
}

/** Wraps the selected lines in a <blockquote>, or unwraps them if they are all quoted. */
export function toggleQuote(root: HTMLElement, range: Range, enter: EnterMode): void {
  const defaultTag = enter === 'div' ? 'DIV' : 'P';
  const restore = keepSelection(range);
  const lines = selectedLines(root, range, defaultTag);
  const quotes = lines.map((l) => closest(l, root, (el) => el.tagName === 'BLOCKQUOTE'));
  if (quotes.length && quotes.every(Boolean)) {
    for (const q of new Set(quotes)) {
      if (q?.isConnected) {
        if (!hasBlockChild(q)) {
          renameElement(q, defaultTag);
        } else {
          unwrap(q);
        }
      }
    }
  } else {
    // Wrap the top-level blocks (children of root, or of a cell) that contain the lines.
    const tops: HTMLElement[] = [];
    for (const line of lines) {
      let top: HTMLElement = line;
      while (
        top.parentElement &&
        top.parentElement !== root &&
        !['TD', 'TH', 'LI'].includes(top.parentElement.tagName)
      ) {
        top = top.parentElement;
      }
      if (line.tagName === 'LI' || ['TD', 'TH'].includes(line.tagName)) {
        top =
          line.tagName === 'LI'
            ? (closest(line, root, (el) => ['UL', 'OL'].includes(el.tagName) && el.parentElement === root) ?? top)
            : line;
      }
      if (!tops.includes(top)) {
        tops.push(top);
      }
    }
    let quote: HTMLElement | null = null;
    for (const top of tops) {
      if (['TD', 'TH'].includes(top.tagName)) {
        const q = root.ownerDocument.createElement('blockquote');
        while (top.firstChild) {
          q.appendChild(top.firstChild);
        }
        top.appendChild(q);
        continue;
      }
      if (quote && quote.nextSibling === top) {
        quote.appendChild(top);
      } else {
        quote = root.ownerDocument.createElement('blockquote');
        top.before(quote);
        quote.appendChild(top);
      }
    }
  }
  restore();
}

/** True if the start of the range is inside a <blockquote>. */
export function inQuote(root: HTMLElement, range: Range): boolean {
  return !!closest(range.startContainer, root, (el) => el.tagName === 'BLOCKQUOTE');
}

/**
 * Moves a collapsed range at the start or end of a link to just outside it, so a new line does not
 * become part of the link.
 */
function leaveLinkEdge(root: HTMLElement, range: Range): void {
  const a = closest(range.startContainer, root, (el) => el.tagName === 'A');
  if (!a || !range.collapsed) {
    return;
  }
  const side = root.ownerDocument.createRange();
  side.setStart(range.startContainer, range.startOffset);
  side.setEnd(a, a.childNodes.length);
  if (!hasContent(side.cloneContents())) {
    range.setStartAfter(a);
    range.collapse(true);
    return;
  }
  side.setStart(a, 0);
  side.setEnd(range.startContainer, range.startOffset);
  if (!hasContent(side.cloneContents())) {
    range.setStartBefore(a);
    range.collapse(true);
  }
}

/** Inserts a <br> at the caret (Shift+Enter, or Enter in br mode). */
export function insertLineBreak(root: HTMLElement, range: Range): void {
  range.deleteContents();
  const doc = root.ownerDocument;
  leaveLinkEdge(root, range);
  const br = doc.createElement('br');
  range.insertNode(br);
  // A <br> at the very end of a block renders no new line; add a second one as placeholder.
  const block = closestBlock(br, root) ?? root;
  let n: Node | null = br;
  let atEnd = true;
  while (n && n !== block) {
    let s = n.nextSibling;
    while (s && isText(s) && !s.data.length) {
      s = s.nextSibling;
    }
    if (s) {
      atEnd = false;
      break;
    }
    n = n.parentNode;
  }
  if (atEnd) {
    br.after(doc.createElement('br'));
  }
  const parent = br.parentNode!;
  setCaret(parent, Array.prototype.indexOf.call(parent.childNodes, br) + 1);
}

/**
 * Handles Enter: splits the current block in two. Empty list items leave the list, headings continue
 * with a normal paragraph, pre inserts a newline, table cells get a <br>.
 * Returns false if the browser should handle the key.
 */
export function splitBlock(root: HTMLElement, range: Range, enter: EnterMode): boolean {
  const doc = root.ownerDocument;
  const defaultTag = enter === 'div' ? 'DIV' : 'P';
  range.deleteContents();
  const caption = closest(range.startContainer, root, (el) => el.tagName === 'FIGCAPTION');
  if (caption) {
    // Enter at the end of an image caption continues after the figure; inside it, it breaks the line.
    const tail = doc.createRange();
    tail.setStart(range.startContainer, range.startOffset);
    tail.setEnd(caption, caption.childNodes.length);
    if (hasContent(tail.cloneContents())) {
      insertLineBreak(root, range);
      return true;
    }
    const p = doc.createElement(defaultTag);
    p.appendChild(doc.createElement('br'));
    (caption.parentElement ?? caption).after(p);
    caretInto(p);
    return true;
  }
  let block = lineOf(range.startContainer, root);
  if (!block) {
    wrapLooseInline(root, defaultTag);
    block = lineOf(range.startContainer, root);
    if (!block) {
      // Caret directly in root (empty editor).
      const p = doc.createElement(defaultTag);
      p.appendChild(doc.createElement('br'));
      range.insertNode(p);
      const p2 = p.cloneNode(true) as HTMLElement;
      p.after(p2);
      caretInto(p2);
      return true;
    }
  }
  if (block.tagName === 'PRE') {
    const text = doc.createTextNode('\n');
    range.insertNode(text);
    // A trailing newline needs a second one to be visible.
    if (!text.nextSibling && text.parentNode === block) {
      block.appendChild(doc.createTextNode('\n'));
    }
    setCaret(text, 1);
    return true;
  }
  if (['TD', 'TH', 'DT', 'DD'].includes(block.tagName)) {
    insertLineBreak(root, range);
    return true;
  }
  if (block.tagName === 'LI' && !hasContent(textOnly(block))) {
    // Enter on an empty item leaves the list (or moves up one level).
    caretInto(outdentItem(root, block, defaultTag));
    return true;
  }
  // Split: everything from the caret to the end of the block moves to a new block.
  const tail = doc.createRange();
  tail.setStart(range.startContainer, range.startOffset);
  tail.setEnd(block, block.childNodes.length);
  const frag = tail.extractContents();
  const nestedLists = Array.from(frag.childNodes).filter((n) => isElement(n) && ['UL', 'OL'].includes(n.tagName));
  let newTag = block.tagName;
  if (/^H[1-6]$/.test(newTag) && !hasContent(frag)) {
    newTag = defaultTag;
  }
  const next = doc.createElement(newTag);
  if (newTag === block.tagName) {
    for (const attr of Array.from(block.attributes)) {
      if (attr.name !== 'id') {
        next.setAttribute(attr.name, attr.value);
      }
    }
  }
  next.appendChild(frag);
  for (const list of nestedLists) {
    next.appendChild(list);
  }
  cleanEmptyInline(block);
  fillEmpty(block);
  block.after(next);
  // Typing continues with the formatting at the caret (bold stays bold on the new line).
  const carry = !hasContent(next) ? deepestInline(next) : null;
  if (carry) {
    for (const br of Array.from(next.querySelectorAll('br'))) {
      br.remove();
    }
    const text = doc.createTextNode(ZWSP);
    carry.appendChild(text);
    setCaret(text, 1);
    return true;
  }
  cleanEmptyInline(next);
  fillEmpty(next);
  caretInto(next);
  return true;
}

function textOnly(li: HTMLElement): Node {
  const clone = li.cloneNode(true) as HTMLElement;
  for (const list of Array.from(clone.querySelectorAll('ul,ol'))) {
    list.remove();
  }
  return clone;
}

/** The innermost formatting element of an empty block's first inline chain (`<p><strong><em>` → em). */
function deepestInline(block: HTMLElement): HTMLElement | null {
  let el: Element | null = block.firstElementChild;
  let found: HTMLElement | null = null;
  while (el && FORMAT_CHAIN.has(el.tagName)) {
    found = el as HTMLElement;
    el = el.firstElementChild;
  }
  return found;
}

const FORMAT_CHAIN = new Set([
  'STRONG',
  'B',
  'EM',
  'I',
  'U',
  'S',
  'STRIKE',
  'DEL',
  'SUB',
  'SUP',
  'SPAN',
  'MARK',
  'CODE',
  'SMALL',
]);

/** Removes empty inline elements left after splitting (keeps the first-level <br>). */
function cleanEmptyInline(block: HTMLElement): void {
  for (const el of Array.from(block.querySelectorAll('*')).reverse() as HTMLElement[]) {
    if (
      !BLOCK_TAGS.has(el.tagName) &&
      !['BR', 'IMG'].includes(el.tagName) &&
      !hasContent(el) &&
      !el.querySelector('br,img')
    ) {
      el.remove();
    }
  }
}

/** Normalises the editing root: inline content in root gets wrapped in blocks (not in br mode). */
export function normalizeRoot(root: HTMLElement, enter: EnterMode): void {
  if (enter === 'br') {
    return;
  }
  wrapLooseInline(root, enter === 'div' ? 'div' : 'p');
}

export { CONTAINER_TAGS };

/**
 * Backspace/Delete around an image caption, which the browser would merge with the image or the next block.
 * Returns true if the key was handled (the caller cancels it): at the edges of a caption nothing happens; in an
 * empty block right after a figure, Backspace removes the block and moves into the caption.
 */
export function figureDelete(root: HTMLElement, range: Range, backward: boolean, beforeChange?: () => void): boolean {
  if (!range.collapsed) {
    return false;
  }
  const doc = root.ownerDocument;
  const edge = (el: HTMLElement): boolean => {
    const r = doc.createRange();
    if (backward) {
      r.setStart(el, 0);
      r.setEnd(range.startContainer, range.startOffset);
    } else {
      r.setStart(range.startContainer, range.startOffset);
      r.setEnd(el, el.childNodes.length);
    }
    return !hasContent(r.cloneContents());
  };
  const caption = closest(range.startContainer, root, (el) => el.tagName === 'FIGCAPTION');
  if (caption) {
    return edge(caption);
  }
  const block = closestBlock(range.startContainer, root);
  if (!block || !edge(block)) {
    return false;
  }
  const neighbour = backward ? block.previousElementSibling : block.nextElementSibling;
  const figCaption =
    neighbour?.tagName === 'FIGURE' ? neighbour.querySelector<HTMLElement>(':scope > figcaption') : null;
  if (!figCaption) {
    return false;
  }
  // The caption is never merged with the block. An empty block goes; Backspace moves to the end of the caption,
  // where a merge would have left the caret.
  if (!hasContent(block)) {
    beforeChange?.();
    block.remove();
    caretInto(figCaption, backward);
  } else if (backward) {
    caretInto(figCaption, true);
  }
  return true;
}
