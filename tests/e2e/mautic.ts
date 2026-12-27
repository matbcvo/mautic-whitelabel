import { execSync } from 'node:child_process';
import { cpSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Cookie, type Page } from '@playwright/test';

const dir = process.env.MAUTIC_DIR;
if (!dir) {
  throw new Error('MAUTIC_DIR must point to a Mautic installation, see README.md.');
}

export const admin = { username: 'admin', password: 'Maut1cR0cks!' };

export const example = {
  WHITELABEL_BRAND: 'Example',
  WHITELABEL_FOOTER: '© {year} Example Ltd',
  WHITELABEL_PRIMARY_COLOR: '#0f766e',
  WHITELABEL_SIDEBAR_BACKGROUND: '#134e4a',
  WHITELABEL_LOGIN_BACKGROUND: '#ccfbf1',
  WHITELABEL_LOGO: 'branding/logo.svg',
  WHITELABEL_LOGO_DARK: 'branding/logo-dark.svg',
  WHITELABEL_FAVICON: 'branding/favicon.svg',
  WHITELABEL_CUSTOM_CSS: 'branding/custom.css',
};

/** Runs a Mautic console command and returns its exit code and output. */
export function console_(command: string): { code: number; output: string } {
  const php = process.env.MAUTIC_CONSOLE ?? 'php bin/console';
  try {
    return { code: 0, output: execSync(`${php} ${command} 2>&1`, { cwd: dir, encoding: 'utf8' }) };
  } catch (error: any) {
    return { code: error.status, output: error.stdout };
  }
}

/** Writes settings to .env.local, which Mautic reads together with .env. */
export function writeEnv(settings: Record<string, string>): void {
  cpSync(join(__dirname, 'branding'), join(dir!, 'branding'), { recursive: true });
  const lines = Object.entries(settings).map(([name, value]) => `${name}="${value}"`);
  writeFileSync(join(dir!, '.env.local'), [...lines, ''].join('\n'));
}

export function cleanUp(): void {
  console_('mautic:whitelabel --reset');
  rmSync(join(dir!, '.env.local'), { force: true });
  rmSync(join(dir!, 'branding'), { recursive: true, force: true });
}

let session: Cookie[] | undefined;

/** Opens the dashboard, going through the login form the first time only. */
export async function logIn(page: Page): Promise<void> {
  if (session) {
    await page.context().addCookies(session);
    await page.goto('/s/dashboard');
  } else {
    await page.goto('/s/login');
    await page.locator('#username').fill(admin.username);
    await page.locator('#password').fill(admin.password);
    await page.locator('form[name="login"] button[type="submit"]').click();
  }
  await expect(page.locator('.app-sidebar')).toBeVisible();
  session = await page.context().cookies();
}

/** A computed style, with colors as "rgb(...)". */
export async function style(page: Page, selector: string, property: string, pseudo?: string): Promise<string> {
  return page
    .locator(selector)
    .first()
    .evaluate((element, [name, part]) => getComputedStyle(element, part || null).getPropertyValue(name!), [property, pseudo ?? '']);
}

/** Checks that the element shows an image as its background and that the file can be loaded. */
export async function expectImage(page: Page, selector: string, file: RegExp): Promise<void> {
  const image = await style(page, selector, 'background-image', '::before');
  expect(image).toMatch(file);
  const response = await page.request.get(image.replace(/^url\("(.*)"\)$/, '$1'));
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toContain('image/svg+xml');
}
