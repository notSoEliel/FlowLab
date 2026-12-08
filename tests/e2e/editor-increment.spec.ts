import { expect, test, type Page } from '@playwright/test';

function simulation(page: Page) {
  return page.waitForResponse((response) => response.url().endsWith('/api/simulations') && response.ok());
}

test('reúne los errores y lleva el foco al parámetro y a su estación', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/modelo');
  const active = page.getByLabel('Estación activa');
  const capacity = page.getByRole('spinbutton', { name: 'Capacidad', exact: true });
  await capacity.fill('0');
  await active.selectOption('consulta');
  await page.getByLabel('Nombre de la estación').fill('');
  await page.getByRole('button', { name: 'Horizonte' }).press('Enter');
  await expect(page.getByLabel('Horizonte (min)')).toBeFocused();
  await page.getByLabel('Horizonte (min)').fill('0');

  await page.getByRole('button', { name: 'Ejecutar simulación', exact: true }).press('Enter');
  const issues = page.getByRole('alert');
  await expect(issues).toBeFocused();
  await expect(issues.getByRole('listitem')).toHaveCount(3);
  await issues.getByRole('button', { name: /capacidad de Recepción/ }).press('Enter');
  await expect(active).toHaveValue('recepcion');
  await expect(capacity).toBeFocused();
  await expect(capacity).toHaveAttribute('aria-invalid', 'true');
  await capacity.fill('2');
  await expect(issues.getByRole('listitem')).toHaveCount(2);
  await issues.getByRole('button', { name: /nombre/ }).press('Enter');
  await expect(active).toHaveValue('consulta');
  await expect(page.getByLabel('Nombre de la estación')).toBeFocused();
  await page.getByLabel('Nombre de la estación').fill('Consulta');
  await issues.getByRole('button', { name: /horizonte/ }).press('Enter');
  await page.getByLabel('Horizonte (min)').fill('120');
  await expect(issues).toHaveCount(0);

  const result = simulation(page);
  await page.getByRole('button', { name: 'Ejecutar simulación', exact: true }).press('Enter');
  expect((await (await result).json()).summary.completed_mean).toBe(14);
});

test('reordena por teclado, deshace y rehace sin perder la selección', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/modelo');
  const active = page.getByLabel('Estación activa');
  const order = () => active.getByRole('option').evaluateAll((options) => options.map((option) => (option as HTMLOptionElement).value));
  const undo = page.getByRole('button', { name: 'Deshacer', exact: true });
  const redo = page.getByRole('button', { name: 'Rehacer', exact: true });
  await expect(undo).toBeDisabled();
  await active.selectOption('consulta');
  await page.getByRole('button', { name: 'Mover estación antes', exact: true }).press('Enter');
  expect(await order()).toEqual(['consulta', 'recepcion', 'alta']);
  await undo.press('Enter');
  expect(await order()).toEqual(['recepcion', 'consulta', 'alta']);
  await expect(active).toHaveValue('consulta');
  await redo.press('Enter');
  expect(await order()).toEqual(['consulta', 'recepcion', 'alta']);
  await expect(active).toHaveValue('consulta');

  const name = page.getByLabel('Nombre de la estación');
  await name.fill('');
  await name.pressSequentially('Consultorio');
  await undo.press('Enter');
  await expect(name).toHaveValue('Consulta');
  await redo.press('Enter');
  await expect(name).toHaveValue('Consultorio');
  await undo.press('Enter');
  await name.fill('Consulta Principal');
  await expect(redo).toBeDisabled();

  const add = page.getByRole('button', { name: 'Agregar estación', exact: true });
  for (let index = 3; index < 12; index += 1) await add.press('Enter');
  await expect(add).toBeDisabled();
  const last = (await order()).at(-1)!;
  await expect(active).toHaveValue(last);
  await page.getByRole('button', { name: 'Mover estación antes' }).press('Enter');
  const expected = await order();
  expect(expected).toHaveLength(12);
  expect(expected[10]).toBe(last);
  const result = simulation(page);
  await page.getByRole('button', { name: 'Ejecutar simulación', exact: true }).press('Enter');
  expect((await result).request().postDataJSON().stations.map(({ id }: { id: string }) => id)).toEqual(expected);
});

test('anticipa el destino del arrastre y solo mueve la estación al soltar', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'El navegador WebKit de este entorno pierde clics y arrastres. Se verifica reordenamiento con teclado en el caso anterior.');
  await page.setViewportSize({ width: 1440, height: 980 });
  await page.goto('/modelo');
  const source = page.locator('[data-station-id="recepcion"] [data-reorder-handle]');
  const target = page.locator('[data-station-id="alta"]');
  await expect(source).toBeVisible();
  const from = (await source.boundingBox())!;
  const to = (await target.boundingBox())!;
  const active = page.getByLabel('Estación activa');
  const order = () => active.getByRole('option').evaluateAll((options) => options.map((option) => (option as HTMLOptionElement).value));
  const start = () => page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  const move = () => page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 });
  await start();
  await page.mouse.down();
  await move();
  await expect(page.locator('[data-drop-target="2"]')).toBeVisible();
  expect(await order()).toEqual(['recepcion', 'consulta', 'alta']);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  expect(await order()).toEqual(['recepcion', 'consulta', 'alta']);

  await start();
  await page.mouse.down();
  await move();
  await page.mouse.up();
  expect(await order()).toEqual(['consulta', 'alta', 'recepcion']);
  await expect(active).toHaveValue('recepcion');
  const result = simulation(page);
  await page.getByRole('button', { name: 'Ejecutar simulación', exact: true }).press('Enter');
  expect((await result).request().postDataJSON().stations.map(({ id }: { id: string }) => id)).toEqual(['consulta', 'alta', 'recepcion']);
});
