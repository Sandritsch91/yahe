import type { Locator, Page } from '@playwright/test';
import type { Yahe, YaheOptions } from '../src/index';

declare global {
  interface Window {
    Yahe: typeof Yahe;
    editor: Yahe;
    yaheReady: boolean;
  }
}

/** Opens the fixture page and creates an editor on a textarea with the given content. Returns the content element. */
export async function setup(page: Page, html = '', options: Partial<YaheOptions> = {}): Promise<Locator> {
  await page.goto('/e2e/fixture.html');
  await page.waitForFunction(() => window.yaheReady);
  await page.evaluate(
    ([content, opts]) => {
      const textarea = document.createElement('textarea');
      textarea.value = content;
      document.getElementById('host')!.appendChild(textarea);
      window.editor = new window.Yahe(textarea, opts);
    },
    [html, options] as const,
  );
  return page.locator('[contenteditable="true"]');
}

/** The editor's HTML (editor.html.get()). */
export function html(page: Page): Promise<string> {
  return page.evaluate(() => window.editor.html.get());
}

/** The raw innerHTML of the content element, including editor-only markup. */
export function rawHtml(page: Page): Promise<string> {
  return page.evaluate(() => window.editor.el.innerHTML);
}

/**
 * Focuses the editor and selects `text` (the first occurrence within one text node), or places the caret
 * `at` characters into it when `at` is given.
 */
export async function select(page: Page, text: string, at?: number): Promise<void> {
  await page.evaluate(
    ([t, offset]) => {
      const el = window.editor.el;
      el.focus();
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode() as Text | null; n; n = walker.nextNode() as Text | null) {
        const i = n.data.indexOf(t);
        if (i >= 0) {
          const range = document.createRange();
          range.setStart(n, offset === null ? i : i + offset);
          range.setEnd(n, offset === null ? i + t.length : i + offset);
          getSelection()!.removeAllRanges();
          getSelection()!.addRange(range);
          return;
        }
      }
      throw new Error(`text "${t}" not found`);
    },
    [text, at ?? null] as const,
  );
}

/** Places the caret `at` characters into `text` (default: at its end). */
export function caret(page: Page, text: string, at = text.length): Promise<void> {
  return select(page, text, at);
}

/** Selects from the start of `from` to the end of `to`, which may be in different blocks. */
export async function selectBetween(page: Page, from: string, to: string): Promise<void> {
  await page.evaluate(
    ([a, b]) => {
      const el = window.editor.el;
      el.focus();
      const find = (t: string): [Text, number] => {
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode() as Text | null; n; n = walker.nextNode() as Text | null) {
          const i = n.data.indexOf(t);
          if (i >= 0) {
            return [n, i];
          }
        }
        throw new Error(`text "${t}" not found`);
      };
      const [startNode, start] = find(a);
      const [endNode, end] = find(b);
      const range = document.createRange();
      range.setStart(startNode, start);
      range.setEnd(endNode, end + b.length);
      getSelection()!.removeAllRanges();
      getSelection()!.addRange(range);
    },
    [from, to] as const,
  );
}

/** Fires a paste event carrying the given clipboard data (real clipboard access only works in Chromium). */
export async function paste(page: Page, data: Record<string, string>): Promise<void> {
  await page.evaluate((items) => {
    const transfer = new DataTransfer();
    for (const [type, value] of Object.entries(items)) {
      transfer.setData(type, value);
    }
    // Not `new ClipboardEvent('paste', { clipboardData })`: Firefox gives a script-made paste event an empty
    // clipboardData, so the page's own (readable) DataTransfer is put on the event directly.
    const event = new ClipboardEvent('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'clipboardData', { value: transfer });
    window.editor.el.dispatchEvent(event);
  }, data);
}

/** Waits until the typing pause has passed, so the next keystrokes start a new undo step. */
export function pause(page: Page): Promise<void> {
  return page.waitForTimeout(600);
}
