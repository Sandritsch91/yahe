import { Yahe } from '../src/index';
import type { YaheOptions } from '../src/options';

const created: Yahe[] = [];

/** Creates an editor on a fresh textarea (or div) with the given content. */
export function make(html = '', options: Partial<YaheOptions> = {}, tag: 'textarea' | 'div' = 'textarea'): Yahe {
  const el = document.createElement(tag);
  if (tag === 'textarea') {
    (el as HTMLTextAreaElement).value = html;
  } else {
    el.innerHTML = html;
  }
  document.body.appendChild(el);
  const editor = new Yahe(el, options);
  created.push(editor);
  return editor;
}

afterEach(() => {
  while (created.length) {
    const e = created.pop()!;
    if (!e.isDestroyed) {
      e.destroy();
    }
    e.source.remove();
  }
  document.body.innerHTML = '';
});

function findText(root: Node, text: string): { node: Text; offset: number } {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let n = walker.nextNode() as Text | null;
  while (n) {
    const i = n.data.indexOf(text);
    if (i >= 0) {
      return { node: n, offset: i };
    }
    n = walker.nextNode() as Text | null;
  }
  throw new Error(`text "${text}" not found`);
}

/** Selects the first occurrence of `text` (within one text node). */
export function select(editor: Yahe, text: string): Range {
  const { node, offset } = findText(editor.el, text);
  const r = document.createRange();
  r.setStart(node, offset);
  r.setEnd(node, offset + text.length);
  editor.el.focus();
  const sel = getSelection()!;
  sel.removeAllRanges();
  sel.addRange(r);
  return r;
}

/** Selects from the start of `from` to the end of `to` (may span nodes). */
export function selectBetween(editor: Yahe, from: string, to: string): Range {
  const a = findText(editor.el, from);
  const b = findText(editor.el, to);
  const r = document.createRange();
  r.setStart(a.node, a.offset);
  r.setEnd(b.node, b.offset + to.length);
  editor.el.focus();
  getSelection()!.removeAllRanges();
  getSelection()!.addRange(r);
  return r;
}

/** Places the caret inside `text`, `at` characters after its start (default: its end). */
export function caret(editor: Yahe, text: string, at = text.length): void {
  const { node, offset } = findText(editor.el, text);
  const r = document.createRange();
  r.setStart(node, offset + at);
  r.collapse(true);
  editor.el.focus();
  getSelection()!.removeAllRanges();
  getSelection()!.addRange(r);
}

/** Places the caret inside an element (start, or end). */
export function caretIn(el: Node, atEnd = false): void {
  const r = document.createRange();
  r.selectNodeContents(el);
  r.collapse(!atEnd);
  getSelection()!.removeAllRanges();
  getSelection()!.addRange(r);
}

/** Types text at the caret the way a browser would (insert + input event). */
export function type(editor: Yahe, text: string): void {
  const sel = getSelection()!;
  const r = sel.getRangeAt(0);
  r.deleteContents();
  const node = r.startContainer;
  if (node.nodeType === Node.TEXT_NODE) {
    (node as Text).insertData(r.startOffset, text);
    r.setStart(node, r.startOffset + text.length);
    r.collapse(true);
  } else {
    const t = document.createTextNode(text);
    r.insertNode(t);
    r.setStart(t, t.length);
    r.collapse(true);
  }
  sel.removeAllRanges();
  sel.addRange(r);
  editor.el.dispatchEvent(new Event('input', { bubbles: true }));
}

/** Dispatches a keydown on the content. Returns the event. */
export function key(editor: Yahe, k: string, mods: Partial<KeyboardEventInit> = {}): KeyboardEvent {
  const e = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...mods });
  editor.el.dispatchEvent(e);
  return e;
}

/** Dispatches a cancelable beforeinput on the content. Returns the event. */
export function beforeInput(editor: Yahe, inputType: string, init: Partial<InputEventInit> = {}): InputEvent {
  const e = new InputEvent('beforeinput', { inputType, bubbles: true, cancelable: true, ...init });
  editor.el.dispatchEvent(e);
  return e;
}

/** A toolbar (or popup) button of a command. */
export function button(editor: Yahe, cmd: string): HTMLButtonElement {
  const b = editor.box.querySelector<HTMLButtonElement>(`.yahe-btn[data-cmd="${cmd}"]`);
  if (!b) {
    throw new Error(`no button ${cmd}`);
  }
  return b;
}

/** The open menu/popup element. */
export function menu(editor: Yahe): HTMLElement {
  const m = editor.box.querySelector<HTMLElement>('.yahe-popup--menu');
  if (!m) {
    throw new Error('no menu open');
  }
  return m;
}

/** Fires a paste event with clipboard data. */
export function paste(editor: Yahe, data: Record<string, string>, files: File[] = []): Event {
  const e = new Event('paste', { bubbles: true, cancelable: true });
  Object.defineProperty(e, 'clipboardData', {
    value: { getData: (t: string) => data[t] ?? '', files },
  });
  editor.el.dispatchEvent(e);
  return e;
}

export const tick = (ms = 0): Promise<void> => new Promise((r) => setTimeout(r, ms));
