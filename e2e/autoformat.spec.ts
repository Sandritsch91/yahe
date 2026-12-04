import { expect, test } from '@playwright/test';
import { caret, html, setup } from './helpers';

// Typing shortcuts (plugin autoformat), typed for real.

test.describe('markdown shortcuts', () => {
  const blocks: Array<[string, string]> = [
    ['# Title', '<h1>Title</h1>'],
    ['### Title', '<h3>Title</h3>'],
    ['- item', '<ul><li>item</li></ul>'],
    ['* item', '<ul><li>item</li></ul>'],
    ['1. item', '<ol><li>item</li></ol>'],
    ['> quoted', '<blockquote><p>quoted</p></blockquote>'],
  ];
  for (const [typed, expected] of blocks) {
    test(`"${typed}" makes ${expected}`, async ({ page }) => {
      const content = await setup(page);
      await content.click();
      await page.keyboard.type(typed);
      expect(await html(page)).toBe(expected);
    });
  }

  test('a list continues with Enter after the shortcut', async ({ page }) => {
    const content = await setup(page);
    await content.click();
    await page.keyboard.type('- a');
    await page.keyboard.press('Enter');
    await page.keyboard.type('b');
    expect(await html(page)).toBe('<ul><li>a</li><li>b</li></ul>');
  });

  test('--- and Enter inserts a horizontal line', async ({ page }) => {
    const content = await setup(page);
    await content.click();
    await page.keyboard.type('---');
    await page.keyboard.press('Enter');
    await page.keyboard.type('x');
    expect(await html(page)).toBe('<hr><p>x</p>');
  });

  test('inline markers format the text and typing continues unformatted', async ({ page }) => {
    const content = await setup(page);
    await content.click();
    await page.keyboard.type('a **b** *c* ~~d~~ `e` f');
    expect(await html(page)).toBe('<p>a <strong>b</strong> <em>c</em> <s>d</s> <code>e</code> f</p>');
  });

  test('leaves markers alone inside words and after a digit', async ({ page }) => {
    const content = await setup(page);
    await content.click();
    await page.keyboard.type('snake_case_name 2*3*4');
    expect(await html(page)).toBe('<p>snake_case_name 2*3*4</p>');
  });

  test('Ctrl+Z brings back the typed characters', async ({ page }) => {
    const content = await setup(page);
    await content.click();
    await page.keyboard.type('## ');
    expect(await html(page)).toBe('');
    expect(await page.evaluate(() => window.editor.el.innerHTML)).toMatch(/^<h2>/);
    await page.keyboard.press('ControlOrMeta+z');
    expect(await html(page)).toBe('<p>##</p>');
  });

  test('only at the start of a paragraph', async ({ page }) => {
    await setup(page, '<p>a</p>');
    await caret(page, 'a');
    await page.keyboard.type(' # b');
    expect(await html(page)).toBe('<p>a # b</p>');
  });

  test('can be switched off', async ({ page }) => {
    const content = await setup(page, '', { markdownShortcuts: false });
    await content.click();
    await page.keyboard.type('# a **b**');
    expect(await html(page)).toBe('<p># a **b**</p>');
  });
});

test.describe('link detection', () => {
  test('links a URL when a space follows', async ({ page }) => {
    const content = await setup(page);
    await content.click();
    await page.keyboard.type('see https://example.com/a?b=1 now');
    expect(await html(page)).toBe('<p>see <a href="https://example.com/a?b=1">https://example.com/a?b=1</a> now</p>');
  });

  test('links www. addresses and e-mail addresses, leaving out trailing punctuation', async ({ page }) => {
    const content = await setup(page);
    await content.click();
    await page.keyboard.type('www.example.com, mail me@example.org. ok');
    expect(await html(page)).toBe(
      '<p><a href="https://www.example.com">www.example.com</a>, mail <a href="mailto:me@example.org">me@example.org</a>. ok</p>',
    );
  });

  test('links on Enter', async ({ page }) => {
    const content = await setup(page);
    await content.click();
    await page.keyboard.type('https://example.com');
    await page.keyboard.press('Enter');
    await page.keyboard.type('x');
    expect(await html(page)).toBe('<p><a href="https://example.com">https://example.com</a></p><p>x</p>');
  });

  test('Ctrl+Z removes the link again', async ({ page }) => {
    const content = await setup(page);
    await content.click();
    await page.keyboard.type('https://example.com ');
    await page.keyboard.press('ControlOrMeta+z');
    expect(await html(page)).toBe('<p>https://example.com</p>');
  });

  test('does not link javascript: or plain words', async ({ page }) => {
    const content = await setup(page);
    await content.click();
    await page.keyboard.type('javascript:alert(1) hello world ');
    expect(await html(page)).not.toContain('<a');
  });
});
