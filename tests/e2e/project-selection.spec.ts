import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test, type APIResponse, type Page } from '@playwright/test';

async function payload(response: APIResponse, status: number) {
  expect(response.status()).toBe(status);
  return response.json();
}

async function register(page: Page) {
  await payload(await page.request.post('/api/auth/register', {
    data: { email: `planes-${randomUUID()}@example.com`, password: randomUUID() },
  }), 201);
}

async function capture(page: Page, filename: string) {
  const target = process.env.FLOWLAB_PROJECT_SELECTION_EVIDENCE_DIR;
  if (!target) return;
  await mkdir(target, { recursive: true });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(target, filename), fullPage: true, animations: 'disabled' });
}

const config = {
  schema_version: 1, horizon_minutes: 120, seed: 42, replications: 1,
  arrivals: { interval: { kind: 'constant', minutes: 6 }, limit: 40 },
  stations: [
    { id: 'recepcion', name: 'Recepción', capacity: 2, service: { kind: 'constant', minutes: 4 } },
    { id: 'consulta', name: 'Consulta', capacity: 1, service: { kind: 'constant', minutes: 8 } },
    { id: 'alta', name: 'Alta', capacity: 1, service: { kind: 'constant', minutes: 3 } },
  ],
};

test.beforeEach(() => { test.skip(process.env.FLOWLAB_REQUIRE_PERSISTENCE !== '1', 'Requiere PostgreSQL desechable.'); });

test('busca más de veinte proyectos, muestra el proceso y aísla la biblioteca por cuenta', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 980 });
  await register(page);
  await page.goto('/proyectos');
  await expect(page.getByText('Crea un proyecto para guardar escenarios y volver a sus resultados.')).toBeVisible();
  const names = Array.from({ length: 20 }, (_, index) => `Proyecto ficticio ${index + 1}`);
  names.unshift('Mecánica Panamá');
  const projects = [];
  for (const name of names) projects.push(await payload(await page.request.post('/api/projects', { data: { name } }), 201));
  const reference = projects[0];
  const last = projects.at(-1);
  await payload(await page.request.post(`/api/projects/${reference.id}/scenarios`, {
    data: { name: 'Atención ambulatoria', config },
  }), 201);
  await page.reload();
  const library = page.getByRole('region', { name: 'Tu biblioteca' });
  const search = library.getByLabel('Buscar proyectos');
  await expect(library.getByRole('button', { name: 'Abrir modelo', exact: true })).toHaveCount(21);
  await library.getByLabel('Ordenar proyectos', { exact: true }).selectOption('updated');
  await expect(library.locator('.project-directory > li').first()).toContainText(last.name);
  await search.fill('mecanica panama');
  await expect(library.getByRole('button', { name: 'Mecánica Panamá', exact: true })).toBeVisible();
  await expect(library.getByRole('button', { name: 'Abrir modelo', exact: true })).toHaveCount(1);
  await library.getByRole('button', { name: 'Mecánica Panamá', exact: true }).press('Enter');
  const preview = page.getByRole('region', { name: 'Vista previa del proceso' });
  await expect(preview.getByRole('list', { name: 'Estaciones del proceso' })).toContainText('Consulta');
  await capture(page, '01-busqueda-y-vista-previa-1440.png');
  await search.fill('zz sin resultado');
  await expect(library.getByRole('button', { name: 'Limpiar búsqueda', exact: true })).toBeVisible();
  await library.getByRole('button', { name: 'Limpiar búsqueda', exact: true }).press('Enter');
  await expect(library.getByRole('button', { name: /^(Abrir modelo|Continuar)$/ })).toHaveCount(21);
  await expect(library.getByRole('button', { name: 'Continuar', exact: true })).toHaveCount(1);

  await page.context().clearCookies();
  await register(page);
  await payload(await page.request.post('/api/projects', { data: { name: 'Mecánica Panamá' } }), 201);
  await page.reload();
  await expect(library.getByRole('button', { name: 'Abrir modelo', exact: true })).toHaveCount(1);
  await expect(search).toHaveValue('');
  await library.getByRole('button', { name: 'Mecánica Panamá', exact: true }).press('Enter');
  await expect(preview).toContainText('todavía no tiene escenarios');
  await expect(preview.getByText('Consulta', { exact: true })).toHaveCount(0);
});

