import { expect, test } from '@playwright/test';

// The options playground (demo/playground.html): options from docs/options.md, a live editor and the
// configuration to copy, kept in the URL.
test('options rebuild the editor, show up in the configuration and in the URL', async ({ page }) => {
  await page.goto('/demo/playground.html');
  const editor = page.locator('.yahe');
  await expect(editor).toBeVisible();
  await expect(page.locator('#config')).toHaveText("new Yahe('#editor', {});");

  await page.getByRole('searchbox', { name: 'Search options' }).fill('toolbar bottom');
  await expect(page.locator('.option:not([hidden])')).toHaveCount(1);
  await page.getByLabel(/^toolbarBottom/).check();
  await expect(editor).toHaveClass(/yahe--toolbar-bottom/);

  await page.getByRole('searchbox', { name: 'Search options' }).fill('');
  // The content survives the rebuild.
  await page.locator('[contenteditable="true"] li').first().fill('Edited');
  await page.getByLabel(/^language/).selectOption('de');
  await expect(page.getByRole('toolbar', { name: 'Editor-Werkzeugleiste' })).toBeVisible();
  await expect(page.locator('[contenteditable="true"] li').first()).toHaveText('Edited');

  await expect(page.locator('#config')).toHaveText(
    'new Yahe(\'#editor\', {\n  toolbarBottom: true,\n  language: "de"\n});',
  );
  await page.reload();
  await expect(page.getByLabel(/^toolbarBottom/)).toBeChecked();
  await expect(page.getByRole('toolbar', { name: 'Editor-Werkzeugleiste' })).toBeVisible();

  await page.getByRole('button', { name: 'Reset all' }).click();
  await expect(page.locator('#config')).toHaveText("new Yahe('#editor', {});");
  expect(new URL(page.url()).hash).toBe('');
});

test('a JSON option is checked before it is used', async ({ page }) => {
  await page.goto('/demo/playground.html');
  const field = page.getByLabel(/^pasteDeniedTags/);
  await field.fill('["img"');
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  await field.fill('["img"]');
  await expect(field).not.toHaveAttribute('aria-invalid');
  await expect(page.locator('#config')).toContainText('pasteDeniedTags');
});

test('the page theme switches between light and dark and is remembered', async ({ page }) => {
  await page.goto('/demo/playground.html');
  const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await page.getByRole('group', { name: 'Page theme' }).getByText('Dark').click();
  expect(await background()).not.toBe('rgb(255, 255, 255)');
  await page.reload();
  await expect(page.getByRole('radio', { name: 'Dark' })).toBeChecked();
  expect(await background()).not.toBe('rgb(255, 255, 255)');
  await page.getByRole('group', { name: 'Page theme' }).getByText('Light').click();
  expect(await background()).toBe('rgb(255, 255, 255)');
  // The page theme is not an editor option.
  await expect(page.locator('#config')).toHaveText("new Yahe('#editor', {});");
});

test('on a wide screen the page fits the window and only the columns scroll', async ({ page }) => {
  for (const size of [
    { width: 1280, height: 800 },
    { width: 1000, height: 600 },
  ]) {
    await page.setViewportSize(size);
    await page.goto('/demo/playground.html');
    await expect(page.locator('.yahe')).toBeVisible();
    const fit = await page.evaluate(() => ({
      page: document.documentElement.scrollHeight - innerHeight,
      list: document.getElementById('options')!.scrollHeight > document.getElementById('options')!.clientHeight,
    }));
    expect(fit).toEqual({ page: 0, list: true });
  }
});
