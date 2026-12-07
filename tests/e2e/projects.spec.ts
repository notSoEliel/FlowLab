import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import {
  expect,
  test,
  type APIRequestContext,
  type APIResponse,
  type Page,
} from '@playwright/test';

const credentials = () => ({
  email: `flowlab-test-${randomUUID()}@example.com`,
  password: randomUUID(),
});

const oneStation = {
  schema_version: 1,
  horizon_minutes: 12,
  seed: 17,
  replications: 1,
  arrivals: { interval: { kind: 'constant', minutes: 2 }, limit: 6 },
  stations: [
    { id: 'revision', name: 'Revisión', capacity: 1, service: { kind: 'constant', minutes: 3 } },
  ],
};

const workspace = (page: Page) => page.getByRole('region', { name: 'Proyectos guardados' });
const results = (page: Page) => page.getByRole('region', { name: 'Resultados de la simulación' });

async function json(response: APIResponse, status: number) {
  expect(response.status()).toBe(status);
  return response.json();
}

async function acceptOperation(page: Page, method: string, path: RegExp, action: () => Promise<void>) {
  const response = page.waitForResponse((item) =>
    path.test(new URL(item.url()).pathname) && item.request().method() === method);
  await action();
  return response;
}

async function signUp(page: Page, account: ReturnType<typeof credentials>) {
  await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click();
  await page.getByRole('dialog', { name: 'Iniciar sesión' })
    .getByRole('button', { name: 'Crear cuenta', exact: true }).click();
  const form = page.getByRole('dialog', { name: 'Crear cuenta' });
  await form.getByLabel('Correo electrónico').fill(account.email);
  await form.getByLabel('Contraseña', { exact: true }).fill(account.password);
  const registered = await acceptOperation(page, 'POST', /\/api\/auth\/register$/, () =>
    form.getByRole('button', { name: 'Crear cuenta', exact: true }).click());
  expect(registered.status()).toBe(201);
  await expect(workspace(page)).toBeVisible();
}

async function capture(page: Page, name: string) {
  const target = process.env.FLOWLAB_EVIDENCE_DIR;
  if (!target) return;
  await mkdir(target, { recursive: true });
  await page.evaluate(async () => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    await document.fonts.ready;
  });
  await page.screenshot({ path: join(target, name), fullPage: true, animations: 'disabled' });
}

async function cleanupProject(request: APIRequestContext, id: string, headers: { Origin: string }) {
  const response = await request.delete(`/api/projects/${id}`, { headers });
  expect(response.status()).toBe(204);
}

test.use({ trace: 'off' });

