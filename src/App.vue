<script setup>
import { ref, shallowRef, computed, watchEffect, onMounted } from 'vue'
import { MESSAGES, detectLang } from '@/lib/i18n'
import { initIdentity, isIdentityReady } from '@/lib/identity'
import { loadCircles } from '@/lib/circles'
import { Store } from '@dotrino/store'
import { getReputation } from '@/lib/reputation'
// Barra superior estándar del ecosistema (CONVENCIONES §5): marca + volver +
// idioma + perfil + moneda de support en UN componente. No re-armamos el header
// a mano; el topbar también instala el controlador de "volver" (@dotrino/nav) y
// es DUEÑO del modal de "Mi perfil" (§6.1).
import '@dotrino/topbar'
import iconUrl from '@/assets/icon.svg'

import CirclesView from '@/views/CirclesView.vue'
import DevicesView from '@/views/DevicesView.vue'
import ConfigView from '@/views/ConfigView.vue'

const lang = ref(detectLang())
const t = computed(() => MESSAGES[lang.value])
const tab = ref('circles')          // 'circles' | 'devices' | 'config'
const ready = ref(false)
const hasVault = ref(false)

/** @type {import('vue').Ref<import('@dotrino/topbar').DotrinoTopbar|null>} */
const topbarRef = ref(null)
// shallowRef: la instancia de Identity no puede ir envuelta en el Proxy reactivo de un
// ref() (el puente con el iframe hace postMessage y un Proxy no se puede clonar).
/** @type {import('vue').ShallowRef<import('@dotrino/identity').Identity|null>} */
const identityInst = shallowRef(null)
/** @type {import('vue').ShallowRef<import('@dotrino/reputation').VaultReputation|null>} */
const reputationInst = shallowRef(null)

// Los pilares se le pasan al topbar por PROPIEDAD JS (no atributo): con ellos
// arma el provider del perfil (createVaultProfileProvider) él mismo.
watchEffect(() => {
  const tb = topbarRef.value
  if (!tb) return
  tb.identity = identityInst.value ?? null
  tb.reputation = reputationInst.value ?? null
})

// El idioma lo manda el topbar (persiste en 'dotrino.lang', compartido con el
// resto del ecosistema); aquí solo seguimos su evento.
/** @param {CustomEvent<{ lang?: string }>} e */
const onLang = (e) => { const l = e?.detail?.lang; if (l === 'es' || l === 'en') lang.value = l }

onMounted(async () => {
  const identity = await initIdentity()
  identityInst.value = identity
  hasVault.value = isIdentityReady()
  ready.value = true
  // Los círculos viven en el almacén del perfil (lib/circles.js).
  await loadCircles()
  if (identity) {
    // El estado del respaldo en la bóveda, en el botón de perfil (topbar ≥ 0.13).
    Store.connect({ identity }).then((s) => { if (topbarRef.value) topbarRef.value.store = s }).catch(() => {})
    try { reputationInst.value = await getReputation() } catch (_) {}
  }
})
</script>

<template>
  <dotrino-topbar
    ref="topbarRef"
    :brand="t.appName"
    :icon="iconUrl"
    brand-href="./"
    :lang.attr="lang"
    profile theme
    support-href="https://ko-fi.com/dotrino"
    support-repo="imdotrino/dotrino-here"
    support-discord="https://discord.gg/D648uq7cth"
    @dotrino-lang="onLang"
  ></dotrino-topbar>

  <nav class="tabs">
    <button :class="{ on: tab === 'circles' }" data-testid="tab-circles" @click="tab = 'circles'">{{ t.tabCircles }}</button>
    <button :class="{ on: tab === 'devices' }" data-testid="tab-devices" @click="tab = 'devices'">{{ t.tabDevices }}</button>
    <button :class="{ on: tab === 'config' }" data-testid="tab-config" @click="tab = 'config'">{{ t.tabConfig }}</button>
  </nav>

  <main>
    <div v-if="ready && !hasVault" class="banner warn">{{ t.standalone }}</div>

    <CirclesView v-show="tab === 'circles'" :t="t" />
    <DevicesView v-show="tab === 'devices'" :t="t" />
    <ConfigView v-show="tab === 'config'" :t="t" />
  </main>
</template>
