// Modelo de CÍRCULO de "here" (esqueleto, sin lógica de servidor).
//
// Un círculo es un grupo privado de ubicación. Su identidad criptográfica liga
// el círculo a su DUEÑO (contrato del bridge cerrado en dotrino-geo):
//
//   circleId = pubkeyId(ownerMasterPubkey) + ':' + slug
//
// El bridge exige que cert.iss (la maestra que firmó el cap) tenga
// pubkeyId === circleId.split(':')[0]. Así nadie puede reclamar un circleId que
// no sea suyo.
//
// La "clave del círculo" es una clave simétrica (libsodium secretbox) que SOLO
// conocen los miembros: OwnTracks cifra/descifra la ubicación localmente con
// ella (Encryption key de OwnTracks). El bridge ve únicamente ciphertext opaco.
// "here" la genera, la reparte cifrada a cada miembro y la mete en la config.

import { reactive, computed, ref } from 'vue'
import { pubkeyId } from '@dotrino/identity/capabilities'
import { Store } from '@dotrino/store'
import { bytesToBase64url } from './owntracks.js'
import { initIdentity } from './identity.js'

/** @typedef {import('../types').Circle} Circle */
/** @typedef {import('../types').CircleEntry} CircleEntry */
/** @typedef {import('@dotrino/identity').Identity} Identity */
/** @typedef {import('@dotrino/identity').EnvelopeV1} EnvelopeV1 */
/** @typedef {{ publickey: string, encryptionPubkey?: string|null, nickname?: string }} KeyMember */

/**
 * slug seguro para usar dentro del circleId (ASCII, sin ':' ni espacios).
 * @param {string} name
 * @returns {string}
 */
export function slugify (name) {
  return String(name || '')
    .normalize('NFKD').replace(/[̀-ͯ]/g, '') // quita acentos
    .toLowerCase().trim()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'circulo'
}

/**
 * Deriva el circleId a partir del pubkey maestro del dueño y un slug.
 *   circleId = pubkeyId(ownerMasterPubkey) + ':' + slug
 * @param {string} ownerMasterPubkey JWK string
 * @param {string} slug
 * @returns {Promise<string>}
 */
export async function deriveCircleId (ownerMasterPubkey, slug) {
  const ownerId = await pubkeyId(ownerMasterPubkey)
  return `${ownerId}:${slug}`
}

// ── Clave simétrica del círculo (OwnTracks Encryption key) ───────────────────

/**
 * Genera la clave del círculo (32 bytes para libsodium secretbox), en base64.
 *
 * NOTA: OwnTracks deriva su clave de cifrado de un PASSPHRASE (campo "Encryption
 * key"), no de bytes crudos. Aquí generamos una passphrase de alta entropía que
 * va idéntica en la config de cada miembro. Es la MISMA cadena para todo el
 * círculo (clave compartida del grupo).
 * @returns {string}
 */
export function generateCircleKey () {
  const bytes = new Uint8Array(32)
  crypto.getRandomValues(bytes)
  // base64url sin padding: imprimible y estable para el campo de OwnTracks.
  return bytesToBase64url(bytes)
}

/**
 * Token estable con el que se direcciona el `wrap` de un miembro dentro del
 * sobre de `identity.encrypt`. NO es secreto: es solo la etiqueta que el emisor
 * y el receptor calculan por igual a partir del pubkey del receptor (pubkeyId,
 * sha-256 hex del JWK canónico). El receptor lo recomputa de su propio pubkey
 * para encontrar su entrada y descifrar.
 * @param {string} memberPubkey
 * @returns {Promise<string>}
 */
export async function memberWrapToken (memberPubkey) {
  return pubkeyId(memberPubkey)
}

/**
 * CIFRA la clave del círculo para cada miembro usando el vault del ecosistema
 * (ECDH per-recipient + AES-GCM; NO reimplementamos cripto). Devuelve un sobre
 * con un `wrap` por miembro: solo el dueño de cada clave de cifrado puede abrir
 * el suyo. La clave del círculo NUNCA viaja en claro al transporte ni al bridge.
 *
 * @param {object} p
 * @param {string|null} p.circleKey  clave simétrica del círculo (passphrase OwnTracks); sin ella, lanza
 * @param {KeyMember[]} p.members
 *        miembros (de los contactos del vault). Necesitan `encryptionPubkey`.
 * @param {Identity} p.identity    handle del vault (identity.encrypt)
 * @returns {Promise<{ envelope: EnvelopeV1, tokens: Record<string,string>, skipped: string[] }>}
 *   envelope = sobre de identity.encrypt; tokens = pubkey→wrapToken (para que cada
 *   miembro sepa qué entrada del wrap es la suya); skipped = miembros sin encPubkey.
 */
