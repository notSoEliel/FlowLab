import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import {
  expect,
  test,
  type APIRequestContext,
  type APIResponse,
  type Locator,
  type Page,
} from '@playwright/test';
import type { SimulationRequest } from '../../frontend/src/simulation';

type Scenario = { id: string; scenario_version_id: string; config: SimulationRequest };
type Account = { email: string; password: string };
type OriginHeaders = { Origin: string };

const baselineName = 'Consulta con una ventanilla';
const privateLibrary = (page: Page) => page.getByRole('region', { name: 'Proyectos guardados' });
const capacity = (page: Page) => page.getByRole('spinbutton', { name: 'Capacidad', exact: true });
const recovery = (page: Page) => page.getByRole('button', { name: 'Retomar borrador', exact: true });
const draftStatus = (page: Page) => page.getByText('Borrador en este navegador', { exact: true });
const clinicResults = (page: Page) => page.getByRole('region', { name: 'Resultados de la simulación' });
const scenarioResource = (projectId: string, scenarioId: string) =>
  `/api/projects/${projectId}/scenarios/${scenarioId}`;
const modelPage = (projectId: string, scenarioId: string) =>
  `/proyectos/${projectId}/escenarios/${scenarioId}/modelo`;

async function json<T>(response: APIResponse, status: number): Promise<T> {
  expect(response.status()).toBe(status);
  return response.json();
}

async function register(api: APIRequestContext, headers: OriginHeaders): Promise<Account> {
  const account = { email: `taller-${randomUUID()}@example.com`, password: randomUUID() };
  expect((await api.post('/api/auth/register', { headers, data: account })).status()).toBe(201);
  return account;
}

async function projectWithScenario(
  api: APIRequestContext, headers: OriginHeaders, name = 'Clínica de ensayo',
) {
  const { id: projectId } = await json<{ id: string }>(await api.post('/api/projects', {
    headers,
    data: { name },
  }), 201);
  const { config } = await json<{ config: SimulationRequest }>(
    await api.post('/api/demos/clinica', { headers, data: { capacity: 1 } }), 200,
  );
  const scenario = await json<Scenario>(await api.post(`/api/projects/${projectId}/scenarios`, {
    headers,
    data: { name: baselineName, config },
  }), 201);
  return { projectId, scenario, resource: scenarioResource(projectId, scenario.id) };
}

async function openScenario(page: Page, projectId: string, scenarioId: string) {
  await page.goto(modelPage(projectId, scenarioId));
  await expect(privateLibrary(page).getByLabel('Proyecto activo')).toHaveValue(projectId);
  await expect(privateLibrary(page).getByLabel('Escenario activo')).toHaveValue(scenarioId);
}

async function selectConsultation(page: Page) {
  await page.getByLabel('Estación activa').selectOption('consulta');
}

async function showHorizon(page: Page) {
  const disclosure = page.locator('summary').filter({ hasText: 'Parámetros de simulación' });
  const field = page.getByRole('spinbutton', { name: 'Horizonte (min)', exact: true });
  if (!await field.isVisible()) await keyboardActivate(disclosure);
  await expect(field).toBeVisible();
  return field;
}

async function keyboardActivate(control: Locator) {
  await expect(control).toBeEnabled();
  await control.focus();
  await expect(control).toBeFocused();
  await control.press('Enter');
}

async function acceptOperation(
  page: Page, method: string, path: string, action: () => Promise<void>,
) {
  const response = page.waitForResponse((item) =>
    new URL(item.url()).pathname === path && item.request().method() === method);
  await action();
  return response;
}

async function capture(page: Page, name: string, region?: Locator) {
  const directory = process.env.FLOWLAB_WORKSHOP_EVIDENCE_DIR;
  if (!directory) return;
  await mkdir(directory, { recursive: true });
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const options = { path: join(directory, name), animations: 'disabled' as const };
  if (region) await region.screenshot(options);
  else await page.screenshot({ ...options, fullPage: true });
}

async function cleanup(api: APIRequestContext, headers: OriginHeaders, projectId: string) {
  expect((await api.delete(`/api/projects/${projectId}`, { headers })).status()).toBe(204);
}

test.use({ trace: 'off' });

