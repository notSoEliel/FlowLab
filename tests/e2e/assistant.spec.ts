import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';

const description = 'Simula durante 20 minutos con semilla 21 y 3 réplicas. Admite un máximo de 10 llegadas con un intervalo fijo de 2 minutos. Solo hay una estación llamada Consulta, con capacidad de 1 recurso y un servicio constante de 3 minutos.';
const axeTags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

test.use({ trace: 'off' });

async function activate(control: Locator) {
  await expect(control).toBeEnabled();
  await control.press('Enter');
}

async function capture(page: Page, locator: Locator, filename: string) {
  const output = process.env.FLOWLAB_ASSISTANT_EVIDENCE_DIR;
  if (!output) return;
  await mkdir(output, { recursive: true });
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await locator.screenshot({ path: join(output, filename), animations: 'disabled' });
}

test('con proveedor indisponible conserva el editor y la simulación manual', async ({ page }) => {
  test.skip(process.env.FLOWLAB_REQUIRE_PERSISTENCE !== '1', 'Requiere PostgreSQL.');
  // The browser fixture independently exercises the public error state.
  await page.route('**/api/assistant/status', (route) => route.fulfill({
    json: { enabled: true, model: 'prueba-indisponibilidad' },
  }));
  await page.route('**/api/assistant/drafts', (route) => route.fulfill({
    status: 503, json: { detail: 'El proveedor local no está disponible.' },
  }));
  const registered = await page.request.post('/api/auth/register', {
    data: { email: `assistant-fixture-${randomUUID()}@example.com`, password: randomUUID() },
  });
  expect(registered.status()).toBe(201);
  await page.goto('/modelo');
  await activate(page.getByRole('button', { name: 'Generar borrador con IA' }));
  const dialog = page.getByRole('dialog', { name: 'Generar borrador con IA' });
  await dialog.getByLabel('Descripción del proceso').fill(description);
  await activate(dialog.getByRole('button', { name: 'Generar borrador', exact: true }));
  await expect(dialog.getByText('El asistente está desactivado o no disponible en este momento.')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  const response = page.waitForResponse((value) => value.url().endsWith('/api/simulations'));
  await activate(page.getByRole('button', { name: 'Ejecutar simulación', exact: true }));
  expect((await response).status()).toBe(200);
});

test('una solicitud ambigua pide aclaración y conserva el modelo', async ({ page }) => {
  test.skip(process.env.FLOWLAB_REQUIRE_PERSISTENCE !== '1', 'Requiere PostgreSQL.');
  await page.route('**/api/assistant/status', (route) => route.fulfill({
    json: { enabled: true, model: 'prueba-aclaracion' },
  }));
  await page.route('**/api/assistant/drafts', (route) => route.fulfill({
    json: { config: null, clarification: '¿Qué estaciones tiene el proceso?', model: 'prueba-aclaracion', prompt_version: 'v1' },
  }));
  const registered = await page.request.post('/api/auth/register', {
    data: { email: `clarification-${randomUUID()}@example.com`, password: randomUUID() },
  });
  expect(registered.status()).toBe(201);
  await page.goto('/modelo');
  const name = page.getByLabel('Nombre del proceso');
  await name.fill('Borrador en curso');
  await activate(page.getByRole('button', { name: 'Generar borrador con IA' }));
  const dialog = page.getByRole('dialog', { name: 'Generar borrador con IA' });
  await dialog.getByLabel('Descripción del proceso').fill('Quiero mejorar el proceso de atención.');
  await activate(dialog.getByRole('button', { name: 'Generar borrador', exact: true }));
  await expect(dialog.getByRole('heading', { name: 'Faltan datos del proceso' })).toBeFocused();
  await expect(dialog.getByText('¿Qué estaciones tiene el proceso?')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Aplicar borrador al editor' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(name).toHaveValue('Borrador en curso');
});

test('revisa un borrador de Ollama y explica después una ejecución de SimPy', async ({ page }) => {
  test.skip(process.env.FLOWLAB_REQUIRE_LLM !== '1', 'Requiere Ollama y PostgreSQL desechables.');
  test.setTimeout(100_000);
  await page.setViewportSize({ width: 1440, height: 1000 });
  const registered = await page.request.post('/api/auth/register', {
    data: { email: `assistant-live-${randomUUID()}@example.com`, password: randomUUID() },
  });
  expect(registered.status()).toBe(201);
  const created = await page.request.post('/api/projects', { data: { name: 'Clínica de prueba' } });
  expect(created.status()).toBe(201);
  const project = await created.json();
  let unsolicitedWrites = 0;
  const recordWrites = (request: import('@playwright/test').Request) => {
    if (request.method() === 'POST' && /\/(?:simulations|scenarios|runs)$/.test(request.url())) {
      unsolicitedWrites++;
    }
  };
  page.on('request', recordWrites);

  try {
    await page.goto('/modelo');
    await page.getByLabel('Proyecto activo').selectOption(project.id);
    await activate(page.getByRole('button', { name: 'Generar borrador con IA' }));
    const dialog = page.getByRole('dialog', { name: 'Generar borrador con IA' });
    await expect(dialog.getByLabel('Descripción del proceso')).toBeFocused();
    await dialog.getByLabel('Descripción del proceso').fill(description);
    await capture(page, dialog, '06-descripcion-real-1440.png');
    const response = page.waitForResponse((value) => value.url().endsWith('/api/assistant/drafts'));
    await activate(dialog.getByRole('button', { name: 'Generar borrador', exact: true }));
    const draftResponse = await response;
    expect(draftResponse.status()).toBe(200);
    const draft = await draftResponse.json();
    expect(draft.config).toMatchObject({
      horizon_minutes: 20, replications: 3, seed: 21,
      arrivals: { interval: { kind: 'constant', minutes: 2 }, limit: 10 },
      stations: [{ name: 'Consulta', capacity: 1, service: { kind: 'constant', minutes: 3 } }],
    });
    await expect(dialog.getByRole('heading', { name: 'Borrador propuesto' })).toBeVisible();
    const changes = dialog.getByRole('table', { name: 'Diferencias del borrador' });
    const horizon = changes.getByRole('row', { name: /^Horizonte / });
    await expect(horizon.getByRole('cell')).toHaveText(['120 min', '20 min']);
    const proposedHorizon = dialog.getByRole('spinbutton', { name: /Horizonte/ });
    await proposedHorizon.fill('22');
    await expect(horizon.getByRole('cell')).toHaveText(['120 min', '22 min']);
    await proposedHorizon.fill('20');
    await capture(page, dialog, '07-borrador-real-1440.png');
    await capture(page, dialog.getByRole('region', { name: 'Cambios frente al borrador actual' }), '12-diferencias-del-borrador.png');
    await activate(dialog.getByRole('button', { name: 'Aplicar borrador al editor' }));
    await expect(dialog).toHaveCount(0);
    expect(unsolicitedWrites).toBe(0);
    page.off('request', recordWrites);

    await activate(page.getByRole('button', { name: 'Guardar como escenario' }));
    const scenarioDialog = page.getByRole('dialog', { name: 'Guardar como escenario' });
    await scenarioDialog.getByLabel('Nombre del escenario').fill('Escenario generado');
    await activate(scenarioDialog.getByRole('button', { name: 'Guardar escenario', exact: true }));
    const simulationResponse = page.waitForResponse((value) =>
      value.request().method() === 'POST' && /\/scenarios\/[^/]+\/runs$/.test(value.url()));
    await activate(page.getByRole('button', { name: 'Ejecutar y guardar', exact: true }));
    const simulation = await simulationResponse;
    expect(simulation.status()).toBe(201);
    const run = await simulation.json();
    expect(run.result.summary).toMatchObject({ completed_mean: 6, throughput_mean_per_hour: 18 });
    const explanationResponse = page.waitForResponse((value) => value.url().endsWith('/explanation'));
    await activate(page.getByRole('button', { name: 'Explicar ejecución con IA' }));
    const analysis = await explanationResponse;
    expect(analysis.status()).toBe(200);
    const explanation = await analysis.json();
    expect(explanation.observations.length).toBeGreaterThanOrEqual(2);
    const region = page.getByRole('region', { name: 'Explicación de la ejecución' });
    await expect(region.getByRole('heading', { name: 'Observaciones calculadas' })).toBeVisible();
    await expect(region.getByRole('heading', { name: 'Inferencias' })).toBeVisible();
    await expect(region.getByRole('heading', { name: 'Propuestas pendientes de simular' })).toBeVisible();
    for (const { label, reference } of explanation.observations) {
      expect(reference).toBeTruthy();
      await activate(region.getByRole('button', { name: label, exact: true }));
      if (reference.station_id) {
        await expect(page.getByRole('heading', { name: 'Inspección por estación' })).toBeFocused();
        await expect(page.getByLabel('Estación a inspeccionar')).toHaveValue(reference.station_id);
      } else {
        await expect(page.locator(`#result-metric-${reference.metric}`)).toBeFocused();
      }
    }
    await capture(page, region, '08-explicacion-real-1440.png');
    await page.setViewportSize({ width: 390, height: 844 });
    const audit = await new AxeBuilder({ page }).withTags(axeTags).analyze();
    expect(audit.violations.map(({ id }) => id)).toEqual([]);
    await capture(page, region, '09-explicacion-real-390.png');

    const output = process.env.FLOWLAB_ASSISTANT_EVIDENCE_DIR;
    if (output) {
      await writeFile(join(output, 'interaccion-real.json'),
        JSON.stringify({ description, draft, run: run.result, explanation }, null, 2) + '\n');
    }
  } finally {
    expect((await page.request.delete(`/api/projects/${project.id}`)).status()).toBe(204);
  }
});
