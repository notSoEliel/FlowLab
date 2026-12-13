import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';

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

function activate(control: Locator, browserName: string) {
  return browserName === 'webkit' ? control.press('Enter') : control.click();
}

test('contrasta dos casos de la guía y abre una copia de logística', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 980 });
  await page.goto('/como-funciona');
  const clinic = page.getByRole('article', { name: 'Atención ambulatoria' });
  const clinicResponse = clinicExecution(page);
  await clinic.getByRole('button', { name: 'Simular este caso' }).press('Enter');
  expect((await clinicResponse).ok()).toBe(true);
  await expect(clinic.getByText('Primera espera en Consulta al minuto 10.')).toBeVisible();

  const logistics = page.getByRole('article', { name: 'Preparación de pedidos' });
  const logisticsResponse = page.waitForResponse((response) => response.url().endsWith('/api/demos/logistica'));
  await logistics.getByRole('button', { name: 'Simular este caso' }).press('Enter');
  const response = await logisticsResponse;
  expect(response.ok()).toBe(true);
  const demo = await response.json();
  expect(demo.result.summary).toMatchObject({ completed_mean: 6, pending_mean: 4, mean_wait_minutes: 2.5 });
  expect(demo.queue.points).toContainEqual({ minute: 4, waiting: 1 });
  await expect(logistics.getByText('Primera espera en Empaque al minuto 4.')).toBeVisible();
  await audit(page, 1440);
  await capture(page, '10-guia-casos-1440.png');
  await page.setViewportSize({ width: 390, height: 844 });
  await audit(page, 390);
  await capture(page, '11-guia-casos-390.png');

  await logistics.getByRole('button', { name: 'Abrir una copia en el editor' }).press('Enter');
  await expect(page.getByLabel('Nombre del proceso')).toHaveValue('Preparación de pedidos · copia del ejemplo');
  await expect(page.getByLabel('Estación activa')).toHaveValue('log-empaque');
  const simulation = page.waitForResponse((value) => value.url().endsWith('/api/simulations'));
  await page.getByRole('button', { name: 'Ejecutar simulación', exact: true }).press('Enter');
  const rerun = await simulation;
  expect(rerun.ok()).toBe(true);
  expect(await rerun.json()).toEqual(demo.result);
});

