import { expect, test } from '@playwright/test';
import { caret, html, rawHtml, setup } from './helpers';

// IME composition is driven over the Chrome DevTools Protocol, which only Chromium offers. Safari's IME and
// Android keyboards cannot be driven by Playwright; the unit tests cover their event order.

test.describe('IME composition', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'needs CDP');

  test('composes text into an empty editor without breaking the composition', async ({ page }) => {
    const content = await setup(page);
    await content.click();
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.imeSetComposition', { text: 'に', selectionStart: 1, selectionEnd: 1 });
    await cdp.send('Input.imeSetComposition', { text: 'にほ', selectionStart: 2, selectionEnd: 2 });
    await cdp.send('Input.imeSetComposition', { text: 'にほん', selectionStart: 3, selectionEnd: 3 });
    await cdp.send('Input.insertText', { text: '日本' });
    expect(await html(page)).toBe('<p>日本</p>');
    await page.keyboard.type('x');
    expect(await rawHtml(page)).toBe('<p>日本x</p>');
  });

  test('composed text is one undo step', async ({ page }) => {
    await setup(page, '<p>a</p>');
    await caret(page, 'a');
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.imeSetComposition', { text: 'か', selectionStart: 1, selectionEnd: 1 });
    await cdp.send('Input.imeSetComposition', { text: 'かん', selectionStart: 2, selectionEnd: 2 });
    await cdp.send('Input.insertText', { text: '漢' });
    expect(await html(page)).toBe('<p>a漢</p>');
    await page.keyboard.press('ControlOrMeta+z');
    expect(await html(page)).toBe('<p>a</p>');
  });

  test('Enter after a composition splits the block', async ({ page }) => {
    await setup(page, '<p>a</p>');
    await caret(page, 'a');
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.imeSetComposition', { text: 'b', selectionStart: 1, selectionEnd: 1 });
    await cdp.send('Input.insertText', { text: 'B' });
    await page.keyboard.press('Enter');
    await page.keyboard.type('c');
    expect(await html(page)).toBe('<p>aB</p><p>c</p>');
  });
});
