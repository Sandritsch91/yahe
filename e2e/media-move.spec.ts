import { expect, type Locator, type Page, test } from '@playwright/test';
import { html, setup } from './helpers';

const GIF = 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==';
const IMG = `<img src="${GIF}" alt="dot" width="40" height="40">`;
const YT = 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ';

test.beforeEach(async ({ page }) => {
  await page.route('https://www.youtube-nocookie.com/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<body style="background:#000">video</body>' }),
  );
});

/** Drags from the middle of `from` to the point (x, y). */
async function drag(page: Page, from: Locator, x: number, y: number): Promise<void> {
  const box = (await from.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 10, box.y + box.height / 2 + 10, { steps: 3 });
  await page.mouse.move(x, y, { steps: 5 });
  await expect(page.locator('.yahe-drop-marker')).toBeVisible();
  await page.mouse.up();
}

test('an image is dragged into the text of another paragraph', async ({ page }) => {
  const editor = await setup(page, `<p>${IMG}</p><p>hello world</p>`);
  const word = (await editor.getByText('hello world').boundingBox())!;
  // Between "hello" and " world": the caret position of the first word's end.
  const end = await editor.getByText('hello world').evaluate((p) => {
    const r = document.createRange();
    r.setStart(p.firstChild!, 5);
    return r.getBoundingClientRect().left;
  });
  await drag(page, editor.locator('img'), end, word.y + word.height / 2);
  await expect.poll(() => html(page)).toBe(`<p>hello${IMG} world</p>`);
  await expect(editor.locator('img')).toHaveClass('yahe-img-selected');
  await page.evaluate(() => window.editor.undo.run());
  expect(await html(page)).toBe(`<p>${IMG}</p><p>hello world</p>`);
});

test('a captioned image moves with its figure, between blocks', async ({ page }) => {
  const editor = await setup(page, `<figure>${IMG}<figcaption>Cap</figcaption></figure><p>one</p><p>two</p>`);
  const two = (await editor.getByText('two').boundingBox())!;
  await drag(page, editor.locator('img'), two.x + 5, two.y + two.height - 2);
  await expect.poll(() => html(page)).toBe(`<p>one</p><p>two</p><figure>${IMG}<figcaption>Cap</figcaption></figure>`);
});

test('a selected video moves with its paragraph', async ({ page }) => {
  const editor = await setup(page, `<p><iframe src="${YT}" width="320" height="180"></iframe></p><p>one</p><p>two</p>`);
  const frame = editor.locator('iframe');
  await frame.click({ force: true });
  await expect(frame).toHaveClass('yahe-video-selected');
  const two = (await editor.getByText('two').boundingBox())!;
  await drag(page, frame, two.x + 5, two.y + 2);
  await expect
    .poll(async () => (await html(page)).replace(/<iframe[^>]*><\/iframe>/, 'VIDEO'))
    .toBe('<p>one</p><p>VIDEO</p><p>two</p>');
  await expect(frame).toHaveClass('yahe-video-selected');
});

test('a click without moving still selects the image, and imageMove: false leaves dragging to the browser', async ({
  page,
}) => {
  const editor = await setup(page, `<p>a${IMG}b</p>`);
  await editor.locator('img').click();
  await expect(page.locator('.yahe-popup--context')).toHaveAttribute('data-kind', 'image');
  expect(await html(page)).toBe(`<p>a${IMG}b</p>`);

  // With imageMove: false the browser's own drag starts. (A real native drag hangs WebKit's test driver, so the
  // drag start is checked instead.)
  const off = await setup(page, `<p>${IMG}</p><p>x</p>`, { imageMove: false });
  const prevented = await off.locator('img').evaluate((img) => {
    const e = new DragEvent('dragstart', { bubbles: true, cancelable: true });
    img.dispatchEvent(e);
    return e.defaultPrevented;
  });
  expect(prevented).toBe(false);
  const img = (await off.locator('img').boundingBox())!;
  await page.mouse.move(img.x + 5, img.y + 5);
  await page.mouse.down();
  await expect(page.locator('.yahe-drop-marker')).toBeHidden();
  await page.mouse.up();
});
