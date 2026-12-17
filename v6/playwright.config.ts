import { defineConfig, devices } from '@playwright/test';
export default defineConfig({
  testDir:'./e2e',
  use:{
    ...devices['iPhone 13'],
    defaultBrowserType:'chromium',
    baseURL:'http://127.0.0.1:4173/skate-progression/',
    launchOptions:process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{},
  },
  webServer:{command:'npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',url:'http://127.0.0.1:4173/skate-progression/',reuseExistingServer:!process.env.CI},
});
