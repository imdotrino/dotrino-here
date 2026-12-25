import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initAnalytics } from '../../src/lib/analytics.js'

/** @param {string} hostname */
function run (hostname) {
  const added = []
  globalThis.window = {}
  globalThis.location = { hostname }
  globalThis.document = {
    createElement: () => ({ attrs: {}, setAttribute (k, v) { this.attrs[k] = v } }),
    head: { appendChild: (el) => added.push(el) }
  }
  initAnalytics()
  return added
}

test('la analítica no se carga fuera de producción', () => {
  for (const host of ['localhost', '127.0.0.1', '192.168.1.10', 'preview.example.com']) {
    assert.equal(run(host).length, 0, host)
  }
})

test('en producción carga GoatCounter con el dominio delante del path', () => {
  const [script] = run('here.dotrino.com')
  assert.equal(script.src, 'https://goat.dotrino.com/count.js')
  assert.equal(script.attrs['data-goatcounter'], 'https://goat.dotrino.com/count')
  assert.equal(globalThis.window.goatcounter.path('/x'), 'here.dotrino.com/x')
})
