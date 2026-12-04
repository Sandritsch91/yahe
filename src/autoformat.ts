/**
 * Typing shortcuts (plugin `autoformat`):
 * - markdownShortcuts: `# ` … `###### ` headings, `- `/`* `/`+ ` bulleted and `1. `/`1) ` numbered lists,
 *   `> ` quote, `---` + Enter horizontal line; `**bold**`, `*italic*`/`_italic_`, `~~strike~~`, `` `code` ``.
 * - linkAutoDetect: URLs (https://…, www.…) and e-mail addresses become links when a space or Enter follows.
 *
 * Every conversion is its own undo step: Ctrl+Z brings back the typed characters.
 */
import { lineOf, setParagraphFormat, toggleList, toggleQuote } from './blocks';
import { insertLink } from './commands';
import { ZWSP, closest, fillEmpty, isText } from './dom';
import { INLINE_FORMATS } from './format';
import { setRange } from './selection';
import { Yahe } from './yahe';

interface BlockShortcut {
  pattern: RegExp;
  plugin: string;
  /** False if the shortcut does not apply here (checked before anything changes). */
  allowed?: (editor: Yahe, match: RegExpMatchArray) => boolean;
  apply: (editor: Yahe, range: Range, match: RegExpMatchArray) => void;
}

const enter = (editor: Yahe): 'p' | 'div' | 'br' => editor.opts.enter;
const NBSP = ' ';

/** Shortcuts typed at the start of a paragraph, applied when the space after them is typed. */
const BLOCK_SHORTCUTS: BlockShortcut[] = [
  {
    pattern: /^(#{1,6})$/,
    plugin: 'paragraphFormat',
    allowed: (editor, m) => `H${m[1].length}` in editor.opts.paragraphFormat,
    apply(editor, range, m) {
      setParagraphFormat(editor.el, range, `H${m[1].length}`, enter(editor));
    },
  },
  {
    pattern: /^[-*+]$/,
    plugin: 'lists',
    apply(editor, range) {
      toggleList(editor.el, range, 'UL', enter(editor));
    },
  },
  {
    pattern: /^1[.)]$/,
    plugin: 'lists',
    apply(editor, range) {
      toggleList(editor.el, range, 'OL', enter(editor));
    },
  },
  {
    pattern: /^>$/,
    plugin: 'quote',
    apply(editor, range) {
      toggleQuote(editor.el, range, enter(editor));
    },
  },
];

