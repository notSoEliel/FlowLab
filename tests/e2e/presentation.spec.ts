import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('presenta el caso de la clínica en tres momentos con el mismo reloj', async ({ page }) => {
  const evidence = process.env.FLOWLAB_PRESENTATION_EVIDENCE_DIR;
  const beginning = performance.now();
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/');
  const flow = page.getByRole('list', { name: 'Flujo de la clínica' });
  await expect(flow.getByRole('listitem')).toHaveText(['Recepción', 'Consulta', 'Alta']);
  if (evidence) {
    await mkdir(evidence, { recursive: true });
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    await page.screenshot({ path: join(evidence, '01-portada-1280.png'), fullPage: true, animations: 'disabled' });
  }
  const demoRuns = new Map<number, unknown>();
  page.on('response', async (response) => {
    if (response.url().endsWith('/api/demos/clinica') && response.ok()) {
      demoRuns.set(response.request().postDataJSON().capacity, (await response.json()).result.summary);
    }
  });
  await page.getByRole('link', { name: 'Ver caso en modo presentación' }).press('Enter');
  const chart = page.getByRole('region', { name: 'Compara las colas en el mismo minuto' });
  const heading = page.getByRole('heading', { level: 1 });
  await expect(heading).toBeFocused();
  await expect(page).toHaveURL(/presentar=cola/);
  const minute = chart.getByRole('slider', { name: 'Minuto de comparación' });
  await expect(minute).toHaveAttribute('aria-valuetext', 'Minuto 10 de 120. Base 1. Alternativa 0.');
  if (evidence) await page.screenshot({ path: join(evidence, '02-cola-1280x720.png'), animations: 'disabled' });
  await chart.getByRole('button', { name: 'Reproducir recorrido' }).press('Enter');
  await chart.getByRole('button', { name: 'Pausar recorrido' }).press('Enter');
  await chart.getByRole('button', { name: 'Ir al inicio de la espera' }).press('Enter');
  await minute.press('ArrowRight');
  const retainedMinute = await minute.getAttribute('aria-valuetext');
  await page.getByRole('link', { name: 'Ver cambio', exact: true }).press('Enter');
  await expect(heading).toBeFocused();
  await expect(heading).toHaveText('Un segundo consultorio.');
  await expect(minute).toHaveAttribute('aria-valuetext', retainedMinute!);
  if (evidence) await page.screenshot({ path: join(evidence, '03-cambio-1280x720.png'), animations: 'disabled' });
  await page.getByRole('link', { name: 'Ver resultado', exact: true }).press('Enter');
  await expect(heading).toBeFocused();
  await expect(minute).toHaveAttribute('aria-valuetext', retainedMinute!);
  const outcome = page.locator('.clinic-presentation__reading');
  await expect(outcome).toContainText(/13\s*→\s*0\s*min/);
  await expect(outcome).toContainText(/14\s*→\s*18/);
  expect(demoRuns.get(1)).toMatchObject({ completed_mean: 14, mean_wait_minutes: 13 });
  expect(demoRuns.get(2)).toMatchObject({ completed_mean: 18, mean_wait_minutes: 0 });
  const bottom = await chart.boundingBox();
  expect(bottom!.y + bottom!.height).toBeLessThanOrEqual(720);
  if (evidence) await page.screenshot({ path: join(evidence, '04-resultado-1280x720.png'), animations: 'disabled' });
  await chart.getByText('Ver cambios registrados', { exact: true }).press('Enter');
  await expect(chart.getByRole('table', { name: 'Cambios de la cola de Consulta', exact: true }).getByRole('row', { name: 'Base 10 1', exact: true })).toBeVisible();
  await page.goBack();
  await expect(heading).toHaveText('Un segundo consultorio.');
  await expect(minute).toHaveAttribute('aria-valuetext', retainedMinute!);
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/\/demo#comparacion$/);
  const comparison = page.getByRole('region', { name: 'Lo que cambia con dos recursos' });
  await expect(comparison).toBeFocused();
  await comparison.getByRole('button', { name: 'Abrir esta configuración en el editor' }).press('Enter');
  await expect(page.getByLabel('Nombre del proceso')).toHaveValue('Atención ambulatoria · copia de la demo');
  await expect(page.getByLabel('Estación activa')).toHaveValue('consulta');
  if (evidence) await page.screenshot({ path: join(evidence, '06-editor-desde-presentacion.png'), animations: 'disabled' });
  const elapsedMs = Math.round(performance.now() - beginning);
  expect(elapsedMs).toBeLessThan(240_000);
  if (evidence) await writeFile(join(evidence, 'ensayo.json'), JSON.stringify({ elapsedMs, viewport: { width: 1280, height: 720 },
    method: 'Recorrido automatizado desde la portada con teclado', results: Object.fromEntries(demoRuns) }, null, 2) + '\n');
});

test('abre el resultado por enlace directo en móvil con movimiento reducido', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/demo?presentar=resultado&capacidad=2');
  const reading = page.locator('.clinic-presentation__reading');
  await expect(reading).toContainText(/14\s*→\s*18/);
  await expect(reading).toHaveCSS('animation-name', 'none');
  const audit = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(audit.violations.map(({ id }) => id)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  const evidence = process.env.FLOWLAB_PRESENTATION_EVIDENCE_DIR;
  if (evidence) await page.screenshot({ path: join(evidence, '05-resultado-390.png'), fullPage: true, animations: 'disabled' });
});

test('el público puede anticipar las altas sin alterar los resultados de SimPy', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/demo?presentar=cola');
  await page.getByRole('button', { name: 'Ver cola máxima' }).press('Enter');
  await expect(page.getByRole('slider')).toHaveAttribute('aria-valuetext', 'Minuto 106 de 120. Base 5. Alternativa 0.');
  await expect(page.locator('.waiting-room [data-occupied=true]')).toHaveCount(5);
  await page.getByRole('link', { name: 'Ver cambio', exact: true }).press('Enter');
  const prediction = page.getByRole('button', { name: '20 altas' });
  await prediction.press('Enter');
  await expect(prediction).toHaveAttribute('aria-pressed', 'true');
  const evidence = process.env.FLOWLAB_PRESENTATION_EVIDENCE_DIR;
  if (evidence) {
    await mkdir(evidence, { recursive: true });
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    await page.screenshot({ path: join(evidence, '07-prediccion.png'), animations: 'disabled' });
  }
  await page.getByRole('link', { name: 'Ver resultado', exact: true }).press('Enter');
  await expect(page.locator('.clinic-presentation__reading')).toContainText('El público eligió 20 altas. SimPy registró 18.');
  if (evidence) await page.screenshot({ path: join(evidence, '08-revelacion.png'), animations: 'disabled' });
  await page.goBack();
  await prediction.press('Enter');
  await expect(prediction).toHaveAttribute('aria-pressed', 'false');
});
