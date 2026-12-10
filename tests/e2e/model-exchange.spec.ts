import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type APIResponse } from '@playwright/test';

async function json(response: APIResponse, status: number) {
  expect(response.status()).toBe(status);
  return response.json();
}

test('importa una exportación revisada y reproduce el escenario estocástico', async ({ page }) => {
  test.skip(process.env.FLOWLAB_REQUIRE_PERSISTENCE !== '1', 'Requiere PostgreSQL desechable.');
  const credentials = { email: `intercambio-${randomUUID()}@example.com`, password: randomUUID() };
  await json(await page.request.post('/api/auth/register', { data: credentials }), 201);
  const project = await json(await page.request.post('/api/projects', { data: { name: 'Intercambio de modelos' } }), 201);
  const prefix = `/api/projects/${project.id}/scenarios`;
  const { config: clinic } = await json(await page.request.post('/api/demos/clinica', { data: { capacity: 1 } }), 200);
  const config = {
    ...clinic, replications: 6,
    arrivals: { ...clinic.arrivals, interval: { kind: 'exponential', mean_minutes: 6 } },
  };
  const source = await json(await page.request.post(prefix, { data: { name: 'Clínica de origen', config } }), 201);
  const original = await json(await page.request.post(`${prefix}/${source.id}/runs`), 201);
  await page.setViewportSize({ width: 1280, height: 960 });
  await page.goto(`/proyectos/${project.id}/escenarios/${source.id}/modelo`);
  const exported = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Descargar modelo actual' }).press('Enter');
  const download = await exported;
  expect(download.suggestedFilename()).toBe('flowlab-clinica-de-origen.json');
  const exportedContent = await readFile((await download.path())!);
  expect(JSON.parse(exportedContent.toString())).toEqual(config);

  // The public editor can open the local preview before login. Preserve it through sign-in.
  await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).press('Enter');
  await page.goto('/modelo');
  await page.getByLabel('Nombre del proceso').fill('Trabajo local que quiero conservar');
  await page.getByRole('button', { name: 'Importar modelo', exact: true }).press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Importar modelo' });
  const file = dialog.getByLabel('Archivo de configuración JSON');
  await expect(file).toBeFocused();
  await file.setInputFiles({ name: 'vacío.json', mimeType: 'application/json', buffer: Buffer.alloc(0) });
  await expect(dialog.getByRole('alert')).toContainText('está vacío');
  await file.setInputFiles({ name: 'grande.json', mimeType: 'application/json', buffer: Buffer.alloc(65537, 32) });
  await expect(dialog.getByRole('alert')).toContainText('64 KiB');
  await file.setInputFiles({ name: download.suggestedFilename(), mimeType: 'application/json', buffer: exportedContent });
  await expect(dialog.getByRole('heading', { name: 'Revisar configuración' })).toBeFocused();
  const name = dialog.getByLabel('Nombre del escenario importado');
  await name.fill('Escenario importado');
  const seeds = dialog.getByRole('spinbutton', { name: 'Semilla', exact: true });
  await expect(seeds).toHaveValue('42');
  await seeds.fill('1');
  await seeds.fill('42');
  const evidence = process.env.FLOWLAB_MODEL_EXCHANGE_EVIDENCE_DIR;
  if (evidence) {
    await mkdir(evidence, { recursive: true });
    await download.saveAs(join(evidence, download.suggestedFilename()));
    await dialog.evaluate((root) => { root.scrollTop = 0; });
    await dialog.screenshot({ path: join(evidence, '01-revision-1280.png'), animations: 'disabled' });
  }
  await file.setInputFiles({ name: 'incorrecto.json', mimeType: 'application/json', buffer: Buffer.from('{') });
  await expect(dialog.getByRole('alert')).toContainText('JSON válido');
  await expect(name).toHaveValue('Escenario importado');

  await dialog.getByRole('button', { name: 'Iniciar sesión para guardar' }).press('Enter');
  const signIn = page.getByRole('dialog', { name: 'Iniciar sesión' });
  await signIn.getByLabel('Correo electrónico').fill(credentials.email);
  await signIn.getByLabel('Contraseña', { exact: true }).fill(credentials.password);
  await signIn.getByRole('button', { name: 'Iniciar sesión', exact: true }).press('Enter');
  const destination = dialog.getByLabel('Proyecto de destino');
  await destination.selectOption(project.id);
  await expect(name).toHaveValue('Escenario importado');
  await page.setViewportSize({ width: 390, height: 844 });
  const accessibility = await new AxeBuilder({ page }).include('.model-import')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(accessibility.violations.map(({ id }) => id)).toEqual([]);
  const create = page.waitForResponse((response) => response.url().endsWith(prefix) && response.request().method() === 'POST');
  await dialog.getByRole('button', { name: 'Guardar como escenario nuevo' }).press('Enter');
  const response = await create;
  expect(response.status()).toBe(201);
  const imported = await response.json();
  expect(imported.id).not.toBe(source.id);
  expect(imported.config).toEqual(config);
  await expect(dialog.getByRole('heading', { name: 'Escenario guardado' })).toBeFocused();
  if (evidence) await dialog.screenshot({ path: join(evidence, '02-escenario-guardado-390.png'), animations: 'disabled' });
  await page.keyboard.press('Escape');
  await expect(page.getByLabel('Nombre del proceso')).toHaveValue('Trabajo local que quiero conservar');

  const importedRun = await json(await page.request.post(`${prefix}/${imported.id}/runs`), 201);
  expect(importedRun.engine_version).toBe(original.engine_version);
  expect(importedRun.result).toEqual(original.result);
  if (evidence) await writeFile(join(evidence, 'ida-y-vuelta.json'), JSON.stringify({
    engine: original.engine_version, original: original.result, imported: importedRun.result,
  }, null, 2) + '\n');
  expect(await json(await page.request.get(`${prefix}/${source.id}`), 200)).toEqual(source);
  expect(await json(await page.request.get(`${prefix}/${source.id}/runs/${original.id}`), 200)).toEqual(original);
});

