import { test, expect, siblingsPresent } from './offline.js'

// ── E2E de "here" (configurador de OwnTracks) ────────────────────────────────
//
// Corre contra el dev server de Vite (ver playwright.config.js) en un Chromium
// de verdad y sin red (ver offline.js): la identidad y el almacén son los de los
// repos hermanos. La identidad se carga en un iframe y, sin bóveda, este
// navegador hace de bóveda (circleId = pubkeyId:<tag>). Si la identidad no
// responde, la app cae a modo DEMO (circleId 'demo:<tag>'); los tests aceptan
// los dos casos.
//
// Estos tests EJERCITAN los flujos CORE de verdad (crear círculo + persistencia,
// parear dispositivo + persistencia, generar config con QR/summary, guía de
// OwnTracks, arranque en demo). Si esos flujos se rompen, los tests FALLAN — no
// son triviales.
//
// Persistencia: los círculos viven en el almacén del perfil (@dotrino/store, con la
// identidad del navegador; sin bóveda aparte). Ya no en localStorage, así que la
// persistencia se comprueba como la ve el usuario: RECARGANDO y viendo que sigue.
// Cada test corre en un contexto de navegador nuevo, con su almacén vacío.

/** Limpia el estado local de "here" para arrancar de cero en cada test. */
async function resetApp (page) {
  await page.goto('/')
  await page.evaluate(() => {
    // Forzamos español para que las aserciones por texto sean estables. La clave
    // es la del ecosistema ('dotrino.lang'): la persiste <dotrino-topbar>, que
    // es ahora el dueño del idioma (la vieja 'here:lang' solo se migra una vez).
    localStorage.setItem('dotrino.lang', 'es')
  })
  await page.reload()
  // La app está lista cuando la barra de tabs está montada.
  await expect(page.getByTestId('tab-circles')).toBeVisible()
}

/**
 * Crea un círculo desde la pestaña Círculos y espera a que su tarjeta aparezca.
 * Devuelve el circleId real (sea 'demo:<tag>' o pubkeyId:<tag>).
 */
async function createCircle (page, name) {
  await page.getByTestId('tab-circles').click()
  const input = page.getByTestId('circle-name')
  await expect(input).toBeVisible()
  await input.fill(name)
  await page.getByTestId('create-circle').click()

  // La tarjeta del círculo aparece con [data-circle-id]; tomamos la que muestra
  // el nombre creado (hay una sola en estos tests).
  const card = page.locator('[data-circle-id]').filter({ hasText: name })
  await expect(card).toBeVisible()
  const id = await card.getAttribute('data-circle-id')
  expect(id, 'el círculo debe tener un circleId').toBeTruthy()
  return id
}

test.skip(!siblingsPresent, 'needs ../dotrino-identity and ../dotrino-store')