test('lleva dos ejecuciones del historial a Comparar y restaura su pareja y su orden', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await register(page);
  const project = await payload(await page.request.post('/api/projects', { data: { name: 'Clínica de ensayo' } }), 201);
  const prefix = `/api/projects/${project.id}`;
  const first = await payload(await page.request.post(`${prefix}/scenarios`, { data: { name: 'Un recurso', config } }), 201);
  const secondConfig = { ...config, stations: config.stations.map((station) => station.id === 'consulta' ? { ...station, capacity: 2 } : station) };
  const second = await payload(await page.request.post(`${prefix}/scenarios`, { data: { name: 'Dos recursos', config: secondConfig } }), 201);
  const base = await payload(await page.request.post(`${prefix}/scenarios/${first.id}/runs`), 201);
  const alternative = await payload(await page.request.post(`${prefix}/scenarios/${second.id}/runs`), 201);

  await page.goto(`/proyectos/${project.id}/ejecuciones`);
  const scenario = page.getByLabel('Escenario activo');
  const history = page.getByRole('region', { name: 'Historial de simulaciones' });
  await scenario.selectOption(first.id);
  await expect(history.getByText(/120 min · 1 réplica/)).toBeVisible();
  await history.getByRole('button', { name: /^Base, Un recurso/ }).press('Enter');
  await scenario.selectOption(second.id);
  await history.getByRole('button', { name: /^Alternativa, Dos recursos/ }).press('Enter');
  await expect(history.getByRole('group', { name: 'Selección para comparar' })).toContainText(/Un recurso.*Dos recursos/);
  await capture(page, '02-historial-pareja-390.png');
  await history.getByRole('button', { name: 'Abrir la comparación', exact: true }).press('Enter');
  const chooseBase = page.getByLabel('Ejecución base');
  const chooseAlternative = page.getByLabel('Ejecución alternativa');
  const compare = page.getByRole('button', { name: 'Comparar ejecuciones', exact: true });
  await expect(chooseBase).toHaveValue(base.id);
  await expect(chooseAlternative).toHaveValue(alternative.id);
  await expect(page.getByRole('heading', { name: 'Comparación de ejecuciones', exact: true })).toHaveCount(0);

  await page.route(`**${prefix}/runs`, async (route) => {
    const response = await route.fetch();
    const firstPage = await response.json();
    await route.fulfill({ response, json: firstPage.filter(({ id }: { id: string }) => id !== base.id) });
  });
  const metadata = page.waitForResponse((response) => new URL(response.url()).searchParams.get('run_id') === base.id);
  await page.reload();
  expect((await metadata).status()).toBe(200);
  await expect(chooseBase).toHaveValue(base.id);
  await expect(chooseAlternative).toHaveValue(alternative.id);

  await chooseAlternative.selectOption('');
  await expect(compare).toBeDisabled();
  await page.goBack();
  await expect(chooseAlternative).toHaveValue(alternative.id);
  await expect(compare).toBeEnabled();
  const compareResponse = () => page.waitForResponse((response) => response.url().endsWith('/comparisons') && response.ok());
  const forward = compareResponse();
  await compare.press('Enter');
  expect((await (await forward).json()).metrics.find(({ key }: { key: string }) => key === 'completed').delta).toBe(4);
  await expect(page.getByRole('heading', { name: 'Comparación de ejecuciones', exact: true })).toBeVisible();
  await capture(page, '03-comparacion-restaurada-390.png');

  await page.goto(`/proyectos/${project.id}/comparar?base=${alternative.id}&alternativa=${base.id}`);
  await expect(compare).toBeEnabled();
  const reverse = compareResponse();
  await compare.press('Enter');
  expect((await (await reverse).json()).metrics.find(({ key }: { key: string }) => key === 'completed').delta).toBe(-4);

  await page.goto(`/proyectos/${project.id}/escenarios/${first.id}/ejecuciones/${base.id}`);
  await page.getByRole('link', { name: 'Usar como base', exact: true }).press('Enter');
  await expect(chooseBase).toHaveValue(base.id);
  await expect(chooseAlternative).toHaveValue('');

  await page.goto(`/proyectos/${project.id}/comparar?base=${randomUUID()}&alternativa=${alternative.id}`);
  await expect(page.getByText(/La selección del enlace ya no está disponible/)).toBeVisible();
  await expect(chooseBase).toHaveValue('');
  await expect(chooseAlternative).toHaveValue(alternative.id);
  await expect(compare).toBeDisabled();
});
