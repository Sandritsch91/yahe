/**
 * Find and replace (command `findReplace`, plugin `findReplace`, Ctrl+F).
 *
 * Matches are found per block (a match never spans two paragraphs) but may span inline markup
 * (`bo<strong>ld</strong>`). They are highlighted with the CSS Custom Highlight API, which does not touch the
 * content's DOM; in browsers without it, the current match is still scrolled into view.
 */
import { lineOf } from './blocks';
import { h, isBlock, isText } from './dom';
import { setRange } from './selection';
import { Yahe } from './yahe';

export interface FindOptions {
  /** Match upper and lower case exactly. Default: false. */
  matchCase?: boolean;
  /** Only whole words. Default: false. */
  wholeWord?: boolean;
}

const WORD_CHAR = /[\p{L}\p{N}_]/u;
const VOID_TAGS = new Set(['BR', 'IMG', 'HR', 'COL', 'WBR']);
const VOID_SELECTOR = 'br,img,hr,col,wbr';

/** Ranges of every occurrence of `query` in `root`, in document order. */
export function findMatches(root: HTMLElement, query: string, options: FindOptions = {}): Range[] {
  if (!query) {
    return [];
  }
  const doc = root.ownerDocument;
  const out: Range[] = [];
  // Consecutive text nodes of the same block, searched as one string.
  let group: Array<{ node: Text; start: number }> = [];
  let text = '';
  let block: Node | null | undefined;
  const flush = (): void => {
    if (!group.length) {
      return;
    }
    const fold = (s: string): string => (options.matchCase ? s : s.toLowerCase());
    // Lower-casing can change the length of some strings ("İ"): fall back to an exact search then.
    const folded = fold(text);
    const hay = folded.length === text.length ? folded : text;
    const needle = folded.length === text.length ? fold(query) : query;
    const at = (index: number, end: boolean): [Text, number] => {
      for (let i = group.length - 1; i >= 0; i--) {
        const g = group[i];
        if (end ? index > g.start : index >= g.start) {
          return [g.node, index - g.start];
        }
      }
      return [group[0].node, 0];
    };
    for (let i = hay.indexOf(needle); i >= 0; i = hay.indexOf(needle, i + needle.length)) {
      const end = i + needle.length;
      if (options.wholeWord && (WORD_CHAR.test(text[i - 1] ?? '') || WORD_CHAR.test(text[end] ?? ''))) {
        continue;
      }
      const range = doc.createRange();
      range.setStart(...at(i, false));
      range.setEnd(...at(end, true));
      out.push(range);
    }
    group = [];
    text = '';
  };
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const node = n as Text;
    const line = lineOf(node, root);
    if (line !== block) {
      flush();
      block = line;
    }
    group.push({ node, start: text.length });
    text += node.data;
  }
  flush();
  return out;
}

/** Replaces the text of a range, keeping the formatting where the range starts. */
export function replaceRange(range: Range, text: string): void {
  const common = range.commonAncestorContainer;
  const scope = isText(common) ? common.parentElement : (common as Element);
  range.deleteContents();
  // A match that spanned formatting leaves empty inline elements behind (`<strong></strong>`).
  if (scope) {
    for (const el of Array.from(scope.querySelectorAll('*')).reverse()) {
      if (!isBlock(el) && !VOID_TAGS.has(el.tagName) && !el.textContent && !el.querySelector(VOID_SELECTOR)) {
        el.remove();
      }
    }
  }
  const node = range.startContainer;
  if (isText(node)) {
    node.insertData(range.startOffset, text);
    range.setEnd(node, range.startOffset + text.length);
  } else if (text) {
    const t = node.ownerDocument!.createTextNode(text);
    range.insertNode(t);
    range.selectNode(t);
  }
}

// ------------------------------------------------------------------ highlights

type HighlightCtor = new (...ranges: Range[]) => unknown;
interface HighlightRegistry {
  set(name: string, highlight: unknown): void;
  delete(name: string): void;
}

function highlights(): { registry: HighlightRegistry; Highlight: HighlightCtor } | null {
  const css = (globalThis as { CSS?: { highlights?: HighlightRegistry } }).CSS;
  const Highlight = (globalThis as { Highlight?: HighlightCtor }).Highlight;
  return css?.highlights && Highlight ? { registry: css.highlights, Highlight } : null;
}

function showHighlights(all: Range[], current: Range | null): void {
  const hl = highlights();
  if (!hl) {
    return;
  }
  hl.registry.set('yahe-find', new hl.Highlight(...all));
  if (current) {
    hl.registry.set('yahe-find-current', new hl.Highlight(current));
  } else {
    hl.registry.delete('yahe-find-current');
  }
}

function clearHighlights(): void {
  const hl = highlights();
  hl?.registry.delete('yahe-find');
  hl?.registry.delete('yahe-find-current');
}

// ------------------------------------------------------------------ popup

