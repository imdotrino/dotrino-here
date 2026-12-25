// Lo que "here" guarda en el almacén: nada secreto en claro.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { toEntry, fromEntry, isSealed } from '../../src/lib/circle-entry.js'

// Sustituto de la identidad: sella de forma reconocible y cuenta lo que abre.
function fakeIdentity () {
  const id = {
    sealed: 0,
    async sealContent (s) { id.sealed++; return { t: 'dotrino-cek', gen: 1, iv: 'iv', ct: Buffer.from(s).toString('base64') } },
    async openContent (env) { assert.equal(env.t, 'dotrino-cek'); return Buffer.from(env.ct, 'base64').toString() }
  }
  return id
}

const PRIV = { kty: 'EC', crv: 'P-256', x: 'X', y: 'Y', d: 'SECRET-D' }
const CERT = { v: 1, sub: 'dev', nonce: 'n1', exp: 123, sig: 'SIG' }

function circle () {
  return {
    id: 'owner:casa', slug: 'casa', name: 'Casa', ownerPubkey: 'pk', key: 'CIRCLE-KEY',
    members: [],
    devices: [{
      deviceId: 'd1', label: 'Tel', tid: 'TL', devicePublickey: 'pub',
      devicePrivateJwk: PRIV, scope: ['geo:publish'], cert: CERT, capNonce: 'n1', exp: 123, createdAt: 1
    }],
    createdAt: 1
  }
}

test('toEntry sella la clave del círculo, la privada y el permiso de cada dispositivo', async () => {
  const id = fakeIdentity()
  const e = await toEntry(id, circle())
  const raw = JSON.stringify(e)
  assert.ok(!raw.includes('SECRET-D'), 'la clave privada no puede ir en claro')
  assert.ok(!raw.includes('SIG'), 'el permiso firmado no puede ir en claro')
  assert.ok(!raw.includes('CIRCLE-KEY'), 'la clave del círculo no puede ir en claro')
  assert.ok(isSealed(e.circle.key))
  assert.ok(isSealed(e.circle.devices[0].devicePrivateJwk))
  assert.ok(isSealed(e.circle.devices[0].cert))
  // Lo que no es secreto sigue a la vista (la lista lo enseña sin abrir nada).
  assert.equal(e.circle.devices[0].capNonce, 'n1')
})

test('fromEntry abre lo sellado y devuelve el círculo igual', async () => {
  const id = fakeIdentity()
  const c = await fromEntry(id, await toEntry(id, circle()))
  assert.equal(c.key, 'CIRCLE-KEY')
  assert.deepEqual(c.devices[0].devicePrivateJwk, PRIV)
  assert.deepEqual(c.devices[0].cert, CERT)
})

test('dispositivo en demo (sin permiso) se guarda y se abre', async () => {
  const id = fakeIdentity()
  const c0 = circle(); c0.devices[0].cert = null
  const e = await toEntry(id, c0)
  assert.equal(e.circle.devices[0].cert, null)
  const c = await fromEntry(id, e)
  assert.equal(c.devices[0].cert, null)
})

test('un dispositivo guardado en claro se rechaza', async () => {
  const id = fakeIdentity()
  const old = await toEntry(id, circle())
  old.circle.devices = circle().devices
  await assert.rejects(fromEntry(id, old), { code: 'unsealed-device' })
})

test('un dispositivo sellado a medias se rechaza', async () => {
  const id = fakeIdentity()
  for (const field of ['devicePrivateJwk', 'cert']) {
    const e = await toEntry(id, circle())
    e.circle.devices[0][field] = circle().devices[0][field]
    await assert.rejects(fromEntry(id, e), { code: 'unsealed-device' })
  }
})

test('una clave de círculo en claro se rechaza (nunca hubo migración para eso)', async () => {
  const id = fakeIdentity()
  const e = await toEntry(id, circle())
  e.circle.key = 'CIRCLE-KEY'
  await assert.rejects(fromEntry(id, e), { code: 'unsealed-key' })
})
