// Pilares sin tipos: SOLO lo que usa "here", con la forma de su código. (Archivo de
// declaraciones globales, sin import/export arriba: si no, `declare module` sería un aumento.)

/** La versión del package.json; la pone vite.config.js. */
declare const __APP_VERSION__: string

/** GoatCounter lee su configuración de aquí (src/lib/analytics.js). */
interface Window {
  goatcounter?: { path: (p: string) => string }
}

// @dotrino/compat 0.5.1 no publica tipos.
declare module '@dotrino/compat' {
  export interface Declaration { product: string, version: string, protocol: number, speaks: number[] }
  export function declare (d: { product: string, version: string, protocol: number, speaks?: number[] }): Declaration
}

// @dotrino/identity 0.116.0: el subpath `./capabilities` (vault/capabilities.js) no publica
// tipos. Exporta lo mismo que reexporta el índice, que sí los tiene.
declare module '@dotrino/identity/capabilities' {
  export { makeDeviceKey, pubkeyId } from '@dotrino/identity'
  export type { DeviceKey } from '@dotrino/identity'
}
