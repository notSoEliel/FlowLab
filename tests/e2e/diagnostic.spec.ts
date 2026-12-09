import { randomUUID } from 'node:crypto';
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type APIResponse, type Locator } from '@playwright/test';

async function json(response: APIResponse, status: number) {
  expect(response.status()).toBe(status);
  return response.json();
}

async function activate(control: Locator) {
  await expect(control).toBeEnabled();
  await control.focus();
  await control.press('Enter');
}

test('inspecciona los eventos reales de una ejecución guardada y descarga sus datos', async ({ page, baseURL }) => {
  test.skip(process.env.FLOWLAB_REQUIRE_PERSISTENCE !== '1', 'Requiere PostgreSQL desechable.');
  const headers = { Origin: new URL(baseURL!).origin };
  const fixtures = { email: `diagnostico-${randomUUID()}@example.com`, password: randomUUID() };
  await json(await page.request.post('/api/auth/register', { headers, data: fixtures }), 201);
  const project = await json(await page.request.post('/api/projects', {
    headers, data: { name: 'Clínica de ensayo' },
  }), 201);
  const projectPath = `/api/projects/${project.id}`;

  try {
    const { config } = await json(await page.request.post('/api/demos/clinica', { data: { capacity: 1 } }), 200);
    const scenario = await json(await page.request.post(`${projectPath}/scenarios`, {
      headers, data: { name: 'Una ventanilla', config: { ...config, replications: 2 } },
    }), 201);
    const run = await json(await page.request.post(`${projectPath}/scenarios/${scenario.id}/runs`, { headers }), 201);
    await page.setViewportSize({ width: 1440, height: 980 });
    await page.goto(`/proyectos/${project.id}/escenarios/${scenario.id}/ejecuciones/${run.id}`);
    const inspector = page.getByRole('region', { name: 'Inspección por estación', exact: true });
    await expect(inspector.getByLabel('Estación a inspeccionar')).toHaveValue('consulta');
    await inspector.getByLabel('Réplica a inspeccionar').selectOption('2');

    const traceResponse = page.waitForResponse((response) => new URL(response.url()).pathname.endsWith('/queue'));
    await activate(inspector.getByRole('button', { name: 'Ver cronología', exact: true }));
    const response = await traceResponse;
    expect(response.status()).toBe(200);
    const trace = await response.json();
    expect(trace).toMatchObject({
      queue: { station_id: 'consulta', points: expect.arrayContaining([{ minute: 10, waiting: 1 }]) },
      replication: 2,
      seed: run.result.replications[1].seed,
      horizon_minutes: 120,
    });
    const replay = inspector.getByRole('region', { name: 'Cola de Consulta', exact: true });
    const slider = replay.getByRole('slider', { name: 'Minuto simulado' });
    for (let step = 0; step < 10; step++) await slider.press('ArrowRight');
    await expect(slider).toHaveAttribute('aria-valuetext', /Minuto 10.*1 en cola/);

    const captureDirectory = process.env.FLOWLAB_DIAGNOSTIC_EVIDENCE_DIR;
    if (captureDirectory) {
      await mkdir(captureDirectory, { recursive: true });
      await inspector.screenshot({ path: join(captureDirectory, '03-cronologia-1440.png'), animations: 'disabled' });
    }
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    const report = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(report.violations.map(({ id, nodes }) => [id, nodes.map(({ target }) => target)])).toEqual([]);
    if (captureDirectory) {
      await inspector.screenshot({ path: join(captureDirectory, '04-cronologia-390.png'), animations: 'disabled' });
    }

    const receiving = page.waitForEvent('download');
    await activate(page.getByRole('button', { name: 'Descargar CSV' }));
    const download = await receiving;
    expect(download.suggestedFilename()).toBe(`flowlab-${run.id}.csv`);
    const contents = await readFile(await download.path(), 'utf8');
    expect(contents).toContain('espera_min,tiempo_sistema_min,utilizacion_pct');
    expect(contents).toContain(`"${run.id}",2,${run.result.replications[1].seed},120,"consulta","Consulta",20,14,6,7,13,28,`);
    await inspector.getByLabel('Estación a inspeccionar').selectOption('alta');
    await expect(replay).toHaveCount(0);
    await activate(page.getByRole('button', { name: 'Inspeccionar Consulta', exact: true }));
    await expect(inspector.getByLabel('Estación a inspeccionar')).toHaveValue('consulta');
    await expect(inspector.getByRole('heading', { name: 'Inspección por estación' })).toBeFocused();
    await expect(inspector.getByLabel('Réplica a inspeccionar')).toHaveValue('2');
    await activate(inspector.getByRole('button', { name: 'Ver cronología', exact: true }));
    await activate(replay.getByRole('button', { name: 'Ir al inicio de la espera' }));
    await expect(slider).toHaveAttribute('aria-valuetext', /Minuto 10.*1 en cola/);
    await activate(replay.getByRole('button', { name: 'Ir al máximo de la cola' }));
    const peak = trace.queue.points.find(({ minute, waiting }: { minute: number, waiting: number }) => minute < 120 && waiting === 5);
    await expect(slider).toHaveAttribute('aria-valuetext', `Minuto ${peak.minute} de 120. 5 en cola.`);
  } finally {
    expect((await page.request.delete(projectPath, { headers })).status()).toBe(204);
  }
});
