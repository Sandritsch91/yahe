import { expect, test } from '@playwright/test';
import { html, setup } from './helpers';

const GIF = 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==';
const IMG = `<img src="${GIF}" alt="cat" width="120" height="80">`;

test('a caption is added from the image bar, typed, and left with Enter', async ({ page }) => {
  const editor = await setup(page, `<p>a</p><p>${IMG}</p>`);
  await editor.locator('img').click();
  await page.locator('.yahe-popup--context [data-cmd="imageCaption"]').click();
  await page.keyboard.type('A cat');
  await page.keyboard.press('Enter');
  await page.keyboard.type('after');
  expect(await html(page)).toBe(`<p>a</p><figure>${IMG}<figcaption>A cat</figcaption></figure><p>after</p>`);
});

test('Backspace and Delete stay inside the caption', async ({ page }) => {
  const editor = await setup(page, `<figure>${IMG}<figcaption>Cap</figcaption></figure><p>next</p>`);
  await editor.locator('figcaption').click();
  await page.keyboard.press('End');
  await page.keyboard.press('Delete');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Backspace');
  expect(await html(page)).toBe(`<figure>${IMG}<figcaption><br></figcaption></figure><p>next</p>`);
  await page.keyboard.type('New');
  expect(await html(page)).toBe(`<figure>${IMG}<figcaption>New</figcaption></figure><p>next</p>`);
});

test('Backspace at the start of the next paragraph moves to the end of the caption', async ({ page }) => {
  const editor = await setup(page, `<figure>${IMG}<figcaption>Cap</figcaption></figure><p>next</p>`);
  await editor.locator('p').click();
  await page.keyboard.press('Home');
  await page.keyboard.press('Backspace');
  await page.keyboard.type('tion');
  expect(await html(page)).toBe(`<figure>${IMG}<figcaption>Caption</figcaption></figure><p>next</p>`);
});

test('the caption is removed again with the image bar', async ({ page }) => {
  const editor = await setup(page, `<figure>${IMG}<figcaption>Cap</figcaption></figure>`);
  await editor.locator('img').click();
  await page.locator('.yahe-popup--context [data-cmd="imageCaption"]').click();
  expect(await html(page)).toBe(`<p>${IMG}</p>`);
});
