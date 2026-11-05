// Integración con el vault de identidad (id.dotrino.com) y con la primitiva de
// DELEGACIÓN de capacidades (dotrino-identity v0.10.0).
//
// "here" es un CONFIGURADOR: arma círculos, emite caps firmados por el vault y
// genera la config de OwnTracks. Toda firma sale del vault (clave maestra ECDSA
// P-256); este módulo NO guarda claves privadas de identidad.
//
// La identidad es la ÚNICA fuente de identidad del ecosistema (ver CLAUDE.md):
// no reimplementamos firma, challenge/response ni contactos a mano.

import { Identity } from '@dotrino/identity'
// Subpath ESM puro de capacidades (sin iframe): mismas funciones que usa el bridge.
import { makeDeviceKey, pubkeyId } from '@dotrino/identity/capabilities'

/** @typedef {import('../types').BridgeReply} BridgeReply */

/** @type {Identity|null} */
let identity = null
/** @type {string|null} */
let myPubkey = null
/** @type {Promise<Identity|null>|null} */
let identityPromise = null

/**
 * Conecta al vault (iframe id.dotrino.com). Idempotente.
 * @returns {Promise<Identity|null>} null si el vault no responde (modo demo)
 */
export function initIdentity () {
  // Una sola conexión aunque la pidan varios a la vez (App al montar, y crear un
  // círculo o emparejar antes de que termine): todos esperan la misma.
  if (!identityPromise) {
    identityPromise = Identity.connect()
      .then((id) => { identity = id; myPubkey = id.me?.publickey || null; return /** @type {Identity|null} */ (id) })
      .catch((e) => {
        console.warn('[here] vault unreachable; standalone mode:', e instanceof Error ? e.message : e)
        return null
      })
  }
  return identityPromise
}

/** @returns {Identity|null} */
export function getIdentity () { return identity }
/** @returns {string|null} mi pubkey maestro (JWK string) */
export function getMyPubkey () { return myPubkey }
/** @returns {boolean} */
export function isIdentityReady () { return identity !== null }

/**
 * Mi nombre desde el vault (NUNCA copia paralela en localStorage).
 * @returns {string}
 */
export function getMyName () { return identity?.me?.nickname || '' }

// ── Contactos del vault ──────────────────────────────────────────────────────
// Para "agregar miembros desde contactos del vault" en la pantalla de Círculos.
// Reusa la lista compartida del ecosistema (chat/chess/messenger ven lo mismo).

/**
 * Lista los contactos del vault. Devuelve [] si no hay vault.
 * @returns {Promise<import('@dotrino/identity').PeerInfo[]>}
 */
export async function listVaultContacts () {
  if (!identity) return []
  try { return (await identity.listContacts()) || [] } catch (e) { console.warn('[here] listContacts', e); return [] }
}

// ── Delegación de capacidades (caps por dispositivo) ─────────────────────────

/**
 * Genera la sub-clave del DISPOSITIVO `D`. La privada nunca sale del dispositivo
 * lógico que la crea (aquí "here", que la entrega a OwnTracks vía la config). La
 * clave maestra del vault NUNCA la ve.
 * Devuelve { publickey, privateJwk, publicJwk, deviceId, label, createdAt }.
 * @param {string} [label]
 * @returns {Promise<import('@dotrino/identity').DeviceKey>}
 */
export async function newDeviceKey (label = '') {
  return makeDeviceKey({ label })
}

/**
 * Pide al VAULT que firme un certificado de delegación a un dispositivo.
 *   sub   = device.publickey (JWK string)
 *   scope = ['geo:publish', 'geo:read:<circleId>']  (publicar + leer su círculo)
 * Devuelve { cert } o null si no hay vault.
 *
 * El bridge cerrado exige, además de la firma del vault, que pubkeyId(cert.iss)
 * === circleId.split(':')[0] (liga el cap al DUEÑO del círculo).
 *
 * @param {{ devicePublickey: string, scope: string[], ttlMs?: number, label?: string }} p
 * @returns {Promise<{ cert: import('@dotrino/identity').CapabilityCert } | null>}
 */
export async function signCapForDevice ({ devicePublickey, scope, ttlMs, label }) {
  if (!identity) return null
  try {
    return await identity.signDelegation(devicePublickey, scope, { ttlMs, label })
  } catch (e) {
    console.warn('[here] signDelegation failed', e)
    return null
  }
}

/**
 * LA CADENA DE ACTAS del perfil. Viaja con el papel: desde que un papel no caduca por
 * reloj, lo que puede una llave lo dice el acta, y sin ella el bridge no puede juzgarlo —
 * responde 401 «sin-acta», que es lo correcto.
 * @returns {Promise<object[]|null>} null sin vault o si falla
 */
