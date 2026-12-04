import { expect, test } from '@playwright/test';
import { html, setup } from './helpers';

const TABLE =
  '<table style="width: 100%"><tbody>' +
  '<tr><td style="width: 50%">a</td><td style="width: 25%">b</td><td style="width: 25%">c</td></tr>' +
  '<tr><td style="width: 50%">d</td><td colspan="2">ef</td></tr>' +
  '</tbody></table><p>after</p>';

test('dragging a column border moves width between the two columns', async ({ page }) => {
  const editor = await setup(page, TABLE);
  const a = editor.getByText('a', { exact: true });
  const box = (await a.boundingBox())!;
  const table = (await editor.locator('table').boundingBox())!;
  // Hover the border between the first and second column.
  await page.mouse.move(box.x + box.width - 1, box.y + box.height / 2);
  const handle = page.locator('.yahe-col-resize');
  await expect(handle).toBeVisible();
  const grip = (await handle.boundingBox())!;
  const x = grip.x + grip.width / 2;
  const y = grip.y + grip.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - table.width * 0.2, y, { steps: 5 });
  await page.mouse.up();

  // 50% → 30%, the second column gets the rest; the merged cell and the third column keep their widths.
  const widths = await editor
    .locator('td')
    .evaluateAll((cells) => cells.map((c) => Number.parseFloat((c as HTMLElement).style.width) || 0));
  expect(Math.abs(widths[0] - 30)).toBeLessThan(1.5);
  expect(Math.abs(widths[0] + widths[1] - 75)).toBeLessThan(0.1);
  expect(widths[2]).toBe(25);
  expect(widths[3]).toBe(widths[0]);
  expect(widths[4]).toBe(0);
  expect(await html(page)).toContain('<td colspan="2">ef</td>');

  await page.evaluate(() => window.editor.undo.run());
  expect(await html(page)).toBe(TABLE);
});

test('no handle in read-only mode', async ({ page }) => {
  await setup(page, TABLE);
  await page.evaluate(() => window.editor.edit.off());
  const box = (await page.locator('.yahe-element td').first().boundingBox())!;
  await page.mouse.move(box.x + box.width - 1, box.y + box.height / 2);
  await expect(page.locator('.yahe-col-resize')).toBeHidden();
});

test('right to left: the first column is on the right and grows to the left', async ({ page }) => {
  const editor = await setup(page, TABLE, { direction: 'rtl' });
  const box = (await editor.getByText('a', { exact: true }).boundingBox())!;
  await page.mouse.move(box.x + 1, box.y + box.height / 2);
  const handle = page.locator('.yahe-col-resize');
  await expect(handle).toBeVisible();
  const grip = (await handle.boundingBox())!;
  const x = grip.x + grip.width / 2;
  const y = grip.y + grip.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 40, y, { steps: 4 });
  await page.mouse.up();
  const [first, second] = await editor
    .locator('td')
    .evaluateAll((cells) => cells.map((c) => Number.parseFloat((c as HTMLElement).style.width)));
  expect(first).toBeGreaterThan(50);
  expect(Math.abs(first + second - 75)).toBeLessThan(0.1);
});