test('recorre Intervalo y compara dos ejecuciones reales sin una cuenta', async ({ page, browserName }) => {
  await page.setViewportSize({ width: 1440, height: 980 });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: '¿Dónde se frena tu operación?' })).toBeVisible();
  await audit(page, 1440);
  await capture(page, '01-portada-1440.png');
  await activate(page.getByRole('link', { name: 'Probar el simulador', exact: true }), browserName);
  await expect(page).toHaveURL(/\/demo$/);
  await expect(page.getByRole('main')).toBeFocused();
  await expect(page.getByRole('heading', { name: 'Prueba otra capacidad.' })).toBeVisible();

  const replay = page.getByRole('region', { name: 'La cola de Consulta, minuto a minuto' });
  for (const [capacity, completed, wait] of [[1, 14, 13], [2, 18, 0]]) {
    const response = clinicExecution(page);
    const action = capacity === 1 ? 'Ejecutar simulación' : 'Simular con 2 recursos';
    await activate(page.getByRole('button', { name: action, exact: true }), browserName);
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
      await activate(replay.getByRole('button', { name: 'Reproducir recorrido' }), browserName);
      await expect.poll(async () => Number(await slider.inputValue())).toBeGreaterThan(0);
      await activate(replay.getByRole('button', { name: 'Pausar recorrido' }), browserName);
      await expect(replay.getByRole('button', { name: 'Reproducir recorrido' })).toBeVisible();
      const current = Number(await slider.inputValue());
      const direction = current < 10 ? 'ArrowRight' : 'ArrowLeft';
      for (let step = 0; step < Math.abs(10 - current); step++) await slider.press(direction);
      await expect(slider).toHaveAttribute('aria-valuetext', 'Minuto 10 de 120. 1 en cola.');
      await activate(replay.getByText('Ver datos de la cola'), browserName);
      const data = replay.getByRole('table', { name: 'Cambios registrados con 1 recurso' });
      await expect(data.getByRole('row', { name: '10 1', exact: true })).toBeVisible();
      await activate(replay.getByText('Ver datos de la cola'), browserName);
      await capture(page, '02-cola-en-consulta-1440.png');
    } else {
      expect(run.queue.points).toEqual([{ minute: 0, waiting: 0 }, { minute: 120, waiting: 0 }]);
      await expect(slider).toHaveAttribute('aria-valuetext', 'Minuto 0 de 120. 0 en cola.');
      await expect(page.getByRole('link', { name: 'Ver comparación', exact: true })).toBeFocused();
    }
  }

  await activate(page.getByRole('link', { name: 'Ver comparación', exact: true }), browserName);
  const comparison = page.getByRole('table', { name: 'Comparación de capacidades en Consulta' });
  await expect(comparison.getByText('13 min', { exact: true })).toBeVisible();
  await expect(comparison.getByText('0 min', { exact: true })).toBeVisible();
  await expect(comparison.getByText('13 min menos', { exact: true })).toBeVisible();
  await expect(comparison.getByText('4 más', { exact: true })).toBeVisible();
  await expect(page.getByText('Consulta pasó de 1 a 2 recursos.')).toBeVisible();
  await audit(page, 1440);
  await capture(page, '03-demo-comparada-1440.png');
  await activate(page.getByRole('button', { name: 'Abrir esta configuración en el editor', exact: true }), browserName);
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
  await expect(page.getByRole('heading', { name: '¿Dónde se frena tu operación?' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('respeta la navegación por teclado y movimiento reducido en móvil', async ({ page, browserName }) => {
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
  await activate(page.getByRole('button', { name: 'Ejecutar simulación', exact: true }), browserName);
  await expect(page.getByRole('alert')).toContainText('Vuelve a intentarlo');
  await activate(page.getByRole('button', { name: 'Reintentar simulación' }), browserName);
  await expect(page.getByRole('status')).toContainText('Simulación completada con 2 recursos.');
  const slider = page.getByRole('slider', { name: 'Minuto simulado' });
  await expect(slider).toHaveValue('0');
  await slider.press('ArrowRight');
  await expect(slider).toHaveAttribute('aria-valuetext', 'Minuto 1 de 120. 0 en cola.');
  await activate(page.getByRole('button', { name: 'Simular con 1 recurso', exact: true }), browserName);
  await expect(page.getByRole('table', { name: 'Comparación de capacidades en Consulta' })).toBeVisible();
  await expect(slider).toHaveValue('0');
  await audit(page, 390);
  await capture(page, '06-demo-comparada-390.png');
  if (browserName === 'webkit') await first.press('ArrowRight');
  else await page.getByRole('radio', { name: '2 recursos', exact: true }).check();
  await expect(page.getByRole('table', { name: 'Comparación de capacidades en Consulta' })).toBeVisible();
  await expect(slider).toHaveAttribute('aria-valuetext', 'Minuto 0 de 120. 0 en cola.');
  await audit(page, 390);
  await activate(page.getByRole('link', { name: 'Cómo funciona', exact: true }).first(), browserName);
  await expect(page.getByRole('heading', { name: 'De un proceso a una decisión.' })).toBeVisible();
  await audit(page, 390);
});

test('abrir la copia de la clínica permite conservar los cambios que ya están en el editor', async ({ page, browserName }) => {
  await page.goto('/modelo');
  await page.getByLabel('Nombre del proceso').fill('Modelo de prueba sin guardar');
  await activate(page.getByRole('link', { name: 'FlowLab', exact: true }).first(), browserName);
  await activate(page.getByRole('link', { name: 'Probar el simulador', exact: true }), browserName);
  await activate(page.getByRole('button', { name: 'Ejecutar simulación', exact: true }), browserName);
  const copy = page.getByRole('button', { name: 'Abrir esta configuración en el editor' });
  await copy.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Abrir una copia de la demo' });
  await expect(dialog.getByRole('button', { name: 'Cancelar' })).toBeFocused();
  await activate(dialog.getByRole('button', { name: 'Cancelar' }), browserName);
  await expect(dialog).toHaveCount(0);
  await expect(copy).toBeFocused();
  await activate(page.getByRole('link', { name: 'Volver a la portada' }), browserName);
  await activate(page.getByRole('link', { name: 'Abrir el editor', exact: true }), browserName);
  await expect(page.getByLabel('Nombre del proceso')).toHaveValue('Modelo de prueba sin guardar');
});

function trackClinicRequests(page: Page) {
  const capacities: number[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().endsWith('/api/demos/clinica')) {
      capacities.push(request.postDataJSON().capacity);
    }
  });
  return capacities;
}

function homeCapacity(page: Page) {
  return page.getByRole('region', { name: /^Prueba otra capacidad\.?$/ });
}

test('simula dos recursos en la portada y reutiliza el resultado en la demo', async ({ page }) => {
  const requested = trackClinicRequests(page);
  await page.goto('/');
  const trial = homeCapacity(page);
  const response = clinicExecution(page);
  await trial.getByRole('radio', { name: '1 recurso', exact: true }).press('ArrowRight');
  await expect(trial.getByRole('radio', { name: '2 recursos', exact: true })).toBeChecked();
  const run = await response;
  expect(run.status()).toBe(200);
  expect(run.request().postDataJSON()).toEqual({ capacity: 2 });
  expect((await run.json()).result.summary).toMatchObject({ mean_wait_minutes: 0, completed_mean: 18 });
  await expect(trial.getByText('Espera promedio', { exact: true })).toBeVisible();
  await expect(trial.getByText('Atenciones completadas', { exact: true })).toBeVisible();
  await expect(trial.getByText('0 min', { exact: true })).toBeVisible();
  await expect(trial.getByText('18', { exact: true })).toBeVisible();

  const demo = page.getByRole('link', { name: 'Probar el simulador', exact: true });
  await expect(demo).toHaveAttribute('href', '/demo?capacidad=2');
  await demo.press('Enter');
  await expect(page).toHaveURL(/\/demo\?capacidad=2$/);
  await expect(page.getByRole('radio', { name: '2 recursos', exact: true })).toBeChecked();
  await expect(page.getByText('0 min', { exact: true })).toBeVisible();
  await expect(page.getByText('18', { exact: true })).toBeVisible();
  expect(requested).toEqual([2]);

  await page.reload();
  await expect(page).toHaveURL(/\/demo\?capacidad=2$/);
  await expect(page.getByRole('radio', { name: '2 recursos', exact: true })).toBeChecked();
  await expect(page.getByRole('button', { name: 'Ejecutar simulación', exact: true })).toBeEnabled();
  expect(requested).toEqual([2]);
  const afterReload = clinicExecution(page);
  await page.getByRole('button', { name: 'Ejecutar simulación', exact: true }).press('Enter');
  expect((await afterReload).request().postDataJSON()).toEqual({ capacity: 2 });
  await expect(page.getByText('18', { exact: true })).toBeVisible();
  expect(requested).toEqual([2, 2]);
});

test('conserva la lectura de dos recursos cuando la primera respuesta se retrasa', async ({ page }) => {
  const requested = trackClinicRequests(page);
  const firstRun = Promise.withResolvers<{ status: number; completed: number }>();
  const releaseFirst = Promise.withResolvers<void>();
  const firstSettled = Promise.withResolvers<void>();
  await page.route('**/api/demos/clinica', async (route) => {
    const request = route.request();
    if (request.method() !== 'POST' || request.postDataJSON().capacity !== 1) {
      await route.continue();
      return;
    }
    try {
      const response = await route.fetch();
      const run = await response.json();
      firstRun.resolve({ status: response.status(), completed: run.result.summary.completed_mean });
      await releaseFirst.promise;
      // The application may abort the held browser request while SimPy's reply is already available.
      await route.fulfill({ response }).catch((error: unknown) => {
        if (!request.failure()) throw error;
      });
      const delivered = await request.response();
      await delivered?.finished();
    } catch (error) {
      firstRun.reject(error);
      throw error;
    } finally {
      firstSettled.resolve();
    }
  });

  await page.goto('/');
  const trial = homeCapacity(page);
  try {
    await trial.getByRole('button', { name: 'Simular este turno', exact: true }).press('Enter');
    expect(await firstRun.promise).toEqual({ status: 200, completed: 14 });
    await trial.getByRole('radio', { name: '1 recurso', exact: true }).press('ArrowRight');
    await expect(trial.getByRole('radio', { name: '2 recursos', exact: true })).toBeChecked();
    await expect(trial.getByText('18', { exact: true })).toBeVisible();
  } finally {
    releaseFirst.resolve();
  }
  await firstSettled.promise;
  await expect(trial.getByRole('radio', { name: '2 recursos', exact: true })).toBeChecked();
  await expect(trial.getByText('0 min', { exact: true })).toBeVisible();
  await expect(trial.getByText('18', { exact: true })).toBeVisible();
  await expect(trial.getByText('13 min', { exact: true })).toHaveCount(0);
  expect(requested).toEqual([1, 2]);
});

test('avisa del fallo en portada y reintenta la misma capacidad con el teclado', async ({ page }) => {
  const requested = trackClinicRequests(page);
  await page.route('**/api/demos/clinica', (route) => route.abort(), { times: 1 });
  await page.goto('/');
  const trial = homeCapacity(page);
  await trial.getByRole('radio', { name: '1 recurso', exact: true }).press('ArrowRight');
  await expect(trial.getByRole('alert')).toBeVisible();
  const response = clinicExecution(page);
  await trial.getByRole('button', { name: 'Reintentar simulación', exact: true }).press('Enter');
  expect((await response).status()).toBe(200);
  await expect(trial.getByRole('alert')).toHaveCount(0);
  await expect(trial.getByRole('radio', { name: '2 recursos', exact: true })).toBeChecked();
  await expect(trial.getByText('0 min', { exact: true })).toBeVisible();
  await expect(trial.getByText('18', { exact: true })).toBeVisible();
  expect(requested).toEqual([2, 2]);
});

test('restaura la comparación y el foco al volver, y conserva la copia editada al avanzar', async ({ page }) => {
  const requested = trackClinicRequests(page);
  await page.goto('/modelo');
  const process = page.getByLabel('Nombre del proceso');
  await process.fill('Operación de prueba pendiente');
  await page.getByRole('link', { name: 'FlowLab', exact: true }).first().press('Enter');
  await page.getByRole('link', { name: 'Probar el simulador', exact: true }).press('Enter');
  await expect(page.getByRole('heading', { name: 'Prueba otra capacidad.' })).toBeVisible();

  await page.getByRole('button', { name: 'Ejecutar simulación', exact: true }).press('Enter');
  await page.getByRole('button', { name: 'Simular con 2 recursos', exact: true }).press('Enter');
  await page.getByRole('link', { name: 'Ver comparación', exact: true }).press('Enter');
  await expect(page).toHaveURL(/\/demo\?capacidad=2#comparacion$/);
  const comparison = page.locator('#comparacion');
  const table = comparison.getByRole('table', { name: 'Comparación de capacidades en Consulta' });
  const copy = comparison.getByRole('button', { name: 'Abrir esta configuración en el editor', exact: true });
  const dialog = page.getByRole('dialog', { name: 'Abrir una copia de la demo' });
  await expect(table).toBeVisible();

  await copy.press('Enter');
  await expect(dialog.getByRole('button', { name: 'Cancelar', exact: true })).toBeFocused();
  await dialog.getByRole('button', { name: 'Cancelar', exact: true }).press('Enter');
  await expect(dialog).toHaveCount(0);
  await expect(copy).toBeFocused();
  await expect(table).toBeVisible();
  await copy.press('Enter');
  await dialog.getByRole('button', { name: 'Abrir copia', exact: true }).press('Enter');
  await expect(page).toHaveURL(/\/modelo$/);
  await expect(process).toHaveValue('Atención ambulatoria · copia de la demo');
  await expect(page.getByLabel('Estación activa')).toHaveValue('consulta');
  const capacity = page.getByRole('spinbutton', { name: 'Capacidad', exact: true });
  await expect(capacity).toHaveValue('2');
  await process.fill('Clínica de prueba editada');
  await capacity.fill('3');
  await capacity.press('Tab');

  await page.goBack();
  await expect(page).toHaveURL(/\/demo\?capacidad=2#comparacion$/);
  await expect(table).toBeVisible();
  const comparisonFocus = comparison.or(comparison.getByRole('heading')).and(page.locator(':focus'));
  await expect(comparisonFocus).toHaveCount(1);
  await expect(page.getByRole('radio', { name: '2 recursos', exact: true })).toBeChecked();

  await page.goForward();
  await expect(page).toHaveURL(/\/modelo$/);
  await expect(process).toHaveValue('Clínica de prueba editada');
  await expect(page.getByLabel('Estación activa')).toHaveValue('consulta');
  await expect(capacity).toHaveValue('3');
  expect(requested).toEqual([1, 2]);
});
