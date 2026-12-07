import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

async function audit(page: Page, width: number) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  const report = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(report.violations.map(({ id, nodes }) => [id, nodes.map(({ target }) => target)])).toEqual([]);
}

async function capture(page: Page, filename: string) {
  const dir = process.env.FLOWLAB_INTERVALO_EVIDENCE_DIR;
  if (!dir) return;
  await mkdir(dir, { recursive: true });
  await page.evaluate(async () => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    await document.fonts.ready;
  });
  await page.screenshot({ path: join(dir, filename), fullPage: true, animations: 'disabled' });
}

function clinicExecution(page: Page) {
  return page.waitForResponse((response) => response.url().endsWith('/api/demos/clinica') && response.request().method() === 'POST');
}

test('recorre Intervalo y compara dos ejecuciones reales sin una cuenta', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 980 });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Una ventanilla puede cambiar toda la espera.' })).toBeVisible();
  await audit(page, 1440);
  await capture(page, '01-portada-1440.png');
  await page.getByRole('link', { name: 'Probar el simulador', exact: true }).click();
  await expect(page).toHaveURL(/\/demo$/);
  await expect(page.getByRole('main')).toBeFocused();
  await expect(page.getByRole('heading', { name: 'Prueba otra capacidad.' })).toBeVisible();

  const replay = page.getByRole('region', { name: 'La cola de Consulta, minuto a minuto' });
  for (const [capacity, completed, wait] of [[1, 14, 13], [2, 18, 0]]) {
    const response = clinicExecution(page);
    const action = capacity === 1 ? 'Ejecutar simulación' : 'Simular con 2 recursos';
    await page.getByRole('button', { name: action, exact: true }).click();
    const simulation = await response;
    expect(simulation.status()).toBe(200);
    expect(simulation.request().postDataJSON()).toEqual({ capacity });
    const run = await simulation.json();
    expect(run.config.stations.find(({ id }: { id: string }) => id === 'consulta').capacity).toBe(capacity);
    expect(run.result.summary).toMatchObject({ completed_mean: completed, mean_wait_minutes: wait });
    expect(run.queue.station_id).toBe('consulta');
    const slider = replay.getByRole('slider', { name: 'Minuto simulado' });
    await expect(slider).toHaveValue('0');
    if (capacity === 1) {
      expect(run.queue.points).toContainEqual({ minute: 10, waiting: 1 });
      await replay.getByRole('button', { name: 'Reproducir recorrido' }).click();
      await expect.poll(async () => Number(await slider.inputValue())).toBeGreaterThan(0);
      await replay.getByRole('button', { name: 'Pausar recorrido' }).click();
      await expect(replay.getByRole('button', { name: 'Reproducir recorrido' })).toBeVisible();
      const current = Number(await slider.inputValue());
      const direction = current < 10 ? 'ArrowRight' : 'ArrowLeft';
      for (let step = 0; step < Math.abs(10 - current); step++) await slider.press(direction);
      await expect(slider).toHaveAttribute('aria-valuetext', 'Minuto 10 de 120. 1 en cola.');
      await replay.getByText('Ver datos de la cola').click();
      const data = replay.getByRole('table', { name: 'Cambios registrados con 1 recurso' });
      await expect(data.getByRole('row', { name: '10 1', exact: true })).toBeVisible();
      await replay.getByText('Ver datos de la cola').click();
      await capture(page, '02-cola-en-consulta-1440.png');
    } else {
      expect(run.queue.points).toEqual([{ minute: 0, waiting: 0 }, { minute: 120, waiting: 0 }]);
      await expect(slider).toHaveAttribute('aria-valuetext', 'Minuto 0 de 120. 0 en cola.');
      await expect(page.getByRole('link', { name: 'Ver comparación', exact: true })).toBeFocused();
    }
  }

  await page.getByRole('link', { name: 'Ver comparación', exact: true }).click();
  const comparison = page.getByRole('table', { name: 'Comparación de capacidades en Consulta' });
  await expect(comparison.getByText('13 min', { exact: true })).toBeVisible();
  await expect(comparison.getByText('0 min', { exact: true })).toBeVisible();
  await expect(comparison.getByText('13 min menos', { exact: true })).toBeVisible();
  await expect(comparison.getByText('4 más', { exact: true })).toBeVisible();
  await expect(page.getByText('Consulta pasó de 1 a 2 recursos.')).toBeVisible();
  await audit(page, 1440);
  await capture(page, '03-demo-comparada-1440.png');
  await page.getByRole('button', { name: 'Abrir esta configuración en el editor', exact: true }).click();
  await expect(page).toHaveURL(/\/modelo$/);
  await expect(page.getByLabel('Nombre del proceso')).toHaveValue('Atención ambulatoria · copia de la demo');
  await expect(page.getByLabel('Estación activa')).toHaveValue('consulta');
  await expect(page.getByRole('spinbutton', { name: 'Capacidad', exact: true })).toHaveValue('2');
  await capture(page, '04-editor-1440.png');
  // The fragment link also creates an entry in the browser history.
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Prueba otra capacidad.' })).toBeVisible();
  await page.goBack();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Una ventanilla puede cambiar toda la espera.' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('respeta la navegación por teclado y movimiento reducido en móvil', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await audit(page, 390);
  await capture(page, '05-portada-390.png');
  const demo = page.getByRole('link', { name: 'Probar el simulador', exact: true });
  await demo.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
  const first = page.getByRole('radio', { name: '1 recurso', exact: true });
  await first.focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: '2 recursos', exact: true })).toBeChecked();
  await page.route('**/api/demos/clinica', (route) => route.abort(), { times: 1 });
  await page.getByRole('button', { name: 'Ejecutar simulación', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Vuelve a intentarlo');
  await page.getByRole('button', { name: 'Reintentar simulación' }).click();
  await expect(page.getByRole('status')).toContainText('Simulación completada con 2 recursos.');
  const slider = page.getByRole('slider', { name: 'Minuto simulado' });
  await expect(slider).toHaveValue('0');
  await slider.press('ArrowRight');
  await expect(slider).toHaveAttribute('aria-valuetext', 'Minuto 1 de 120. 0 en cola.');
  await page.getByRole('button', { name: 'Simular con 1 recurso', exact: true }).click();
  await expect(page.getByRole('table', { name: 'Comparación de capacidades en Consulta' })).toBeVisible();
  await expect(slider).toHaveValue('0');
  await audit(page, 390);
  await capture(page, '06-demo-comparada-390.png');
  await page.getByRole('radio', { name: '2 recursos', exact: true }).check();
  await expect(page.getByRole('table', { name: 'Comparación de capacidades en Consulta' })).toBeVisible();
  await expect(slider).toHaveAttribute('aria-valuetext', 'Minuto 0 de 120. 0 en cola.');
  await audit(page, 390);
  await page.getByRole('link', { name: 'Cómo funciona', exact: true }).first().click();
  await expect(page.getByRole('heading', { name: 'De un proceso a una decisión.' })).toBeVisible();
  await audit(page, 390);
});

test('abrir la copia de la clínica permite conservar los cambios que ya están en el editor', async ({ page }) => {
  await page.goto('/modelo');
  await page.getByLabel('Nombre del proceso').fill('Modelo de prueba sin guardar');
  await page.getByRole('link', { name: 'FlowLab', exact: true }).first().click();
  await page.getByRole('link', { name: 'Probar el simulador', exact: true }).click();
  await page.getByRole('button', { name: 'Ejecutar simulación', exact: true }).click();
  const copy = page.getByRole('button', { name: 'Abrir esta configuración en el editor' });
  await copy.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Abrir una copia de la demo' });
  await expect(dialog.getByRole('button', { name: 'Cancelar' })).toBeFocused();
  await dialog.getByRole('button', { name: 'Cancelar' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(copy).toBeFocused();
  await page.getByRole('link', { name: 'Volver a la portada' }).click();
  await page.getByRole('link', { name: 'Abrir el editor', exact: true }).click();
  await expect(page.getByLabel('Nombre del proceso')).toHaveValue('Modelo de prueba sin guardar');
});
