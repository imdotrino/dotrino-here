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
 * Abre un dispositivo guardado. Lo que no esté sellado se rechaza (la lectura en claro de
 * las entradas anteriores al 2026-11-05 caducó el 2026-12-15).
 * @param {Sealer} identity
 * @param {StoredDevice} d
 * @returns {Promise<CircleDevice>}
 */
async function openDevice (identity, d) {
  if (!isSealed(d.devicePrivateJwk) || (d.cert != null && !isSealed(d.cert))) {
    throw Object.assign(new Error(`circle device ${d.deviceId}: unsealed secrets`), { code: 'unsealed-device' })
  }
  return {
    ...d,
    devicePrivateJwk: JSON.parse(await identity.openContent(d.devicePrivateJwk)),
    cert: d.cert ? JSON.parse(await identity.openContent(d.cert)) : null
  }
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
 * Entrada del almacén → círculo abierto (solo en memoria).
 * @param {Sealer} identity
 * @param {CircleEntry} e
 * @returns {Promise<Circle>}
 */
export async function fromEntry (identity, e) {
  const c = e.circle
  if (c.key != null && !isSealed(c.key)) {
    throw Object.assign(new Error(`circle ${e.id}: unsealed circle key`), { code: 'unsealed-key' })
  }
  /** @type {CircleDevice[]} */
  const devices = []
  for (const d of c.devices || []) devices.push(await openDevice(identity, d))
  return { ...c, devices, key: c.key ? await identity.openContent(c.key) : null }
}