test.describe('Recorrido de proyectos y borradores en PostgreSQL', () => {
  test.skip(process.env.FLOWLAB_REQUIRE_PERSISTENCE !== '1',
    'Establece FLOWLAB_REQUIRE_PERSISTENCE=1 solo para una instancia PostgreSQL desechable.');

  test('continúa el escenario desde otra pestaña y recupera campos sin validar', async ({ page, context, baseURL }) => {
    const headers = { Origin: new URL(baseURL!).origin };
    await register(context.request, headers);
    const { projectId, scenario, resource } = await projectWithScenario(context.request, headers);

    try {
      await page.setViewportSize({ width: 1440, height: 960 });
      await openScenario(page, projectId, scenario.id);
      await selectConsultation(page);
      await capacity(page).fill('2');
      await (await showHorizon(page)).clear();
      await expect(draftStatus(page)).toBeVisible();
      await page.close();

      const reopened = await context.newPage();
      await reopened.setViewportSize({ width: 1440, height: 960 });
      await reopened.emulateMedia({ reducedMotion: 'reduce' });
      expect(await reopened.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(true);
      await reopened.goto('/proyectos');
      const recent = privateLibrary(reopened).getByRole('button', { name: 'Continuar', exact: true });
      await expect(recent).toBeEnabled();
      await keyboardActivate(recent);
      await expect(reopened).toHaveURL(new RegExp(`${modelPage(projectId, scenario.id)}$`));
      await expect(recovery(reopened)).toBeVisible();
      await expect(await showHorizon(reopened)).toHaveValue('120');
      const diagram = reopened.getByRole('region', { name: 'Diagrama de proceso' });
      await expect(diagram.getByRole('button', { name: 'Consulta, editar estación' })).toBeVisible();
      await capture(reopened, 'taller-01-retomar-1440.png');
      await keyboardActivate(recovery(reopened));
      await expect(reopened.getByLabel('Estación activa')).toHaveValue('consulta');
      await expect(capacity(reopened)).toHaveValue('2');
      await expect(await showHorizon(reopened)).toHaveValue('');
      expect(await json<Scenario>(await context.request.get(resource), 200)).toMatchObject({
        scenario_version_id: scenario.scenario_version_id, config: scenario.config,
      });

      await reopened.setViewportSize({ width: 390, height: 844 });
      expect(await reopened.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
      await keyboardActivate(reopened.getByRole('link', { name: 'Ir al editor', exact: true }));
      await expect(reopened.getByLabel('Nombre del proceso')).toBeFocused();
      await keyboardActivate(diagram.getByRole('button', { name: 'Ajustar diagrama a la ventana' }));
      await expect(diagram.locator('.diagram-controls > span')).toHaveText(/^\d{1,2}%$/);
      const report = await new AxeBuilder({ page: reopened })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      expect(report.violations.map(({ id, nodes }) => [id, nodes.map(({ target }) => target)])).toEqual([]);
      await capture(reopened, 'taller-02-borrador-390.png');

      await reopened.reload();
      await keyboardActivate(reopened.getByRole('button', { name: 'Descartar borrador', exact: true }));
      await expect(recovery(reopened)).toHaveCount(0);
      await reopened.reload();
      await expect(privateLibrary(reopened).getByLabel('Escenario activo')).toHaveValue(scenario.id);
      await expect(recovery(reopened)).toHaveCount(0);
      await selectConsultation(reopened);
      await expect(capacity(reopened)).toHaveValue('1');
      await expect(await showHorizon(reopened)).toHaveValue('120');
    } finally {
      await cleanup(context.request, headers, projectId);
    }
  });

  test('distingue un borrador antiguo y permite guardarlo como alternativa', async ({ page, context, baseURL }) => {
    const headers = { Origin: new URL(baseURL!).origin };
    await register(context.request, headers);
    const { projectId, scenario, resource } = await projectWithScenario(context.request, headers);

    try {
      await page.setViewportSize({ width: 1280, height: 960 });
      await openScenario(page, projectId, scenario.id);
      await selectConsultation(page);
      await capacity(page).fill('2');
      await expect(draftStatus(page)).toBeVisible();
      const changedConfig = {
        ...scenario.config,
        stations: scenario.config.stations.map((station) =>
          station.id === 'consulta' ? { ...station, capacity: 3 } : station),
      };
      const changed = await json<Scenario>(await context.request.patch(resource, {
        headers: { ...headers, 'X-FlowLab-Scenario-Version': scenario.scenario_version_id },
        data: { config: changedConfig },
      }), 200);
      expect(changed.scenario_version_id).not.toBe(scenario.scenario_version_id);

      await page.reload();
      await expect(page.getByText(/La versión guardada cambió/)).toBeVisible();
      await keyboardActivate(recovery(page));
      await expect(privateLibrary(page).getByRole('button', { name: 'Guardar cambios', exact: true })).toBeDisabled();
      await selectConsultation(page);
      await expect(capacity(page)).toHaveValue('2');
      const saveAlternative = privateLibrary(page).getByRole('button', {
        name: 'Guardar como alternativa', exact: true,
      });
      await expect(saveAlternative).toBeEnabled();
      await capture(page, 'taller-03-version-distinta-1280.png');
      await keyboardActivate(saveAlternative);
      const form = page.getByRole('dialog', { name: 'Guardar como alternativa' });
      const name = form.getByLabel('Nombre del escenario');
      await expect(name).toBeFocused();
      await name.fill('Alternativa del borrador recuperado');
      const created = await json<Scenario>(await acceptOperation(
        page, 'POST', `/api/projects/${projectId}/scenarios`,
        () => keyboardActivate(form.getByRole('button', { name: 'Guardar alternativa', exact: true })),
      ), 201);
      expect(created.id).not.toBe(scenario.id);
      expect(created.config.stations.find(({ id }) => id === 'consulta')?.capacity).toBe(2);
      expect(await json<Scenario>(await context.request.get(resource), 200)).toMatchObject({
        scenario_version_id: changed.scenario_version_id, config: changedConfig,
      });
    } finally {
      await cleanup(context.request, headers, projectId);
    }
  });

  test('separa los borradores por escenario, proyecto y cuenta en el mismo navegador', async ({ page, context, baseURL }) => {
    const headers = { Origin: new URL(baseURL!).origin };
    const api = context.request;
    const owner = await register(api, headers);
    const first = await projectWithScenario(api, headers, 'Proyecto reservado');
    const otherProject = await projectWithScenario(api, headers, 'Proyecto de la misma cuenta');
    const sameProjectScenario = await json<Scenario>(await api.post(`/api/projects/${first.projectId}/scenarios`, {
      headers,
      data: { name: 'Otro escenario', config: first.scenario.config },
    }), 201);
    let otherAccountProjectId: string | undefined;
    let ownerSession = true;

    try {
      await openScenario(page, first.projectId, first.scenario.id);
      await selectConsultation(page);
      await capacity(page).fill('2');
      await expect(draftStatus(page)).toBeVisible();

      for (const target of [
        { projectId: first.projectId, scenarioId: sameProjectScenario.id },
        { projectId: otherProject.projectId, scenarioId: otherProject.scenario.id },
      ]) {
        await openScenario(page, target.projectId, target.scenarioId);
        await expect(recovery(page)).toHaveCount(0);
        await selectConsultation(page);
        await expect(capacity(page)).toHaveValue('1');
      }

      await register(api, headers);
      ownerSession = false;
      const second = await projectWithScenario(api, headers, 'Proyecto de la segunda cuenta');
      otherAccountProjectId = second.projectId;
      await openScenario(page, second.projectId, second.scenario.id);
      await expect(recovery(page)).toHaveCount(0);
      await page.goto(modelPage(first.projectId, first.scenario.id));
      await expect(page.getByRole('alert')).toContainText('El proyecto o escenario solicitado no está disponible.');
      await expect(recovery(page)).toHaveCount(0);
      expect((await api.get(first.resource)).status()).toBe(404);
      await cleanup(api, headers, second.projectId);
      otherAccountProjectId = undefined;

      expect((await api.post('/api/auth/login', { headers, data: owner })).status()).toBe(200);
      ownerSession = true;
      await openScenario(page, first.projectId, first.scenario.id);
      await expect(recovery(page)).toBeVisible();
      await keyboardActivate(recovery(page));
      await expect(capacity(page)).toHaveValue('2');
    } finally {
      if (otherAccountProjectId) await cleanup(api, headers, otherAccountProjectId);
      if (!ownerSession) {
        expect((await api.post('/api/auth/login', { headers, data: owner })).status()).toBe(200);
      }
      await cleanup(api, headers, first.projectId);
      await cleanup(api, headers, otherProject.projectId);
    }
  });

  test('mantiene el editor y SimPy con el almacenamiento del navegador bloqueado', async ({ page, context, baseURL }) => {
    const headers = { Origin: new URL(baseURL!).origin };
    await register(context.request, headers);
    const { projectId, scenario, resource } = await projectWithScenario(context.request, headers);
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() { throw new DOMException('El almacenamiento está bloqueado.', 'SecurityError'); },
      });
    });

    try {
      await openScenario(page, projectId, scenario.id);
      await selectConsultation(page);
      await capacity(page).fill('2');
      await expect(page.getByText('El navegador no pudo guardar el borrador.', { exact: true })).toBeVisible();
      await expect(draftStatus(page)).toHaveCount(0);
      const execution = await acceptOperation(page, 'POST', '/api/simulations', () =>
        keyboardActivate(page.getByRole('button', { name: 'Ejecutar simulación', exact: true })));
      expect(execution.status()).toBe(200);
      expect(await execution.json()).toMatchObject({ summary: { completed_mean: 18 } });
      await expect(clinicResults(page).getByText('18 ent.', { exact: true })).toBeVisible();
      expect(await json<Scenario>(await context.request.get(resource), 200)).toMatchObject({
        scenario_version_id: scenario.scenario_version_id, config: scenario.config,
      });
    } finally {
      await cleanup(context.request, headers, projectId);
    }
  });

  test('continúa en el proyecto cuando el último escenario fue eliminado', async ({ page, context, baseURL }) => {
    const headers = { Origin: new URL(baseURL!).origin };
    const api = context.request;
    await register(api, headers);
    const { projectId, scenario, resource } = await projectWithScenario(api, headers);

    try {
      const replacement = await json<Scenario>(await api.post(`/api/projects/${projectId}/scenarios`, {
        headers,
        data: { name: 'Escenario disponible', config: scenario.config },
      }), 201);
      await openScenario(page, projectId, scenario.id);
      expect((await api.delete(resource, { headers })).status()).toBe(204);

      await page.goto('/proyectos');
      const recent = privateLibrary(page).getByRole('button', { name: 'Continuar', exact: true });
      await expect(recent).toBeEnabled();
      await keyboardActivate(recent);
      await expect(page).toHaveURL(new RegExp(`/proyectos/${projectId}/modelo$`));
      await expect(page.getByText('Ese escenario ya no está disponible. Elige otro en el proyecto.', {
        exact: true,
      })).toBeVisible();
      const next = privateLibrary(page).getByLabel('Escenario activo');
      await next.selectOption(replacement.id);
      await expect(page).toHaveURL(new RegExp(`${modelPage(projectId, replacement.id)}$`));
      await expect(next).toHaveValue(replacement.id);
    } finally {
      await cleanup(api, headers, projectId);
    }
  });

  test('duplica la versión guardada y compara resultados reales de una alternativa', async ({ page, context, baseURL }) => {
    const headers = { Origin: new URL(baseURL!).origin };
    await register(context.request, headers);
    const { projectId, scenario, resource } = await projectWithScenario(context.request, headers);
    const scenarios = `/api/projects/${projectId}/scenarios`;

    try {
      await page.setViewportSize({ width: 1440, height: 960 });
      await openScenario(page, projectId, scenario.id);
      const runAction = () => keyboardActivate(privateLibrary(page).getByRole('button', { name: 'Ejecutar y guardar', exact: true }));
      const baseline = await acceptOperation(page, 'POST', `${resource}/runs`, runAction);
      expect(baseline.status()).toBe(201);
      const baselineRun = await baseline.json();
      expect(baselineRun).toMatchObject({
        scenario_version_id: scenario.scenario_version_id,
        summary: { completed_mean: 14, pending_mean: 6, mean_wait_minutes: 13 },
      });
      await expect(clinicResults(page).getByText('14 ent.', { exact: true })).toBeVisible();

      await selectConsultation(page);
      await capacity(page).fill('2');
      await expect(draftStatus(page)).toBeVisible();
      const scenarioList = privateLibrary(page).locator('summary').filter({ hasText: 'Escenarios del proyecto' });
      const duplicateControl = privateLibrary(page).getByRole('listitem').filter({ hasText: baselineName })
        .getByRole('button', { name: 'Duplicar', exact: true });
      if (!await duplicateControl.isVisible()) await keyboardActivate(scenarioList);
      await keyboardActivate(duplicateControl);
      const duplicateDialog = page.getByRole('dialog', { name: 'Duplicar escenario' });
      const duplicateName = duplicateDialog.getByLabel('Nombre del escenario');
      await expect(duplicateName).toBeFocused();
      await duplicateName.fill('Copia de una ventanilla');
      const duplicate = await json<Scenario>(await acceptOperation(
        page, 'POST', scenarios,
        () => keyboardActivate(duplicateDialog.getByRole('button', { name: 'Duplicar escenario', exact: true })),
      ), 201);
      expect(duplicate.id).not.toBe(scenario.id);
      expect(duplicate.scenario_version_id).not.toBe(scenario.scenario_version_id);
      expect(duplicate.config).toEqual(scenario.config);
      await expect(duplicateDialog).not.toBeVisible();

      await openScenario(page, projectId, scenario.id);
      await keyboardActivate(recovery(page));
      await expect(capacity(page)).toHaveValue('2');
      await keyboardActivate(privateLibrary(page).getByRole('button', { name: 'Guardar como alternativa', exact: true }));
      const alternativeDialog = page.getByRole('dialog', { name: 'Guardar como alternativa' });
      await alternativeDialog.getByLabel('Nombre del escenario').fill('Consulta con dos ventanillas');
      const alternative = await json<Scenario>(await acceptOperation(
        page, 'POST', scenarios,
        () => keyboardActivate(alternativeDialog.getByRole('button', { name: 'Guardar alternativa', exact: true })),
      ), 201);
      expect(alternative.id).not.toBe(duplicate.id);
      expect(alternative.config).toEqual({
        ...scenario.config,
        stations: scenario.config.stations.map((station) =>
          station.id === 'consulta' ? { ...station, capacity: 2 } : station),
      });

      await openScenario(page, projectId, alternative.id);
      const altResponse = await acceptOperation(
        page, 'POST', `${scenarioResource(projectId, alternative.id)}/runs`, runAction,
      );
      expect(altResponse.status()).toBe(201);
      const alternativeRun = await altResponse.json();
      expect(alternativeRun).toMatchObject({
        scenario_version_id: alternative.scenario_version_id,
        summary: { completed_mean: 18, pending_mean: 2, mean_wait_minutes: 0 },
      });
      await expect(clinicResults(page).getByText('18 ent.', { exact: true })).toBeVisible();

      await page.setViewportSize({ width: 1280, height: 960 });
      await page.goto(`/proyectos/${projectId}/comparar`);
      await page.getByRole('combobox', { name: 'Ejecución base' }).selectOption(baselineRun.id);
      await page.getByRole('combobox', { name: 'Ejecución alternativa' }).selectOption(alternativeRun.id);
      const comparison = await acceptOperation(page, 'POST', `/api/projects/${projectId}/comparisons`, () =>
        keyboardActivate(page.getByRole('button', { name: 'Comparar ejecuciones', exact: true })));
      expect(comparison.status()).toBe(200);
      expect(await comparison.json()).toMatchObject({
        baseline_config: scenario.config, alternative_config: alternative.config,
        metrics: expect.arrayContaining([
          { key: 'completed', baseline: 14, alternative: 18, delta: 4 },
        ]),
      });
      const report = page.getByRole('region', { name: 'Comparación de ejecuciones', exact: true });
      const change = report.getByRole('table', { name: 'Configuración de las ejecuciones' })
        .getByRole('row', { name: /Capacidad de Consulta/ });
      await expect(change.getByRole('cell').nth(0)).toHaveText(/^1\b/);
      await expect(change.getByRole('cell').nth(1)).toHaveText(/^2\b/);
      await capture(page, 'taller-04-alternativa-comparada-1280.png', report);
      expect(await json<Scenario>(await context.request.get(resource), 200)).toMatchObject({
        scenario_version_id: scenario.scenario_version_id, config: scenario.config,
      });
    } finally {
      await cleanup(context.request, headers, projectId);
    }
  });
});
