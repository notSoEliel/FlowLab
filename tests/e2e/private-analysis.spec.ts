import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test, type APIResponse } from '@playwright/test';

async function json(response: APIResponse, status: number) {
  expect(response.status()).toBe(status);
  return response.json();
}

test('superpone colas históricas, marca su corte y prepara un informe imprimible', async ({ page, browserName }) => {
  test.skip(process.env.FLOWLAB_REQUIRE_PERSISTENCE !== '1', 'Requiere PostgreSQL desechable.');
  await json(await page.request.post('/api/auth/register', {
    data: { email: `analisis-${randomUUID()}@example.com`, password: randomUUID() },
  }), 201);
  const projectName = 'Clínica ambulatoria de ensayo con tiempos de consulta y capacidad verificables';
  const project = await json(await page.request.post('/api/projects', { data: { name: projectName } }), 201);
  const prefix = `/api/projects/${project.id}`;
  const { config } = await json(await page.request.post('/api/demos/clinica', { data: { capacity: 1 } }), 200);
  const baselineConfig = { ...config, replications: 2 };
  const alternativeConfig = {
    ...baselineConfig, horizon_minutes: 60,
    stations: config.stations.map((station: { id: string; capacity: number; name: string }) => station.id === 'consulta'
      ? { ...station, name: 'Consulta de atención ambulatoria con capacidad adicional durante la mañana', capacity: 2 } : station),
  };
  const first = await json(await page.request.post(`${prefix}/scenarios`, {
    data: { name: 'Base de atención ambulatoria y revisión de pacientes con una capacidad', config: baselineConfig },
  }), 201);
  const second = await json(await page.request.post(`${prefix}/scenarios`, {
    data: { name: 'Alternativa de atención con una capacidad adicional y horizonte de una hora', config: alternativeConfig },
  }), 201);
  const base = await json(await page.request.post(`${prefix}/scenarios/${first.id}/runs`), 201);
  const alternative = await json(await page.request.post(`${prefix}/scenarios/${second.id}/runs`), 201);
  const changedConfig = { ...alternativeConfig, horizon_minutes: 120 };
  await json(await page.request.patch(`${prefix}/scenarios/${second.id}`, { data: { config: changedConfig } }), 200);

  const compareRoute = `/proyectos/${project.id}/comparar`;
  await page.setViewportSize({ width: 1280, height: 980 });
  await page.goto(`${compareRoute}?base=${base.id}&alternativa=${alternative.id}`);
  const compare = page.getByRole('button', { name: 'Comparar ejecuciones', exact: true });
  await expect(compare).toBeEnabled();
  await compare.press('Enter');
  await expect(page.getByText(/Los horizontes difieren/)).toBeVisible();
  const inspector = page.getByRole('region', { name: 'Comparación de colas guardadas' });
  await inspector.getByLabel('Estación común').selectOption('consulta');
  await inspector.getByLabel('Réplica base').selectOption('2');
  await inspector.getByLabel('Réplica alternativa').selectOption('2');
  const chart = inspector.getByRole('region', { name: 'Compara las colas en el mismo minuto' });

  await page.route(new RegExp(`/runs/${alternative.id}/queue\\?`), (route) => route.fulfill({ status: 409 }), { times: 1 });
  await inspector.getByRole('button', { name: 'Ver cronologías' }).press('Enter');
  await expect(inspector.getByRole('alert')).toContainText(/incompatible con el motor disponible/);
  await expect(chart).toHaveCount(0);
  await expect(page.getByRole('table', { name: 'Indicadores de las ejecuciones' })).toBeVisible();

  const reply = (id: string) => page.waitForResponse((response) =>
    new URL(response.url()).pathname.endsWith(`/runs/${id}/queue`) && response.ok());
  const baselineResponse = reply(base.id);
  const alternativeResponse = reply(alternative.id);
  await inspector.getByRole('button', { name: 'Reintentar cronologías' }).press('Enter');
  const traceBase = await (await baselineResponse).json();
  const traceAlternative = await (await alternativeResponse).json();
  expect(traceBase).toMatchObject({ replication: 2, seed: base.result.replications[1].seed, horizon_minutes: 120 });
  expect(traceAlternative).toMatchObject({ replication: 2, seed: alternative.result.replications[1].seed, horizon_minutes: 60 });
  const cursor = chart.getByRole('slider', { name: 'Minuto de comparación' });
  await chart.getByRole('button', { name: 'Ir al inicio de la espera' }).press('Enter');
  await expect(cursor).toHaveAttribute('aria-valuetext', 'Minuto 10 de 120. Base 1. Alternativa 0.');
  await cursor.press('End');
  await expect(cursor).toHaveAttribute('aria-valuetext', 'Minuto 120 de 120. Base 5. Alternativa Sin dato.');
  await expect(chart.getByText('Cierre en 60 min')).toBeVisible();
  await chart.getByRole('button', { name: 'Ir al inicio de la espera' }).press('Enter');

  const evidence = process.env.FLOWLAB_PRIVATE_ANALYSIS_EVIDENCE_DIR;
  if (evidence) {
    await mkdir(evidence, { recursive: true });
    await chart.screenshot({ path: join(evidence, '01-colas-guardadas-1280.png'), animations: 'disabled' });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  if (evidence) await chart.screenshot({ path: join(evidence, '02-colas-guardadas-390.png'), animations: 'disabled' });

  await page.evaluate(() => { window.print = () => { document.documentElement.dataset.printInvoked = 'true'; }; });
  await page.getByRole('button', { name: 'Imprimir comparación' }).press('Enter');
  await expect(page.locator('html')).toHaveAttribute('data-print-invoked', 'true');
  await page.emulateMedia({ media: 'print' });
  await expect(compare).toBeHidden();
  await expect(page.getByText(projectName, { exact: true }).filter({ visible: true })).toBeVisible();
  if (evidence && browserName === 'chromium') {
    await page.pdf({ path: join(evidence, 'informe-comparacion-a4.pdf'), format: 'A4', preferCSSPageSize: true, printBackground: true });
  }
  await page.emulateMedia({ media: 'screen' });

  const unmatched = await json(await page.request.post(`${prefix}/scenarios`, { data: {
    name: 'Modelo distinto', config: { ...baselineConfig, stations: [{ ...config.stations[0], id: 'externa' }] },
  } }), 201);
  const unmatchedRun = await json(await page.request.post(`${prefix}/scenarios/${unmatched.id}/runs`), 201);
  await page.goto(`${compareRoute}?base=${base.id}&alternativa=${unmatchedRun.id}`);
  await expect(compare).toBeEnabled();
  await compare.press('Enter');
  await expect(inspector.getByText(/no tienen estaciones con el mismo identificador/)).toBeVisible();
  await expect(chart).toHaveCount(0);
  await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).press('Enter');
  await expect(inspector).toHaveCount(0);
});
