import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('compara tres capacidades de cada sector y abre la configuración seleccionada', async ({page}) => {
  await page.setViewportSize({width: 1280, height: 720});
  await page.goto('/');
  const steps = page.getByRole('group', {name: 'Etapas del modelo'});
  await steps.getByRole('button', {name:'Proceso'}).press('Enter');
  await expect(page.locator('#recorrido [role=status]')).toContainText('se forma una cola');
  await page.getByRole('link', {name:'Probar un ejemplo'}).press('Enter');
  const lab = page.locator('#laboratorio');
  for (const [sector,expected] of Object.entries({'Manufactura':'15 de 30','Logística':'22 de 40','Servicios':'27.79 de','Administración':'66 de 96','Salud':'18 de 20'})) {
    await lab.getByRole('button',{name:sector,exact:true}).press('Enter');
    await expect(lab.locator('tbody tr')).toHaveCount(3);
    await expect(lab.locator('.lab-outcome')).toContainText(expected);
  }
  await lab.getByRole('button',{name:'1',exact:true}).press('Enter');
  await expect(lab.locator('.lab-outcome')).toContainText('14 de 20');
  await lab.getByRole('button',{name:'2',exact:true}).press('Enter');
  await expect(lab.locator('.lab-outcome')).toContainText('18 de 20');
  await expect(lab.locator('.lab-peak')).toContainText('2 recorridos pendientes');
  await lab.getByRole('slider').press('ArrowRight');
  await expect(lab.locator('.lab-outcome')).toContainText('de 18 recorridos completos');
  await expect(lab.getByRole('slider')).toHaveAttribute('aria-valuetext','7 minutos');
  const report = await new AxeBuilder({page}).include('#laboratorio').analyze();
  expect(report.violations.map(v=>v.id)).toEqual([]);
  await lab.getByRole('button',{name:'Editar este modelo'}).press('Enter');
  await expect(page.getByLabel('Nombre del proceso')).toHaveValue('Salud · Consulta');
  await expect(page.getByLabel('Estación activa')).toHaveValue('etapa-2');
  const result=page.waitForResponse(r=>r.url().endsWith('/api/simulations'));
  await page.getByRole('button',{name:'Ejecutar simulación', exact:true}).press('Enter');
  const response=await result;
  expect(response.ok()).toBe(true);
  const config=response.request().postDataJSON();
  expect(config.arrivals.interval.minutes).toBe(7);
  expect(config.stations[1].capacity).toBe(2);
  expect((await response.json()).replications[0].admitted).toBe(18);
});

test('el laboratorio permite reintentar y no mezcla resultados al cambiar de intervalo',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.route('**/api/simulations', r=>r.abort());
  await page.goto('/');
  const lab=page.locator('#laboratorio');
  await lab.scrollIntoViewIfNeeded();
  await expect(lab.getByRole('alert')).toBeVisible();
  await page.unroute('**/api/simulations');
  await lab.getByRole('button',{name:'Reintentar comparación'}).press('Enter');
  await expect(lab.locator('.lab-outcome')).toContainText('15 de 30');
  const slider=lab.getByRole('slider');
  await slider.press('ArrowRight');
  await slider.press('ArrowRight');
  await expect(lab.locator('.lab-outcome')).toContainText('de 20 recorridos completos');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
