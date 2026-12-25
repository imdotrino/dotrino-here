// Qué versión soy (CONVENCIONES §14). Informa, no bloquea, y no viaja a nadie.
import { declare } from '@dotrino/compat'

export const MINE = declare({ product: 'here', version: __APP_VERSION__, protocol: 1, speaks: [1] })
