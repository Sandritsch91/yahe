import { expect, test } from '@playwright/test';
import { caret, html, setup } from './helpers';

test.describe('find and replace', () => {
  test('Ctrl+F finds, highlights, replaces and Escape selects the match', async ({ page }) => {
    await setup(page, '<p>one cat, two <strong>ca</strong>ts</p><p>cat</p>');
    await caret(page, 'one', 0);
    await page.keyboard.press('ControlOrMeta+f');
    const find = page.getByLabel('Find', { exact: true });
    await expect(find).toBeFocused();
    await find.fill('cat');
    const status = page.locator('.yahe-find-status');
    await expect(status).toHaveText('1 / 3');

    // Highlights where the browser has the Custom Highlight API.
    const highlighted = await page.evaluate(() => {
      const css = (window as unknown as { CSS: { highlights?: Map<string, { size: number }> } }).CSS;
      return css.highlights ? (css.highlights.get('yahe-find')?.size ?? 0) : -1;
    });
    expect([3, -1]).toContain(highlighted);

    await find.press('Enter');
    await expect(status).toHaveText('2 / 3');
    await page.getByLabel('Replace with').fill('dog');
    await page.getByRole('button', { name: 'Replace', exact: true }).click();
    expect(await html(page)).toBe('<p>one cat, two dogs</p><p>cat</p>');
    await expect(status).toHaveText('2 / 2');

    await find.press('Escape');
    await expect(page.locator('.yahe-find-form')).toHaveCount(0);
    expect(await page.evaluate(() => getSelection()!.toString())).toBe('cat');
    expect(await page.evaluate(() => document.activeElement === window.editor.el)).toBe(true);
    // Highlights are gone.
    expect(
      await page.evaluate(
        () =>
          (window as unknown as { CSS: { highlights?: Map<string, unknown> } }).CSS.highlights?.has('yahe-find') ??
          false,
      ),
    ).toBe(false);

    // Typing replaces the selected match.
    await page.keyboard.type('bird');
    expect(await html(page)).toBe('<p>one cat, two dogs</p><p>bird</p>');
  });

  test('Replace all is one undo step', async ({ page }) => {
    await setup(page, '<p>a-b-c</p>');
    await caret(page, 'a');
    await page.getByRole('button', { name: 'Find and Replace' }).click();
    await page.getByLabel('Find', { exact: true }).fill('-');
    await page.getByLabel('Replace with').fill('+');
    await page.getByRole('button', { name: 'Replace all' }).click();
    expect(await html(page)).toBe('<p>a+b+c</p>');
    await page.getByLabel('Find', { exact: true }).press('Escape');
    await page.keyboard.press('ControlOrMeta+z');
    expect(await html(page)).toBe('<p>a-b-c</p>');
  });
});
