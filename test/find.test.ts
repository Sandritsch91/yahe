import { findMatches, replaceRange } from '../src/index';
import { button, key, make, menu, select } from './helpers';

const texts = (ranges: Range[]): string[] => ranges.map((r) => r.toString());

describe('findMatches', () => {
  it('finds every occurrence, case-insensitively by default', () => {
    const ed = make('<p>Cat cat CAT</p><p>concatenate</p>');
    expect(texts(findMatches(ed.el, 'cat'))).toEqual(['Cat', 'cat', 'CAT', 'cat']);
    expect(texts(findMatches(ed.el, 'cat', { matchCase: true }))).toEqual(['cat', 'cat']);
    expect(findMatches(ed.el, 'cat', { wholeWord: true })).toHaveLength(3);
    expect(findMatches(ed.el, '')).toEqual([]);
    expect(findMatches(ed.el, 'dog')).toEqual([]);
  });

  it('matches across inline markup but not across blocks', () => {
    const ed = make('<p>bo<strong>ld</strong> and <a href="/x">li</a>nk</p><p>ab</p><p>cd</p>');
    expect(texts(findMatches(ed.el, 'bold'))).toEqual(['bold']);
    expect(texts(findMatches(ed.el, 'link'))).toEqual(['link']);
    expect(findMatches(ed.el, 'bc')).toEqual([]);
  });

  it('does not overlap matches', () => {
    const ed = make('<p>aaaa</p>');
    expect(findMatches(ed.el, 'aa')).toHaveLength(2);
  });

  it('falls back to an exact search when lower-casing changes the length', () => {
    const ed = make('<p>İstanbul istanbul</p>');
    expect(texts(findMatches(ed.el, 'İstanbul'))).toEqual(['İstanbul']);
  });
});

describe('replaceRange', () => {
  it('replaces text, keeping the formatting where the match starts', () => {
    const ed = make('<p>a bo<strong>ld</strong> b</p>');
    replaceRange(findMatches(ed.el, 'bold')[0], 'X');
    expect(ed.html.get()).toBe('<p>a X b</p>');
    const kept = make('<p><em>abc</em></p>');
    replaceRange(findMatches(kept.el, 'b')[0], 'X');
    expect(kept.html.get()).toBe('<p><em>aXc</em></p>');
  });

  it('can replace with nothing', () => {
    const ed = make('<p>a-b</p>');
    replaceRange(findMatches(ed.el, '-')[0], '');
    expect(ed.html.get()).toBe('<p>ab</p>');
  });
});

describe('find and replace popup', () => {
  const open = (ed: ReturnType<typeof make>): HTMLElement => {
    button(ed, 'findReplace').click();
    return menu(ed);
  };
  const field = (popup: HTMLElement, i: number): HTMLInputElement =>
    popup.querySelectorAll<HTMLInputElement>('input[type=text]')[i];
  const btn = (popup: HTMLElement, label: string): HTMLButtonElement =>
    [...popup.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === label)!;
  const typeInto = (input: HTMLInputElement, value: string): void => {
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };
  const status = (popup: HTMLElement): string => popup.querySelector('.yahe-find-status')!.textContent!;

  it('is in the default toolbar and opens with Ctrl+F', () => {
    const ed = make('<p>a</p>');
    select(ed, 'a');
    key(ed, 'f', { ctrlKey: true });
    expect(menu(ed).querySelector('.yahe-find-form')).not.toBeNull();
    // The selected text is searched for.
    expect(field(menu(ed), 0).value).toBe('a');
  });

  it('counts matches and steps through them', () => {
    const ed = make('<p>one two one</p><p>one</p>');
    const popup = open(ed);
    typeInto(field(popup, 0), 'one');
    expect(status(popup)).toBe('1 / 3');
    btn(popup, 'Next').click();
    expect(status(popup)).toBe('2 / 3');
    btn(popup, 'Previous').click();
    btn(popup, 'Previous').click();
    expect(status(popup)).toBe('3 / 3');
    field(popup, 0).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(status(popup)).toBe('1 / 3');
    field(popup, 0).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true }));
    expect(status(popup)).toBe('3 / 3');
    typeInto(field(popup, 0), 'zzz');
    expect(status(popup)).toBe('No results');
    expect(btn(popup, 'Next').disabled).toBe(true);
  });

  it('replaces one match, then all, each as one undo step', () => {
    const replaced = vi.fn();
    const ed = make('<p>a cat, a cat, a cat</p>', { events: { 'findReplace.replaced': replaced } });
    const popup = open(ed);
    typeInto(field(popup, 0), 'cat');
    typeInto(field(popup, 1), 'dog');
    btn(popup, 'Replace').click();
    expect(ed.html.get()).toBe('<p>a dog, a cat, a cat</p>');
    expect(status(popup)).toBe('1 / 2');
    btn(popup, 'Replace all').click();
    expect(ed.html.get()).toBe('<p>a dog, a dog, a dog</p>');
    expect(status(popup)).toBe('Replaced: 2');
    expect(replaced).toHaveBeenNthCalledWith(1, 1);
    expect(replaced).toHaveBeenNthCalledWith(2, 2);
    ed.undo.run();
    expect(ed.html.get()).toBe('<p>a dog, a cat, a cat</p>');
    ed.undo.run();
    expect(ed.html.get()).toBe('<p>a cat, a cat, a cat</p>');
  });

  it('match case and whole words narrow the search', () => {
    const ed = make('<p>Cat cat category</p>');
    const popup = open(ed);
    typeInto(field(popup, 0), 'cat');
    expect(status(popup)).toBe('1 / 3');
    const [matchCase, wholeWord] = popup.querySelectorAll<HTMLInputElement>('input[type=checkbox]');
    matchCase.checked = true;
    matchCase.dispatchEvent(new Event('change'));
    expect(status(popup)).toBe('1 / 2');
    wholeWord.checked = true;
    wholeWord.dispatchEvent(new Event('change'));
    expect(status(popup)).toBe('1 / 1');
  });

  it('selects the current match when it closes', () => {
    const ed = make('<p>one two</p>');
    const popup = open(ed);
    typeInto(field(popup, 0), 'two');
    popup.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    field(popup, 0).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(document.activeElement).toBe(ed.el);
    expect(ed.box.querySelector('.yahe-popup--menu')).toBeNull();
    expect(getSelection()!.toString()).toBe('two');
  });

  it('only finds in read-only mode', () => {
    const ed = make('<p>a</p>', { readOnly: true });
    const popup = open(ed);
    expect(popup.querySelectorAll('input[type=text]')).toHaveLength(1);
    expect(btn(popup, 'Replace all')).toBeUndefined();
  });

  it('can be disabled', () => {
    const ed = make('<p>a</p>', { pluginsDisabled: ['findReplace'] });
    expect(ed.box.querySelector('[data-cmd="findReplace"]')).toBeNull();
    key(ed, 'f', { ctrlKey: true });
    expect(ed.box.querySelector('.yahe-popup--menu')).toBeNull();
  });
});