export async function encryptCircleKey ({ circleKey, members, identity }) {
  if (!circleKey) throw new Error('encryptCircleKey: missing circleKey')
  if (!identity || typeof identity.encrypt !== 'function') {
    throw new Error('encryptCircleKey: missing identity (vault with encrypt)')
  }
  const list = Array.isArray(members) ? members : []
  /** @type {import('@dotrino/identity').EncryptRecipient[]} */
  const recipients = []
  /** @type {Record<string, string>} */
  const tokens = {}
  /** @type {string[]} */
  const skipped = []
  for (const m of list) {
    if (!m || !m.publickey || !m.encryptionPubkey) { if (m?.publickey) skipped.push(m.publickey); continue }
    // token = pubkeyId(member.publickey): estable, recomputable por el receptor.
    const token = await memberWrapToken(m.publickey)
    recipients.push({ token, encryptionPubkey: m.encryptionPubkey })
    tokens[m.publickey] = token
  }
  if (!recipients.length) throw new Error('encryptCircleKey: no member has an encryptionPubkey')
  // ÚNICO punto de cifrado: el vault. Un wrap por destinatario; el `ct` (clave del
  // círculo) es el mismo para todos, cada wrap lo abre solo su dueño.
  const envelope = await identity.encrypt(recipients, circleKey)
  return { envelope, tokens, skipped }
}

/**
 * Reparte la clave del círculo a cada miembro: la CIFRA (encryptCircleKey) y
 * entrega cada sobre al miembro. El cifrado es REAL aquí; el ENVÍO por el
 * transporte queda como punto de extensión (proxy / deep-link).
 *
 * @param {object} p
 * @param {string|null} p.circleKey
 * @param {KeyMember[]} p.members
 * @param {Identity} p.identity
 * @param {(args:{member:KeyMember, envelope:EnvelopeV1, token:string})=>Promise<void>} [p.deliver]
 *        callback de ENTREGA por miembro. Si no se pasa, no envía nada (solo cifra)
 *        y deja la entrega para que la cablee el caller.
 * @returns {Promise<{ envelope: EnvelopeV1, tokens: Record<string,string>, delivered: string[], skipped: string[] }>}
 */
export async function distributeCircleKey ({ circleKey, members, identity, deliver }) {
  const { envelope, tokens, skipped } = await encryptCircleKey({ circleKey, members, identity })
  /** @type {string[]} */
  const delivered = []
  if (typeof deliver === 'function') {
    for (const m of (members || [])) {
      const token = m ? tokens[m.publickey] : undefined
      if (!m || !token) continue
      // El sobre completo se entrega tal cual: ya está cifrado por destinatario.
      // El miembro recomputa su token (pubkeyId de su propio pubkey) y descifra
      // SU wrap con su vault (identity.decrypt). Nada va en claro al transporte.
      await deliver({ member: m, envelope, token })
      delivered.push(m.publickey)
    }
  }
  // TODO(transporte): cuando @dotrino/proxy-client esté cableado
  // en "here", pasar `deliver` que haga sendByPubkey(member.publickey, {kind:'here:circle-key',
  // circleId, envelope, token}) — cola offline 24 h — o incrustar el sobre en el
  // deep-link de invitación (#fragment, nunca al server). El CIFRADO ya es real.
  return { envelope, tokens, delivered, skipped }
}

// ── Persistencia de los círculos: EN EL ALMACÉN DEL PERFIL (§4) ────────────────
//
// Hasta 2026-09-30 vivían solo en localStorage ('here:circles'), con la clave de cada
// círculo EN CLARO: sin respaldo en la bóveda y fuera del perfil. Ahora:
//  · cada círculo es una entrada del hilo `here.circles` de @dotrino/store, atado al
//    perfil (y respaldado en la bóveda si hay una);
//  · la clave del círculo va SELLADA con la llave de la cuenta (`sealContent`): la abren
//    todos los aparatos del acta, y la bóveda la vuelve a cerrar si la llave rota;
//  · la primera vez se traen los de localStorage (sin borrarlos);
//  · si el almacén no abre, se DICE (`circlesStoreError`), no se sigue en silencio.


const THREAD = 'here.circles'
const LS_LEGACY = 'here:circles'
const LS_IMPORTED = 'here:circles:imported'

// Mapa reactivo { id: circle } (con la clave ya abierta, solo en memoria).
/** @type {Record<string, Circle>} */
const _map = reactive({})
const _ver = ref(0)
function bump () { _ver.value++ }

/**
 * Error del almacén, para enseñarlo en pantalla (null si todo bien): el `code` del error.
 * @type {import('vue').Ref<string|null>}
 */
