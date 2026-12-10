import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type APIResponse } from '@playwright/test';

async function data(response: APIResponse, status: number) {
  expect(response.status()).toBe(status);
  return response.json();
}

test('busca una estación y prueba una capacidad del borrador sin reemplazarlo', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/modelo');
  const triggers = page.getByRole('button', { name: 'Buscar acciones', exact: true });
  const dialog = page.getByRole('dialog', { name: 'Acciones del editor' });
  await page.getByLabel('Nombre del proceso').press('Alt+k');
  await expect(dialog).toHaveCount(0);
  await triggers.focus();
  await page.keyboard.press('Alt+k');
  const filter = dialog.getByLabel('Buscar acción o estación');
  await expect(filter).toBeFocused();
  await filter.fill('consúlta');
  await expect(dialog.getByRole('button', { name: '2. Consulta', exact: true })).toBeVisible();
  const evidence = process.env.FLOWLAB_EDITOR_TRIAL_EVIDENCE_DIR;
  if (evidence) {
    await mkdir(evidence, { recursive: true });
    await dialog.screenshot({ path: join(evidence, '01-busqueda-1440.png'), animations: 'disabled' });
  }
  await dialog.getByRole('button', { name: '2. Consulta', exact: true }).press('Enter');
  await expect(page.getByLabel('Estación activa')).toHaveValue('consulta');
  await expect(page.getByLabel('Nombre de la estación')).toBeFocused();

  await triggers.press('Enter');
  await dialog.getByRole('button', { name: 'Encuadrar proceso' }).press('Enter');
  await expect(page.getByRole('button', { name: 'Ajustar diagrama a la ventana' })).toBeFocused();
  await triggers.press('Enter');
  await dialog.getByRole('button', { name: 'Probar capacidad' }).press('Enter');
  const panel = page.getByRole('region', { name: 'Prueba temporal de capacidad' });
  await expect(panel.getByLabel('Estación de la prueba')).toHaveValue('consulta');
  await expect(panel.getByLabel('Capacidad de prueba (recursos)')).toHaveValue('2');
  await panel.getByRole('button', { name: 'Comparar capacidad' }).press('Enter');
  const results = panel.getByRole('table', { name: 'Comparación temporal de Consulta' });
  await expect(results.getByRole('row', { name: /Espera media/ }).getByRole('cell')).toHaveText(['13 min', '0 min']);
  await expect(results.getByRole('row', { name: /Completadas/ }).getByRole('cell')).toHaveText(['14 ent.', '18 ent.']);
  await expect(page.getByRole('spinbutton', { name: 'Capacidad', exact: true })).toHaveValue('1');
  await page.getByLabel('Nombre del proceso').fill('Clínica en edición');
  await expect(panel.getByText(/El modelo cambió después de la prueba/)).toBeVisible();
  if (evidence) await panel.screenshot({ path: join(evidence, '02-prueba-temporal-1440.png'), animations: 'disabled' });
  await page.setViewportSize({ width: 390, height: 844 });
  const audit = await new AxeBuilder({ page }).include('.editor-trial').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(audit.violations.map(({ id }) => id)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await panel.getByRole('button', { name: 'Cerrar comparación temporal' }).press('Enter');
  await expect(results).toHaveCount(0);
  await expect(page.getByLabel('Nombre del proceso')).toHaveValue('Clínica en edición');
});

test('prueba la versión guardada y conserva una alternativa solo tras confirmarla', async ({ page }) => {
  test.skip(process.env.FLOWLAB_REQUIRE_PERSISTENCE !== '1', 'Requiere PostgreSQL desechable.');
  await data(await page.request.post('/api/auth/register', { data: {
    email: `editor-trial-${randomUUID()}@example.com`, password: randomUUID(),
  } }), 201);
  const project = await data(await page.request.post('/api/projects', { data: { name: 'Clínica' } }), 201);
  const { config } = await data(await page.request.post('/api/demos/clinica', { data: { capacity: 1 } }), 200);
  const path = `/api/projects/${project.id}/scenarios`;
  const base = await data(await page.request.post(path, { data: { name: 'Consulta inicial', config } }), 201);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/proyectos/${project.id}/escenarios/${base.id}/modelo`);
  await page.getByLabel('Estación activa').selectOption('consulta');
  await page.getByText('Probar un cambio de capacidad', { exact: true }).press('Enter');
  const panel = page.getByRole('region', { name: 'Prueba temporal de capacidad' });
  await expect(panel.getByLabel('Estación de la prueba')).toHaveValue('consulta');
  const request = page.waitForResponse((response) => response.url().endsWith('/experiments/capacity'));
  await panel.getByRole('button', { name: 'Comparar capacidad' }).press('Enter');
  expect((await request).status()).toBe(200);
  await expect(panel.getByText(/Base de la versión guardada/)).toBeVisible();
  expect(await data(await page.request.get(path), 200)).toEqual([base]);
  await panel.getByLabel('Nombre de la alternativa probada').fill('Consulta con dos recursos');
  const creation = page.waitForResponse((response) => response.url().endsWith(path) && response.request().method() === 'POST');
  await panel.getByRole('button', { name: 'Guardar prueba como alternativa' }).press('Enter');
  const response = await creation;
  expect(response.status()).toBe(201);
  const alternative = await response.json();
  expect(alternative.config).toEqual({ ...config, stations: config.stations.map((station: { id: string }) =>
    station.id === 'consulta' ? { ...station, capacity: 2 } : station) });
  await expect(panel.getByText('Alternativa guardada en la lista de escenarios.', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Nombre del proceso')).toHaveValue(base.name);
  await expect(page.getByRole('spinbutton', { name: 'Capacidad', exact: true })).toHaveValue('1');
  const evidence = process.env.FLOWLAB_EDITOR_TRIAL_EVIDENCE_DIR;
  if (evidence) {
    await mkdir(evidence, { recursive: true });
    await panel.screenshot({ path: join(evidence, '03-prueba-guardada-1280.png'), animations: 'disabled' });
  }

  const long = await data(await page.request.post(path, { data: { name: 'Cadena de doce estaciones', config: {
    ...config, stations: Array.from({ length: 12 }, (_, index) => ({
      ...config.stations[1], id: `step-${index + 1}`, name: index === 1 || index === 11 ? 'Consulta' : `Estación ${index + 1}`,
    })),
  } } }), 201);
  await page.goto(`/proyectos/${project.id}/escenarios/${long.id}/modelo`);
  const commands = page.getByRole('button', { name: 'Buscar acciones', exact: true });
  await commands.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Acciones del editor' });
  await dialog.getByLabel('Buscar acción o estación').fill('consulta');
  await expect(dialog.getByRole('list', { name: 'Estaciones encontradas' }).getByRole('button')).toHaveCount(2);
  await dialog.getByRole('button', { name: '12. Consulta', exact: true }).press('Enter');
  await expect(page.getByLabel('Estación activa')).toHaveValue('step-12');
});
