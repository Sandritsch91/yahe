import { expect, test } from '@playwright/test';
import { caret, html, paste, pause, rawHtml, select, selectBetween, setup } from './helpers';

// Real key presses in real engines: what jsdom cannot show (contenteditable defaults, selection, layout).

test.describe('typing', () => {
  test('text typed into the empty editor goes into a paragraph', async ({ page }) => {
    const content = await setup(page);
    await content.click();
    await page.keyboard.type('hello');
    expect(await html(page)).toBe('<p>hello</p>');
  });

  test('Backspace in an emptied editor keeps an empty paragraph', async ({ page }) => {
    const content = await setup(page);
    await content.click();
    await page.keyboard.type('a');
    await page.keyboard.press('Backspace');
    await page.keyboard.press('Backspace');
    expect(await html(page)).toBe('');
    expect(await rawHtml(page)).toMatch(/^<p>(<br>)?<\/p>$/);
    await page.keyboard.type('b');
    expect(await html(page)).toBe('<p>b</p>');
  });
});

test.describe('Enter', () => {
  test('splits a paragraph', async ({ page }) => {
    await setup(page, '<p>abcd</p>');
    await caret(page, 'abcd', 2);
    await page.keyboard.press('Enter');
    await page.keyboard.type('X');
    expect(await html(page)).toBe('<p>ab</p><p>Xcd</p>');
  });

  test('Shift+Enter inserts a line break', async ({ page }) => {
    await setup(page, '<p>ab</p>');
    await caret(page, 'ab', 1);
    await page.keyboard.press('Shift+Enter');
    expect(await html(page)).toBe('<p>a<br>b</p>');
  });

  test('continues a heading with a paragraph at its end', async ({ page }) => {
    await setup(page, '<h1>title</h1>');
    await caret(page, 'title');
    await page.keyboard.press('Enter');
    await page.keyboard.type('x');
    expect(await html(page)).toBe('<h1>title</h1><p>x</p>');
  });

  test('continues a list and leaves it on an empty item', async ({ page }) => {
    await setup(page, '<ul><li>a</li></ul>');
    await caret(page, 'a');
    await page.keyboard.press('Enter');
    await page.keyboard.type('b');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await page.keyboard.type('c');
    expect(await html(page)).toBe('<ul><li>a</li><li>b</li></ul><p>c</p>');
  });

  test('uses div blocks in div mode', async ({ page }) => {
    await setup(page, '<div>ab</div>', { enter: 'div' });
    await caret(page, 'ab', 1);
    await page.keyboard.press('Enter');
    expect(await html(page)).toBe('<div>a</div><div>b</div>');
  });

  test('inserts <br> in br mode', async ({ page }) => {
    await setup(page, 'ab', { enter: 'br' });
    await caret(page, 'ab');
    await page.keyboard.press('Enter');
    await page.keyboard.type('c');
    expect(await html(page)).toContain('ab<br>c');
  });

  test('inserts a <br> in a table cell', async ({ page }) => {
    await setup(page, '<table><tbody><tr><td>xy</td></tr></tbody></table>');
    await caret(page, 'xy', 1);
    await page.keyboard.press('Enter');
    expect(await html(page)).toContain('<td>x<br>y</td>');
  });
});

test.describe('deleting', () => {
  test('Backspace at the start of a paragraph joins it to the previous one', async ({ page }) => {
    await setup(page, '<p>ab</p><p>cd</p>');
    await caret(page, 'cd', 0);
    await page.keyboard.press('Backspace');
    expect(await html(page)).toBe('<p>abcd</p>');
  });

  test('Delete at the end of a paragraph joins the next one', async ({ page }) => {
    await setup(page, '<p>ab</p><p>cd</p>');
    await caret(page, 'ab');
    await page.keyboard.press('Delete');
    expect(await html(page)).toBe('<p>abcd</p>');
  });

  test('typing over a selection across blocks replaces it', async ({ page }) => {
    await setup(page, '<p>ab</p><p>cd</p>');
    await selectBetween(page, 'b', 'c');
    await page.keyboard.type('X');
    expect(await html(page)).toBe('<p>aXd</p>');
  });
});

test.describe('undo', () => {
  test('undoes and redoes typing as one step per pause', async ({ page }) => {
    await setup(page, '<p>a</p>');
    await caret(page, 'a');
    await page.keyboard.type('bc');
    await pause(page);
    await page.keyboard.type('de');
    await pause(page);
    await page.keyboard.press('ControlOrMeta+z');
    expect(await html(page)).toBe('<p>abc</p>');
    await page.keyboard.press('ControlOrMeta+z');
    expect(await html(page)).toBe('<p>a</p>');
    await page.keyboard.press('ControlOrMeta+Shift+z');
    expect(await html(page)).toBe('<p>abc</p>');
  });

  test('undoes Enter', async ({ page }) => {
    await setup(page, '<p>abcd</p>');
    await caret(page, 'abcd', 2);
    await page.keyboard.press('Enter');
    await page.keyboard.press('ControlOrMeta+z');
    expect(await html(page)).toBe('<p>abcd</p>');
  });
});

test.describe('formatting', () => {
  test('a toolbar click formats the selection and keeps it', async ({ page }) => {
    await setup(page, '<p>one two</p>');
    await select(page, 'two');
    await page.getByRole('button', { name: 'Bold' }).click();
    expect(await html(page)).toBe('<p>one <strong>two</strong></p>');
    expect(await page.evaluate(() => getSelection()!.toString())).toBe('two');
  });

  test('Ctrl+B at a caret makes the next typed text bold', async ({ page }) => {
    await setup(page, '<p>a</p>');
    await caret(page, 'a');
    await page.keyboard.press('ControlOrMeta+b');
    await page.keyboard.type('xy');
    await page.keyboard.press('ControlOrMeta+b');
    await page.keyboard.type('z');
    expect(await html(page)).toBe('<p>a<strong>xy</strong>z</p>');
  });

  test('Tab indents a list item', async ({ page }) => {
    await setup(page, '<ul><li>a</li><li>b</li></ul>');
    await caret(page, 'b');
    await page.keyboard.press('Tab');
    expect(await html(page)).toBe('<ul><li>a<ul><li>b</li></ul></li></ul>');
  });
});

test.describe('paste', () => {
  test('sanitizes pasted HTML', async ({ page }) => {
    await setup(page, '<p>ab</p>');
    await caret(page, 'ab', 1);
    await paste(page, {
      'text/html': '<b>x</b><img src="x" onerror="window.pwned = 1"><script>window.pwned = 1</script>',
      'text/plain': 'x',
    });
    const result = await html(page);
    expect(result).toBe('<p>a<b>x</b><img src="x">b</p>');
    expect(result).not.toMatch(/onerror|script/);
    await page.waitForTimeout(100);
    expect(await page.evaluate(() => (window as unknown as { pwned?: number }).pwned)).toBeUndefined();
  });

  test('pastes plain text as text', async ({ page }) => {
    await setup(page, '<p>ab</p>');
    await caret(page, 'ab', 1);
    await paste(page, { 'text/plain': '<i>x</i>' });
    expect(await html(page)).toBe('<p>a&lt;i&gt;x&lt;/i&gt;b</p>');
  });
});

test.describe('images', () => {
  // A 1×1 PNG, shown at 40×40 so it can be clicked.
  const png =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

  test('Backspace removes a clicked image', async ({ page }) => {
    await setup(page, `<p>a<img src="${png}" width="40" height="40">b</p>`);
    await page.locator('[contenteditable="true"] img').click();
    await page.keyboard.press('Backspace');
    expect(await html(page)).toBe('<p>ab</p>');
  });
});
