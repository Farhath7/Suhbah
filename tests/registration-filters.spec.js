const { test, expect } = require('playwright/test');
const fs = require('node:fs');
const { createPreviewServer } = require('./helpers/registration-filters-preview.cjs');

test('attendance and Quran filters combine, export matching rows, and preserve full-event deletion backups', async ({ page }, testInfo) => {
  const server = createPreviewServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    await page.goto(`http://127.0.0.1:${server.address().port}/admin`);
    await page.locator('[data-tab="registrations"]').click();
    const attendance = () => page.getByRole('combobox', { name: 'Attended before', exact: true });
    const quran = () => page.getByRole('combobox', { name: 'Quran received', exact: true });
    const rows = page.locator('tbody tr');
    await expect(rows).toHaveCount(5);
    await expect(page.getByRole('columnheader', { name: 'S.No', exact: true })).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Registration type', exact: true })).toHaveCount(0);
    await expect(rows.locator('td:first-child')).toHaveText(['1', '2', '3', '4', '5']);
    await expect(quran().locator('option')).toHaveText(['All', 'Yes', 'No']);
    await expect(attendance().locator('option')).toHaveText(['All', 'Yes', 'No']);
    await attendance().selectOption('Yes');
    await expect(rows).toHaveCount(3);
    await quran().selectOption('No');
    await expect(rows).toHaveCount(2);
    await expect(rows.locator('td:first-child')).toHaveText(['1', '2']);
    await page.locator('#registrationEventFilter').selectOption('past');
    await expect(rows).toHaveCount(1);
    await expect(rows.locator('td:first-child')).toHaveText(['1']);
    await expect(rows).toContainText('Bilal Preview');
    await expect(page.getByRole('status')).toContainText('Showing 1 of 3');
    const downloadPromise = page.waitForEvent('download');
    await page.locator('#exportCsv').click();
    const csv = fs.readFileSync(await (await downloadPromise).path(), 'utf8');
    expect(csv).toContain('Bilal Preview');
    expect(csv.split('\n')[0]).toMatch(/^"S.No","Name"/);
    expect(csv.split('\n')[0]).not.toContain('Registration type');
    expect(csv.split('\n')[1]).toMatch(/^"1","Bilal Preview"/);
    expect(csv).not.toContain('Amina Preview');
    expect(csv).not.toContain('Yusuf Preview');
    await page.locator('#deleteEventRegistrations').click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('3 registrations');
    const backupPromise = page.waitForEvent('download');
    await dialog.getByRole('button', { name: 'Export CSV (Excel)', exact: true }).click();
    const backup = fs.readFileSync(await (await backupPromise).path(), 'utf8');
    expect(backup.split('\n').slice(1).map((line) => line.split(',')[0])).toEqual(['"1"', '"2"', '"3"']);
    for (const name of ['Amina', 'Bilal', 'Maryam']) expect(backup).toContain(`${name} Preview`);
    expect(backup).not.toContain('Yusuf Preview');
    await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
    await quran().selectOption('Yes');
    await attendance().selectOption('No');
    await expect(rows).toContainText('No registrations for this selection.');
    await quran().selectOption('');
    await expect(rows).toContainText('Maryam Preview');
    await page.locator('#clearRegistrationFilters').click();
    await expect(rows).toHaveCount(5);
    await expect(attendance()).toHaveValue('');
    await expect(quran()).toHaveValue('');
    await expect(page.locator('#registrationEventFilter')).toHaveValue('');
    await expect(rows).toContainText(['Amina Preview', 'Bilal Preview', 'Maryam Preview', 'Yusuf Preview', 'Zain Preview']);
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 1000 });
      for (const select of [attendance(), quran(), page.locator('#registrationEventFilter')]) {
        const bounds = await select.boundingBox();
        expect(bounds.x).toBeGreaterThanOrEqual(0);
        expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
      }
      await page.screenshot({ path: testInfo.outputPath(`registration-filters-${width}.png`), fullPage: true });
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
