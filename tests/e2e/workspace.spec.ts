import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const results = (page: Page) => page.getByRole('region', { name: 'Resultados de la simulación' });

async function run(page: Page, start = () => page.getByRole('button', { name: 'Ejecutar simulación' }).click()) {
  const response = page.waitForResponse((item) =>
    item.url().endsWith('/api/simulations') && item.request().method() === 'POST');
  await start();
  const execution = await response;
  expect(execution.status()).toBe(200);
  await expect(results(page).getByText('Ejecución completada')).toBeVisible();
  return execution.json();
}

async function capture(page: Page, file: string) {
  const target = process.env.FLOWLAB_EVIDENCE_DIR;
  if (!target) return;
  await mkdir(target, { recursive: true });
  await page.evaluate(async () => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    await document.fonts.ready;
  });
  await page.screenshot({ path: join(target, file), fullPage: true, animations: 'disabled' });
}

test('envía al motor la cadena del editor y refleja un cambio real de capacidad', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1050 });
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.goto('/modelo');

  const baseline = await run(page);
  expect(baseline.replications[0]).toMatchObject({
    admitted: 20, completed: 14, pending: 6, throughput_per_hour: 7, mean_wait_minutes: 13,
  });
  await expect(results(page).getByText('Posible cuello de botella: Consulta')).toBeVisible();
  await expect(results(page).getByText('14 ent.', { exact: true })).toBeVisible();
  await capture(page, '01-capacidad-base-1440.png');

  await page.getByLabel('Estación activa').selectOption({ label: '2. Consulta' });
  await page.getByRole('spinbutton', { name: 'Capacidad', exact: true }).fill('2');
  await expect(results(page).getByText('El modelo cambió.', { exact: false })).toBeVisible();

  const alternative = await run(page);
  expect(alternative.replications[0]).toMatchObject({
    admitted: 20, completed: 18, pending: 2, throughput_per_hour: 9, mean_wait_minutes: 0,
  });
  await expect(results(page).getByText('Sin colas observadas')).toBeVisible();
  await expect(results(page).getByText('18 ent.', { exact: true })).toBeVisible();
  expect(pageErrors).toEqual([]);
  await capture(page, '02-capacidad-alternativa-1440.png');
});

test('permite corregir entrada inválida y revisar una ejecución sin llegadas', async ({ page }) => {
  await page.goto('/modelo');
  await page.getByRole('spinbutton', { name: 'Capacidad', exact: true }).fill('0');
  await page.getByRole('button', { name: 'Ejecutar simulación' }).click();
  await expect(page.getByRole('alert')).toContainText('capacidad');
  await page.getByRole('spinbutton', { name: 'Capacidad', exact: true }).fill('1');

  await page.getByText('Parámetros de simulación', { exact: true }).click();
  await page.getByRole('checkbox', { name: 'Generar llegadas' }).uncheck();
  const outcome = await run(page);
  expect(outcome.summary).toMatchObject({
    completed_mean: 0, pending_mean: 0, mean_wait_minutes: null, throughput_sd_per_hour: null,
  });
  await expect(results(page).getByText('Sin colas observadas')).toBeVisible();
  await expect(results(page).getByText('Requiere 2 réplicas')).toBeVisible();
});

test('permite retomar una ejecución después de un problema de red', async ({ page }) => {
  await page.goto('/modelo');
  await page.route('**/api/simulations', (route) => route.abort(), { times: 1 });
  await page.getByRole('button', { name: 'Ejecutar simulación' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByRole('spinbutton', { name: 'Capacidad', exact: true })).toBeEditable();
  const recovered = await run(page);
  expect(recovered.summary.completed_mean).toBe(14);
});

test('agrega y reordena una estación sin perder el orden al ejecutar', async ({ page }) => {
  await page.goto('/modelo');
  await page.getByRole('button', { name: 'Agregar estación' }).click();
  await page.getByLabel('Nombre de la estación').fill('Control de salida');
  await page.getByRole('button', { name: 'Mover estación antes' }).click();
  const execution = await run(page);
  expect(execution.replications[0].stations.map(({ name }: { name: string }) => name))
    .toEqual(['Recepción', 'Consulta', 'Control de salida', 'Alta']);
  await page.getByRole('button', { name: 'Quitar estación' }).click();
  const reverted = await run(page);
  expect(reverted.replications[0].stations.map(({ name }: { name: string }) => name))
    .toEqual(['Recepción', 'Consulta', 'Alta']);
});

for (const width of [1280, 390, 320]) {
  test(`resultados legibles y accesibles a ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 960 });
    await page.goto('/modelo');
    const skip = page.getByRole('link', { name: 'Saltar al modelo' });
    if (process.env.FLOWLAB_BROWSER === 'webkit') {
      // This WebKit profile omits hyperlinks from default Tab navigation.
      await skip.focus();
    } else {
      await page.keyboard.press('Tab');
    }
    await expect(skip).toBeFocused();
    await page.keyboard.press('Enter');
    expect(new URL(page.url()).hash).toBe('#contenido');
    await expect(page.getByRole('main')).toBeFocused();
    const capacity = page.getByRole('spinbutton', { name: 'Capacidad', exact: true });
    await capacity.focus();
    await expect(capacity).toBeFocused();
    await capacity.press('ArrowUp');
    await expect(capacity).toHaveValue('3');

    await run(page, () => capacity.press('Enter'));
    const metrics = results(page).getByRole('table');
    await expect(metrics).toBeVisible();
    expect(await metrics.evaluate((table) => table.scrollWidth <= table.parentElement!.clientWidth))
      .toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const findings = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(findings.violations.map(({ id, nodes }) => [id, nodes.map(({ target }) => target)])).toEqual([]);
    await capture(page, `03-resultados-${width}.png`);
  });
}
