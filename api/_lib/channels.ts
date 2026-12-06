import { sendNotification } from 'web-push'
import { HttpError } from './http.js'
import type { Store } from './store.js'

/** Los mensajes de error son para mostrar tal cual: sin claves ni detalles internos. */
function env(label: string, ...names: string[]) {
  const values = names.map((n) => process.env[n])
  const missing = names.filter((_, i) => !values[i])
  if (missing.length) {
    console.error(`${label}: faltan variables ${missing.join(', ')}`)
    throw new HttpError(503, `${label} todavía no está configurado en el servidor.`)
  }
  return values as string[]
}

/** Las URL contienen secretos: no se registran ni se devuelven los errores originales. */
async function call(label: string, url: string, init?: RequestInit) {
  try {
    const response = await fetch(url, { ...init, signal: AbortSignal.timeout(12_000) })
    return { ok: response.ok, status: response.status, text: await response.text() }
  } catch {
    throw new HttpError(502, `No se pudo contactar a ${label}.`)
  }
}

export async function sendTelegram(message: string) {
  const [token, chatId] = env('Telegram', 'TELEGRAM_BOT_TOKEN', 'TELEGRAM_CHAT_ID')
  const result = await call('Telegram', `https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text: message }),
  })
  if (!result.ok) throw new HttpError(502, `Telegram rechazó el envío (${result.status}). Revisá el bot y el chat.`)
  return 'Mensaje enviado por Telegram.'
}

export async function sendWhatsapp(message: string) {
  const [phone, apikey] = env('WhatsApp', 'CALLMEBOT_PHONE', 'CALLMEBOT_API_KEY')
  const query = new URLSearchParams({ phone: phone!, text: message, apikey: apikey! })
  const result = await call('WhatsApp', `https://api.callmebot.com/whatsapp.php?${query}`)
  // CallMeBot puede responder 200 aun cuando falla.
  if (!result.ok || /error|invalid/i.test(result.text)) {
    throw new HttpError(502, 'CallMeBot rechazó el envío. Revisá el número y la clave.')
  }
  return 'Pedido enviado a WhatsApp. Puede tardar unos minutos.'
}

export function pushPublicKey() {
  return env('Push', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY')[0]!
}

export async function sendPush(store: Store, message: string) {
  const [publicKey, privateKey] = env('Push', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY')
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL
  const subject = process.env.VAPID_SUBJECT || (host ? `https://${host}` : 'mailto:avisos@example.com')
  const subscriptions = await store.listSubscriptions()
  if (!subscriptions.length) throw new HttpError(409, 'No hay dispositivos suscriptos.')

  const payload = JSON.stringify({ title: 'Agenda Agustín', body: message })
  let sent = 0
  await Promise.all(
    subscriptions.map(async (subscription) => {
      try {
        await sendNotification(subscription, payload, {
          vapidDetails: { subject, publicKey: publicKey!, privateKey: privateKey! },
          timeout: 10_000,
        })
        sent++
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode
        // El dispositivo canceló la suscripción.
        if (status === 404 || status === 410) await store.deleteSubscription(subscription.endpoint)
        else console.error(`Push: envío fallido (${status ?? 'sin respuesta'})`)
      }
    }),
  )
  if (!sent) throw new HttpError(502, 'No se pudo entregar la notificación.')
  return `Notificación enviada a ${sent} ${sent === 1 ? 'dispositivo' : 'dispositivos'}.`
}
