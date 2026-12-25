# Here — configurador de OwnTracks para Dotrino

> **Parte del ecosistema [Dotrino](https://dotrino.com).** Dotrino es un ecosistema de aplicaciones centradas en la privacidad de los datos: tu información es tuya, y las decisiones sobre ella también — qué compartes, con quién, cuándo y por qué. Sin anuncios, sin cookies, sin rastreo de datos, sin vender tu identidad a nadie.

**[`here.dotrino.com`](https://here.dotrino.com/)** arma **círculos** privados de ubicación,
emite un **permiso firmado por dispositivo** y genera la **config de OwnTracks** (enlace,
archivo `.otrc` o QR). Después no hace falta tenerla abierta: OwnTracks publica solo en
segundo plano y pinta el mapa.

Uso: [wiki.dotrino.com/apps/here](https://wiki.dotrino.com/apps/here/).

## Pantallas

1. **Círculos** — crear, borrar y agregar miembros desde los contactos de la identidad.
   Cada círculo tiene una clave simétrica: la *Encryption key* de OwnTracks.
2. **Dispositivos** — emparejar un teléfono o tablet: `makeDeviceKey()` crea su sub-clave y
   `signDelegation(devicePublickey, ['geo:publish', 'geo:read:<circleId>'])` firma su permiso.
   Revocar lo retira en la bóveda y avisa al bridge (`POST /here/revoke`, firmado).
3. **Generar config** — config de OwnTracks en modo HTTP. Con un permiso firmado lleva también
   el acta y no cabe en un QR: la app lo dice y quedan el enlace «Abrir en OwnTracks» y el
   `.otrc`. El QR sale cuando la config cabe (p. ej. en modo demostración).

Al pie de «Generar config» están la versión y el protocolo de la app (`@dotrino/compat`).

Sin identidad la app funciona en modo demostración: el permiso no va firmado y el bridge lo
rechaza.

## Contrato con el bridge

El bridge vive en [`dotrino-geo`](https://github.com/imdotrino/dotrino-geo) (`POST /here`).

```
circleId = pubkeyId(ownerMasterPubkey) + ':' + tag
```

- `tag` son 16 bytes al azar: el `circleId` llega al bridge y **no lleva el nombre del
  círculo**. Los círculos creados antes del 2026-12-23 sí lo llevan, y para quitarlo hay que
  crear el círculo de nuevo y volver a emparejar sus dispositivos.
- El bridge exige que `pubkeyId(cert.iss)` sea la primera parte del `circleId`.

| Campo de OwnTracks | Valor |
|---|---|
| URL | `https://geo.dotrino.com/here` |
| username (HTTP Basic) | `circleId` |
| password | `base64url(JSON.stringify({ cert, chain }))`: permiso + cadena de actas |
| Encryption key | clave del círculo (solo en la config de tus propios dispositivos) |
| tid / deviceId | del dispositivo |

El bridge guarda el último blob cifrado por miembro, con caducidad y sin historial, y contesta
con los de los otros miembros del mismo círculo. No ve dónde estás; sí ve qué dispositivos
comparten círculo.

## Dónde se guarda

En el almacén del perfil (`@dotrino/store`, hilo `here.circles`). La clave del círculo, la
clave privada de cada dispositivo y su permiso van sellados con la llave de la cuenta
(`identity.sealContent`, `src/lib/circle-entry.js`); lo que no esté sellado se rechaza.
Un círculo que no se puede abrir no frena a los demás: se queda guardado tal cual y la pantalla
lo avisa.

## Pendiente

- **Enviar la clave del círculo a los miembros.** `distributeCircleKey` (`src/lib/circles.js`)
  ya la cifra para cada uno, pero no hay transporte conectado: hoy no les llega.

La analítica (GoatCounter, sin cookies) solo se carga en `here.dotrino.com`
(`src/lib/analytics.js`).

## Desarrollo

Vite + Vue 3, JavaScript con JSDoc y `checkJs` estricto.

```bash
npm ci
npm run dev          # http://localhost:3120
npm run type-check
npm test             # unitarias
npm run test:e2e     # Playwright sin red (levanta el dev server; necesita ../dotrino-identity
                     # y ../dotrino-store, si faltan se salta)
npm run build        # → dist/
```

## Despliegue

`git push origin main`: la forja (`dotrino-forge`) corre `type-check` y `build`, y publica en
`here.dotrino.com` (bloque `dotrino` de `package.json`).

---

Ko-fi: [ko-fi.com/dotrino](https://ko-fi.com/dotrino) ·
Discord: [discord.gg/D648uq7cth](https://discord.gg/D648uq7cth)
