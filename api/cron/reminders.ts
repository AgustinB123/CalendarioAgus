import { createHash, timingSafeEqual } from 'node:crypto'
import { now } from '../../src/lib/dates.js'
import type { ISODate, ReminderChannel } from '../../src/types/index.js'
import { clientKey } from '../_lib/auth.js'
import { sendPush, sendTelegram, sendWhatsapp } from '../_lib/channels.js'
import { handler, HttpError, json } from '../_lib/http.js'
import { digestMessage, digestSlot } from '../_lib/digest.js'
import { dueReminders, reminderMessage } from '../_lib/reminders.js'
import { getStore, type Store } from '../_lib/store.js'

/** Tope por ejecución: ante un error de datos, no se inunda el celular. */
const MAX_PER_RUN = 20

const digest = (value: string) => createHash('sha256').update(value).digest()

/** Acepta `Authorization: Bearer …` (lo que envía Vercel Cron) o `?secret=…`. */
function provided(request: Request) {
  const header = request.headers.get('authorization')
  if (header?.startsWith('Bearer ')) return header.slice(7)
  return new URL(request.url).searchParams.get('secret') ?? ''
}

async function authorize(request: Request, store: Store) {
  const expected = process.env.CRON_SECRET
  // Sin un secreto largo configurado, el endpoint queda cerrado.
  if (!expected || expected.length < 16) throw new HttpError(503, 'unconfigured')
  const key = `cron-fail:${clientKey(request)}`
  if (!timingSafeEqual(digest(provided(request)), digest(expected))) {
    if ((await store.hit(key, 900)) > 10) throw new HttpError(429, 'too_many')
    throw new HttpError(401, 'unauthorized')
  }
}

const env = (...names: string[]) => names.every((n) => process.env[n])
const configured: Record<ReminderChannel, () => boolean> = {
  telegram: () => env('TELEGRAM_BOT_TOKEN', 'TELEGRAM_CHAT_ID'),
  whatsapp: () => env('CALLMEBOT_PHONE', 'CALLMEBOT_API_KEY'),
  push: () => env('VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY'),
}

/** Resumen de tareas y de lo que queda hoy: una sola vez por franja de 2 horas. */
async function sendDigest(store: Store, today: ISODate, minutes: number): Promise<'sent' | 'empty' | 'failed' | 'skipped'> {
  const slot = digestSlot({ date: today, minutes })
  if (!slot || !configured.telegram()) return 'skipped'
  // Se reserva la franja antes de enviar: el cron corre cada pocos minutos y no debe repetir.
  if (!(await store.claimReminder(slot, 'digest', 0))) return 'skipped'
  try {
    const message = digestMessage(await store.listTasks(), await store.listEvents(), today, minutes)
    if (!message) return 'empty'
    await sendTelegram(message)
    return 'sent'
  } catch {
    console.error('Resumen: falló el envío')
    // Se libera para reintentar en la próxima ejecución de la misma franja.
    await store.releaseReminder(slot, 'digest', 0)
    return 'failed'
  }
}

export const GET = handler(async (request) => {
  const store = getStore()
  await authorize(request, store)

  const { date: today, minutes } = now()
  const due = dueReminders(await store.listEvents(), today, minutes)
  let sent = 0
  let failed = 0
  let skipped = 0

  for (const item of due.slice(0, MAX_PER_RUN)) {
    const channels = item.channels.filter((c) => configured[c]())
    if (!channels.length) { skipped++; continue }
    // Se reserva antes de enviar, por actividad, ocurrencia y anticipación: ni dos ejecuciones
    // simultáneas ni el aviso fijo de 1 minuto se pisan con los adicionales.
    if (!(await store.claimReminder(item.event.id, item.occurrence, item.minutesBefore))) continue
    const message = reminderMessage(item, today)
    const results = await Promise.all(channels.map(async (channel) => {
      try {
        await (channel === 'telegram' ? sendTelegram(message) : channel === 'whatsapp' ? sendWhatsapp(message) : sendPush(store, message))
        return true
      } catch {
        console.error(`Recordatorio: falló el canal ${channel}`)
        return false
      }
    }))
    if (results.some(Boolean)) sent++
    else {
      // Ningún canal lo entregó: se libera para reintentar mientras siga en la ventana.
      await store.releaseReminder(item.event.id, item.occurrence, item.minutesBefore)
      failed++
    }
  }
  const digest = await sendDigest(store, today, minutes)
  await store.pruneReminders()
  return json({ due: due.length, sent, failed, skipped, digest })
})
