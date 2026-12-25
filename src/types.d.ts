// Formas de datos de "here". Solo tipos: no hay código que importar.

import type { CapabilityCert } from '@dotrino/identity'

/** Un miembro de un círculo (sale de los contactos del vault). */
export interface CircleMember {
  pubkey: string
  /** con ella se le reparte cifrada la clave del círculo; null si el contacto no la tiene */
  encryptionPubkey: string | null
  name: string
  tid: string
}

/** Un dispositivo emparejado a un círculo (su sub-clave + el cap que firmó el vault). */
export interface CircleDevice {
  deviceId: string
  label: string
  /** Tracker ID de OwnTracks (2 caracteres) */
  tid: string
  devicePublickey: string
  devicePrivateJwk: JsonWebKey
  scope: string[]
  /** null en modo demo (sin vault) */
  cert: CapabilityCert | null
  capNonce: string | null
  exp: number | null
  createdAt: number
  /** pubkey del miembro tercero al que pertenece; sin él, el dispositivo es del dueño */
  forMember?: string
}

/** Un círculo, con la clave ya abierta (solo en memoria). */
export interface Circle {
  /** pubkeyId(dueño) + ':' + identificador al azar, o `demo:<identificador>` sin vault */
  id: string
  /** el nombre en ASCII; solo se usa en el aparato */
  slug: string
  name: string
  ownerPubkey: string
  /** clave del círculo (Encryption key de OwnTracks) */
  key: string | null
  members: CircleMember[]
  devices: CircleDevice[]
  createdAt: number
}

/** Sobre de `identity.sealContent` (llave de la cuenta). */
export interface SealedContent {
  t: 'dotrino-cek'
  gen: number
  iv: string
  ct: string
}

/** Un dispositivo tal como se guarda: su clave privada y su permiso van sellados. */
export type StoredDevice = Omit<CircleDevice, 'devicePrivateJwk' | 'cert'> & {
  devicePrivateJwk: SealedContent
  cert: SealedContent | null
}

/** Entrada del hilo `here.circles` del almacén: todo lo secreto va sellado. */
export interface CircleEntry {
  id: string
  ts: number
  circle: Omit<Circle, 'key' | 'devices'> & { key: SealedContent | null, devices: StoredDevice[] }
}

/** Config de OwnTracks (modo HTTP) que se entrega como QR / .otrc. */
export interface OwnTracksConfig {
  _type: 'configuration'
  mode: number
  url: string
  auth: boolean
  username: string
  password: string
  deviceId: string
  tid: string
  /** null cuando el dispositivo es de un tercero: la clave le llega cifrada aparte */
  encryptionKey: string | null
  locatorPriority: number
  locatorDisplacement: number
  locatorInterval: number
  cleanSession: boolean
  pubExtendedData: boolean
}

/** Respuesta del bridge de geo a POST /here/revoke. */
export interface BridgeReply {
  ok: boolean
  status: number
  /** el JSON que contestó el bridge (null si no era JSON), o `{ error }` si no llegó */
  body: { error?: string, [k: string]: unknown } | null
}
