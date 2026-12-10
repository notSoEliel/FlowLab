import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type APIResponse } from '@playwright/test';

async function json(response: APIResponse, status: number) {
  expect(response.status()).toBe(status);
  return response.json();
}

test('fija la decisión y abre las mismas ejecuciones incluso después de editar un escenario', async ({ page, browserName }) => {
  test.skip(process.env.FLOWLAB_REQUIRE_PERSISTENCE !== '1', 'Requiere PostgreSQL desechable.');
  await json(await page.request.post('/api/auth/register', {
    data: { email: `decision-${randomUUID()}@example.com`, password: randomUUID() },
  }), 201);
  const project = await json(await page.request.post('/api/projects', { data: { name: 'Clínica de decisiones' } }), 201);
  const prefix = `/api/projects/${project.id}`;
  const runs = [];
  for (const capacity of [1, 2]) {
    const { config } = await json(await page.request.post('/api/demos/clinica', { data: { capacity } }), 200);
    const scenario = await json(await page.request.post(`${prefix}/scenarios`, { data: { name: `Consulta con capacidad ${capacity}`, config } }), 201);
    runs.push({ scenario, run: await json(await page.request.post(`${prefix}/scenarios/${scenario.id}/runs`), 201) });
  }
  await page.setViewportSize({ width: 1280, height: 920 });
  await page.goto(`/proyectos/${project.id}/comparar?base=${runs[0].run.id}&alternativa=${runs[1].run.id}`);
  await page.getByRole('button', { name: 'Comparar ejecuciones' }).press('Enter');
  const table = page.getByRole('table', { name: 'Indicadores de las ejecuciones' });
  await expect(table.getByRole('row', { name: /^Espera media/ }).getByRole('cell')).toHaveText(['13', '0', '-13']);
  await page.getByText('Guardar ficha de decisión', { exact: true }).press('Enter');
  const title = 'Abrir una segunda ventanilla en Consulta';
  const note = 'La espera pasó de 13 a 0 min en el modelo. Confirmar el efecto con datos de un turno real.';
  await page.getByLabel('Título de la ficha').fill(title);
  await page.getByLabel('Conclusión (opcional)').fill(note);
  await page.getByLabel('Fijar en el proyecto').press('Space');
  const cardResponse = page.waitForResponse((response) => response.url().endsWith('/decisions') && response.request().method() === 'POST');
  await page.getByRole('button', { name: 'Guardar ficha', exact: true }).press('Enter');
  const response = await cardResponse;
  expect(response.status()).toBe(201);
  const card = await response.json();
  expect(card).toMatchObject({ pinned: true, baseline_run_id: runs[0].run.id, alternative_run_id: runs[1].run.id });
  const old = runs[1].scenario;
  await json(await page.request.patch(`${prefix}/scenarios/${old.id}`, { data: { config: { ...old.config, horizon_minutes: 60 } } }), 200);
  await page.goto('/proyectos');
  await page.getByRole('button', { name: project.name, exact: true }).press('Enter');
  const activity = page.getByRole('region', { name: 'Actividad del proyecto' });
  await expect(activity.getByText('El modelo cambió después de esta ejecución.')).toBeVisible();
  const link = activity.getByRole('link', { name: title });
  await expect(link).toHaveAttribute('href', `/proyectos/${project.id}/comparar?ficha=${card.id}`);
  const evidence = process.env.FLOWLAB_DECISION_EVIDENCE_DIR;
  if (evidence) {
    await mkdir(evidence, { recursive: true });
    await activity.screenshot({ path: join(evidence, '01-proyecto-1280.png'), animations: 'disabled' });
  }
  await link.press('Enter');
  await expect(page.getByText(note, { exact: true })).toBeVisible();
  await expect(table.getByRole('row', { name: /^Espera media/ }).getByRole('cell')).toHaveText(['13', '0', '-13']);
  await page.reload();
  await expect(table.getByRole('row', { name: /^Espera media/ }).getByRole('cell')).toHaveText(['13', '0', '-13']);
  await expect(page.getByText(note, { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  const audit = await new AxeBuilder({ page }).include('.decision-detail').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(audit.violations.map(({ id }) => id)).toEqual([]);
  if (evidence) {
    await page.locator('.decision-note').screenshot({ path: join(evidence, '02-ficha-390.png'), animations: 'disabled' });
    if (browserName === 'chromium') {
      const queues = page.getByRole('region', { name: 'Comparación de colas guardadas' });
      await queues.getByLabel('Estación común').selectOption('consulta');
      await queues.getByRole('button', { name: 'Ver cronologías' }).press('Enter');
      await queues.getByRole('button', { name: 'Ir al inicio de la espera' }).press('Enter');
      await page.pdf({ path: join(evidence, 'ficha-decision-a4.pdf'), format: 'A4', preferCSSPageSize: true, printBackground: true });
    }
  }
  expect((await page.request.delete(`${prefix}/scenarios/${old.id}`)).status()).toBe(204);
  await page.reload();
  await expect(page.getByText('Una de las ejecuciones originales ya no está disponible.', { exact: false })).toBeVisible();
  await expect(page.getByText(note, { exact: true })).toBeVisible();
  await expect(table).toHaveCount(0);
});
