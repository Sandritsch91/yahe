import { expect, test } from '@playwright/test';
import { html, paste, setup } from './helpers';

// A page whose Content Security Policy forbids style attributes in markup. The content's styles (colours, sizes,
// alignment) must still show while editing, however the content got into the editor.
test.beforeEach(async ({ page }) => {
  await page.route('**/e2e/fixture.html', async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      headers: { ...response.headers(), 'content-security-policy': "style-src-attr 'none'" },
    });
  });
});

const RED = 'rgb(255, 0, 0)';
const BLUE = 'rgb(0, 0, 255)';

test('content styles show on a page that forbids style attributes', async ({ page }) => {
  const editor = await setup(page, '<p>a <span style="color: red">red</span> b</p>');
  const color = (text: string) => editor.getByText(text, { exact: true }).evaluate((el) => getComputedStyle(el).color);
  expect(await color('red')).toBe(RED);

  await page.evaluate(() => window.editor.html.set('<p>c <span style="color: blue">blue</span> d</p>'));
  expect(await color('blue')).toBe(BLUE);

  await page.evaluate(() => window.editor.html.insert('<p><span style="color: red">inserted</span></p>'));
  expect(await color('inserted')).toBe(RED);

  await paste(page, { 'text/html': '<p><span style="color: blue">pasted</span></p>', 'text/plain': 'pasted' });
  expect(await color('pasted')).toBe(BLUE);

  // Undo writes an earlier snapshot back; the code view sets the content again.
  await page.keyboard.press('ControlOrMeta+z');
  await expect(editor.getByText('pasted', { exact: true })).toHaveCount(0);
  expect(await color('inserted')).toBe(RED);
  await page.keyboard.press('ControlOrMeta+y');
  expect(await color('pasted')).toBe(BLUE);
  await page.locator('.yahe-btn[data-cmd="html"]').click();
  await page.locator('.yahe-btn[data-cmd="html"]').click();
  expect(await color('blue')).toBe(BLUE);
  // Firefox sets blocked styles again through the CSSOM, which writes them back with a trailing semicolon.
  expect((await html(page)).replace(/;"/g, '"')).toBe(
    '<p>c <span style="color: blue">blue</span> d</p><p><span style="color: red">inserted</span></p>' +
      '<p><span style="color: blue">pasted</span></p>',
  );
});
