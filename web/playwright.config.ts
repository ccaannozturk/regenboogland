import { defineConfig } from '@playwright/test';

// Every run builds into its own folder and serves on its own port, so several runs (several builders) never collide.
// tools/check.py builds first (with retries) and sets E2E_PREBUILT=1, so the web server only has to serve the finished build.
process.env.E2E_RUN = process.env.E2E_RUN || String(process.pid);
const run = Number(process.env.E2E_RUN);
const port = Number(process.env.E2E_PORT || 4200 + (run % 700));
const dir = '.e2e/' + run;
const serve = `npx vite preview --outDir ${dir} --port ${port} --strictPort --bypass-lock`;

export default defineConfig({
  testDir: 'e2e',
  timeout: 120_000,
  fullyParallel: true,
  workers: process.env.E2E_WORKERS ? Number(process.env.E2E_WORKERS) : 4,
  reporter: [['list']],
  outputDir: 'test-results/' + run,
  use: { channel: 'chrome', baseURL: `http://localhost:${port}`, headless: true, permissions: ['microphone'], launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] } },
  webServer: {
    command: process.env.E2E_PREBUILT === '1' ? serve : `npx vite build --outDir ${dir} --emptyOutDir --bypass-lock && ${serve}`,
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
