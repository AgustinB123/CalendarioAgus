import { requireAdmin } from '../_lib/auth.js'
import { sendPush, sendTelegram, sendWhatsapp } from '../_lib/channels.js'
import { handler, HttpError, json, readJson } from '../_lib/http.js'
import { getStore } from '../_lib/store.js'

export const POST = handler(async (request) => {
  requireAdmin(request)
  const { channel, message } = await readJson(request)
  const text = typeof message === 'string' ? message.trim() : ''
  if (!text || text.length > 200 || !['telegram', 'whatsapp', 'push'].includes(channel as string)) throw new HttpError(400, 'invalid')
  const store = getStore()
  if ((await store.hit('notify:test', 3600)) > 20) throw new HttpError(429, 'Demasiadas pruebas seguidas. Esperá un rato.')

  const result =
    channel === 'telegram' ? await sendTelegram(text)
    : channel === 'whatsapp' ? await sendWhatsapp(text)
    : await sendPush(store, text)
  return json({ message: result })
})
