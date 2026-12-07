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

  for (const [capacity, completed, wait] of [[1, 14, 13], [2, 18, 0]]) {
    await page.getByRole('radio', { name: capacity === 1 ? '1 recurso' : '2 recursos', exact: true }).check();
    const response = page.waitForResponse((item) =>
      item.url().endsWith('/api/simulations') && item.request().method() === 'POST');
    await page.getByRole('button', { name: 'Ejecutar simulación', exact: true }).click();
    const simulation = await response;
    expect(simulation.status()).toBe(200);
    expect(simulation.request().postDataJSON().stations[1].capacity).toBe(capacity);
    expect((await simulation.json()).summary).toMatchObject({ completed_mean: completed, mean_wait_minutes: wait });
  }

  const comparison = page.getByRole('table');
  await expect(comparison.getByText('13 min', { exact: true })).toBeVisible();
  await expect(comparison.getByText('0 min', { exact: true })).toBeVisible();
  await audit(page, 1440);
  await capture(page, '02-demo-comparada-1440.png');
  await page.getByRole('link', { name: 'Abrir el editor', exact: true }).last().click();
  await expect(page).toHaveURL(/\/modelo$/);
  await expect(page.getByLabel('Nombre del proceso')).toBeVisible();
  await capture(page, '03-editor-1440.png');
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Prueba otra capacidad.' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Una ventanilla puede cambiar toda la espera.' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('respeta la navegación por teclado y movimiento reducido en móvil', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await audit(page, 390);
  await capture(page, '04-portada-390.png');
  const demo = page.getByRole('link', { name: 'Probar el simulador', exact: true });
  await demo.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
  const first = page.getByRole('radio', { name: '1 recurso', exact: true });
  await first.focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: '2 recursos', exact: true })).toBeChecked();
  await page.route('**/api/simulations', (route) => route.abort(), { times: 1 });
  await page.getByRole('button', { name: 'Ejecutar simulación', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Vuelve a intentarlo');
  await page.getByRole('button', { name: 'Reintentar simulación' }).click();
  await expect(page.getByRole('status')).toContainText('Simulación completada con 2 recursos.');
  await audit(page, 390);
  await capture(page, '05-demo-390.png');
  await page.getByRole('link', { name: 'Cómo funciona', exact: true }).first().click();
  await expect(page.getByRole('heading', { name: 'De un proceso a una decisión.' })).toBeVisible();
  await audit(page, 390);
});
