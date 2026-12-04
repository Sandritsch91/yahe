import { Yahe, clearDraft, readDraft } from '../src/index';
import { de } from '../src/i18n/de';
import { caret, make, type } from './helpers';

const KEY = 'yahe-draft:post';
const bar = (ed: Yahe): HTMLElement | null => ed.box.querySelector('.yahe-notice');
const buttonIn = (el: HTMLElement, label: string): HTMLButtonElement =>
  [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === label)!;

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('autosave', () => {
  it('is off without autosaveKey', () => {
    const ed = make('<p>a</p>');
    caret(ed, 'a');
    type(ed, 'b');
    vi.advanceTimersByTime(5000);
    expect(localStorage.length).toBe(0);
    expect(readDraft(ed)).toBeNull();
  });

  it('saves after a pause, and immediately on blur', () => {
    const saved = vi.fn();
    const ed = make('<p>a</p>', { autosaveKey: 'post', events: { 'autosave.saved': saved } });
    caret(ed, 'a');
    type(ed, 'b');
    vi.advanceTimersByTime(500);
    expect(localStorage.getItem(KEY)).toBeNull();
    vi.advanceTimersByTime(600);
    expect(readDraft(ed)!.html).toBe('<p>ab</p>');
    expect(saved).toHaveBeenCalledWith('<p>ab</p>');
    type(ed, 'c');
    ed.el.dispatchEvent(new FocusEvent('blur'));
    expect(readDraft(ed)!.html).toBe('<p>abc</p>');
  });

  it('removes the draft when the content is back to the original', () => {
    const ed = make('<p>a</p>', { autosaveKey: 'post', autosaveInterval: 0 });
    caret(ed, 'a');
    type(ed, 'b');
    vi.advanceTimersByTime(1);
    expect(readDraft(ed)).not.toBeNull();
    ed.undo.run();
    ed.contentChanged(false);
    vi.advanceTimersByTime(1);
    expect(readDraft(ed)).toBeNull();
  });

  it('offers a different draft when the editor starts, and restores it as an undoable change', () => {
    localStorage.setItem(KEY, JSON.stringify({ html: '<p>draft</p>', time: Date.now() }));
    const restored = vi.fn();
    const ed = make('<p>server</p>', { autosaveKey: 'post', events: { 'autosave.restored': restored } });
    const notice = bar(ed)!;
    expect(notice.textContent).toContain('Unsaved changes were found');
    // While the bar is shown, the draft is not overwritten.
    caret(ed, 'server');
    type(ed, 'x');
    vi.advanceTimersByTime(2000);
    expect(readDraft(ed)!.html).toBe('<p>draft</p>');
    buttonIn(notice, 'Restore').click();
    expect(bar(ed)).toBeNull();
    expect(ed.html.get()).toBe('<p>draft</p>');
    expect((ed.source as HTMLTextAreaElement).value).toBe('<p>draft</p>');
    expect(restored).toHaveBeenCalledWith('<p>draft</p>');
    ed.undo.run();
    expect(ed.html.get()).toBe('<p>serverx</p>');
  });

  it('discards the draft', () => {
    localStorage.setItem(KEY, JSON.stringify({ html: '<p>draft</p>', time: Date.now() }));
    const ed = make('<p>server</p>', { autosaveKey: 'post' });
    buttonIn(bar(ed)!, 'Discard').click();
    expect(bar(ed)).toBeNull();
    expect(ed.html.get()).toBe('<p>server</p>');
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('autosave.beforeRestore can cancel the restore', () => {
    localStorage.setItem(KEY, JSON.stringify({ html: '<p>draft</p>', time: Date.now() }));
    const ed = make('<p>server</p>', { autosaveKey: 'post', events: { 'autosave.beforeRestore': () => false } });
    buttonIn(bar(ed)!, 'Restore').click();
    expect(ed.html.get()).toBe('<p>server</p>');
  });

  it('shows no bar for a draft equal to the content, or an unreadable one', () => {
    localStorage.setItem(KEY, JSON.stringify({ html: '<p>same</p>', time: 1 }));
    expect(bar(make('<p>same</p>', { autosaveKey: 'post' }))).toBeNull();
    localStorage.setItem(KEY, '{not json');
    expect(bar(make('<p>x</p>', { autosaveKey: 'post' }))).toBeNull();
    localStorage.setItem(KEY, JSON.stringify({ html: 1 }));
    expect(bar(make('<p>x</p>', { autosaveKey: 'post' }))).toBeNull();
  });

  it('is translated', () => {
    Yahe.registerLanguage(de);
    localStorage.setItem(KEY, JSON.stringify({ html: '<p>draft</p>', time: Date.now() }));
    const ed = make('<p>server</p>', { autosaveKey: 'post', language: 'de' });
    expect(bar(ed)!.textContent).toContain('Ungespeicherte Änderungen gefunden');
    expect(buttonIn(bar(ed)!, 'Wiederherstellen')).toBeDefined();
  });

  it('clears the draft when the form is submitted, and with clearDraft()', () => {
    document.body.innerHTML = '<form><textarea name="t"><p>a</p></textarea></form>';
    const ed = new Yahe('textarea', { autosaveKey: 'post' });
    caret(ed, 'a');
    type(ed, 'b');
    ed.el.dispatchEvent(new FocusEvent('blur'));
    expect(readDraft(ed)).not.toBeNull();
    ed.source.closest('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(readDraft(ed)).toBeNull();
    // A pending save is dropped too.
    type(ed, 'c');
    ed.source.closest('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    vi.advanceTimersByTime(2000);
    expect(readDraft(ed)).toBeNull();
    type(ed, 'd');
    ed.el.dispatchEvent(new FocusEvent('blur'));
    clearDraft(ed);
    expect(readDraft(ed)).toBeNull();
    ed.destroy();
  });

  it('saves what is pending when the editor is destroyed or the page is left', () => {
    const ed = make('<p>a</p>', { autosaveKey: 'post' });
    caret(ed, 'a');
    type(ed, 'b');
    window.dispatchEvent(new Event('pagehide'));
    expect(readDraft(ed)!.html).toBe('<p>ab</p>');
    type(ed, 'c');
    ed.destroy();
    expect(JSON.parse(localStorage.getItem(KEY)!).html).toBe('<p>abc</p>');
  });

  it('does not save in read-only mode and survives a blocked storage', () => {
    const ed = make('<p>a</p>', { autosaveKey: 'post', readOnly: true });
    ed.contentChanged(false);
    vi.advanceTimersByTime(2000);
    expect(localStorage.length).toBe(0);

    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    const saved = vi.fn();
    const full = make('<p>a</p>', { autosaveKey: 'other', events: { 'autosave.saved': saved } });
    caret(full, 'a');
    type(full, 'b');
    expect(() => vi.advanceTimersByTime(2000)).not.toThrow();
    expect(saved).not.toHaveBeenCalled();
    setItem.mockRestore();
  });
});