/** Inline formats: the closing marker is the character being typed. `format` null means `<code>`. */
const INLINE_SHORTCUTS: Array<{ closing: string; pattern: RegExp; format: string | null }> = [
  // The opening marker must follow a space or the line start and the text must not start or end with a space,
  // so `2*3*4`, `snake_case_name` and `* list` stay as they are.
  { closing: '*', pattern: /(?:^|[\s(])(\*\*)([^*\s](?:[^*]*[^*\s])?)\*$/, format: 'bold' },
  { closing: '*', pattern: /(?:^|[\s(])(\*)([^*\s](?:[^*]*[^*\s])?)$/, format: 'italic' },
  { closing: '_', pattern: /(?:^|[\s(])(__)([^_\s](?:[^_]*[^_\s])?)_$/, format: 'bold' },
  { closing: '_', pattern: /(?:^|[\s(])(_)([^_\s](?:[^_]*[^_\s])?)$/, format: 'italic' },
  { closing: '~', pattern: /(?:^|[\s(])(~~)([^~\s](?:[^~]*[^~\s])?)~$/, format: 'strikeThrough' },
  { closing: '`', pattern: /(?:^|[\s(])(`)([^`]+)$/, format: null },
];

/** A URL or e-mail address at the end of the text, with trailing punctuation left out. */
const URL_AT_END =
  /(?:^|[\s(])((?:https?:\/\/|www\.)[^\s<>"]*[^\s<>".,;:!?)'\]]|[^\s@<>"(]+@[^\s@<>".]+(?:\.[^\s@<>".]+)*\.[a-z]{2,})([.,;:!?)'\]]*)$/i;

/** The caret's text node and the text before the caret in it, or null. */
function textBeforeCaret(range: Range): { node: Text; text: string } | null {
  if (!range.collapsed || !isText(range.startContainer)) {
    return null;
  }
  return { node: range.startContainer, text: range.startContainer.data.slice(0, range.startOffset) };
}

/** Applies a block shortcut when a space is typed after it. Returns true if it did. */
function blockShortcut(editor: Yahe, range: Range): boolean {
  if (enter(editor) === 'br' || !range.collapsed) {
    return false;
  }
  const line = lineOf(range.startContainer, editor.el);
  if (
    !line ||
    !['P', 'DIV'].includes(line.tagName) ||
    closest(line, editor.el, (el) => ['LI', 'TD', 'TH', 'PRE'].includes(el.tagName))
  ) {
    return false;
  }
  const before = editor.el.ownerDocument.createRange();
  before.setStart(line, 0);
  before.setEnd(range.startContainer, range.startOffset);
  const prefix = before.toString().replace(new RegExp(ZWSP, 'g'), '');
  for (const shortcut of BLOCK_SHORTCUTS) {
    const match = prefix.match(shortcut.pattern);
    if (!match || !editor.pluginEnabled(shortcut.plugin) || shortcut.allowed?.(editor, match) === false) {
      continue;
    }
    editor.undo.saveStep();
    before.deleteContents();
    fillEmpty(line);
    const caret = editor.el.ownerDocument.createRange();
    caret.setStart(line, 0);
    caret.collapse(true);
    setRange(caret);
    shortcut.apply(editor, caret, match);
    editor.contentChanged();
    return true;
  }
  return false;
}

/** `---` + Enter in an otherwise empty paragraph: a horizontal line. */
function ruleShortcut(editor: Yahe, range: Range): boolean {
  if (enter(editor) === 'br' || !range.collapsed) {
    return false;
  }
  const line = lineOf(range.startContainer, editor.el);
  if (
    !line ||
    !['P', 'DIV'].includes(line.tagName) ||
    line.parentElement !== editor.el ||
    !/^(-{3,}|\*{3,}|_{3,})$/.test(line.textContent ?? '')
  ) {
    return false;
  }
  editor.undo.saveStep();
  line.textContent = '';
  fillEmpty(line);
  const caret = editor.el.ownerDocument.createRange();
  caret.setStart(line, 0);
  caret.collapse(true);
  setRange(caret);
  editor.commands.exec('insertHR');
  return true;
}

/** Turns `**text*` + `*` (and the other inline markers) into formatted text. Returns true if it did. */
function inlineShortcut(editor: Yahe, range: Range, typed: string): boolean {
  const before = textBeforeCaret(range);
  if (!before || closest(before.node, editor.el, (el) => ['CODE', 'PRE', 'A'].includes(el.tagName))) {
    return false;
  }
  for (const shortcut of INLINE_SHORTCUTS) {
    if (shortcut.closing !== typed) {
      continue;
    }
    const match = before.text.match(shortcut.pattern);
    if (!match || match.index === undefined) {
      continue;
    }
    const [, opening, inner] = match;
    const start = match.index + match[0].indexOf(opening);
    const end = before.text.length;
    editor.undo.saveStep();
    const doc = editor.el.ownerDocument;
    const node = before.node;
    // node: [text before][opening][inner][closing so far][rest]
    const rest = node.splitText(end);
    const marked = node.splitText(start);
    const el = doc.createElement(shortcut.format ? INLINE_FORMATS[shortcut.format].tag : 'code');
    el.textContent = inner;
    marked.replaceWith(el);
    // Continue typing outside the new element.
    const after = doc.createTextNode(ZWSP);
    el.after(after);
    if (!rest.data) {
      rest.remove();
    }
    const caret = doc.createRange();
    caret.setStart(after, 1);
    caret.collapse(true);
    setRange(caret);
    editor.contentChanged();
    return true;
  }
  return false;
}

/** Links the URL or e-mail address before the caret. Returns true if it did. */
function autoLink(editor: Yahe, range: Range): boolean {
  const before = textBeforeCaret(range);
  if (!before || closest(before.node, editor.el, (el) => ['A', 'CODE', 'PRE'].includes(el.tagName))) {
    return false;
  }
  const match = before.text.match(URL_AT_END);
  if (!match || match.index === undefined) {
    return false;
  }
  const url = match[1];
  const end = before.text.length - match[2].length;
  const start = end - url.length;
  const target = editor.el.ownerDocument.createRange();
  target.setStart(before.node, start);
  target.setEnd(before.node, end);
  editor.undo.saveStep();
  const link = insertLink(editor, { href: url }, target);
  if (!link) {
    return false;
  }
  // Put the caret back where it was (after the trailing punctuation, if any).
  const caret = editor.el.ownerDocument.createRange();
  const next = link.nextSibling;
  if (match[2] && isText(next)) {
    caret.setStart(next, Math.min(match[2].length, next.length));
  } else {
    caret.setStartAfter(link);
  }
  caret.collapse(true);
  setRange(caret);
  editor.contentChanged();
  return true;
}

/**
 * Inserts a space at the caret (outside any link that ends there) and puts the caret after it. Like browsers do,
 * a space with nothing after it is a no-break space: a trailing normal space collapses, and the next character
 * typed would end up right after the link. Browsers turn it back into a normal space when typing goes on.
 */
function insertSpaceAtCaret(editor: Yahe): { node: Text; offset: number } | null {
  const range = editor.range();
  const doc = editor.el.ownerDocument;
  const node = range.startContainer;
  const atEnd = isText(node)
    ? range.startOffset === node.length && !node.nextSibling
    : !node.childNodes[range.startOffset];
  const text = atEnd ? NBSP : ' ';
  let inserted: { node: Text; offset: number };
  if (isText(node) && !closest(node, editor.el, (el) => el.tagName === 'A')) {
    inserted = { node, offset: range.startOffset };
    node.insertData(range.startOffset, text);
    range.setStart(node, range.startOffset + 1);
  } else {
    const t = doc.createTextNode(text);
    range.insertNode(t);
    inserted = { node: t, offset: 0 };
    range.setStart(t, 1);
  }
  range.collapse(true);
  setRange(range);
  editor.contentChanged(false);
  return atEnd ? inserted : null;
}

Yahe.registerPlugin('autoformat', (editor) => {
  const markdown = (): boolean => editor.opts.markdownShortcuts;
  const links = (): boolean => editor.opts.linkAutoDetect && editor.pluginEnabled('link');
  let composing = false;
  /** The no-break space inserted after a detected link; a normal space once typing goes on after it. */
  let trailingSpace: { node: Text; offset: number } | null = null;

  const onInput = (): void => {
    const pending = trailingSpace;
    if (!pending || composing) {
      return;
    }
    const { node, offset } = pending;
    if (!node.isConnected || node.data[offset] !== NBSP) {
      trailingSpace = null;
      return;
    }
    const next = node.data[offset + 1];
    if (next !== undefined) {
      trailingSpace = null;
      if (!/\s/.test(next)) {
        // Same length: the caret, further along in this node, stays where it is.
        node.replaceData(offset, 1, ' ');
        editor.contentChanged(false);
      }
    }
  };

  const onBeforeInput = (e: InputEvent): void => {
    if (e.defaultPrevented || composing || e.isComposing || editor.edit.isDisabled() || editor.codeView.isActive()) {
      return;
    }
    const range = editor.range();
    if (e.inputType === 'insertText' && e.data === ' ') {
      if (markdown() && blockShortcut(editor, range)) {
        e.preventDefault();
        return;
      }
      if (links() && autoLink(editor, range)) {
        // The space goes after the link, not into it.
        e.preventDefault();
        trailingSpace = insertSpaceAtCaret(editor);
      }
    } else if (e.inputType === 'insertText' && e.data?.length === 1 && markdown()) {
      if (inlineShortcut(editor, range, e.data)) {
        e.preventDefault();
      }
    } else if (e.inputType === 'insertParagraph' || e.inputType === 'insertLineBreak') {
      // Phone keyboards: Enter arrives here. Link first; the editor then inserts the break.
      if (markdown() && e.inputType === 'insertParagraph' && ruleShortcut(editor, range)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      if (links()) {
        autoLink(editor, range);
      }
    }
  };

  // Enter from a keyboard: keydown handlers run before the editor's own Enter handling.
  // biome-ignore lint/suspicious/noConfusingVoidType: an event handler may return nothing
  const onKeyDown = (e: KeyboardEvent): boolean | void => {
    if (
      e.key !== 'Enter' ||
      e.isComposing ||
      e.keyCode === 229 ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      editor.edit.isDisabled()
    ) {
      return;
    }
    const range = editor.range();
    if (!e.shiftKey && markdown() && ruleShortcut(editor, range)) {
      e.preventDefault();
      return false;
    }
    if (links()) {
      autoLink(editor, editor.range());
    }
  };

  const onCompositionStart = (): void => {
    composing = true;
  };
  const onCompositionEnd = (): void => {
    composing = false;
  };

  // Capture: runs before the editor's own beforeinput handler, which handles Enter.
  editor.el.addEventListener('beforeinput', onBeforeInput, { capture: true });
  editor.el.addEventListener('input', onInput);
  editor.el.addEventListener('compositionstart', onCompositionStart);
  editor.el.addEventListener('compositionend', onCompositionEnd);
  editor.events.on('keydown', onKeyDown);
  return {
    destroy() {
      editor.el.removeEventListener('beforeinput', onBeforeInput, { capture: true });
      editor.el.removeEventListener('input', onInput);
      editor.el.removeEventListener('compositionstart', onCompositionStart);
      editor.el.removeEventListener('compositionend', onCompositionEnd);
    },
  };
});
