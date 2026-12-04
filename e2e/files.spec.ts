import { expect, test } from '@playwright/test';
import { caret, html, setup } from './helpers';

test('a picked file is uploaded and inserted as a link', async ({ page }) => {
  let fields = '';
  await page.route('**/attachments', async (route) => {
    fields = route.request().postData() ?? '';
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ link: '/files/report.pdf' }) });
  });
  await setup(page, '<p>See </p>', {
    toolbarButtons: ['insertFile'],
    fileUploadURL: '/attachments',
    fileUploadParams: { _token: 'abc' },
  });
  await caret(page, 'See ');
  await page.getByRole('button', { name: 'Insert File' }).click();
  await page.locator('.yahe-popup input[type=file]').setInputFiles({
    name: 'report.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4'),
  });
  await expect.poll(() => html(page)).toBe('<p>See <a href="/files/report.pdf">report.pdf</a></p>');
  expect(fields).toContain('name="file"; filename="report.pdf"');
  expect(fields).toContain('name="_token"');
});
