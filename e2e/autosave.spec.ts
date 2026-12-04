import { expect, test } from '@playwright/test';
import { caret, html, setup } from './helpers';

test('a draft survives a page reload and can be restored', async ({ page }) => {
  await setup(page, '<p>saved on the server</p>', { autosaveKey: 'e2e', autosaveInterval: 100 });
  await caret(page, 'server');
  await page.keyboard.type(' and edited');
  await page.waitForTimeout(300);

  // The tab is reloaded: the editor starts with the server's content again.
  await setup(page, '<p>saved on the server</p>', { autosaveKey: 'e2e', autosaveInterval: 100 });
  await expect(page.locator('.yahe-notice')).toContainText('Unsaved changes were found');
  await page.getByRole('button', { name: 'Restore' }).click();
  await expect(page.locator('.yahe-notice')).toHaveCount(0);
  expect(await html(page)).toBe('<p>saved on the server and edited</p>');

  // Undo goes back to the server's content.
  await page.keyboard.press('ControlOrMeta+z');
  expect(await html(page)).toBe('<p>saved on the server</p>');
});

test('Discard removes the draft for good', async ({ page }) => {
  await setup(page, '<p>a</p>', { autosaveKey: 'e2e2', autosaveInterval: 50 });
  await caret(page, 'a');
  await page.keyboard.type('b');
  await page.waitForTimeout(200);
  await setup(page, '<p>a</p>', { autosaveKey: 'e2e2' });
  await page.getByRole('button', { name: 'Discard' }).click();
  await setup(page, '<p>a</p>', { autosaveKey: 'e2e2' });
  await expect(page.locator('.yahe-notice')).toHaveCount(0);
});
