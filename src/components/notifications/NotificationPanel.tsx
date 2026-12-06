import { useState } from 'react'
import { api } from '../../lib/api'
import { notificationError, subscribeToPush } from '../../lib/notifications'
import type { ReminderChannel } from '../../types'
import { Sheet } from '../ui/Sheet'
import { ChannelCard, type TestResult } from './ChannelCard'

const CHANNELS: [ReminderChannel, string, string][] = [
  ['telegram', 'Telegram (Bot)', 'Probar Telegram ahora'],
  ['whatsapp', 'WhatsApp (CallMeBot)', 'Probar WhatsApp ahora'],
  ['push', 'Push (navegador / PWA)', 'Probar Push ahora'],
]

async function test(channel: ReminderChannel, message: string): Promise<TestResult> {
  try {
    if (channel === 'push') {
      const problem = await subscribeToPush()
      if (problem) return { ok: false, text: problem }
    }
    return { ok: true, text: (await api.testNotification(channel, message)).message }
  } catch (error) {
    return { ok: false, text: notificationError(error) }
  }
}

export function NotificationPanel({ onClose }: { onClose: () => void }) {
  const [message, setMessage] = useState('Prueba desde Agenda Agustín')
  const text = message.trim()
  const empty = text.length === 0

  return (
    <Sheet title="Configurar y probar avisos" onClose={onClose}>
      <div className="space-y-3">
        <label className="field">Mensaje de prueba
          <input className="input" value={message} maxLength={200} onChange={(e) => setMessage(e.target.value)} />
        </label>
        {empty && <p className="text-sm text-yellow-200">Escribí un mensaje para probar.</p>}
        {CHANNELS.map(([channel, title, action]) => (
          <ChannelCard key={channel} title={title} action={action} disabled={empty} onTest={() => test(channel, text)} />
        ))}
      </div>
    </Sheet>
  )
}