export async function sealerChain () {
  if (!identity) return null
  try { return await identity.sealerChain() }
  catch (e) { console.warn('[here] sealerChain failed', e); return null }
}

/**
 * Revoca un cap por su nonce (mango de revocación).
 * @param {string} nonce
 * @returns {Promise<{ ok: true, revokedAt: number } | null>} null sin vault o si falla
 */
export async function revokeCap (nonce) {
  if (!identity) return null
  try { return await identity.revokeDelegation(nonce) } catch (e) { console.warn('[here] revokeDelegation', e); return null }
}

// URL del bridge cerrado de "here" (mismo origen que POST /here de geo.dotrino.com).
const HERE_BRIDGE_BASE = 'https://geo.dotrino.com'

/**
 * Postea al bridge un sobre FIRMADO por el dueño que revoca un cap por su nonce
 * dentro de un círculo. El bridge verifica firma + que pubkeyId(firmante) ===
 * owner del circleId y mete el nonce en su feed de revocación (un cert revocado
 * deja de poder publicar/leer end-to-end, no solo en el vault del dueño).
 *
 * El sobre es {data, signature} compatible con verifyEnvelope del server:
 *   data = { op:'revoke', circleId, nonce, issuedAt, publickey }
 *   signature = base64 ECDSA-P256 sobre el JSON canónico de data.
 *
 * @param {object} p
 * @param {string} p.circleId
 * @param {string} p.nonce
 * @param {string} [p.baseUrl]  default https://geo.dotrino.com
 * @returns {Promise<BridgeReply>}
 */
export async function postRevokeToBridge ({ circleId, nonce, baseUrl = HERE_BRIDGE_BASE }) {
  if (!identity) return { ok: false, status: 0, body: { error: 'no vault' } }
  if (!circleId || !nonce) throw new Error('postRevokeToBridge: missing circleId/nonce')
  // verifyEnvelope (server) lee data.publickey, así que DEBE ir embebido EN lo
  // firmado (no después). Resolvemos el pubkey maestro ANTES de firmar; si no lo
  // teníamos cacheado, una firma-sonda lo devuelve.
  let publickey = getMyPubkey()
  if (!publickey) { publickey = (await identity.signData({ probe: 1 })).publickey; myPubkey = publickey }
  const data = { op: 'revoke', circleId, nonce, issuedAt: Date.now(), publickey }
  const { signature } = await identity.signData(data)
  try {
    const res = await fetch(`${String(baseUrl).replace(/\/+$/, '')}/here/revoke`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ data, signature })
    })
    /** @type {BridgeReply['body']} */
    let body = null
    try { body = await res.json() } catch (_) {}
    return { ok: res.ok, status: res.status, body }
  } catch (e) {
    console.warn('[here] postRevokeToBridge failed', e)
    return { ok: false, status: 0, body: { error: e instanceof Error ? e.message : String(e) } }
  }
}

/**
 * Revoca un dispositivo de un círculo de forma END-TO-END:
 *   1) revoca el cap en el VAULT (revokeDelegation) — autoridad del dueño;
 *   2) ADEMÁS postea el nonce al bridge (/here/revoke) firmado, para que el
 *      corte sea inmediato en el canal en vivo (no solo en el vault del dueño).
 * `circleId` es necesario para que el bridge ligue la revocación a su dueño.
 *
 * @param {{ circleId?: string, nonce: string, baseUrl?: string }} p
 * @returns {Promise<{ vault: { ok: true, revokedAt: number } | null, bridge: BridgeReply }>}
 */
export async function revokeDevice ({ circleId, nonce, baseUrl }) {
  if (!nonce) throw new Error('revokeDevice: missing nonce')
  const vault = await revokeCap(nonce)
  /** @type {BridgeReply} */
  let bridge = { ok: false, status: 0, body: { error: 'missing circleId' } }
  if (circleId) bridge = await postRevokeToBridge({ circleId, nonce, baseUrl })
  return { vault, bridge }
}

/**
 * Lista los caps emitidos por el vault (para mostrar/revocar).
 * @returns {Promise<{ issued: import('@dotrino/identity').IssuedDelegation[], revoked: { nonce: string, revokedAt: number }[] }>}
 */
export async function listCaps () {
  // Sin vault (o si falla) devuelve la misma forma vacía, no un array: antes daba `[]`
  // aquí y `{ issued, revoked }` con vault, y quien lo leyera tenía que adivinar.
  const none = { issued: [], revoked: [] }
  if (!identity) return none
  try { return (await identity.listDelegations()) || none } catch (e) { console.warn('[here] listDelegations', e); return none }
}

/** id corto y estable de un pubkey (sha-256 hex). Reexport de la primitiva. */
export { pubkeyId }
