import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

async function laboratory(page: Page, width = 1280) {
  await page.setViewportSize({ width, height: 800 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  const lab = page.locator('#laboratorio')
  await lab.scrollIntoViewIfNeeded()
  await expect(lab.locator('.lab-outcome')).toContainText('15 de 30')
  return lab
}

test('traslada la restricción, compara las trazas de Control y reproduce el cierre', async ({ page }) => {
  const lab = await laboratory(page, 320)
  await lab.getByRole('button', { name: '1', exact: true }).press('Enter')
  await expect(lab.locator('.lab-load').nth(1)).toContainText('18 uds.')
  await lab.getByRole('button', { name: '3', exact: true }).press('Enter')
  await expect(lab.locator('.lab-load').nth(2)).toContainText('12 uds.')
  await expect(lab.locator('.lab-delta')).toContainText('sin cambio')
  await lab.locator('.lab-stages button').last().press('Enter')
  await lab.locator('.lab-trace-button').press('Enter')
  const minute = lab.getByRole('slider', { name: 'Minuto simulado en Control' })
  await minute.press('End')
  await expect(minute).toHaveAttribute(
    'aria-valuetext',
    /120 de 120.*Ensamble, 0 en espera.*Ensamble, 11 en espera/,
  )
  await lab.getByRole('button', { name: 'Repetir', exact: true }).press('Enter')
  await lab.getByRole('button', { name: 'Pausar', exact: true }).press('Enter')
  await lab.locator('.lab-controls summary').press('Enter')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  expect((await new AxeBuilder({ page }).include('#laboratorio').analyze()).violations.map((v) => v.id)).toEqual(
    [],
  )
})

test('contrasta operarios, cambia la meta y concilia expedientes al cierre', async ({ page }) => {
  const lab = await laboratory(page)
  await lab.getByText('Logística', { exact: true }).click()
  await expect(lab.locator('.lab-goal')).toContainText('3 puestos')
  await expect(lab.locator('.lab-margins')).toContainText('+10')
  await lab.locator('.lab-controls summary').click()
  await lab.getByLabel('Cantidad de salidas').selectOption('22')
  await expect(lab.locator('.lab-goal')).toContainText('2 puestos')
  await lab.getByText('Normal', { exact: true }).click()
  await expect(lab.locator('.lab-goal')).toContainText('Ninguna')
  await lab.getByText('Restablecer').click()
  await expect(lab.locator('.lab-goal')).toContainText('3 puestos')
  await lab.getByText('Administración', { exact: true }).click()
  for (const [i, totals] of [
    '33 archivados · 2 en proceso · 61 en cola',
    '66 archivados · 3 en proceso · 27 en cola',
    '93 archivados · 3 en proceso · 0 en cola',
  ].entries()) {
    await lab.getByRole('button', { name: String(i + 1), exact: true }).click()
    await expect(lab.locator('.lab-close')).toContainText(totals)
  }
})

test('aísla variabilidad, evalúa por réplica y conserva los parámetros al editar', async ({ page }) => {
  const lab = await laboratory(page, 1440)
  await lab.getByText('Servicios', { exact: true }).click()
  await expect(lab.locator('.lab-bars .lab-load span:last-child')).toHaveText([
    '0 min',
    '7.62 min',
    '6.95 min',
    '12.76 min',
  ])
  await expect(lab.locator('.lab-goal')).toContainText('5 de 24')
  await lab.getByRole('button', { name: '2', exact: true }).click()
  await expect(lab.locator('.lab-goal')).toContainText('23 de 24')
  await lab.getByText('Atención variable', { exact: true }).click()
  await lab.locator('.lab-stages button').last().click()
  await lab.locator('.lab-controls summary').click()
  await lab.getByLabel('Pago (min)').selectOption('4')
  await lab.getByLabel('Turno (min)').selectOption('240')
  await expect(lab.locator('caption')).toContainText('240 min')
  await expect(lab.locator('.lab-bars')).toBeVisible()
  await lab.getByText('Editar este modelo').click()
  await expect(page.getByLabel('Estación activa')).toHaveValue('etapa-3')
  const result = page.waitForResponse((r) => r.url().endsWith('/api/simulations'))
  await page.getByRole('button', { name: 'Ejecutar simulación', exact: true }).click()
  const res = await result
  expect(res.ok()).toBeTruthy()
  expect(res.request().postDataJSON()).toMatchObject({
    horizon_minutes: 240,
    replications: 24,
    arrivals: { interval: { kind: 'exponential', mean_minutes: 6 } },
    stations: [
      { name: 'Registro' },
      { capacity: 2, service: { kind: 'constant', minutes: 5 } },
      { service: { minutes: 4 } },
    ],
  })
})

test('una comparación retrasada no sustituye el último sector solicitado', async ({ page }) => {
  const lab = await laboratory(page, 390)
  let release: () => void
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/api/simulations', async (route) => {
    if (route.request().postDataJSON().horizon_minutes === 480) await held
    await route.continue()
  })
  const loading = page.waitForRequest(
    (r) => r.url().endsWith('/api/simulations') && r.postDataJSON().horizon_minutes === 480,
  )
  await lab.getByText('Administración', { exact: true }).click()
  await loading
  await lab.getByText('Salud', { exact: true }).click()
  await expect(lab.locator('.lab-outcome')).toContainText('18 de 20')
  release!()
  await lab.locator('.lab-trace-button').click()
  await expect(lab.locator('.lab-trace')).toContainText('Consulta')
  await expect(lab.locator('tbody td:nth-child(2)')).toHaveText(['14', '18', '18'])
})

test('avisa del límite de llegadas y distingue la espera indefinida del cero', async ({ page }) => {
  const lab = await laboratory(page)
  await lab.getByText('Salud', { exact: true }).click()
  await lab.locator('.lab-controls summary').click()
  await lab.getByLabel('Turno (min)').selectOption('480')
  await expect(lab.locator('.lab-analysis')).toContainText('minuto 234')
  await lab.getByLabel('Turno (min)').selectOption('60')
  for (const stage of await lab.locator('.lab-stages button').all()) {
    await stage.click()
    await lab.locator('.lab-controls select').first().selectOption('20')
  }
  await expect(lab.locator('.lab-outcome')).toContainText('0 de 10')
  await expect(lab.locator('tbody td:nth-child(3)')).toHaveText(['—', '—', '—'])
  await lab.getByRole('combobox', { name: 'Objetivo', exact: true }).selectOption('wait')
  await expect(lab.locator('.lab-goal')).toContainText('Ninguna')
})