export const circlesStoreError = ref(null)
/** true cuando ya se cargó lo del almacén. */
export const circlesLoaded = ref(false)

/** @type {Promise<{ identity: Identity, store: Store }> | null} */
let storePromise = null
/** @returns {Promise<{ identity: Identity, store: Store }>} */
function openStore () {
  if (!storePromise) {
    storePromise = (async () => {
      const identity = await initIdentity()
      if (!identity) throw Object.assign(new Error('identity not available'), { code: 'no-identity' })
      return { identity, store: await Store.connect({ identity }) }
    })().catch((e) => { storePromise = null; throw e })
  }
  return storePromise
}

/**
 * Copia sin el Proxy reactivo (se manda por postMessage).
 * @template T
 * @param {T} v
 * @returns {T}
 */
const plain = (v) => JSON.parse(JSON.stringify(v))

/**
 * @param {Identity} identity
 * @param {Circle} circle
 * @returns {Promise<CircleEntry>}
 */
async function toEntry (identity, circle) {
  const { key, ...rest } = plain(circle)
  return { id: circle.id, ts: Date.now(), circle: { ...rest, key: key ? await identity.sealContent(String(key)) : null } }
}

/**
 * @param {Identity} identity
 * @param {CircleEntry} e
 * @returns {Promise<Circle>}
 */
async function fromEntry (identity, e) {
  const c = e.circle
  return { ...c, key: c.key ? await identity.openContent(c.key) : null }
}

/**
 * Trae al almacén, una vez, los círculos que había en localStorage (no los borra).
 * @param {Identity} identity
 * @param {Store} store
 */
async function importLegacy (identity, store) {
  /** @type {string|null} */
  let raw = null
  try { if (localStorage.getItem(LS_IMPORTED)) return; raw = localStorage.getItem(LS_LEGACY) } catch (_) { return }
  /** @type {Record<string, Circle|null>} */
  let legacy = {}
  try { legacy = JSON.parse(raw || '{}') || {} } catch (_) { legacy = {} }
  const ya = new Set((await store.listThread(THREAD)).map((e) => e.id))
  for (const c of Object.values(legacy)) {
    if (c && c.id && !ya.has(c.id)) await store.appendMessage(THREAD, await toEntry(identity, c))
  }
  localStorage.setItem(LS_IMPORTED, String(Date.now()))
}

/**
 * Carga los círculos del almacén. Lo llama App al arrancar; las vistas leen `circlesList`.
 * @returns {Promise<void>}
 */
export async function loadCircles () {
  try {
    const { identity, store } = await openStore()
    await importLegacy(identity, store)
    const entries = await store.listThread(THREAD)
    for (const k of Object.keys(_map)) delete _map[k]
    for (const e of /** @type {CircleEntry[]} */ (entries)) if (e && e.circle) _map[e.id] = await fromEntry(identity, e)
    circlesStoreError.value = null
  } catch (e) {
    console.error('[here] circles store unavailable:', e)
    circlesStoreError.value = errorCode(e)
  } finally {
    circlesLoaded.value = true
    bump()
  }
}

/**
 * El `code` de un error del almacén o de la identidad, para enseñarlo.
 * @param {unknown} e
 * @returns {string}
 */
function errorCode (e) {
  const code = e && typeof e === 'object' && 'code' in e ? e.code : null
  return typeof code === 'string' && code ? code : 'store-unavailable'
}

/** Lista REACTIVA de círculos (usar en las vistas: `circlesList.value`). */
export const circlesList = computed(() => { _ver.value; return Object.values(_map) })

/** @returns {Circle[]} */
export function listCircles () { return Object.values(_map) }
/**
 * @param {string} id
 * @returns {Circle|null}
 */
export function getCircle (id) { return _map[id] || null }

/**
 * Guarda el círculo (en pantalla al instante; en el almacén por detrás, y si falla se dice).
 * @param {Circle} circle
 * @returns {Circle}
 */
export function saveCircle (circle) {
  if (!circle || !circle.id) return circle
  _map[circle.id] = circle
  bump()
  openStore()
    .then(async ({ identity, store }) => store.appendMessage(THREAD, await toEntry(identity, circle)))
    .then(() => { circlesStoreError.value = null })
    .catch((e) => { console.error('[here] could not save circle:', e); circlesStoreError.value = errorCode(e) })
  return circle
}

/**
 * @param {string} id
 * @returns {void}
 */
export function deleteCircle (id) {
  delete _map[id]
  bump()
  openStore()
    .then(({ store }) => store.removeMessage(THREAD, id))
    .catch((e) => { console.error('[here] could not delete circle:', e); circlesStoreError.value = errorCode(e) })
}
