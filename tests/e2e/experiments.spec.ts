import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type APIResponse } from '@playwright/test';

async function json(response: APIResponse, status: number) {
  expect(response.status()).toBe(status);
  return response.json();
}

test('barre capacidades de Consulta y evalúa objetivos sobre réplicas reales', async ({ page }) => {
  test.skip(process.env.FLOWLAB_REQUIRE_PERSISTENCE !== '1', 'Requiere PostgreSQL desechable.');
  await json(await page.request.post('/api/auth/register', {
    data: { email: `experimentos-${randomUUID()}@example.com`, password: randomUUID() },
  }), 201);
  const project = await json(await page.request.post('/api/projects', { data: { name: 'Clínica de ensayo' } }), 201);
  const path = `/api/projects/${project.id}/scenarios`;
  const { config } = await json(await page.request.post('/api/demos/clinica', { data: { capacity: 1 } }), 200);
  const base = await json(await page.request.post(path, { data: { name: 'Consulta inicial', config } }), 201);

  await page.setViewportSize({ width: 1280, height: 960 });
  await page.goto(`/proyectos/${project.id}/escenarios/${base.id}/modelo`);
  await page.getByText('Probar un rango de capacidades', { exact: true }).press('Enter');
  const experiment = page.getByRole('region', { name: 'Sensibilidad a la capacidad' });
  await experiment.getByLabel('Estación del barrido').selectOption('consulta');
  const run = experiment.getByRole('button', { name: 'Ejecutar barrido' });
  await experiment.getByLabel('Hasta (recursos)').fill('6');
  await run.press('Enter');
  await expect(experiment.getByRole('alert')).toContainText('entre 2 y 5 capacidades');
  await experiment.getByLabel('Hasta (recursos)').fill('3');
  const sweep = page.waitForResponse((response) => response.url().endsWith('/experiments/capacity'));
  await run.press('Enter');
  const outcome = await sweep;
  expect(outcome.status()).toBe(200);
  const payload = await outcome.json();
  expect(payload.scenario_version_id).toBe(base.scenario_version_id);
  expect(payload.variants.map(({ capacity, result }: { capacity: number; result: { summary: { completed_mean: number; mean_wait_minutes: number } } }) =>
    [capacity, result.summary.mean_wait_minutes, result.summary.completed_mean])).toEqual([[1, 13, 14], [2, 0, 18], [3, 0, 18]]);
  const numbers = experiment.getByRole('table', { name: 'Efecto por capacidad en Consulta' });
  const baseRow = numbers.getByRole('row').filter({ has: page.getByRole('rowheader', { name: /^1\s*Base$/ }) });
  await expect(baseRow.getByRole('cell')).toHaveText(['13', '14', '7', 'Base'], { useInnerText: true });

  const goals = experiment.getByRole('region', { name: 'Objetivos por réplica' });
  await goals.getByLabel('Espera media máxima (min)').fill('0');
  await goals.getByLabel('Mínimo de completadas').fill('18');
  await goals.getByRole('button', { name: 'Evaluar objetivos' }).press('Enter');
  const assessed = goals.getByRole('table', { name: 'Espera ≤ 0 min y Completadas ≥ 18' });
  await expect(assessed.getByRole('row', { name: /^1 recurso/ }).getByRole('cell')).toHaveText(['120 min', '0', '1', '0', '0 % (0/1)', 'Sin intervalo'], { useInnerText: true });
  await expect(assessed.getByRole('row', { name: /^2 recursos/ }).getByRole('cell')).toHaveText(['120 min', '1', '0', '0', '100 % (1/1)', 'Sin intervalo'], { useInnerText: true });
  expect(await json(await page.request.get(`${path}/${base.id}`), 200)).toEqual(base);
  expect(await json(await page.request.get(`${path}/${base.id}/runs`), 200)).toEqual([]);

  const evidence = process.env.FLOWLAB_EXPERIMENT_EVIDENCE_DIR;
  if (evidence) {
    await mkdir(evidence, { recursive: true });
    await experiment.screenshot({ path: join(evidence, '01-barrido-1280.png'), animations: 'disabled' });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  const report = await new AxeBuilder({ page }).include('.capacity-study')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(report.violations.map(({ id }) => id)).toEqual([]);
  if (evidence) await experiment.screenshot({ path: join(evidence, '02-barrido-390.png'), animations: 'disabled' });

  const empty = await json(await page.request.post(path, { data: {
    name: 'Sin llegadas', config: { ...config, horizon_minutes: 60, arrivals: { interval: null, limit: 0 } },
  } }), 201);
  const saved = await json(await page.request.post(`${path}/${base.id}/runs`), 201);
  const alternative = await json(await page.request.post(`${path}/${empty.id}/runs`), 201);
  await page.setViewportSize({ width: 1280, height: 960 });
  await page.goto(`/proyectos/${project.id}/comparar?base=${saved.id}&alternativa=${alternative.id}`);
  const historicalGoals = page.getByRole('region', { name: 'Objetivos por réplica' });
  await historicalGoals.getByLabel('Espera media máxima (min)').fill('13');
  await historicalGoals.getByRole('button', { name: 'Evaluar objetivos' }).press('Enter');
  const historical = historicalGoals.getByRole('table', { name: 'Espera ≤ 13 min' });
  await expect(historical.getByRole('row', { name: /^Base/ }).getByRole('cell')).toHaveText(['120 min', '1', '0', '0', '100 % (1/1)', 'Sin intervalo'], { useInnerText: true });
  await expect(historical.getByRole('row', { name: /^Alternativa/ }).getByRole('cell')).toHaveText(['60 min', '0', '0', '1', 'Sin dato', 'Sin intervalo'], { useInnerText: true });
});
