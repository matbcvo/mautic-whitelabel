import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const branding = join(__dirname, '../e2e/branding');

const preview = (page: Page) => page.frameLocator('#preview');

test.beforeEach(async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('response', (response) => response.status() >= 400 && problems.push(`${response.status()} ${response.url()}`));
  page.on('request', (request) => /^(blob:|data:|http:\/\/127\.0\.0\.1:8090\/)/.test(request.url()) || problems.push(`external: ${request.url()}`));
  (page as any).problems = problems;

  await page.goto('/');
  await expect(preview(page).locator('.app-sidebar')).toBeVisible();
});

test.afterEach(({ page }) => {
  expect((page as any).problems).toEqual([]);
});

test('starts with the standard look of Mautic', async ({ page }) => {
  await expect(page.locator('#tab-title')).toHaveText('Dashboard | Mautic');
  await expect(preview(page).locator('#app-header .brand-logo--desktop > svg').first()).toBeVisible();
  await expect(preview(page).locator('#app-footer')).toContainText('Mautic. All Rights Reserved.');
  await expect(page.locator('#env')).toHaveText('# Change a setting to see it here');
  await expect(page.getByRole('button', { name: 'Copy settings' })).toBeDisabled();
});

test('the example brands every page', async ({ page }, testInfo) => {
  await page.getByRole('button', { name: 'Fill in an example' }).click();
  await expect(page.locator('#env')).toHaveText(
    [
      'WHITELABEL_BRAND="Example"',
      'WHITELABEL_FOOTER="© {year} Example Ltd"',
      'WHITELABEL_PRIMARY_COLOR="#0f766e"',
      'WHITELABEL_SIDEBAR_BACKGROUND="#134e4a"',
      'WHITELABEL_LOGIN_BACKGROUND="#ccfbf1"',
      'WHITELABEL_LOGO="branding/logo.svg"',
      'WHITELABEL_LOGO_DARK="branding/logo-dark.svg"',
      'WHITELABEL_FAVICON="branding/favicon.svg"',
      '',
    ].join('\n'),
  );

  for (const [name, title] of [['Dashboard', 'Dashboard | Example'], ['Contacts', 'Contacts | Example'], ['Login', 'Example']]) {
    await page.getByRole('button', { name, exact: true }).click();
    await expect(page.locator('#tab-title')).toHaveText(title);
    await expect(preview(page).locator('body')).toContainText(`© ${new Date().getFullYear()} Example Ltd`);
    await expect(preview(page).locator('body')).not.toContainText('Mautic', { useInnerText: true });
    await expect(preview(page).locator('.btn-primary:visible').first()).toHaveCSS('background-color', 'rgb(15, 118, 110)');
    await page.screenshot({ path: testInfo.outputPath(`${name}.png`) });
  }

  await page.getByRole('button', { name: 'Clear all' }).click();
  await expect(page.locator('#tab-title')).toHaveText('Mautic');
  await expect(page.locator('#step-files')).toBeHidden();
});

test('the preview turns to where a setting can be seen', async ({ page }, testInfo) => {
  await page.getByLabel('Login page', { exact: true }).fill('#112233');
  await expect(preview(page).locator('body')).toHaveCSS('background-color', 'rgb(17, 34, 51)');

  await page.getByLabel('Logo for the dark theme', { exact: true }).setInputFiles(join(branding, 'logo-dark.svg'));
  await expect(preview(page).locator('html')).toHaveAttribute('theme', 'dark');

  await page.getByLabel('Logo for phones', { exact: true }).setInputFiles(join(branding, 'favicon.svg'));
  await expect(preview(page).locator('#app-header .brand-logo--mobile')).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('phone.png') });
});

