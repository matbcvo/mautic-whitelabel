import { defineConfig } from '@playwright/test';

/** Tests of the settings composer in site/. They need site/preview, made by tests/site/capture.mjs. */
export default defineConfig({
  testDir: 'tests/site',
  outputDir: 'test-results/site',
  fullyParallel: true,
  timeout: 20_000,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: {
    baseURL: 'http://127.0.0.1:8090',
    channel: process.env.BROWSER_CHANNEL,
    viewport: { width: 1500, height: 950 },
    permissions: ['clipboard-read', 'clipboard-write'],
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'php -S 127.0.0.1:8090 -t site',
    url: 'http://127.0.0.1:8090',
    env: { PHP_CLI_SERVER_WORKERS: '6' },
    reuseExistingServer: !process.env.CI,
  },
});
