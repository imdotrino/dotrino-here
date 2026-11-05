// Pilares sin tipos: SOLO lo que usa "here", con la forma de su código. (Archivo de
// declaraciones globales, sin import/export arriba: si no, `declare module` sería un aumento.)

// @dotrino/identity 0.116.0: el subpath `./capabilities` (vault/capabilities.js) no publica
// tipos. Exporta lo mismo que reexporta el índice, que sí los tiene.
declare module '@dotrino/identity/capabilities' {
  export { makeDeviceKey, pubkeyId } from '@dotrino/identity'
  export type { DeviceKey } from '@dotrino/identity'
}
