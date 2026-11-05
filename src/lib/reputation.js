// Puente al registro de reputación (@dotrino/reputation, backend rep.dotrino.com).
//
// Lo usa el modal de perfil que abre <dotrino-topbar> (§6.1): la tarjeta de
// perfil muestra reputación, y el paquete la pondera con el web-of-trust local
// del vault (anti-sybil). No inventamos score propio ni reimplementamos nada.

import { createVaultReputation } from '@dotrino/reputation'
import { initIdentity } from './identity'

/** @type {import('@dotrino/reputation').VaultReputation|null} */
let _rep = null

/**
 * Instancia compartida de reputación (o null si no hay vault). Idempotente.
 * @returns {Promise<import('@dotrino/reputation').VaultReputation|null>}
 */
export async function getReputation () {
  if (_rep) return _rep
  const identity = await initIdentity()
  if (!identity) return null
  try { _rep = createVaultReputation(identity) } catch (e) {
    console.warn('[here] reputation unreachable:', e instanceof Error ? e.message : e)
    _rep = null
  }
  return _rep
}
