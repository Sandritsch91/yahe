import { expect, type Page, test } from '@playwright/test';
import { caret, setup } from './helpers';

// Screenshots of the editor in its built-in looks: light, dark and the Bootstrap 5 theme. Rendering differs
// between platforms, so the baselines are taken in CI (Chromium on Linux) and only checked there. To update
// them, run the "Update screenshots" workflow and commit the files it uploads.
test.skip(
  ({ browserName }) => browserName !== 'chromium' || process.platform !== 'linux',
  'baselines are for Chromium on Linux',
);

const GIF = 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==';
const CONTENT =
  '<h2>Heading</h2>' +
  '<p>Some <strong>bold</strong>, <em>italic</em> and <a href="https://example.com">linked</a> text.</p>' +
  '<ul><li>One</li><li>Two</li></ul>' +
  '<blockquote><p>A quote</p></blockquote>' +
  '<table style="width: 100%"><tbody><tr><td>cell</td><td>2</td></tr><tr><td>3</td><td>4</td></tr></tbody></table>' +
  `<p><img src="${GIF}" alt="dot" width="40" height="40"></p>`;

async function shoot(page: Page, name: string): Promise<void> {
  await page.setViewportSize({ width: 900, height: 700 });
  await caret(page, 'Some');
  await page.locator('.yahe-btn[data-cmd="paragraphFormat"]').click();
  await expect(page.locator('.yahe-popup--menu')).toBeVisible();
  await expect(page).toHaveScreenshot(`${name}.png`, { maxDiffPixelRatio: 0.01 });
}

test('light', async ({ page }) => {
  await setup(page, CONTENT, { charCounterCount: true });
  await shoot(page, 'light');
});

test('dark', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await setup(page, CONTENT, { theme: 'auto', charCounterCount: true });
  await page.evaluate(() => {
    document.body.style.background = '#111';
  });
  await shoot(page, 'dark');
});

test('Bootstrap 5 theme', async ({ page }) => {
  await setup(page, CONTENT, { charCounterCount: true });
  await page.addStyleTag({ url: '/src/themes/bootstrap5.css' });
  await shoot(page, 'bootstrap5');
});
