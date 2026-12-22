import { defineConfig } from '@playwright/test';
import local from './playwright.config';
import { demoBase, demoOutDir } from './scripts/demo-config';

const baseURL = `http://127.0.0.1:4174${demoBase}`;

export default defineConfig({
  ...local,
  testDir: './tests/demo',
  use: { ...local.use, baseURL },
  webServer: {
    command: `npm run preview -- --host 127.0.0.1 --port 4174 --strictPort --bypass-lock --outDir ${demoOutDir}`,
    env: { HV_BASE: demoBase },
    url: baseURL,
    reuseExistingServer: false,
  },
});
