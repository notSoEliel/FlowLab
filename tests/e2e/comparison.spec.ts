import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type APIResponse } from '@playwright/test';

test.use({ trace: 'off' });

async function payload(response: APIResponse, status: number) {
  expect(response.status()).toBe(status);
  return response.json();
}

test('compara dos escenarios versionados y muestra el intervalo pareado del rendimiento', async ({ page, baseURL }) => {
  test.skip(process.env.FLOWLAB_REQUIRE_PERSISTENCE !== '1', 'Requiere PostgreSQL.');
  const headers = { Origin: new URL(baseURL!).origin };
  const user = { email: `comparacion-${randomUUID()}@example.com`, password: randomUUID() };
  await payload(await page.request.post('/api/auth/register', { headers, data: user }), 201);
  const project = await payload(await page.request.post('/api/projects', {
    headers, data: { name: 'Atención ambulatoria' },
  }), 201);
  const route = `/api/projects/${project.id}`;
  const config = {
    schema_version: 1, horizon_minutes: 120, seed: 132, replications: 8,
    arrivals: { interval: { kind: 'exponential', mean_minutes: 2 }, limit: 250 },
    stations: [{ id: 'consulta', name: 'Consulta', capacity: 1, service: { kind: 'constant', minutes: 3 } }],
  };

  try {
    const baseline = await payload(await page.request.post(`${route}/scenarios`, {
      headers, data: { name: 'Una ventanilla', config },
    }), 201);
    const alternative = await payload(await page.request.post(`${route}/scenarios`, {
      headers, data: {
        name: 'Dos ventanillas',
        config: { ...config, stations: [{ ...config.stations[0], capacity: 2 }] },
      },
    }), 201);
    const left = await payload(await page.request.post(`${route}/scenarios/${baseline.id}/runs`, { headers }), 201);
    const right = await payload(await page.request.post(`${route}/scenarios/${alternative.id}/runs`, { headers }), 201);
    const later = await payload(await page.request.patch(`${route}/scenarios/${alternative.id}`, {
      headers, data: { config: { ...config, stations: [{ ...config.stations[0], capacity: 5 }] } },
    }), 200);
    expect(later.scenario_version_id).not.toBe(right.scenario_version_id);

    await page.setViewportSize({ width: 1280, height: 980 });
    await page.goto(`/proyectos/${project.id}/comparar`);
    await page.getByRole('combobox', { name: 'Ejecución base' }).selectOption(left.id);
    await page.getByRole('combobox', { name: 'Ejecución alternativa' }).selectOption(right.id);

    const comparisonResponse = page.waitForResponse((response) =>
      response.request().method() === 'POST' && response.url().endsWith('/comparisons'));
    await page.getByRole('button', { name: 'Comparar ejecuciones', exact: true }).click();
    const api = await comparisonResponse;
    expect(api.status()).toBe(200);
    const comparison = await api.json();
    expect(comparison.baseline.id).toBe(left.id);
    expect(comparison.alternative.id).toBe(right.id);
    expect(comparison.baseline_config).toEqual(left.config);
    expect(comparison.alternative_config).toEqual(right.config);
    expect(comparison.alternative_config.stations[0].capacity).toBe(2);
    expect(comparison.baseline_seeds).toEqual(comparison.alternative_seeds);
    expect(comparison.uncertainty).toMatchObject({ method: 'paired_t', confidence_level: 0.95 });
    const delta = comparison.metrics.find(({ key }: { key: string }) => key === 'throughput_per_hour').delta;
    expect(delta).toBeGreaterThan(0);
    expect(comparison.uncertainty.lower).toBeLessThan(delta);
    expect(comparison.uncertainty.upper).toBeGreaterThan(delta);
    await expect(page.getByRole('heading', { name: 'Comparación de ejecuciones' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Qué cambió' })).toBeVisible();
    await expect(page.getByText(/IC aproximado del 95/)).toBeVisible();
    await expect(page.getByText('Comparación descriptiva', { exact: true })).toHaveCount(0);
    const changes = page.getByRole('table', { name: 'Configuración de las ejecuciones' });
    const change = changes.getByRole('row', { name: /Capacidad de Consulta/ });
    await expect(change.getByRole('cell').nth(0)).toHaveText(/^1\b/);
    await expect(change.getByRole('cell').nth(1)).toHaveText(/^2\b/);

    const table = page.getByRole('table', { name: 'Indicadores de las ejecuciones' });
    await expect(table.getByText('Rendimiento', { exact: false })).toBeVisible();
    const output = process.env.FLOWLAB_COMPARISON_EVIDENCE_DIR;
    if (output) {
      await mkdir(output, { recursive: true });
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      const panel = page.getByRole('region', { name: 'Comparación de ejecuciones', exact: true });
      await (await panel.count() ? panel : page.locator('main')).screenshot({
        path: join(output, 'comparacion-1280.png'), animations: 'disabled',
      });
      await writeFile(join(output, 'comparacion-pareada.json'), JSON.stringify(comparison, null, 2) + '\n');
    }

    await page.setViewportSize({ width: 390, height: 844 });
    await expect(table).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    const report = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(report.violations.map(({ id, nodes }) => [id, nodes.map(({ target }) => target)])).toEqual([]);
    if (output) {
      const panel = page.getByRole('region', { name: 'Comparación de ejecuciones', exact: true });
      await (await panel.count() ? panel : page.locator('main')).screenshot({
        path: join(output, 'comparacion-390.png'), animations: 'disabled',
      });
    }

    const descriptiveScenario = await payload(await page.request.post(`${route}/scenarios`, {
      headers, data: { name: 'Una réplica', config: { ...config, replications: 1 } },
    }), 201);
    const descriptiveRun = await payload(await page.request.post(`${route}/scenarios/${descriptiveScenario.id}/runs`, { headers }), 201);
    await page.reload();
    await page.getByRole('combobox', { name: 'Ejecución base' }).selectOption(left.id);
    await page.getByRole('combobox', { name: 'Ejecución alternativa' }).selectOption(descriptiveRun.id);
    await page.getByRole('button', { name: 'Comparar ejecuciones', exact: true }).click();
    await expect(page.getByText('Comparación descriptiva', { exact: true })).toBeVisible();
    await expect(page.getByText('Hay pocas réplicas para estimar un intervalo de confianza.')).toBeVisible();
    await expect(page.getByText(/IC aproximado del 95/)).toHaveCount(0);
  } finally {
    expect((await page.request.delete(route, { headers })).status()).toBe(204);
  }
});
