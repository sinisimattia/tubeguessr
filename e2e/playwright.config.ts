import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';

/**
 * Playwright config for the end-to-end suite.
 *
 * The suite runs against the docker dev stack (`npm run dev:up`), so there is no `webServer`
 * block: the stack is not something a test run should start or stop. The webapp's address is
 * the stack's own: `PUBLIC_WEBAPP_URL` from the root `.env`, unless `E2E_BASE_URL` names
 * another webapp.
 */
const rootEnv = path.resolve(__dirname, '..', '.env');
if (fs.existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const baseURL = process.env.E2E_BASE_URL ?? process.env.PUBLIC_WEBAPP_URL;
if (!baseURL) throw new Error('Set PUBLIC_WEBAPP_URL in the root .env, or E2E_BASE_URL, to run the e2e suite.');

export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.ts',
  // One game server and one fixture playlist: tests share them, so they run one at a time.
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  // Pinned next to this file: Playwright's defaults sit beside the nearest package.json,
  // which is the repository root's, where `.gitignore` does not expect them.
  outputDir: './test-results',
  reporter: [['list'], ['html', { open: 'never', outputFolder: './playwright-report' }]],
  use: {
    baseURL,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
