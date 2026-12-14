import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('sustentación con borrador previo, edición y comparación en vivo', async ({page}) => {
  const calls:number[] = [];
  await page.setViewportSize({width:1280,height:720});
  page.on('request',request=>{
    if(request.url().endsWith('/api/demos/clinica'))calls.push(request.postDataJSON().capacity);
  });
  await page.goto('/?sustentar=1');
  await page.getByRole('link',{name:'Ver propuesta de IA'}).press('Enter');
  await expect(page.getByText(/Qwen3/)).toBeVisible();
  await page.getByRole('link',{name:'Revisar en el editor'}).press('Enter');
  const run=page.getByRole('button',{name:'Simular y comparar'});
  await expect(run).toBeDisabled();
  await page.getByRole('button',{name:'2 consultorios',exact:true}).press('Enter');
  await expect(run).toBeInViewport({ratio:1});
  expect(calls).toEqual([]);
  await run.press('Enter');
  await page.getByRole('button',{name:'Ver cola máxima'}).press('Enter');
  expect(calls.sort()).toEqual([1,2]);
  await expect(page.getByRole('slider')).toHaveAttribute('aria-valuetext',/106.*Base 5.*Alternativa 0/);
  await page.getByRole('link',{name:'Ver cambio',exact:true}).press('Enter');
  await page.getByRole('button',{name:'16 altas'}).press('Enter');
  await page.getByRole('link',{name:'Ver resultado',exact:true}).press('Enter');
  await expect(page.getByText(/El público eligió 16 altas. SimPy registró 18/)).toBeVisible();
});

test('rechaza datos incompatibles y permite reintentar sin perder capacidad',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/?sustentar=3');
  await page.route('**/api/demos/clinica',async route=>{
    const response=await route.fetch();
    const json=await response.json();
    json.config.seed=88;
    await route.fulfill({response,json});
  });
  await page.getByRole('button',{name:'2 consultorios',exact:true}).click();
  await page.getByRole('button',{name:'Simular y comparar'}).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await page.unroute('**/api/demos/clinica');
  await page.getByRole('button',{name:'Simular y comparar'}).click();
  await expect(page.getByRole('button',{name:'Ver cola máxima'})).toBeVisible();
});

test('portada y propuesta con teclado, salida y movimiento reducido',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/?sustentar=1');
  for(const name of ['Ver propuesta de IA','Revisar en el editor']){
    const link=page.getByRole('link',{name});
    await expect(link).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390);
    expect((await new AxeBuilder({page}).analyze()).violations.map(v=>v.id)).toEqual([]);
    await link.press('Enter');
  }
  await expect(page.getByRole('button',{name:'Simular y comparar'})).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/\/$/);
});
