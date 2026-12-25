// Bilingüe es/en (CONVENCIONES §9). Español neutro/ecuatoriano: TUTEO (tú),
// nunca voseo ni argentinismos.

/** @typedef {typeof MESSAGES.es} Messages los textos de un idioma (`en` tiene que tener los mismos) */

export const MESSAGES = {
  es: {
    appName: 'Here',
    tagline: 'Tu ubicación, cifrada, en círculos privados.',
    intro: 'Configurador de OwnTracks: arma círculos, da permiso a tus dispositivos y genera la config. OwnTracks corre solo en segundo plano; aquí no hace falta tener nada abierto.',
    // tabs
    tabCircles: 'Círculos',
    tabDevices: 'Dispositivos',
    tabConfig: 'Generar config',
    // circles
    circlesTitle: 'Tus círculos',
    circlesStoreError: 'No se pudo abrir tu almacén: los cambios en tus círculos no se están guardando. Recarga la página.',
    circleUnreadable: 'Hay un círculo que no se pudo abrir. Sigue guardado.',
    circlesUnreadable: 'Hay {n} círculos que no se pudieron abrir. Siguen guardados.',
    circlesEmpty: 'Aún no tienes círculos. Crea uno para empezar.',
    newCircle: 'Nuevo círculo',
    circleNamePlaceholder: 'Nombre del círculo (ej. Familia)',
    create: 'Crear',
    members: 'Miembros',
    addFromContacts: 'Agregar desde contactos',
    contactsTitle: 'Contactos del vault',
    contactsEmpty: 'No hay contactos en tu vault todavía.',
    add: 'Agregar',
    remove: 'Quitar',
    circleKey: 'Clave del círculo',
    circleKeyHint: 'Solo los miembros la conocen. OwnTracks cifra y descifra con ella; el servidor nunca ve tu ubicación.',
    regenKey: 'Regenerar clave',
    // devices
    devicesTitle: 'Dispositivos',
    devicesIntro: 'Parea un teléfono o tablet: se genera una clave de dispositivo y tu bóveda firma su permiso para enviar y ver ubicación, con fecha de caducidad y que puedes retirar cuando quieras.',
    devicePermOk: 'puede enviar y ver ubicación',
    devicePermNone: 'sin permiso firmado (demo)',
    pairDevice: 'Parear dispositivo',
    deviceLabelPlaceholder: 'Nombre del dispositivo (ej. Teléfono de Ana)',
    tidPlaceholder: 'TID (2 letras)',
    tidHint: 'TID = etiqueta corta (2 letras) que identifica a este dispositivo en el mapa de OwnTracks, p. ej. las iniciales (AP). Es solo visual; la identidad real la da la clave del dispositivo.',
    selectCircle: 'Elige un círculo',
    pair: 'Parear y firmar permiso',
    devicesEmpty: 'No hay dispositivos pareados.',
    scope: 'Permiso',
    expires: 'Caduca',
    revoke: 'Revocar',
    // config
    configTitle: 'Config de OwnTracks',
    configIntro: 'Escanea este QR desde OwnTracks (o importa el archivo .otrc). Configura conexión HTTP, credenciales y la clave de cifrado de un golpe.',
    selectDevice: 'Elige un dispositivo pareado',
    generate: 'Generar config',
    openOwnTracks: 'Abrir en OwnTracks',
    openOwnTracksHint: 'En el MISMO teléfono: toca este botón y OwnTracks importa todo (incluida la clave de cifrado). Si no abre, copia el enlace y pégalo en el navegador.',
    downloadOtrc: 'Descargar .otrc',
    copyPayload: 'Copiar enlace de config',
    copied: 'Copiado',
    noConfigYet: 'Elige un dispositivo y genera la config para ver el QR.',
    qrTooBig: 'Esta config no cabe en un QR: lleva tu permiso firmado completo. En el mismo teléfono, toca «Abrir en OwnTracks»; en otro, descarga el archivo .otrc e impórtalo en OwnTracks.',
    serverUrl: 'Servidor',
    username: 'Usuario (identificador del círculo)',
    passwordLabel: 'Contraseña (es el permiso firmado)',
    encKeyLabel: 'Clave de cifrado',
    copy: 'Copiar',
    encrypted: 'Cifrado de extremo a extremo',
    keyOwnerOnly: 'La clave del círculo solo se incrusta en tu propia config. A los demás miembros se les reparte cifrada (cada quien la abre con su identidad); nunca viaja en claro.',
    keyEmbedded: 'Clave del círculo incrustada (es tu dispositivo)',
    // guía de configuración de OwnTracks
    setupTitle: 'Cómo configurar OwnTracks',
    setupIntro: 'OwnTracks es la app gratuita que hace el seguimiento en segundo plano. La configuras una vez con esto y después corre sola; "here" no necesita quedar abierto.',
    setupGet: '1. Instala OwnTracks',
    setupGetHint: 'iOS: App Store · Android: Google Play o F-Droid. Busca “OwnTracks”.',
    setupScan: '2. Ábrela → Settings → Configuration Management → Scan QR → escanea el código de arriba (o importa el .otrc). Queda todo seteado.',
    setupManualLead: 'O a mano, en Settings → Connection:',
    setupRowMode: 'Modo', setupRowModeV: 'HTTP',
    setupRowUrl: 'URL', setupRowUrlV: 'el “Servidor” de arriba',
    setupRowUser: 'Usuario', setupRowUserV: 'el identificador del círculo de arriba',
    setupRowPass: 'Contraseña', setupRowPassV: 'el permiso del dispositivo (va en el QR)',
    setupRowKey: 'Encryption key', setupRowKeyV: 'la clave del círculo (obligatoria)',
    setupClosed: 'Importante: sin la clave de cifrado el servidor descarta tu posición y no se comparte. Es privado por defecto: solo tu círculo te ve, sin broadcast ni cercanía.',
    protocol: 'protocolo',
    // common
    needVault: 'Conéctate a tu identidad (id.dotrino.com) para firmar permisos.',
    standalone: 'Sin identidad: estás en modo demostración. Los permisos no se firman.',
    yes: 'Sí', no: 'No'
  },
  en: {
    appName: 'Here',
    tagline: 'Your location, encrypted, in private circles.',
    intro: 'OwnTracks configurator: build circles, grant your devices permission, and generate the config. OwnTracks runs on its own in the background; you do not need anything open here.',
    tabCircles: 'Circles',
    tabDevices: 'Devices',
    tabConfig: 'Generate config',
    circlesTitle: 'Your circles',
    circlesStoreError: 'Could not open your storage: changes to your circles are not being saved. Reload the page.',
    circleUnreadable: 'One circle could not be opened. It is still saved.',
    circlesUnreadable: '{n} circles could not be opened. They are still saved.',
    circlesEmpty: 'You have no circles yet. Create one to start.',
    newCircle: 'New circle',
    circleNamePlaceholder: 'Circle name (e.g. Family)',
    create: 'Create',
    members: 'Members',
    addFromContacts: 'Add from contacts',
    contactsTitle: 'Vault contacts',
    contactsEmpty: 'No contacts in your vault yet.',
    add: 'Add',
    remove: 'Remove',
    circleKey: 'Circle key',
    circleKeyHint: 'Only members know it. OwnTracks encrypts and decrypts with it; the server never sees your location.',
    regenKey: 'Regenerate key',
    devicesTitle: 'Devices',
    devicesIntro: 'Pair a phone or tablet: a device key is generated and your vault signs its permission to send and see location, with an expiry date and revocable whenever you want.',
    devicePermOk: 'can send and see location',
    devicePermNone: 'no signed permission (demo)',
    pairDevice: 'Pair device',
    deviceLabelPlaceholder: 'Device name (e.g. Ana’s phone)',
    tidPlaceholder: 'TID (2 letters)',
    tidHint: 'TID = short label (2 letters) that identifies this device on the OwnTracks map, e.g. initials (AP). Display only; the real identity comes from the device key.',
    selectCircle: 'Choose a circle',
    pair: 'Pair and sign permission',
    devicesEmpty: 'No paired devices.',
    scope: 'Permission',
    expires: 'Expires',
    revoke: 'Revoke',
    configTitle: 'OwnTracks config',
    configIntro: 'Scan this QR from OwnTracks (or import the .otrc file). It sets up the HTTP connection, credentials, and encryption key in one shot.',
    selectDevice: 'Choose a paired device',
    generate: 'Generate config',
    openOwnTracks: 'Open in OwnTracks',
    openOwnTracksHint: 'On the SAME phone: tap this and OwnTracks imports everything (including the encryption key). If it does not open, copy the link and paste it in your browser.',
    downloadOtrc: 'Download .otrc',
    copyPayload: 'Copy config link',
    copied: 'Copied',
    noConfigYet: 'Choose a device and generate the config to see the QR.',
    qrTooBig: 'This config does not fit in a QR code: it carries your full signed permission. On the same phone, tap "Open in OwnTracks"; on another one, download the .otrc file and import it in OwnTracks.',
    serverUrl: 'Server',
    username: 'Username (circle identifier)',
    passwordLabel: 'Password (it is the signed permission)',
    encKeyLabel: 'Encryption key',
    copy: 'Copy',
    encrypted: 'End-to-end encrypted',
    keyOwnerOnly: 'The circle key is only embedded in your own config. Other members receive it encrypted (each opens it with their own identity); it never travels in clear.',
    keyEmbedded: 'Circle key embedded (this is your device)',
    setupTitle: 'How to set up OwnTracks',
    setupIntro: 'OwnTracks is the free app that does the background tracking. You set it up once with this and it then runs on its own; “here” does not need to stay open.',
    setupGet: '1. Install OwnTracks',
    setupGetHint: 'iOS: App Store · Android: Google Play or F-Droid. Search for “OwnTracks”.',
    setupScan: '2. Open it → Settings → Configuration Management → Scan QR → scan the code above (or import the .otrc). Everything is set.',
    setupManualLead: 'Or by hand, in Settings → Connection:',
    setupRowMode: 'Mode', setupRowModeV: 'HTTP',
    setupRowUrl: 'URL', setupRowUrlV: 'the “Server” above',
    setupRowUser: 'Username', setupRowUserV: 'the circle identifier above',
    setupRowPass: 'Password', setupRowPassV: 'the device permission (it is in the QR)',
    setupRowKey: 'Encryption key', setupRowKeyV: 'the circle key (required)',
    setupClosed: 'Important: without the encryption key the server drops your position and it is not shared. Private by default: only your circle sees you, no broadcast or proximity.',
    protocol: 'protocol',
    needVault: 'Connect to your identity (id.dotrino.com) to sign permissions.',
    standalone: 'No identity: you are in demo mode. Permissions are not signed.',
    yes: 'Yes', no: 'No'
  }
}

// El idioma lo persiste <dotrino-topbar> en 'dotrino.lang' (clave compartida por
// todo el ecosistema: eliges idioma una vez y vale en todas las apps). Aquí solo
// LEEMOS esa clave para el primer render; el cambio llega por el evento
// 'dotrino-lang'. Por eso ya no existe saveLang().
const LANG_KEY = 'dotrino.lang'
const LEGACY_LANG_KEY = 'here:lang'

/** @returns {'es'|'en'} */
export function detectLang () {
  // Migración única de la preferencia vieja y propia de "here" (borrando la
  // clave para no volver a pisar la del ecosistema): quien ya había elegido
  // idioma no se ve reseteado por la migración al topbar.
  try {
    const legacy = localStorage.getItem(LEGACY_LANG_KEY)
    if (legacy === 'es' || legacy === 'en') {
      localStorage.setItem(LANG_KEY, legacy)
      localStorage.removeItem(LEGACY_LANG_KEY)
    }
  } catch (_) {}

  let saved = null
  try { saved = localStorage.getItem(LANG_KEY) } catch (_) {}
  if (saved === 'es' || saved === 'en') return saved
  return (navigator.language || 'es').toLowerCase().startsWith('en') ? 'en' : 'es'
}
