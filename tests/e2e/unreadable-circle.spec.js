// Un círculo guardado que no se puede abrir no esconde a los demás. Sin red (ver offline.js).
import { test, expect, siblingsPresent } from './offline.js'

test.skip(!siblingsPresent, 'needs ../dotrino-identity and ../dotrino-store')

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('dotrino.lang', 'es'))
  await page.goto('/')
})

/** Una petición directa al iframe del almacén, como las que hace la app. */
function storeCall (page, method, params) {
  return page.evaluate(([method, params]) => new Promise((resolve, reject) => {
    const frame = document.querySelector('iframe[src^="https://store.dotrino.com"]')
    const id = `test_${Math.random()}`
    const onMessage = (ev) => {
      if (ev.source !== frame.contentWindow || ev.data?.id !== id) return
      window.removeEventListener('message', onMessage)
      if (ev.data.error) reject(new Error(ev.data.error))
      else resolve(ev.data.result)
    }
    window.addEventListener('message', onMessage)
    frame.contentWindow.postMessage({ _ccs: true, type: 'request', id, method, params }, '*')
  }), [method, params])
}

async function createCircle (page, name) {
  await page.getByTestId('circle-name').fill(name)
  await page.getByTestId('create-circle').click()
  await expect(page.locator('[data-circle-id]').filter({ hasText: name })).toBeVisible()
}

const stored = async (page) => storeCall(page, 'listThread', { threadKey: 'here.circles' })

test('un círculo ilegible no esconde a los demás, se avisa y no se toca', async ({ page }) => {
  await createCircle(page, 'Antes')
  await expect.poll(async () => (await stored(page)).length).toBe(1)
  const broken = {
    id: 'demo:roto',
    ts: Date.now(),
    circle: { id: 'demo:roto', slug: 'roto', name: 'Roto', key: 'SIN-SELLAR', members: [], devices: [], createdAt: 1 }
  }
  await storeCall(page, 'appendMessage', { threadKey: 'here.circles', entry: broken })
  await createCircle(page, 'Despues')
  await expect.poll(async () => (await stored(page)).length).toBe(3)

  await page.reload()
  await expect(page.locator('[data-circle-id]').filter({ hasText: 'Antes' })).toBeVisible()
  await expect(page.locator('[data-circle-id]').filter({ hasText: 'Despues' })).toBeVisible()
  await expect(page.getByTestId('circles-unreadable')).toHaveText('Hay un círculo que no se pudo abrir. Sigue guardado.')
  await expect(page.getByTestId('circles-store-error')).toHaveCount(0)
  expect((await stored(page)).find((e) => e.id === 'demo:roto')).toEqual(broken)

  await page.evaluate(() => localStorage.setItem('dotrino.lang', 'en'))
  await page.addInitScript(() => localStorage.setItem('dotrino.lang', 'en'))
  await page.reload()
  await expect(page.getByTestId('circles-unreadable')).toHaveText('One circle could not be opened. It is still saved.')
})

test('un círculo viejo de localStorage que no se puede traer no frena a los demás ni se borra', async ({ page }) => {
  const circle = (id, name, devices) => ({ id, slug: name.toLowerCase(), name, ownerPubkey: 'demo-owner', key: 'K', members: [], devices, createdAt: 1 })
  const raw = JSON.stringify({
    'demo:roto': circle('demo:roto', 'Roto', [{ deviceId: 'd1', label: 'sin clave' }]),
    'demo:bueno': circle('demo:bueno', 'Bueno', [])
  })
  await page.evaluate((v) => localStorage.setItem('here:circles', v), raw)
  await page.reload()

  const good = page.locator('[data-circle-id="demo:bueno"]')
  await expect(good).toBeVisible()
  await expect(page.getByTestId('circles-unreadable')).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('here:circles'))).toBe(raw)

  // Lo que se quita después no vuelve desde la copia vieja, y el ilegible sigue ahí.
  await good.getByTestId('del-bueno').click()
  await expect.poll(async () => (await stored(page)).length).toBe(0)
  await page.reload()
  await expect(page.getByTestId('circles-unreadable')).toBeVisible()
  await expect(good).toHaveCount(0)
  expect(await page.evaluate(() => localStorage.getItem('here:circles'))).toBe(raw)
})
