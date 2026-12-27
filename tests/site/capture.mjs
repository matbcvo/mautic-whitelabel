/*
 * Saves pages of a running Mautic as plain HTML in site/preview/<version>, for the preview of the settings composer.
 *
 *   MAUTIC_URL=http://127.0.0.1:8000 node tests/site/capture.mjs <version, such as 7.3>
 *
 * The Mautic must be one made by tests/e2e/install-mautic.sh, without branding. A few contacts are added to it.
 */
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { chromium } from '@playwright/test';

const base = new URL(process.env.MAUTIC_URL ?? 'http://127.0.0.1:8000');
const version = process.argv[2];
if (!/^\d+\.\d+$/.test(version ?? '')) throw new Error('Give the version of this Mautic, such as 7.3');
const previews = new URL('../../site/preview/', import.meta.url).pathname;
const target = join(previews, version);
const admin = { username: 'admin', password: 'Maut1cR0cks!' };
const people = ['Mari Tamm', 'Jonas Weber', 'Aiko Mori', 'Lucía Romero', 'Sam Carter', 'Nadia Haddad', 'Erik Lund', 'Priya Nair'];

const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL });
const context = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1280, height: 800 } });

for (const [i, person] of people.entries()) {
  const [firstname, lastname] = person.split(' ');
  const response = await context.request.post(new URL('/api/contacts/new', base).href, {
    headers: { authorization: 'Basic ' + Buffer.from(`${admin.username}:${admin.password}`).toString('base64') },
    data: { firstname, lastname, email: `contact${i + 1}@example.com`, points: (i * 7) % 40 },
  });
  if (!response.ok()) throw new Error(`Could not add a contact: ${response.status()} ${await response.text()}`);
}

// The API calls above left a session behind.
await context.clearCookies();
const page = await context.newPage();

// The files to save, and the URLs of everything the pages load.
const files = new Map();
const urls = new Set();
page.on('response', (response) => {
  const type = response.request().resourceType();
  if (new URL(response.url()).origin === base.origin && ['stylesheet', 'font', 'image'].includes(type) && response.ok()) {
    if (!response.url().includes('GrapesJs')) urls.add(response.url());
  }
});

async function capture(name) {
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(1500); // the charts are animated

  // Also loads what only the dark theme and small screens need.
  await page.evaluate(() => document.documentElement.setAttribute('theme', 'dark'));
  await page.setViewportSize({ width: 390, height: 800 });
  await page.waitForLoadState('networkidle');
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.evaluate(() => document.documentElement.setAttribute('theme', 'light'));
  await page.waitForTimeout(1500);

  const html = await page.evaluate((origin) => {
    if (document.querySelector('[data-source="whitelabel"]')) {
      throw new Error('This Mautic has branding. Remove it first: php bin/console mautic:whitelabel --reset');
    }

    for (const canvas of document.querySelectorAll('canvas')) {
      const image = document.createElement('img');
      image.src = canvas.toDataURL();
      image.alt = '';
      image.style.cssText = 'display:block;width:100%;height:auto';
      canvas.replaceWith(image);
    }

    // External stylesheets are the fonts of the email editor.
    const useless = [
      'script, noscript, iframe, input[type="hidden"]',
      'link:not([rel="stylesheet"], [rel="icon"])',
      `link[rel="stylesheet"]:not([href^="/"], [href^="${origin}"])`,
      'link[href*="GrapesJs"]',
      'meta[name="csrf-token"]',
    ];
    document.querySelectorAll(useless.join()).forEach((element) => element.remove());

    for (const element of document.querySelectorAll('*')) {
      for (const { name, value } of [...element.attributes]) {
        if (/^on|token|csrf/i.test(name)) element.removeAttribute(name);
        else if (value.startsWith(`${origin}/`)) element.setAttribute(name, value.slice(origin.length));
      }
      for (const name of ['src', 'href']) {
        const value = element.getAttribute(name);
        // Files become relative to the page. Links stay as they are: they are not followed in the preview.
        if (value?.startsWith('/') && element.matches('link, img, source')) {
          element.setAttribute(name, new URL(value, origin).pathname.slice(1));
        }
      }
    }

    const policy = document.createElement('meta');
    policy.httpEquiv = 'Content-Security-Policy';
    policy.content = "script-src 'none'; form-action 'none'; connect-src 'none'";
    document.head.prepend(policy);

    return `<!DOCTYPE html>\n<!-- A page of Mautic (https://github.com/mautic/mautic, GPL-3.0), saved without its scripts. -->\n${document.documentElement.outerHTML}\n`;
  }, base.origin);

  files.set(`${name}.html`, html);
  urls.add(await page.locator('link[rel="icon"]').first().evaluate((link, origin) => new URL(link.getAttribute('href'), origin).href, base.origin));
}

await page.goto(new URL('/s/login', base).href);
await capture('login');

await page.goto(new URL('/s/login', base).href);
await page.locator('#username').fill(admin.username);
await page.locator('#password').fill(admin.password);
await page.locator('form[name="login"] button[type="submit"]').click();
await page.locator('.app-sidebar').waitFor();
await capture('dashboard');

await page.goto(new URL('/s/contacts', base).href);
await capture('contacts');

for (const url of urls) {
  const response = await context.request.get(url);
  if (!response.ok()) throw new Error(`Could not load ${url}`);
  files.set(decodeURIComponent(new URL(url).pathname).slice(1), await response.body());
}
await browser.close();

rmSync(target, { recursive: true, force: true });
for (const [name, content] of files) {
  mkdirSync(dirname(join(target, name)), { recursive: true });
  writeFileSync(join(target, name), content);
}

// The versions the composer can show, newest first.
const versions = readdirSync(previews)
  .filter((name) => /^\d+\.\d+$/.test(name))
  .sort((a, b) => b.localeCompare(a, 'en', { numeric: true }));
writeFileSync(join(previews, 'versions.json'), JSON.stringify(versions));
console.log(`Saved ${files.size} files:\n${[...files].map(([name, content]) => `${name} ${content.length}`).join('\n')}`);
