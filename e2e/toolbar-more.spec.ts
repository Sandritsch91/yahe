import { expect, test } from '@playwright/test';
import { html, select, setup } from './helpers';

test('on a narrow screen the toolbar keeps one line and the rest opens with More', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize({ width: 420, height: 700 });
  await setup(page, '<p>hello world</p>', { toolbarMore: true });
  const toolbar = page.locator('.yahe-toolbar');
  const more = toolbar.locator('.yahe-btn--more');
  const row = toolbar.locator('.yahe-toolbar-more');
  await expect(more).toBeVisible();
  await expect(row).toBeHidden();

  // Every visible group is on the More button's line.
  const tops = await toolbar
    .locator(':scope > .yahe-group:visible')
    .evaluateAll((els) => els.map((el) => (el as HTMLElement).offsetTop));
  expect(new Set(tops).size).toBe(1);

  await select(page, 'world');
  await more.click();
  await expect(row).toBeVisible();
  await row.locator('[data-cmd="clearFormatting"]').waitFor();
  await toolbar.locator('[data-cmd="bold"]').click();
  expect(await html(page)).toBe('<p>hello <strong>world</strong></p>');

  // Wide again: everything fits, no More button.
  await page.setViewportSize({ width: 1600, height: 700 });
  await expect(more).toBeHidden();
  await expect(row).toBeHidden();
  await expect(row.locator('.yahe-btn')).toHaveCount(0);
  expect(errors).toEqual([]);
});
