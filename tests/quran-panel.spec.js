const { test, expect } = require('playwright/test');
const { createPreviewServer } = require('./helpers/contribution-preview.cjs');
let server, base;
test.beforeAll(async () => {
  server = createPreviewServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.afterAll(async () => { await new Promise(resolve => server.close(resolve)); });

test('translations fade in after the library and link to separate reading and download files', async ({ page }) => {
  const requested = [];
  page.on('request', request => { if (request.url().endsWith('.pdf')) requested.push(request.url()); });
  await page.goto(base);
  const section = page.locator('#quran-library + #quran-translations');
  await expect(section).toHaveCSS('opacity', '0');
  await section.evaluate(el => el.scrollIntoView({ behavior: 'instant', block: 'center' }));
  await expect(section).toHaveCSS('opacity', '1');
  expect(requested).toEqual([]);
  for (const [label, language, filename] of [
    ['Read in English', 'English', 'quran-english.pdf'],
    ['Read in Urdu', 'Roman Urdu', 'quran-roman-urdu.pdf'],
  ]) {
    const read = section.getByRole('link', { name: label });
    const download = section.getByRole('link', { name: 'Download PDF in ' + language });
    await expect(read).toHaveAttribute('href', '/assets/translations/' + filename);
    await expect(read).toHaveAttribute('target', '_blank');
    await expect(download).toHaveAttribute('href', await read.getAttribute('href'));
    await expect(download).toHaveAttribute('download', '');
  }
});

test('translations open directly on narrow screens without motion when requested', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(base + '/#quran-translations');
  const section = page.locator('#quran-translations');
  await expect(section).toBeInViewport();
  await expect(section).toHaveCSS('transition-property', 'none');
  await expect(section).toHaveCSS('opacity', '1');
  expect(await section.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
});

for (const width of [360, 390, 1440]) test(`compact Quran panel preserves navigation and search at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 1000 });
  await page.goto(`${base}/#quran-library`);
  await page.evaluate(() => document.fonts.ready);
  const first = page.locator('#quran-juz-1');
  await expect(first).toBeVisible();
  expect((await first.boundingBox()).height).toBeLessThan(310);
  await expect(first.locator('.quran-surah-link')).toHaveCount(2);
  const beginning = await first.locator('.quran-surah-link').nth(1).getAttribute('href');
  await page.locator('[data-juz="2"]').click();
  const second = page.locator('#quran-juz-2');
  await expect(second).toBeVisible();
  await expect(second.locator('.quran-surah-link').first()).toHaveAttribute('href', beginning);
  await expect(second.locator('.quran-surah-continue').first()).toHaveAttribute('href', await second.locator('.quran-open-juz').getAttribute('href'));
  await page.locator('[data-juz="30"]').click();
  await expect(page.locator('#quran-juz-30')).toBeVisible();
  const list = page.locator('#quran-juz-30 .quran-surahs');
  const bounds = await list.evaluate(el => ({ height: el.clientHeight, content: el.scrollHeight, columns: getComputedStyle(el).gridTemplateColumns.split(' ').length }));
  expect(bounds.content).toBeLessThanOrEqual(bounds.height + 1);
  expect(bounds.columns).toBe(width >= 900 ? 5 : 3);
  expect(bounds.height).toBeLessThan(width >= 900 ? 360 : 560);
  await expect(page.locator('#quran-juz-30 .quran-surah-link')).toHaveCount(37);
  await expect(page.locator('#quran-juz-30 .quran-surah-page')).toHaveCount(0);
  await expect(page.locator('#quran-juz-30 .quran-surah-link').last()).toContainText('An-Nas');
  const arabic = await page.locator('#quran-juz-30 [lang="ar"]').evaluate(el => ({ size: parseFloat(getComputedStyle(el).fontSize), alignment: getComputedStyle(el).textAlign }));
  expect(arabic.size).toBeGreaterThanOrEqual(40);
  expect(arabic.alignment).toBe('center');
  await page.locator('#quranSearch').fill('fatihah');
  await expect(first).toBeVisible();
  await expect(first.locator('li:visible')).toHaveCount(1);
  await expect(first.locator('li:visible')).toContainText('Al-Fatihah');
  await page.locator('#quranSearch').fill('no-such-surah');
  await expect(page.locator('#quranEmpty')).toBeVisible();
  await page.locator('#quranClear').click();
  await expect(page.locator('.quran-juz-button:visible')).toHaveCount(30);
  await page.locator('[data-juz="23"]').click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
});
