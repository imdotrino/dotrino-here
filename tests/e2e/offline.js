// E2E sin red: la identidad y el almacén se sirven desde los repos hermanos (dotrino-identity y
// dotrino-store, solo lectura) interceptando sus dominios. Todo lo demás que no sea localhost se
// corta y hace fallar la prueba.
import { test as base, expect } from '@playwright/test'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const HOSTS = {
  'id.dotrino.com': fileURLToPath(new URL('../../../dotrino-identity/vault/', import.meta.url)),
  'store.dotrino.com': fileURLToPath(new URL('../../../dotrino-store/store/', import.meta.url))
}

export const siblingsPresent = Object.values(HOSTS).every((d) => existsSync(d))

export const test = base.extend({
  serviceWorkers: 'block',
  // Lo que no pasa por context.route (preconexiones, WebRTC) tampoco resuelve ningún nombre.
  launchOptions: [{ args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost'] }, { scope: 'worker' }],
  noNetwork: [async ({ context }, use) => {
    const blocked = []
    await context.route('**/*', (route) => {
      const url = new URL(route.request().url())
      if (url.hostname === 'localhost') return route.continue()
      const dir = HOSTS[url.hostname]
      const file = dir && dir + (url.pathname.slice(1) || 'index.html')
      if (file && existsSync(file)) return route.fulfill({ path: file })
      blocked.push(url.href)
      return route.abort()
    })
    await context.routeWebSocket((url) => url.hostname !== 'localhost', (ws) => {
      blocked.push(ws.url())
      ws.close()
    })
    await use(blocked)
    expect(blocked, 'peticiones que salían de la máquina').toEqual([])
  }, { auto: true }]
})

export { expect }