test('abre la copia determinista y protege una vista previa al cambiar de cuenta', async ({ page }) => {
  test.skip(process.env.FLOWLAB_REQUIRE_PERSISTENCE !== '1', 'Requiere PostgreSQL desechable.');
  const credentials = () => ({ email: `identidad-${randomUUID()}@example.com`, password: randomUUID() });
  const firstAccount = credentials();
  await json(await page.request.post('/api/auth/register', { data: firstAccount }), 201);
  const project = await json(await page.request.post('/api/projects', { data: { name: 'Clínica' } }), 201);
  const { config, result } = await json(await page.request.post('/api/demos/clinica', { data: { capacity: 2 } }), 200);
  const fileData = { name: 'clinica.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(config)) };
  const prefix = `/api/projects/${project.id}/scenarios`;

  await page.goto('/proyectos');
  await page.getByRole('button', { name: 'Importar modelo', exact: true }).press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Importar modelo' });
  const file = dialog.getByLabel('Archivo de configuración JSON');
  const destination = dialog.getByLabel('Proyecto de destino');
  const save = dialog.getByRole('button', { name: 'Guardar como escenario nuevo' });
  await file.setInputFiles(fileData);
  await destination.selectOption(project.id);
  const savedResponse = page.waitForResponse((response) => response.url().endsWith(prefix) && response.request().method() === 'POST');
  await save.press('Enter');
  const saved = await (await savedResponse).json();
  await dialog.getByRole('button', { name: 'Abrir escenario importado' }).press('Enter');
  await expect(page.getByLabel('Nombre del proceso')).toHaveValue('clinica');
  await expect(page.getByLabel('Nombre del proceso')).toBeFocused();
  expect(await json(await page.request.get(`${prefix}/${saved.id}`), 200)).toMatchObject({ config });
  const run = await json(await page.request.post(`${prefix}/${saved.id}/runs`), 201);
  expect(run.result).toEqual(result);

  await page.getByRole('button', { name: 'Importar modelo', exact: true }).press('Enter');
  await file.setInputFiles(fileData);
  await destination.selectOption(project.id);
  expect((await page.request.post('/api/auth/logout')).status()).toBe(204);
  await json(await page.request.post('/api/auth/register', { data: credentials() }), 201);
  await save.press('Enter');
  await expect(dialog).toHaveCount(0);
  expect((await page.request.get(prefix)).status()).toBe(404);

  expect((await page.request.post('/api/auth/logout')).status()).toBe(204);
  await json(await page.request.post('/api/auth/login', { data: firstAccount }), 200);
  expect(await json(await page.request.get(prefix), 200)).toHaveLength(1);
});