function findPopup(editor: Yahe, close: () => void): HTMLElement {
  const id = `yahe-${Math.random().toString(36).slice(2, 8)}`;
  const t = (s: string): string => editor.t(s);
  const readOnly = editor.edit.isDisabled();
  const selected = editor.range().toString();
  const find = h('input', {
    type: 'text',
    class: 'yahe-input',
    id: `${id}-find`,
    autocomplete: 'off',
    spellcheck: 'false',
    value: selected.includes('\n') ? '' : selected,
  });
  const replace = h('input', {
    type: 'text',
    class: 'yahe-input',
    id: `${id}-replace`,
    autocomplete: 'off',
    spellcheck: 'false',
  });
  const matchCase = h('input', { type: 'checkbox' });
  const wholeWord = h('input', { type: 'checkbox' });
  const status = h('span', { class: 'yahe-find-status', role: 'status', 'aria-live': 'polite' });
  const button = (label: string, secondary = true): HTMLButtonElement =>
    h(
      'button',
      { type: 'button', class: `yahe-button${secondary ? ' yahe-button--secondary' : ''}` },
      t(label),
    ) as HTMLButtonElement;
  const prev = button('Previous');
  const next = button('Next');
  const replaceOne = button('Replace');
  const replaceAll = button('Replace all', false);
  const form = h('form', { class: 'yahe-form yahe-find-form', 'aria-label': t('Find and Replace') });
  form.append(
    h('label', { for: find.id }, t('Find')),
    find,
    h(
      'div',
      { class: 'yahe-find-options' },
      h('label', { class: 'yahe-check' }, matchCase, ` ${t('Match case')}`),
      h('label', { class: 'yahe-check' }, wholeWord, ` ${t('Whole words')}`),
    ),
    h('div', { class: 'yahe-form-buttons yahe-find-nav' }, status, prev, next),
  );
  if (!readOnly) {
    form.append(
      h('label', { for: replace.id }, t('Replace with')),
      replace,
      h('div', { class: 'yahe-form-buttons' }, replaceOne, replaceAll),
    );
  }

  let matches: Range[] = [];
  let current = -1;

  const options = (): FindOptions => ({ matchCase: matchCase.checked, wholeWord: wholeWord.checked });
  const show = (scroll: boolean): void => {
    const has = matches.length > 0;
    status.textContent = !find.value ? '' : has ? `${current + 1} / ${matches.length}` : t('No results');
    for (const b of [prev, next, replaceOne, replaceAll]) {
      b.disabled = !has;
    }
    const range = has ? matches[current] : null;
    showHighlights(matches, range);
    if (range && scroll) {
      const el = isText(range.startContainer)
        ? range.startContainer.parentElement
        : (range.startContainer as HTMLElement);
      if (el && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ block: 'nearest' });
      }
    }
  };
  /** Finds again; keeps the current match index (or the first match at or after `from`). */
  const search = (scroll = true, keepIndex = current): void => {
    matches = findMatches(editor.el, find.value, options());
    current = matches.length ? Math.min(Math.max(keepIndex, 0), matches.length - 1) : -1;
    show(scroll);
  };
  const move = (step: number): void => {
    if (!matches.length) {
      return;
    }
    current = (current + step + matches.length) % matches.length;
    show(true);
  };

  find.addEventListener('input', () => search(true, 0));
  matchCase.addEventListener('change', () => search(true, 0));
  wholeWord.addEventListener('change', () => search(true, 0));
  prev.addEventListener('click', () => move(-1));
  next.addEventListener('click', () => move(1));
  find.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      move(e.shiftKey ? -1 : 1);
    }
  });
  replaceOne.addEventListener('click', () => {
    const range = matches[current];
    if (!range) {
      return;
    }
    editor.undo.saveStep();
    replaceRange(range, replace.value);
    editor.contentChanged();
    editor.events.trigger('findReplace.replaced', 1);
    // The next match now has the index of the replaced one.
    search(true, current);
  });
  replaceAll.addEventListener('click', () => {
    if (!matches.length) {
      return;
    }
    const count = matches.length;
    editor.undo.saveStep();
    // From the end, so earlier ranges stay where they are.
    for (const range of [...matches].reverse()) {
      replaceRange(range, replace.value);
    }
    editor.contentChanged();
    editor.events.trigger('findReplace.replaced', count);
    search(false, 0);
    status.textContent = `${t('Replaced')}: ${count}`;
  });
  // Escape goes back to the content with the current match selected (not to the toolbar button).
  form.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    move(1);
  });
  // Leaving the popup: the current match becomes the selection, highlights go away.
  form.addEventListener('yahe:close', () => {
    const range = matches[current];
    // focus() restores the editor's last selection, so select the match after it.
    if (!editor.isDestroyed) {
      editor.focus();
    }
    if (range && range.startContainer.isConnected) {
      setRange(range);
    }
    clearHighlights();
  });
  if (find.value) {
    setTimeout(() => search(true, 0), 0);
  } else {
    show(false);
  }
  setTimeout(() => {
    find.focus();
    find.select();
  }, 0);
  return form;
}

Yahe.defineIcon(
  'findReplace',
  '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM15.3 15.3 20 20"/>',
);

Yahe.registerCommand('findReplace', {
  title: 'Find and Replace',
  shortcut: 'Ctrl+F',
  type: 'dropdown',
  plugin: 'findReplace',
  readOnly: true,
  popup(close) {
    return findPopup(this, close);
  },
});
