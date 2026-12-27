import { expect, test } from '@playwright/test';
import { example, admin, cleanUp, console_, expectImage, logIn, style, writeEnv } from './mautic';

const teal = 'rgb(15, 118, 110)'; // WHITELABEL_PRIMARY_COLOR
const darkTeal = 'rgb(19, 78, 74)'; // WHITELABEL_SIDEBAR_BACKGROUND

test.beforeAll(() => {
  expect(console_('mautic:whitelabel --reset').code).toBe(0);
});

test.afterAll(cleanUp);

test('changes nothing before the command has run', async ({ page }) => {
  writeEnv(example);

  await page.goto('/s/login');
  await expect(page).toHaveTitle('Mautic');
  await expect(page.locator('body')).toContainText('Mautic. All Rights Reserved.');
  await expect(page.locator('[data-source="whitelabel"]')).toHaveCount(0);
});

test.describe('with branding', () => {
  // Nothing in these tests clears the cache: the command alone has to be enough.
  test.beforeAll(() => {
    writeEnv(example);
    const result = console_('mautic:whitelabel');
    expect(result.output).toContain('The branding was published');
    expect(result.code).toBe(0);
  });

  test('login page', async ({ page }, testInfo) => {
    await page.goto('/s/login');

    await expect(page).toHaveTitle('Example');
    await expect(page.locator('body')).toContainText(`© ${new Date().getFullYear()} Example Ltd`);
    await expect(page.locator('body')).not.toContainText('Mautic', { useInnerText: true });
    await expectImage(page, '[name="form-login"]', /\/media\/whitelabel\/logo-\w+\.svg/);
    expect(await style(page, 'form[name="login"] button[type="submit"]', 'background-color')).toBe(teal);

    const favicon = page.locator('link[rel="icon"]');
    await expect(favicon).toHaveCount(1);
    await expect(favicon).toHaveAttribute('type', 'image/svg+xml');
    expect((await page.request.get((await favicon.getAttribute('href'))!)).status()).toBe(200);

    await page.screenshot({ path: testInfo.outputPath('login.png') });
  });

  test('application, also after navigating with Ajax', async ({ page }, testInfo) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));

    await logIn(page);
    await expect(page).toHaveTitle(/\| Example$/);
    await expect(page.locator('#app-footer')).toContainText('Example Ltd');
    await expect(page.locator('#app-footer')).toHaveCSS('letter-spacing', '1px');
    await expect(page.locator('#app-header svg.mautic-logo-text')).toBeHidden();
    await expectImage(page, '#app-header .brand-logo--desktop', /\/logo-\w+\.svg/);
    expect(await style(page, '.app-sidebar', 'background-color')).toBe(darkTeal);
    // Recent activity may list the landing page that another test made in an earlier run.
    await expect(page.locator('body')).not.toContainText(/Mautic(?! meetup)/, { useInnerText: true });
    await expect(page.locator('.nav-sidebar')).not.toContainText('Support Example', { useInnerText: true });
    // Opaque, or the dark sidebar shines through behind the logo.
    expect(await style(page, '#app-header', 'background-color')).toBe('rgb(255, 255, 255)');
    await page.screenshot({ path: testInfo.outputPath('dashboard.png') });

    await page.locator('.nav-sidebar a[href$="/s/contacts"]').first().click();
    await page.waitForURL(/\/s\/contacts/);
    await expect(page).toHaveTitle('Contacts | Example');
    expect(await style(page, '#app-content .btn-primary', 'background-color')).toBe(teal);
    await page.screenshot({ path: testInfo.outputPath('contacts.png') });

    expect(errors).toEqual([]);
  });

  test('dark theme and small screens', async ({ page }, testInfo) => {
    await logIn(page);
    await page.evaluate(() => document.documentElement.setAttribute('theme', 'dark'));
    await expectImage(page, '#app-header .brand-logo--desktop', /\/logo-dark-\w+\.svg/);
    await page.screenshot({ path: testInfo.outputPath('dark.png') });

    await page.setViewportSize({ width: 390, height: 800 });
    await expect(page.locator('#app-header .brand-logo--mobile')).toBeVisible();
    await expectImage(page, '#app-header .brand-logo--mobile', /\/logo-dark-\w+\.svg/);
    await page.screenshot({ path: testInfo.outputPath('phone.png') });
  });

  test('header color', async ({ page }, testInfo) => {
    writeEnv({ ...example, WHITELABEL_HEADER_BACKGROUND: '#7c2d12', WHITELABEL_LOGO: 'branding/logo-dark.svg' });
    expect(console_('mautic:whitelabel').code).toBe(0);
    try {
      await logIn(page);
      expect(await style(page, '#app-header', 'background-color')).toBe('rgb(124, 45, 18)');
      for (const icon of ['.search-button i', '.quick-help i', '#admin-menu i', '.ri-notification-3-line']) {
        expect(await style(page, `#app-header :is(${icon})`, 'color'), icon).toBe('rgb(255, 255, 255)');
      }
      // The open menu is not part of the colored header.
      await page.locator('#admin-menu').click();
      expect(await style(page, '#app-header .dropdown-menu:visible a', 'color')).not.toBe('rgb(255, 255, 255)');
      await page.screenshot({ path: testInfo.outputPath('header.png') });
    } finally {
      writeEnv(example);
      console_('mautic:whitelabel');
    }
  });

  test('error page', async ({ page }, testInfo) => {
    await logIn(page);
    await page.goto('/s/does-not-exist');
    await expect(page).toHaveTitle('Not Found');
    await expect(page.locator('.mautibot-image img')).toHaveCount(1);
    await expect(page.locator('.mautibot-image img')).toBeHidden();
    await expect(page.locator('#app-content')).not.toContainText(/Mautic|Mautibot/, { useInnerText: true });
    await page.screenshot({ path: testInfo.outputPath('error.png') });
  });

  test('leaves content of the user alone', async ({ page, request }) => {
    const authorization = 'Basic ' + Buffer.from(`${admin.username}:${admin.password}`).toString('base64');
    const created = await request.post('/api/pages/new', {
      headers: { authorization },
      data: {
        title: 'Mautic meetup',
        alias: `mautic-meetup-${Date.now()}`,
        isPublished: true,
        customHtml: '<!DOCTYPE html><html><head><title>Mautic meetup</title></head><body>Meet Mautic</body></html>',
      },
    });
    expect(created.status(), await created.text()).toBe(201);
    const { id, alias } = (await created.json()).page;

    // The public landing page gets no branding at all.
    const response = await page.goto(`/${alias}`);
    expect(response!.status()).toBe(200);
    await expect(page).toHaveTitle('Mautic meetup');
    await expect(page.locator('body')).toContainText('Meet Mautic');
    expect(await response!.text()).not.toMatch(/media\/whitelabel|data-source="whitelabel"|Example/);

    // In the application the page keeps its name, next to the brand.
    await logIn(page);
    await page.goto(`/s/pages/view/${id}`);
    await expect(page).toHaveTitle(/Mautic meetup.*\| Example$/s);
    await expect(page.locator('.page-header h1')).toContainText('Mautic meetup');
  });

  test('invalid settings are refused and leave the branding as it was', async ({ page }) => {
    writeEnv({ ...example, WHITELABEL_BRAND: 'Other', WHITELABEL_PRIMARY_COLOR: 'teal' });

    const result = console_('mautic:whitelabel');
    expect(result.code).toBe(1);
    expect(result.output).toContain('WHITELABEL_PRIMARY_COLOR');

    await page.goto('/s/login');
    await expect(page).toHaveTitle('Example');
  });

  test('--dry-run changes nothing, running again updates', async ({ page }) => {
    writeEnv({ WHITELABEL_BRAND: 'Second', WHITELABEL_PRIMARY_COLOR: '#ffcc00' });

    expect(console_('mautic:whitelabel --dry-run').code).toBe(0);
    await page.goto('/s/login');
    await expect(page).toHaveTitle('Example');

    expect(console_('mautic:whitelabel').code).toBe(0);
    await page.reload();
    await expect(page).toHaveTitle('Second');
    const button = 'form[name="login"] button[type="submit"]';
    expect(await style(page, button, 'background-color')).toBe('rgb(255, 204, 0)');
    expect(await style(page, button, 'color'), 'dark text on a light color').toBe('rgb(0, 0, 0)');
  });

  test('--reset brings Mautic back', async ({ page }) => {
    expect(console_('mautic:whitelabel --reset').code).toBe(0);

    await page.goto('/s/login');
    await expect(page).toHaveTitle('Mautic');
    await expect(page.locator('[data-source="whitelabel"]')).toHaveCount(0);
  });
});