test.describe('here — flujos core', () => {
  test.beforeEach(async ({ page }) => {
    await resetApp(page)
  })

  test('enseña su versión y en desarrollo no pide la analítica', async ({ page }) => {
    await page.getByTestId('tab-config').click()
    await expect(page.getByTestId('app-version')).toHaveText('here 0.0.0 · protocolo 1')
    await expect(page.locator('script[src*="goat"]')).toHaveCount(0)
  })

  // (6) Modo demo (sin vault) no rompe: la app arranca, muestra las tabs y la
  //     vista de Círculos sin lanzar excepciones. Si hubiera un error fatal en el
  //     arranque (p. ej. el vault no manejado), la UI no se montaría.
  test('arranca en modo demo sin romper (sin vault)', async ({ page }) => {
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))

    // Las tres tabs presentes.
    await expect(page.getByTestId('tab-circles')).toBeVisible()
    await expect(page.getByTestId('tab-devices')).toBeVisible()
    await expect(page.getByTestId('tab-config')).toBeVisible()

    // La pantalla de Círculos es la activa por defecto: su input está visible.
    await expect(page.getByTestId('circle-name')).toBeVisible()
    await expect(page.getByTestId('create-circle')).toBeVisible()

    // Sin errores fatales de página (el fallo del vault se traga en modo demo).
    expect(errors, `errores de página: ${errors.join(' | ')}`).toEqual([])
  })

  // (1) Navegación entre tabs: al cambiar de tab se ve el contenido propio de
  //     cada vista y se ocultan los de las otras (v-show alterna visibilidad).
  test('navega entre tabs y muestra el contenido de cada vista', async ({ page }) => {
    // Círculos (activa por defecto)
    await expect(page.getByTestId('circle-name')).toBeVisible()
    // El select de dispositivos pertenece a otra vista y está OCULTO ahora.
    await expect(page.getByTestId('device-circle')).toBeHidden()

    // → Dispositivos
    await page.getByTestId('tab-devices').click()
    await expect(page.getByTestId('device-circle')).toBeVisible()
    await expect(page.getByTestId('device-label')).toBeVisible()
    await expect(page.getByTestId('device-tid')).toBeVisible()
    await expect(page.getByTestId('pair-device')).toBeVisible()
    await expect(page.getByTestId('tid-hint')).toBeVisible()
    await expect(page.getByTestId('circle-name')).toBeHidden()

    // → Generar config
    await page.getByTestId('tab-config').click()
    await expect(page.getByTestId('config-circle')).toBeVisible()
    await expect(page.getByTestId('config-device')).toBeVisible()
    await expect(page.getByTestId('generate-config')).toBeVisible()
    // La guía de OwnTracks vive en esta vista (siempre visible dentro de ella).
    await expect(page.getByTestId('owntracks-guide')).toBeVisible()
    await expect(page.getByTestId('device-circle')).toBeHidden()

    // ← de vuelta a Círculos
    await page.getByTestId('tab-circles').click()
    await expect(page.getByTestId('circle-name')).toBeVisible()
    await expect(page.getByTestId('config-circle')).toBeHidden()
  })

  // (2) Crear círculo → aparece → RECARGAR → SIGUE (persistencia).
  //     Este es el flujo que el usuario reportó roto ("crear círculo no persistía").
  test('crea un círculo, persiste y sobrevive a un reload', async ({ page }) => {
    const name = 'Familia E2E'
    const id = await createCircle(page, name)

    // Aparece en la lista con su clave del círculo (la genera generateCircleKey).
    const card = page.locator(`[data-circle-id="${id}"]`)
    await expect(card).toContainText(name)
    // Hay una clave del círculo no vacía (data-testid key-<slug>).
    const keyEl = card.getByTestId('key-familia-e2e')
    await expect(keyEl).toBeVisible()
    await expect(keyEl).not.toBeEmpty()

    // El circleId llega al bridge: no puede llevar el nombre del círculo.
    expect(id.split(':')[1]).toMatch(/^[A-Za-z0-9_-]{22}$/)
    expect(id).not.toContain('familia')

    // RECARGA: el círculo SIGUE (no se evapora).
    await page.reload()
    await page.getByTestId('tab-circles').click()
    await expect(page.locator(`[data-circle-id="${id}"]`)).toBeVisible()
    await expect(page.locator(`[data-circle-id="${id}"]`)).toContainText(name)
  })

  // (3) Parear dispositivo → aparece en la lista → recargar → sigue.
  //     El otro flujo reportado roto ("parear dispositivo no hacía nada").
  test('parea un dispositivo, aparece en la lista y persiste tras reload', async ({ page }) => {
    const circleName = 'Casa E2E'
    const id = await createCircle(page, circleName)

    // Recargamos para que la vista Dispositivos remonte y su select vea el círculo
    // recién creado (también valida que el círculo persiste).
    await page.reload()
    await page.getByTestId('tab-devices').click()

    // Selecciona el círculo en el select de dispositivos (por value = circleId).
    const circleSel = page.getByTestId('device-circle')
    await expect(circleSel).toBeVisible()
    await circleSel.selectOption(id)

    // Rellena nombre y TID y parea.
    await page.getByTestId('device-label').fill('Telefono de Ana')
    await page.getByTestId('device-tid').fill('AN')
    const pairBtn = page.getByTestId('pair-device')
    await expect(pairBtn).toBeEnabled()
    await pairBtn.click()

    // Aparece un dispositivo en la lista [data-device-id]. makeDeviceKey + (en
    // demo) sin firma; aceptamos ambas insignias.
    const deviceRow = page.locator('[data-device-id]')
    await expect(deviceRow).toHaveCount(1)
    await expect(deviceRow.first()).toContainText('Telefono de Ana')
    await expect(deviceRow.first()).toContainText('AN')

    // RECARGA: el dispositivo SIGUE.
    await page.reload()
    await page.getByTestId('tab-devices').click()
    await page.getByTestId('device-circle').selectOption(id)
    const deviceRow2 = page.locator('[data-device-id]')
    await expect(deviceRow2).toHaveCount(1)
    await expect(deviceRow2.first()).toContainText('Telefono de Ana')
  })

  // (4) Generar config → el QR (canvas) se renderiza + el summary.
  //     Encadena crear círculo → parear dispositivo → generar config.
  test('genera la config: QR (o aviso si no cabe) y el summary', async ({ page }) => {
    const circleName = 'Viaje E2E'
    const id = await createCircle(page, circleName)

    // Parea un dispositivo (necesario para poder generar config).
    await page.reload()
    await page.getByTestId('tab-devices').click()
    await page.getByTestId('device-circle').selectOption(id)
    await page.getByTestId('device-label').fill('Tablet')
    await page.getByTestId('device-tid').fill('TB')
    await page.getByTestId('pair-device').click()
    await expect(page.locator('[data-device-id]')).toHaveCount(1)

    // Recargamos para que ConfigView remonte y su select vea el círculo + device.
    await page.reload()
    await page.getByTestId('tab-config').click()

    // Selecciona círculo y dispositivo, genera.
    await page.getByTestId('config-circle').selectOption(id)
    const devSel = page.getByTestId('config-device')
    await expect(devSel).toBeEnabled()
    // El device se identifica por su deviceId (value de la opción); tomamos el
    // único value no vacío disponible.
    const devValue = await devSel.locator('option:not([value=""])').first().getAttribute('value')
    expect(devValue, 'debe haber un dispositivo pareado seleccionable').toBeTruthy()
    await devSel.selectOption(devValue)

    const genBtn = page.getByTestId('generate-config')
    await expect(genBtn).toBeEnabled()
    await genBtn.click()

    // Con identidad, el permiso va firmado y con el acta: la config no cabe en un QR
    // y la app lo DICE (quedan el enlace y el .otrc). Sin identidad (circleId
    // 'demo:'), el permiso es el de prueba y el QR se pinta.
    if (id.startsWith('demo:')) {
      // <dotrino-qr> (@dotrino/qr): tiene que llevar el valor y haber dibujado módulos.
      const qr = page.getByTestId('config-qr')
      await expect(qr).toBeVisible()
      const drawn = await qr.evaluate((el) => {
        const svg = el.shadowRoot && el.shadowRoot.querySelector('svg')
        return !!el.getAttribute('value') && !!svg && svg.querySelectorAll('g rect').length > 0
      })
      expect(drawn, 'el QR debe pintarse con la config (no vacío)').toBe(true)
    } else {
      await expect(page.getByTestId('config-qr-too-big')).toBeVisible()
      await expect(page.getByTestId('config-qr')).toHaveCount(0)
      // El enlace para el mismo teléfono lleva la config completa.
      await expect(page.getByTestId('open-owntracks')).toHaveAttribute('href', /^owntracks:\/\/\/config\?inline=/)
    }

    // El summary aparece: URL del bridge + usuario = circleId. configSummary.
    // Scope a elementos VISIBLES: el circleId/URL también aparecen en otras vistas
    // ocultas (v-show), así que filtramos por visibilidad para no chocar con el
    // modo estricto de Playwright.
    await expect(page.locator('.mono:visible', { hasText: 'https://geo.dotrino.com/here' }).first())
      .toBeVisible()
    await expect(page.locator('.mono:visible', { hasText: id }).first())
      .toBeVisible()

    // La política de clave (key-policy) se muestra (propio vs tercero).
    await expect(page.getByTestId('key-policy')).toBeVisible()

    // Descargar .otrc y copiar enlace están disponibles tras generar.
    await expect(page.getByTestId('download-otrc')).toBeVisible()
    await expect(page.getByTestId('copy-payload')).toBeVisible()
  })

  // (7) Los círculos de la versión vieja (localStorage, en claro) se traen al almacén
  //     y la copia en claro se BORRA: llevaba la clave del círculo y la privada del
  //     dispositivo sin sellar.
  test('trae los círculos viejos de localStorage y borra la copia en claro', async ({ page }) => {
    const legacy = {
      'demo:viejo': {
        id: 'demo:viejo', slug: 'viejo', name: 'Viejo E2E', ownerPubkey: 'demo-owner', key: 'CLAVE-VIEJA',
        members: [],
        devices: [{
          deviceId: 'dev-viejo', label: 'Movil viejo', tid: 'MV', devicePublickey: '{}',
          devicePrivateJwk: { kty: 'EC', crv: 'P-256', x: 'x', y: 'y', d: 'd' },
          scope: ['geo:publish'], cert: null, capNonce: null, exp: null, createdAt: 1
        }],
        createdAt: 1
      }
    }
    await page.evaluate((v) => {
      localStorage.removeItem('here:circles:imported')
      localStorage.setItem('here:circles', JSON.stringify(v))
    }, legacy)
    await page.reload()
    const card = page.locator('[data-circle-id="demo:viejo"]')
    await expect(card).toContainText('Viejo E2E')
    await expect.poll(() => page.evaluate(() => localStorage.getItem('here:circles'))).toBeNull()

    // Sigue tras recargar (ya sale del almacén) y con su dispositivo.
    await page.reload()
    await expect(page.locator('[data-circle-id="demo:viejo"]')).toContainText('Viejo E2E')
    await page.getByTestId('tab-devices').click()
    await page.getByTestId('device-circle').selectOption('demo:viejo')
    await expect(page.locator('[data-device-id="dev-viejo"]')).toContainText('Movil viejo')
  })

  // (5) La guía de OwnTracks visible: contenido real, no un placeholder vacío.
  test('muestra la guía de configuración de OwnTracks', async ({ page }) => {
    await page.getByTestId('tab-config').click()
    const guide = page.getByTestId('owntracks-guide')
    await expect(guide).toBeVisible()
    // Pasos clave de la guía (es): instalar + escanear el QR.
    await expect(guide).toContainText('Cómo configurar OwnTracks')
    await expect(guide).toContainText('OwnTracks')
    // El detalle manual (Connection) está dentro de la guía.
    await expect(guide.getByText('Modo', { exact: true })).toBeVisible()
    await expect(guide.getByText('Encryption key', { exact: true })).toBeVisible()
  })
})
