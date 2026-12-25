// Modelo de CÍRCULO de "here" (esqueleto, sin lógica de servidor).
//
// Un círculo es un grupo privado de ubicación. Su identidad criptográfica liga
// el círculo a su DUEÑO (contrato del bridge cerrado en dotrino-geo):
//
//   circleId = pubkeyId(ownerMasterPubkey) + ':' + tag
//
// `tag` es un identificador al azar (newCircleTag), NO el nombre del círculo: el circleId
// llega al bridge, y el nombre («familia») es del usuario. Los círculos creados antes del
// 2026-12-23 llevan ahí el nombre y siguen igual: cambiarlo dejaría sin permiso a sus
// dispositivos, que lo tienen firmado.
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
import { toEntry, fromEntry } from './circle-entry.js'

/** @typedef {import('../types').Circle} Circle */
/** @typedef {import('../types').CircleEntry} CircleEntry */
/** @typedef {import('@dotrino/identity').Identity} Identity */
/** @typedef {import('@dotrino/identity').EnvelopeV1} EnvelopeV1 */
/** @typedef {{ publickey: string, encryptionPubkey?: string|null, nickname?: string }} KeyMember */

/**
 * Nombre del círculo en ASCII, para el archivo .otrc y los data-testid. No va en el
 * circleId.
 * @param {string} name
 * @returns {string}
 */
export function slugify (name) {
  return String(name || '')
    .normalize('NFKD').replace(/[̀-ͯ]/g, '') // quita acentos
    .toLowerCase().trim()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'circle'
}

/**
 * Identificador opaco de un círculo nuevo: 16 bytes al azar en base64url (sin ':'). No es un
 * hash del nombre a propósito: un nombre corto se adivina probando.
 * @returns {string}
 */
export function newCircleTag () {
  return bytesToBase64url(crypto.getRandomValues(new Uint8Array(16)))
}

/**
 * Deriva el circleId a partir del pubkey maestro del dueño y el identificador del círculo.
 *   circleId = pubkeyId(ownerMasterPubkey) + ':' + tag
 * @param {string} ownerMasterPubkey JWK string
 * @param {string} tag el de newCircleTag
 * @returns {Promise<string>}
 */
export async function deriveCircleId (ownerMasterPubkey, tag) {
  const ownerId = await pubkeyId(ownerMasterPubkey)
  return `${ownerId}:${tag}`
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
//  · la clave del círculo, y la clave privada y el permiso de cada dispositivo, van
//    SELLADOS con la llave de la cuenta (`sealContent`, ver circle-entry.js): los abren
//    todos los aparatos del acta, y la bóveda los vuelve a cerrar si la llave rota;
//  · la primera vez se traen los de localStorage, y esa copia en claro se borra;
//  · si el almacén no abre, se DICE (`circlesStoreError`), no se sigue en silencio;
//  · un círculo que no se puede abrir no frena a los demás: se queda guardado tal cual
//    (no se borra ni se reescribe) y se avisa (`circlesUnreadable`).

const THREAD = 'here.circles'
const LS_LEGACY = 'here:circles'
const LS_IMPORTED = 'here:circles:imported'
const LS_PENDING = 'here:circles:pending' // ids de localStorage que aún no se pudieron traer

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
/** Cuántos círculos guardados no se pudieron abrir (siguen guardados). */
export const circlesUnreadable = ref(0)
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
 * Trae al almacén, una vez, los círculos que había en localStorage, y después BORRA
 * esa copia: llevaba en claro la clave del círculo y la privada de cada dispositivo, y
 * en el almacén ya están selladas. Si ya se importaron antes (versiones que no
 * borraban), se borra ahora. Si alguno no se puede traer, la copia se queda sin tocar y
 * solo ese se reintenta en el siguiente arranque (los demás no, para que uno quitado
 * después no vuelva).
 * @param {Identity} identity
 * @param {Store} store
 * @returns {Promise<number>} cuántos no se pudieron traer
 */
async function importLegacy (identity, store) {
  /** @type {string|null} */
  let raw = null
  /** @type {string|null} */
  let imported = null
  /** @type {string|null} */
  let pending = null
  try {
    imported = localStorage.getItem(LS_IMPORTED)
    raw = localStorage.getItem(LS_LEGACY)
    pending = localStorage.getItem(LS_PENDING)
  } catch (_) { return 0 }
  if (raw == null) return 0
  if (!imported || pending) {
    /** @type {Record<string, Circle|null>} */
    let legacy
    /** @type {Set<string>|null} */
    let only
    try {
      legacy = JSON.parse(raw) || {}
      only = pending ? new Set(JSON.parse(pending)) : null
    } catch (e) {
      // Ilegible: no se importa ni se borra (se dice, por si hay que rescatarlo a mano).
      console.error('[here] legacy circles unreadable; left in localStorage:', e)
      return 1
    }
    const existingIds = new Set((await store.listThread(THREAD)).map((e) => e.id))
    /** @type {string[]} */
    const failed = []
    for (const [key, c] of Object.entries(legacy)) {
      if (!c || (only && !only.has(key)) || existingIds.has(c.id)) continue
      /** @type {CircleEntry} */
      let entry
      try {
        if (!c.id) throw new Error('missing id')
        entry = await toEntry(identity, c)
      } catch (e) {
        console.error(`[here] legacy circle ${key} unreadable; left in localStorage:`, e)
        failed.push(key)
        continue
      }
      await store.appendMessage(THREAD, entry)
    }
    if (failed.length) localStorage.setItem(LS_PENDING, JSON.stringify(failed))
    else localStorage.removeItem(LS_PENDING)
    localStorage.setItem(LS_IMPORTED, String(Date.now()))
    if (failed.length) return failed.length
  }
  localStorage.removeItem(LS_LEGACY)
  return 0
}

/**
 * Carga los círculos del almacén. Lo llama App al arrancar; las vistas leen `circlesList`.
 * @returns {Promise<void>}
 */
export async function loadCircles () {
  try {
    const { identity, store } = await openStore()
    let unreadable = await importLegacy(identity, store)
    const entries = await store.listThread(THREAD)
    for (const e of /** @type {CircleEntry[]} */ (entries)) {
      if (!e) continue
      try {
        const circle = await fromEntry(identity, e)
        // Lo que ya está en memoria se creó o cambió mientras se cargaba (y se está
        // guardando): es más nuevo que lo leído, así que no se pisa. Borrar el mapa
        // aquí hacía desaparecer el círculo recién creado.
        if (!(e.id in _map)) _map[e.id] = circle
      } catch (err) {
        console.error(`[here] circle ${e.id} unreadable; left in the store:`, err)
        unreadable++
      }
    }
    circlesUnreadable.value = unreadable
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