test.describe('Persistencia con PostgreSQL', () => {
  test.skip(process.env.FLOWLAB_REQUIRE_PERSISTENCE !== '1',
    'Establece FLOWLAB_REQUIRE_PERSISTENCE=1 para probar un entorno PostgreSQL desechable.');

  test('crea, versiona y recupera una simulación privada desde el navegador', async ({ page, baseURL }) => {
    const headers = { Origin: new URL(baseURL!).origin };
    const account = credentials();
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto('/modelo');
    await expect(page.getByRole('button', { name: 'Iniciar sesión', exact: true })).toBeVisible();
    expect(await json(await page.request.get('/api/auth/session'), 200)).toEqual({ user: null });

    const anonymous = await acceptOperation(page, 'POST', /\/api\/simulations$/, () =>
      page.getByRole('button', { name: 'Ejecutar simulación', exact: true }).click());
    expect(anonymous.status()).toBe(200);
    expect((await anonymous.json()).summary.completed_mean).toBe(14);

    await signUp(page, account);
    await workspace(page).getByRole('button', { name: 'Nuevo proyecto', exact: true }).click();
    const newProject = page.getByRole('dialog');
    await newProject.getByLabel('Nombre del proyecto').fill('Capacidad de atención');
    const creation = await acceptOperation(page, 'POST', /\/api\/projects$/, () =>
      newProject.getByRole('button', { name: 'Crear proyecto', exact: true }).click());
    expect(creation.status()).toBe(201);
    const { id: projectId } = await creation.json();

    try {
      await workspace(page).getByRole('button', { name: 'Renombrar proyecto', exact: true }).click();
      const renamed = page.getByRole('dialog');
      await renamed.getByLabel('Nombre del proyecto').fill('Consultas ambulatorias');
      const rename = await acceptOperation(page, 'PATCH', /\/api\/projects\/[^/]+$/, () =>
        renamed.getByRole('button', { name: 'Guardar nombre', exact: true }).click());
      expect(rename.status()).toBe(200);
      expect(await rename.json()).toMatchObject({ id: projectId, name: 'Consultas ambulatorias' });
      await workspace(page).getByRole('button', { name: 'Eliminar proyecto', exact: true }).click();
      const confirmation = page.getByRole('dialog', { name: 'Eliminar proyecto' });
      await expect(confirmation.getByRole('button', { name: 'Cancelar', exact: true })).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(confirmation).not.toBeVisible();

      await workspace(page).getByRole('button', { name: 'Guardar como escenario', exact: true }).click();
      const saved = page.getByRole('dialog');
      await saved.getByLabel('Nombre del escenario').fill('Configuración de atención');
      const savedResponse = await acceptOperation(page, 'POST', /\/api\/projects\/[^/]+\/scenarios$/, () =>
        saved.getByRole('button', { name: 'Guardar escenario', exact: true }).click());
      expect(savedResponse.status()).toBe(201);
      const initial = await savedResponse.json();
      expect(initial.config.stations[1]).toMatchObject({ name: 'Consulta', capacity: 1 });

      const first = await acceptOperation(page, 'POST', /\/scenarios\/[^/]+\/runs$/, () =>
        workspace(page).getByRole('button', { name: 'Ejecutar y guardar', exact: true }).click());
      expect(first.status()).toBe(201);
      const firstRun = await first.json();
      expect(firstRun).toMatchObject({
        scenario_version_id: initial.scenario_version_id,
        seed: 42,
        summary: { completed_mean: 14, pending_mean: 6, mean_wait_minutes: 13 },
      });

      await page.getByLabel('Estación activa').selectOption({ label: '2. Consulta' });
      await page.getByRole('spinbutton', { name: 'Capacidad', exact: true }).fill('2');
      await expect(workspace(page).getByRole('button', { name: 'Ejecutar y guardar', exact: true }))
        .toBeDisabled();
      const update = await acceptOperation(page, 'PATCH', /\/api\/projects\/[^/]+\/scenarios\/[^/]+$/, () =>
        workspace(page).getByRole('button', { name: 'Guardar cambios', exact: true }).click());
      expect(update.status()).toBe(200);
      const latest = await update.json();
      expect(latest.scenario_version_id).not.toBe(initial.scenario_version_id);

      const alternative = await acceptOperation(page, 'POST', /\/scenarios\/[^/]+\/runs$/, () =>
        workspace(page).getByRole('button', { name: 'Ejecutar y guardar', exact: true }).click());
      expect(alternative.status()).toBe(201);
      const secondRun = await alternative.json();
      expect(secondRun).toMatchObject({
        scenario_version_id: latest.scenario_version_id,
        summary: { completed_mean: 18, pending_mean: 2, mean_wait_minutes: 0 },
      });
      await expect(results(page).getByText('18 ent.', { exact: true })).toBeVisible();
      await capture(page, '04-proyecto-y-ejecuciones-1440.png');

      await workspace(page).getByRole('button', { name: 'Cerrar sesión', exact: true }).click();
      await expect(page.getByRole('button', { name: 'Iniciar sesión', exact: true })).toBeVisible();
      await page.reload();
      await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click();
      const login = page.getByRole('dialog', { name: 'Iniciar sesión' });
      await login.getByLabel('Correo electrónico').fill(account.email);
      await login.getByLabel('Contraseña', { exact: true }).fill(account.password);
      const loginResponse = await acceptOperation(page, 'POST', /\/api\/auth\/login$/, () =>
        login.getByRole('button', { name: 'Iniciar sesión', exact: true }).click());
      expect(loginResponse.status()).toBe(200);
      await expect(workspace(page)).toBeVisible();
      await workspace(page).getByLabel('Proyecto activo').selectOption({ label: 'Consultas ambulatorias' });
      await workspace(page).getByLabel('Escenario activo').selectOption({ label: 'Configuración de atención' });
      await page.getByRole('link', { name: 'Ejecuciones', exact: true }).click();
      const entries = workspace(page).getByRole('button', { name: 'Ver resultado', exact: true });
      await expect(entries).toHaveCount(2);
      const restored = await acceptOperation(page, 'GET', new RegExp(`/runs/${firstRun.id}$`), () =>
        entries.last().click());
      expect(restored.status()).toBe(200);
      const historical = await restored.json();
      expect(historical).toMatchObject({
        id: firstRun.id,
        scenario_version_id: initial.scenario_version_id,
        config: firstRun.config,
        result: firstRun.result,
      });
      await expect(results(page).getByText('14 ent.', { exact: true })).toBeVisible();
      await expect(page).toHaveURL(new RegExp(`/escenarios/[^/]+/ejecuciones/${firstRun.id}$`));
      await page.reload();
      await expect(results(page).getByText('14 ent.', { exact: true })).toBeVisible();
    } finally {
      const session = await page.request.get('/api/auth/session');
      if (session.ok() && (await session.json()).user) {
        await cleanupProject(page.request, projectId, headers);
      }
    }
  });

  test('preserva el aislamiento del propietario y permite rechazar una versión anterior', async ({ browser, baseURL }) => {
    const origin = new URL(baseURL!).origin;
    const headers = { Origin: origin };
    const owner = await browser.newContext({ baseURL });
    const other = await browser.newContext({ baseURL });
    const ownerApi = owner.request;
    const otherApi = other.request;
    let project: { id: string } | undefined;
    let otherProject: { id: string } | undefined;
    try {
      await json(await ownerApi.post('/api/auth/register', { headers, data: credentials() }), 201);
      await json(await otherApi.post('/api/auth/register', { headers, data: credentials() }), 201);
      project = await json(await ownerApi.post('/api/projects', { headers, data: { name: 'Proyecto propio' } }), 201);
      otherProject = await json(await otherApi.post('/api/projects', { headers, data: { name: 'Otro proyecto' } }), 201);

      const owned = `/api/projects/${project!.id}`;
      const otherOwned = `/api/projects/${otherProject!.id}`;
      const initial = await json(await ownerApi.post(`${owned}/scenarios`, {
        headers,
        data: { name: 'Una estación', config: oneStation },
      }), 201);
      const scenario = `${owned}/scenarios/${initial.id}`;
      const versionHeaders = { ...headers, 'X-FlowLab-Scenario-Version': initial.scenario_version_id };
      const first = await json(await ownerApi.post(`${scenario}/runs`, { headers: versionHeaders }), 201);
      expect(first).toMatchObject({
        scenario_version_id: initial.scenario_version_id,
        config: oneStation,
        summary: { completed_mean: 3, pending_mean: 3, mean_wait_minutes: 1 },
      });

      const otherProjects = await json(await otherApi.get('/api/projects'), 200);
      expect(otherProjects.map(({ id }: { id: string }) => id)).toEqual([otherProject!.id]);
      const inaccessible = [owned, `${owned}/scenarios`, scenario, `${scenario}/runs`,
        `${scenario}/runs/${first.id}`, `${otherOwned}/scenarios/${initial.id}`];
      const reads = await Promise.all(inaccessible.map((path) => otherApi.get(path)));
      for (const response of reads) expect(response.status()).toBe(404);
      expect((await otherApi.patch(owned, { headers, data: { name: 'Nombre ajeno' } })).status()).toBe(404);
      expect((await otherApi.post(`${scenario}/runs`, { headers })).status()).toBe(404);
      expect((await otherApi.delete(scenario, { headers })).status()).toBe(404);
      expect(await json(await ownerApi.get(owned), 200)).toMatchObject({ name: 'Proyecto propio' });

      const alternative = {
        ...oneStation,
        stations: [{ ...oneStation.stations[0], capacity: 2 }],
      };
      const updated = await json(await ownerApi.patch(scenario, {
        headers: versionHeaders,
        data: { config: alternative },
      }), 200);
      expect(updated.scenario_version_id).not.toBe(initial.scenario_version_id);
      expect((await ownerApi.patch(scenario, {
        headers: versionHeaders,
        data: { config: oneStation },
      })).status()).toBe(409);
      expect((await ownerApi.post(`${scenario}/runs`, { headers: versionHeaders })).status()).toBe(409);
      const unchanged = await json(await ownerApi.get(`${scenario}/runs`), 200);
      expect(unchanged.map(({ id }: { id: string }) => id)).toEqual([first.id]);
      const second = await json(await ownerApi.post(`${scenario}/runs`, {
        headers: { ...headers, 'X-FlowLab-Scenario-Version': updated.scenario_version_id },
      }), 201);
      expect(second.summary).toMatchObject({ completed_mean: 5, pending_mean: 1, mean_wait_minutes: 0 });
      const history = await json(await ownerApi.get(`${scenario}/runs`), 200);
      expect(history.map(({ id }: { id: string }) => id)).toEqual([second.id, first.id]);
      expect(await json(await ownerApi.get(`${scenario}/runs/${first.id}`), 200)).toMatchObject({
        config: oneStation, result: first.result, scenario_version_id: initial.scenario_version_id,
      });
    } finally {
      try {
        if (project) await cleanupProject(ownerApi, project.id, headers);
        if (otherProject) await cleanupProject(otherApi, otherProject.id, headers);
      } finally {
        await owner.close();
        await other.close();
      }
    }
  });

  test('permite crear cuentas y abrir proyectos en una pantalla de 390 px', async ({ page, baseURL }) => {
    const headers = { Origin: new URL(baseURL!).origin };
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/modelo');
    await signUp(page, credentials());
    await workspace(page).getByRole('button', { name: 'Nuevo proyecto', exact: true }).click();
    const form = page.getByRole('dialog');
    await expect(form.getByLabel('Nombre del proyecto')).toBeFocused();
    await form.getByLabel('Nombre del proyecto').fill('Pruebas de servicio');
    const dialog = await new AxeBuilder({ page }).include('dialog[open]')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(dialog.violations.map(({ id, nodes }) => [id, nodes.map(({ target }) => target)])).toEqual([]);
    const creation = await acceptOperation(page, 'POST', /\/api\/projects$/, () =>
      form.getByRole('button', { name: 'Crear proyecto', exact: true }).click());
    expect(creation.status()).toBe(201);
    const { id } = await creation.json();
    try {
      await expect(workspace(page).getByLabel('Proyecto activo')).toHaveValue(id);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
      const pageAudit = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      expect(pageAudit.violations.map(({ id, nodes }) => [id, nodes.map(({ target }) => target)])).toEqual([]);
      await capture(page, '05-proyecto-390.png');
    } finally {
      await cleanupProject(page.request, id, headers);
    }
  });
});
