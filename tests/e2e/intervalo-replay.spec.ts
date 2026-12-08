import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

async function capture(page: Page, path: string) {
  const output = process.env.FLOWLAB_INTERVALO_REPLAY_EVIDENCE_DIR;
  if (!output) return;
  await mkdir(output, { recursive: true });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(output, path), animations: 'disabled', fullPage: true });
}

test('la clínica muestra la cola en el diagrama y compara ambas series en un mismo minuto', async ({ page, browserName }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    Object.defineProperty(document, 'startViewTransition', { value: undefined });
  });
  const outcome = (capacity: number) => page.waitForResponse((response) =>
    response.url().endsWith('/api/demos/clinica') && response.request().postDataJSON()?.capacity === capacity,
  );
  const started = performance.now();
  await page.goto('/');
  await page.getByRole('link', { name: 'Probar el simulador', exact: true }).press('Enter');
  const baseline = outcome(1);
  await page.getByRole('button', { name: 'Ejecutar simulación', exact: true }).press('Enter');
  const baselineRun = await (await baseline).json();
  expect(baselineRun.result.summary).toMatchObject({ mean_wait_minutes: 13, completed_mean: 14 });
  expect(baselineRun.queue.points).toContainEqual({ minute: 10, waiting: 1 });

  const replay = page.getByRole('region', { name: 'La cola de Consulta, minuto a minuto' });
  const rail = page.getByRole('region', { name: 'Atención ambulatoria', exact: true });
  const minute = replay.getByRole('slider', { name: 'Minuto simulado' });
  await replay.getByRole('button', { name: 'Ir al inicio de la espera', exact: true }).press('Enter');
  await expect(minute).toHaveAttribute('aria-valuetext', 'Minuto 10 de 120. 1 en cola.');
  await expect(rail.getByText('1 en espera', { exact: true })).toBeVisible();
  await expect(rail.getByText('Minuto 10 de 120', { exact: true })).toBeVisible();
  await capture(page, '01-consulta-minuto-10-1280.png');

  const alternative = outcome(2);
  await page.getByRole('button', { name: 'Simular con 2 recursos', exact: true }).press('Enter');
  const alternativeRun = await (await alternative).json();
  expect(alternativeRun.result.summary).toMatchObject({ mean_wait_minutes: 0, completed_mean: 18 });
  expect(alternativeRun.queue.points).toEqual([{ minute: 0, waiting: 0 }, { minute: 120, waiting: 0 }]);
  await expect(rail.getByText('0 en espera', { exact: true })).toBeVisible();
  await expect(replay.getByRole('button', { name: 'Ir al inicio de la espera', exact: true })).toHaveCount(0);
  await page.getByRole('link', { name: 'Ver comparación', exact: true }).press('Enter');
  await capture(page, '02-consulta-2-recursos-1280.png');

  const comparison = page.getByRole('region', { name: 'Compara las colas en el mismo minuto' });
  const shared = comparison.getByRole('slider', { name: 'Minuto de comparación' });
  await comparison.getByRole('button', { name: 'Ir al inicio de la espera', exact: true }).press('Enter');
  await expect(shared).toHaveAttribute('aria-valuetext', 'Minuto 10 de 120. Base 1. Alternativa 0.');
  const readings = comparison.getByRole('table', { name: 'Lectura simultánea de las colas' });
  await expect(readings.getByRole('row', { name: /Base.*1 recurso.*1/ })).toBeVisible();
  await expect(readings.getByRole('row', { name: /Alternativa.*2 recursos.*0/ })).toBeVisible();
  await capture(page, '03-colas-comparadas-1280.png');
  await page.setViewportSize({ width: 1440, height: 980 });
  await capture(page, '03-colas-comparadas-1440.png');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(shared).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  const report = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(report.violations.map(({ id, nodes }) => [id, nodes.map(({ target }) => target)])).toEqual([]);
  await capture(page, '04-colas-comparadas-390.png');
  await page.setViewportSize({ width: 320, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.setViewportSize({ width: 390, height: 844 });

  await page.clock.install();
  await comparison.getByRole('button', { name: 'Reproducir recorrido', exact: true }).press('Enter');
  await page.clock.runFor(225);
  expect(Number(await shared.inputValue())).toBeGreaterThan(10);
  await comparison.getByRole('button', { name: 'Pausar recorrido', exact: true }).press('Enter');
  const paused = await shared.inputValue();
  await page.clock.runFor(400);
  await expect(shared).toHaveValue(paused);

  await page.getByRole('button', { name: 'Abrir esta configuración en el editor', exact: true }).press('Enter');
  await expect(page).toHaveURL(/\/modelo$/);
  await expect(page.getByLabel('Estación activa')).toHaveValue('consulta');
  const duration = performance.now() - started;
  expect(duration).toBeLessThanOrEqual(240_000);
  await capture(page, '05-copia-en-editor-390.png');
  const output = process.env.FLOWLAB_INTERVALO_REPLAY_EVIDENCE_DIR;
  if (output) {
    await writeFile(join(output, 'ensayo-tecnico.json'), JSON.stringify({
      browser: browserName, duration_seconds: duration / 1000,
      steps: ['Portada', 'Simular con un recurso', 'Inspeccionar el minuto 10', 'Simular con dos recursos', 'Comparar ambas colas', 'Abrir la copia en el editor'],
      baselineRun, alternativeRun,
      conditions: 'Recorrido técnico automatizado. Incluye capturas y revisión de accesibilidad. La prueba de pausa usa reloj virtual.',
    }, null, 2) + '\n');
  }
  await page.goBack();
  await expect(comparison).toBeVisible();
  await expect(comparison.getByRole('button', { name: 'Reproducir recorrido', exact: true })).toBeEnabled();
});
