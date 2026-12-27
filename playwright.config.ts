import { defineConfig } from '@playwright/test';

/*
 * MAUTIC_DIR      Mautic installation with the plugin, as made by tests/e2e/install-*.sh
 * MAUTIC_URL      where that installation is served
 * MAUTIC_CONSOLE  how to run its console, when that is not "php bin/console"
 * BROWSER_CHANNEL "chrome" to use the installed Chrome in place of Playwright's Chromium
 */
export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: process.env.OUTPUT_DIR ?? 'test-results',
  workers: 1, // the tests change the branding of one shared Mautic
  retries: 0,
  timeout: 40_000,
  expect: { timeout: 8_000 },
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: {
    baseURL: process.env.MAUTIC_URL ?? 'http://127.0.0.1:8000',
    channel: process.env.BROWSER_CHANNEL,
    ignoreHTTPSErrors: true, // DDEV uses a local certificate
    viewport: { width: 1280, height: 800 },
    trace: 'retain-on-failure',
  },
});
