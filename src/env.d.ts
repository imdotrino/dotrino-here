// Lo que los pilares no declaran, con la forma que tiene su código. SOLO lo que usa "here".

import '@dotrino/identity'

declare module '@dotrino/identity' {
  // @dotrino/identity 0.116.0: `sealerChain()` existe en src/index.js pero no en su index.d.ts.
  interface Identity {
    /** La cadena de actas del perfil (la que viaja con un papel para que se pueda juzgar). */
    sealerChain (): Promise<object[]>
  }
}
