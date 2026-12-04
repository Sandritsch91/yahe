import { expect, test } from '@playwright/test';
import { caret, html, setup } from './helpers';

// The provider is never contacted: its embed page is answered locally.
test.beforeEach(async ({ page }) => {
  await page.route('https://www.youtube-nocookie.com/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<body style="background:#000">video</body>' }),
  );
});

test('a video is inserted from a link, selected with a click and removed with Backspace', async ({ page }) => {
  const editor = await setup(page, '<p>ab</p>');
  await caret(page, 'a');
  await page.locator('.yahe-btn[data-cmd="insertVideo"]').click();
  await page.keyboard.type('https://youtu.be/dQw4w9WgXcQ');
  await page.keyboard.press('Enter');
  const frame = editor.locator('iframe');
  await expect(frame).toHaveAttribute('src', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
  expect(await html(page)).toMatch(/^<p>a<\/p><p><iframe [^>]+><\/iframe><\/p><p>b<\/p>$/);

  await frame.click({ force: true }); // the video takes no pointer events: the click lands on the paragraph
  await expect(page.locator('.yahe-popup--context')).toHaveAttribute('data-kind', 'video');
  await expect(frame).toHaveClass('yahe-video-selected');
  await page.keyboard.press('Backspace');
  await expect(editor.locator('iframe')).toHaveCount(0);
  await page.keyboard.press('ControlOrMeta+z');
  await expect(editor.locator('iframe')).toHaveCount(1);
});

test('the video bar aligns the video', async ({ page }) => {
  const editor = await setup(
    page,
    '<p>a</p><p><iframe src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"></iframe></p>',
  );
  await editor.locator('iframe').click({ force: true });
  await page.locator('.yahe-popup--context [data-cmd="videoAlign"]').click();
  await page.locator('.yahe-popup--menu [data-value="right"]').click();
  await expect(editor.locator('iframe')).toHaveAttribute('style', 'float: right; margin: 0px 0px 1em 1em;');
  expect(await html(page)).not.toContain('yahe-video-selected');
});

test('the handle resizes the selected video and keeps its aspect ratio', async ({ page }) => {
  const editor = await setup(
    page,
    '<p>a</p><p><iframe src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ" width="320" height="180"></iframe></p>',
  );
  const frame = editor.locator('iframe');
  await frame.click({ force: true });
  const handle = page.locator('.yahe-resize-handle');
  await expect(handle).toBeVisible();
  const start = (await handle.boundingBox())!;
  const x = start.x + start.width / 2;
  const y = start.y + start.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 80, y, { steps: 4 });
  await page.mouse.up();
  await expect(frame).toHaveAttribute('width', '240');
  await expect(frame).toHaveAttribute('height', '135');
  // The handle follows the video's corner.
  const box = (await frame.boundingBox())!;
  const moved = (await handle.boundingBox())!;
  expect(Math.abs(moved.x + moved.width / 2 - (box.x + box.width))).toBeLessThan(3);
  expect(Math.abs(moved.y + moved.height / 2 - (box.y + box.height))).toBeLessThan(3);
  await page.keyboard.press('ControlOrMeta+z');
  await expect(frame).toHaveAttribute('width', '320');
});

test('in a narrow editor the resized video keeps the ratio of its attributes', async ({ page }) => {
  const editor = await setup(
    page,
    '<p>a</p><p><iframe src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ" width="560" height="315"></iframe></p>',
  );
  await page.evaluate(() => {
    (document.querySelector('.yahe') as HTMLElement).style.width = '300px';
  });
  const frame = editor.locator('iframe');
  await frame.click({ force: true });
  const handle = page.locator('.yahe-resize-handle');
  await expect(handle).toBeVisible();
  const start = (await handle.boundingBox())!;
  const x = start.x + start.width / 2;
  const y = start.y + start.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 100, y, { steps: 4 });
  await page.mouse.up();
  const width = Number(await frame.getAttribute('width'));
  const height = Number(await frame.getAttribute('height'));
  expect(width).toBeLessThan(300);
  expect(Math.abs(height - (width * 315) / 560)).toBeLessThanOrEqual(1);
});
