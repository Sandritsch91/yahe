import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { caret, setup } from './helpers';

// Automated accessibility checks (axe-core, WCAG 2.1 A and AA) of the editor in its main states: the toolbar,
// a dropdown menu, popup forms and the context bars. Only the editor is checked, not the test page.
async function violations(page: Page): Promise<string[]> {
  const result = await new AxeBuilder({ page })
    .include('.yahe')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  return result.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(' ')).join(', ')})`);
}

const CONTENT =
  '<p>Some <a href="https://example.com">link</a> text</p>' +
  '<table><tbody><tr><td>cell</td><td>2</td></tr></tbody></table>' +
  '<p><img src="data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==" alt="dot" width="40" height="40"></p>';

test('the editor with its toolbar', async ({ page }) => {
  await setup(page, CONTENT, { charCounterCount: true, wordCounterCount: true });
  expect(await violations(page)).toEqual([]);
});

test('a dropdown menu and a popup form', async ({ page }) => {
  await setup(page, CONTENT);
  await caret(page, 'Some');
  await page.locator('.yahe-btn[data-cmd="paragraphFormat"]').click();
  await expect(page.locator('.yahe-popup--menu')).toBeVisible();
  expect(await violations(page)).toEqual([]);
  await page.keyboard.press('Escape');
  await page.locator('.yahe-btn[data-cmd="insertLink"]').click();
  await expect(page.locator('.yahe-popup--menu form')).toBeVisible();
  expect(await violations(page)).toEqual([]);
  await page.keyboard.press('Escape');
  await page.locator('.yahe-btn[data-cmd="textColor"]').click();
  expect(await violations(page)).toEqual([]);
});

test('the link, table and image bars', async ({ page }) => {
  const editor = await setup(page, CONTENT);
  await caret(page, 'link', 2);
  await expect(page.locator('.yahe-popup--context')).toHaveAttribute('data-kind', 'link');
  expect(await violations(page)).toEqual([]);
  await caret(page, 'cell', 2);
  await expect(page.locator('.yahe-popup--context')).toHaveAttribute('data-kind', 'table');
  expect(await violations(page)).toEqual([]);
  await caret(page, 'text'); // the table bar would cover the image
  await editor.locator('img').click();
  await expect(page.locator('.yahe-popup--context')).toHaveAttribute('data-kind', 'image');
  expect(await violations(page)).toEqual([]);
});

test('find and replace, and the code view', async ({ page }) => {
  await setup(page, CONTENT);
  await caret(page, 'Some');
  await page.keyboard.press('ControlOrMeta+f');
  await expect(page.locator('.yahe-popup--menu input').first()).toBeFocused();
  expect(await violations(page)).toEqual([]);
  await page.keyboard.press('Escape');
  await page.locator('.yahe-btn[data-cmd="html"]').click();
  expect(await violations(page)).toEqual([]);
});

test('dark mode', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await setup(page, CONTENT, { theme: 'auto' });
  expect(await violations(page)).toEqual([]);
  await caret(page, 'Some');
  await page.locator('.yahe-btn[data-cmd="paragraphFormat"]').click();
  await page.keyboard.press('ArrowDown');
  expect(await violations(page)).toEqual([]);
});
