import { defineConfig, devices } from '@playwright/test';

const backend = 'http://127.0.0.1:18221';
const frontend = 'http://127.0.0.1:15173';
const runningApp = process.env.FLOWLAB_E2E_BASE_URL;

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  workers: 2,
  reporter: 'list',
  use: {
    ...devices[process.env.FLOWLAB_BROWSER === 'webkit' ? 'Desktop Safari' : 'Desktop Chrome'],
    baseURL: runningApp ?? frontend,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: runningApp ? undefined : [
    {
      command: 'uv run --locked uvicorn flowlab.main:app --host 127.0.0.1 --port 18221',
      cwd: './backend',
      env: { FLOWLAB_PUBLIC_ORIGIN: frontend },
      url: `${backend}/api/health`,
    },
    {
      command: 'npm run preview -- --host 127.0.0.1 --port 15173 --strictPort',
      cwd: './frontend',
      env: { FLOWLAB_BACKEND_URL: backend },
      url: frontend,
    },
  ],
});
