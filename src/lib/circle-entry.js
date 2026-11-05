// Cómo se guarda un círculo en el almacén del perfil (hilo `here.circles`).
//
// Todo lo secreto va SELLADO con la llave de la CUENTA (`identity.sealContent`,
// CONVENCIONES §4): la abren todos los aparatos del acta y la bóveda. Son tres cosas:
//  · la clave del círculo (`key`);
//  · la clave privada de cada dispositivo (`devicePrivateJwk`);
//  · el permiso firmado de cada dispositivo (`cert`): el bridge lo acepta como
//    contraseña de OwnTracks tal cual, así que quien lo tenga publica en el círculo.
// Lo demás (nombres, ids, nonce y caducidad del permiso) no es secreto y va tal cual.
//
// Sin dependencias de Vue ni del almacén: se prueba en Node (tests/unit).

/** @typedef {import('../types').Circle} Circle */
/** @typedef {import('../types').CircleDevice} CircleDevice */
/** @typedef {import('../types').CircleEntry} CircleEntry */
/** @typedef {import('../types').StoredDevice} StoredDevice */
/** @typedef {import('../types').SealedContent} SealedContent */
/** @typedef {Pick<import('@dotrino/identity').Identity, 'sealContent' | 'openContent'>} Sealer */

/**
 * MIGRACIÓN DECLARADA — CADUCA EL 2026-12-15.
 * Hasta el 2026-11-05 la clave privada y el permiso de cada dispositivo se guardaban
 * en claro. `fromEntry` todavía los lee así (y avisa con `legacy: true` para que se
 * vuelvan a guardar sellados). Pasada esta fecha se quita la rama de lectura en claro:
 * lo que no esté sellado se rechaza. tests/unit/circle-entry.test.js falla al caducar.
 */
export const LEGACY_PLAIN_DEVICE_UNTIL = '2026-12-15'

/**
 * @param {unknown} v
 * @returns {v is SealedContent}
 */
export function isSealed (v) {
  return !!v && typeof v === 'object' && /** @type {{ t?: unknown }} */ (v).t === 'dotrino-cek'
}

/**
 * Copia sin el Proxy reactivo (el almacén la manda por postMessage).
 * @template T
 * @param {T} v
 * @returns {T}
 */
const plain = (v) => JSON.parse(JSON.stringify(v))

/**
 * @param {Sealer} identity
 * @param {CircleDevice} d
 * @returns {Promise<StoredDevice>}
 */
async function sealDevice (identity, d) {
  if (!d.devicePrivateJwk) throw new Error(`circle device ${d.deviceId}: missing devicePrivateJwk`)
  return {
    ...d,
    devicePrivateJwk: await identity.sealContent(JSON.stringify(d.devicePrivateJwk)),
    cert: d.cert ? await identity.sealContent(JSON.stringify(d.cert)) : null
  }
}

/**
 * @param {Sealer} identity
 * @param {StoredDevice | CircleDevice} d
 * @returns {Promise<{ device: CircleDevice, legacy: boolean }>}
 */
async function openDevice (identity, d) {
  const sealedKey = isSealed(d.devicePrivateJwk)
  const sealedCert = d.cert == null || isSealed(d.cert)
  if (sealedKey && sealedCert) {
    return {
      device: {
        ...d,
        devicePrivateJwk: JSON.parse(await identity.openContent(/** @type {SealedContent} */ (d.devicePrivateJwk))),
        cert: d.cert ? JSON.parse(await identity.openContent(/** @type {SealedContent} */ (d.cert))) : null
      },
      legacy: false
    }
  }
  // MIGRACIÓN (caduca LEGACY_PLAIN_DEVICE_UNTIL): entrada guardada en claro. Se lee una
  // vez y quien llama la vuelve a guardar sellada. Mezclas (una parte sellada y otra no)
  // no las escribió nunca ninguna versión: se rechazan.
  if (Date.now() >= Date.parse(LEGACY_PLAIN_DEVICE_UNTIL)) {
    throw Object.assign(new Error(`circle device ${d.deviceId}: unsealed secrets after migration deadline`), { code: 'unsealed-device' })
  }
  if (sealedKey || (d.cert != null && isSealed(d.cert))) {
    throw Object.assign(new Error(`circle device ${d.deviceId}: partially sealed`), { code: 'unsealed-device' })
  }
  return { device: /** @type {CircleDevice} */ (d), legacy: true }
}

/**
 * Círculo → entrada del almacén, con todo lo secreto sellado.
 * @param {Sealer} identity
 * @param {Circle} circle
 * @returns {Promise<CircleEntry>}
 */
export async function toEntry (identity, circle) {
  const { key, devices, ...rest } = plain(circle)
  /** @type {StoredDevice[]} */
  const stored = []
  for (const d of devices || []) stored.push(await sealDevice(identity, d))
  return {
    id: circle.id,
    ts: Date.now(),
    circle: { ...rest, devices: stored, key: key ? await identity.sealContent(String(key)) : null }
  }
}

/**
 * Entrada del almacén → círculo abierto (solo en memoria). `legacy` = había algo en
 * claro y hay que volver a guardarla.
 * @param {Sealer} identity
 * @param {CircleEntry} e
 * @returns {Promise<{ circle: Circle, legacy: boolean }>}
 */
export async function fromEntry (identity, e) {
  const c = e.circle
  if (c.key != null && !isSealed(c.key)) {
    throw Object.assign(new Error(`circle ${e.id}: unsealed circle key`), { code: 'unsealed-key' })
  }
  let legacy = false
  /** @type {CircleDevice[]} */
  const devices = []
  for (const d of c.devices || []) {
    const r = await openDevice(identity, d)
    devices.push(r.device)
    legacy = legacy || r.legacy
  }
  return {
    circle: { ...c, devices, key: c.key ? await identity.openContent(c.key) : null },
    legacy
  }
}
