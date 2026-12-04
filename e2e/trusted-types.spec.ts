import { expect, test } from '@playwright/test';
import { caret, html, paste, setup } from './helpers';

// The test page, served with a policy that enforces Trusted Types and allows only yahe's policy. Every way the
// editor writes HTML is driven once: a missed sink fails only when it runs, not when the editor starts.
test.beforeEach(async ({ page }) => {
  await page.route('**/e2e/fixture.html', async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      headers: {
        ...response.headers(),
        'content-security-policy': "require-trusted-types-for 'script'; trusted-types yahe",
      },
    });
  });
});

test('the editor works on a page that enforces Trusted Types', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  // Not every console error: the dev server's own messages (its WebSocket) are not the editor's business.
  page.on('console', (m) => {
    if (/CSP violation|Trusted|yahe/.test(m.text())) problems.push(m.text());
  });
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => {
      console.error(`CSP violation: ${e.violatedDirective} (${e.sourceFile}:${e.lineNumber})`);
    });
  });
  await page.setViewportSize({ width: 420, height: 800 });
  const editor = await setup(page, '<p>hello world</p><p><img src="/e2e/missing.png" alt=""></p>', {
    toolbarMore: true,
  });
  test.skip(!(await page.evaluate(() => 'trustedTypes' in window)), 'no Trusted Types in this browser');
  await expect(editor).toContainText('hello world');

  // Toolbar: the More row, a dropdown with icons, the colour popup.
  await page.locator('.yahe-btn--more').click();
  await caret(page, 'hello');
  await page.locator('.yahe-btn[data-cmd="paragraphFormat"]').click();
  await page.locator('.yahe-popup--menu [data-value="H2"]').click();
  await caret(page, 'hello');
  await page.locator('.yahe-btn[data-cmd="align"]').click();
  await page.locator('.yahe-popup--menu [data-value="center"]').click();
  await page.locator('.yahe-btn[data-cmd="textColor"]').click();
  await page.keyboard.press('Escape');
  await page.locator('.yahe-btn[data-cmd="insertImage"]').click();
  await expect(page.locator('.yahe-popup--menu')).toBeVisible();
  await page.keyboard.press('Escape');

  // Typing, undo and redo (the history writes its snapshots back), paste, html.set and the code view.
  await caret(page, 'world');
  await page.keyboard.type('!');
  await page.keyboard.press('ControlOrMeta+z');
  await page.keyboard.press('ControlOrMeta+y');
  await paste(page, { 'text/html': '<p><b>pasted</b></p>', 'text/plain': 'pasted' });
  await expect(editor.locator('b', { hasText: 'pasted' })).toHaveCount(1);
  await page.locator('.yahe-btn[data-cmd="fullscreen"]').click();
  await page.locator('.yahe-btn[data-cmd="fullscreen"]').click();
  await page.locator('.yahe-btn[data-cmd="html"]').click();
  await page.locator('.yahe-btn[data-cmd="html"]').click();
  await page.evaluate(() => window.editor.html.set('<p>set <i>later</i></p>'));
  expect(await html(page)).toBe('<p>set <i>later</i></p>');

  // Destroying an editor on a <div> writes its content back into the div.
  const restored = await page.evaluate(() => {
    const div = document.createElement('div');
    div.textContent = 'div';
    document.body.appendChild(div);
    const ed = new window.Yahe(div);
    ed.html.set('<p>back in the <b>div</b></p>');
    ed.destroy();
    return div.innerHTML;
  });
  expect(restored).toBe('<p>back in the <b>div</b></p>');

  expect(problems).toEqual([]);
});
