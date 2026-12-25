// Analítica cookieless autohosteada (GoatCounter), solo en producción (CONVENCIONES §8): fuera de
// here.dotrino.com (dev, LAN, previews) el script ni se pide.
const PROD_HOST = 'here.dotrino.com'

export function initAnalytics () {
  if (location.hostname !== PROD_HOST) return
  // Antes de cargar count.js: goat.dotrino.com es compartido y el path lleva el dominio delante.
  window.goatcounter = { path: (p) => location.hostname + p }
  const script = document.createElement('script')
  script.async = true
  script.src = 'https://goat.dotrino.com/count.js'
  script.setAttribute('data-goatcounter', 'https://goat.dotrino.com/count')
  document.head.appendChild(script)
}
