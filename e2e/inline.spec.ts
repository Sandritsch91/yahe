import { expect, test } from '@playwright/test';
import { html, select, setup } from './helpers';

test('the inline toolbar appears above a mouse selection and formats it', async ({ page }) => {
  // Enough lines above the selection for the toolbar to fit there.
  const before = '<p>line</p>'.repeat(8);
  const editor = await setup(page, `${before}<p>hello world</p>`, { toolbarInline: true });
  const toolbar = page.locator('.yahe-toolbar');
  await expect(toolbar).toBeHidden();

  await editor.getByText('hello world').dblclick({ position: { x: 60, y: 5 } }); // the word "world"
  await expect(toolbar).toBeVisible();
  const bar = (await toolbar.boundingBox())!;
  const line = (await editor.getByText('hello world').boundingBox())!;
  expect(bar.y + bar.height).toBeLessThanOrEqual(line.y + 1);

  await toolbar.locator('[data-cmd="bold"]').click();
  expect(await html(page)).toBe(`${before}<p>hello <strong>world</strong></p>`);
  await expect(toolbar).toBeVisible();

  await page.keyboard.press('End');
  await expect(toolbar).toBeHidden();
  await page.keyboard.type('!');
  await expect(toolbar).toBeHidden();
});

test('near the top of the window it goes below the selection', async ({ page }) => {
  const editor = await setup(page, '<p>hello world</p>', { toolbarInline: true });
  await editor.getByText('hello world').dblclick({ position: { x: 60, y: 5 } });
  // The toolbar appears after the selection settles: wait for it before measuring.
  await expect(page.locator('.yahe-toolbar')).toBeVisible();
  const bar = (await page.locator('.yahe-toolbar').boundingBox())!;
  const line = (await editor.getByText('hello world').boundingBox())!;
  expect(bar.y).toBeGreaterThanOrEqual(line.y + line.height - 1);
});

test('keyboard: a selection shows it, Escape hides it, Alt+F10 moves into it', async ({ page }) => {
  await setup(page, '<p>hello world</p>', { toolbarInline: true });
  const toolbar = page.locator('.yahe-toolbar');
  await select(page, 'world');
  await expect(toolbar).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(toolbar).toBeHidden();
  await page.keyboard.press('Alt+F10');
  await expect(toolbar).toBeVisible();
  await expect(toolbar.locator('.yahe-btn:focus')).toHaveCount(1);
});
