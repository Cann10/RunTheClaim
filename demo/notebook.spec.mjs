import {expect,test} from '@playwright/test';
import {fixture} from './model.mjs';
test.beforeEach(async ({page})=>{
  await page.route('https://notebook.example/**',r=>r.fulfill({contentType:'text/html',body:fixture}));
});
test('[gate:save-migration] preserves legacy notes',async ({page})=>{
  await page.addInitScript(()=>localStorage.setItem('notebook',JSON.stringify({schema:1,notes:['Ring the library']})));
  await page.goto('https://notebook.example/');
  await expect(page.getByRole('listitem')).toHaveText('Ring the library');
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('notebook'))))
    .toEqual({schema:2,entries:[{text:'Ring the library'}]});
});
test('[gate:first-link] opens a chosen book on first load',async ({page})=>{
  await page.goto('https://notebook.example/?book=Travel');
  await expect(page.getByRole('status')).toHaveText('Travel ready');
});
test('[gate:keyboard-preview] supports keyboard activation',async ({page})=>{
  await page.goto('https://notebook.example/');
  const preview=page.getByRole('button',{name:'Preview paper sound'});
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(preview).toBeFocused({timeout:1200});
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status')).toHaveText('Preview played');
});

