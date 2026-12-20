import {defineConfig} from '@playwright/test';
import {browser,build,protocols} from './demo/model.mjs';
export default defineConfig({
  testDir:'./demo',testMatch:'*.spec.mjs',workers:1,retries:0,outputDir:'demo-output/test-results',
  reporter:[['list'],['json',{outputFile:'demo-output/playwright.json'}]],
  metadata:{releaseEvidence:{build,environment:browser,project:'chromium',source:'playwright',protocols}},
  projects:[{name:'chromium',use:{browserName:'chromium',
    launchOptions:process.env.DEMO_CHROMIUM ? {executablePath:process.env.DEMO_CHROMIUM} : {}}}]
});
