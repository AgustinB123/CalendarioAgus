import { api, ApiError } from './api'

const decodeKey = (base64url: string) =>
  Uint8Array.from(atob(base64url.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0))

/** Pide permiso y registra este dispositivo. Devuelve un mensaje si no se pudo. */
export async function subscribeToPush(): Promise<string | null> {
  if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
    return 'Este navegador no permite notificaciones. En iPhone, agregá la app a la pantalla de inicio.'
  }
  // El permiso se pide primero: Safari exige que sea inmediatamente después del toque.
  if ((await Notification.requestPermission()) !== 'granted') {
    return 'No hay permiso. Habilitá las notificaciones de este sitio en el navegador.'
  }
  const { publicKey } = await api.pushKey()
  await navigator.serviceWorker.register('/sw.js')
  const { pushManager } = await navigator.serviceWorker.ready
  const options = { userVisibleOnly: true, applicationServerKey: decodeKey(publicKey) }
  let subscription: PushSubscription
  try {
    subscription = await pushManager.subscribe(options)
  } catch {
    // Quedó una suscripción hecha con otra clave.
    await (await pushManager.getSubscription())?.unsubscribe()
    subscription = await pushManager.subscribe(options)
  }
  await api.subscribePush(subscription.toJSON())
  return null
}

/** Los errores de avisos traen un texto apto para mostrar. */
export function notificationError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 0) return 'No hay conexión.'
    if (error.status === 401) return 'La sesión de admin terminó. Volvé a ingresar.'
    if ([409, 429, 502, 503].includes(error.status) && error.code.includes(' ')) return error.code
  }
  return 'No se pudo completar el envío.'
}