test('every version of Mautic can be shown', async ({ page, request }, testInfo) => {
  const versions: string[] = await (await request.get('/preview/versions.json')).json();
  await page.getByRole('button', { name: 'Fill in an example' }).click();
  await page.getByRole('button', { name: 'Login', exact: true }).click();

  for (const version of [...versions].reverse()) {
    await page.getByRole('button', { name: `Mautic ${version}` }).click();
    await expect(page.locator('#preview')).toHaveAttribute('src', `preview/${version}/login.html`);
    await expect(preview(page).locator('body')).toContainText(`© ${new Date().getFullYear()} Example Ltd`);
    await expect(preview(page).locator('body')).not.toContainText('Mautic', { useInnerText: true });
    await expect(preview(page).locator('.mautic-logo')).toBeHidden();
    await expect(preview(page).locator('.btn-primary')).toHaveCSS('background-color', 'rgb(15, 118, 110)');
    // Mautic 7.3 has a new login page, with a heading.
    await expect(preview(page).getByRole('heading', { name: 'Log in' })).toHaveCount(parseFloat(version) < 7.3 ? 0 : 1);
    await page.screenshot({ path: testInfo.outputPath(`${version}.png`) });
  }
});

test('settings can be imported, changed and copied', async ({ page }, testInfo) => {
  await page.getByLabel('Header', { exact: true }).fill('#123456'); // is replaced
  await page.getByRole('button', { name: 'Import' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Import' }).click();
  await expect(page.locator('#import-error')).toContainText('no settings that start with WHITELABEL_');
  await page.locator('#import-text').fill(
    [
      'APP_ENV=prod',
      'DATABASE_PASSWORD="secret"',
      'WHITELABEL_BRAND="Old name" # comment',
      "WHITELABEL_FOOTER='© {year} Example Ltd'",
      'WHITELABEL_PRIMARY_COLOR=#0f766e',
      'WHITELABEL_LOGO="files/brand/logo.svg"',
      'WHITELABEL_CUSTOM_CSS="files/brand/extra.css"',
      'WHITELABEL_COLOUR="red"',
    ].join('\n'),
  );
  await expect(page.locator('#import-error')).toBeEmpty();
  await page.screenshot({ path: testInfo.outputPath('dialog.png') });
  await page.getByRole('dialog').getByRole('button', { name: 'Import' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.locator('#imported')).toContainText('Imported 5 settings.');
  await expect(page.locator('#imported')).toContainText('WHITELABEL_COLOUR');
  await expect(page.locator('#tab-title')).toHaveText('Dashboard | Old name');
  await expect(page.locator('#step-files')).toBeHidden();
  await page.screenshot({ path: testInfo.outputPath('imported.png') });

  const lines = (brand: string) =>
    [
      `WHITELABEL_BRAND="${brand}"`,
      'WHITELABEL_FOOTER="© {year} Example Ltd"',
      'WHITELABEL_PRIMARY_COLOR="#0f766e"',
      'WHITELABEL_LOGO="files/brand/logo.svg"',
      'WHITELABEL_CUSTOM_CSS="files/brand/extra.css"',
      '',
    ].join('\n');
  await page.getByLabel('Name', { exact: true }).fill('New name');
  await page.getByRole('button', { name: 'Copy settings' }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(lines('New name'));

  // The paths also survive a reload, and the preview works once the files are there.
  await expect(page).toHaveURL(/brand=New\+name.*logo=/);
  await page.reload();
  await expect(page.locator('#env')).toHaveText(lines('New name'));
  await page.getByLabel('Logo', { exact: true }).setInputFiles(join(branding, 'logo.svg'));
  await expect(preview(page).locator('#app-header .brand-logo--desktop > svg').first()).toBeHidden();
  await page.getByLabel('Added after everything else', { exact: true }).fill('#app-footer { letter-spacing: 3px; }');
  await expect(preview(page).locator('#app-footer')).toHaveCSS('letter-spacing', '3px');
  await expect(page.locator('#env')).toHaveText(lines('New name'));
  await expect(page.locator('#files code')).toHaveText(['files/brand/logo.svg', 'files/brand/extra.css']);
  expect(page.url()).not.toContain('secret');
});

test('links in the preview stay in the preview', async ({ page }) => {
  await preview(page).locator('.nav-sidebar a[href="/s/contacts"]').first().click();
  await expect(page.locator('#tab-title')).toHaveText('Contacts | Mautic');
  await expect(preview(page).locator('body')).toContainText('Mari Tamm');
  await preview(page).locator('.nav-sidebar a[href="/s/segments"]').first().click();
  await expect(page.locator('#tab-title')).toHaveText('Contacts | Mautic');
});

test('mistakes are explained and left out', async ({ page }) => {
  await page.getByLabel('Name', { exact: true }).fill('A <b>');
  await page.getByLabel('Primary', { exact: true }).fill('teal');
  await page.getByLabel('Logo width', { exact: true }).fill('90');
  await expect(page.locator('#primary_color-error')).toHaveText('Use a hex color such as #1a73e8');
  await expect(page.locator('#env')).toHaveText('WHITELABEL_LOGO_WIDTH="90"\n');
  await expect(page.locator('#problems')).toContainText('WHITELABEL_BRAND, WHITELABEL_PRIMARY_COLOR');
  await expect(page.locator('#tab-title')).toHaveText('Dashboard | Mautic');

  await page.getByLabel('Logo', { exact: true }).setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: Buffer.from('GIF89a') });
  await expect(page.locator('#logo-error')).toHaveText('logo.png is not a valid png image');
  await page.getByLabel('Phone home screen icon', { exact: true }).setInputFiles(join(branding, 'favicon.svg'));
  await expect(page.locator('#touch_icon-error')).toContainText('use one of these file types: png');
});

test('the address keeps the settings, and copying works', async ({ page }) => {
  await page.getByLabel('Name', { exact: true }).fill("Tom & Jerry's");
  await page.getByLabel('Menu', { exact: true }).fill('#134e4a');
  await expect(page).toHaveURL(/#brand=.*sidebar_background=/);
  await page.reload();
  await expect(page.locator('#tab-title')).toHaveText("Dashboard | Tom & Jerry's");
  await expect(preview(page).locator('.app-sidebar')).toHaveCSS('background-color', 'rgb(19, 78, 74)');

  await page.getByRole('button', { name: 'Copy settings' }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    'WHITELABEL_BRAND="Tom & Jerry\'s"\nWHITELABEL_SIDEBAR_BACKGROUND="#134e4a"\n',
  );
});

test('custom CSS is applied and can be downloaded', async ({ page }) => {
  await page.getByLabel('Added after everything else', { exact: true }).fill('#app-footer { letter-spacing: 3px; }');
  await expect(preview(page).locator('#app-footer')).toHaveCSS('letter-spacing', '3px');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download' }).click();
  expect((await download).suggestedFilename()).toBe('custom.css');
});

test('fits on a phone', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Fill in an example' }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await page.screenshot({ path: testInfo.outputPath('narrow.png'), fullPage: true });
});

test('fills the window, and only the columns scroll', async ({ page }, testInfo) => {
  for (const [width, height] of [[1500, 950], [1366, 650], [1000, 700], [2200, 1300]]) {
    await page.setViewportSize({ width, height });
    const size = await page.evaluate(() => {
      const { scrollWidth, scrollHeight } = document.documentElement;
      return { scrollWidth, scrollHeight, bottom: document.querySelector('main')!.getBoundingClientRect().bottom };
    });
    expect(size).toEqual({ scrollWidth: width, scrollHeight: height, bottom: height });
    await page.screenshot({ path: testInfo.outputPath(`${width}.png`) });
  }
  await page.locator('.legal').scrollIntoViewIfNeeded();
  await expect(page.locator('.legal')).toBeInViewport({ ratio: 1 });
  await page.setViewportSize({ width: 1366, height: 650 });
  await page.locator('.legal').scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath('end.png') });
});
