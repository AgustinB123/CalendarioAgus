import { useState } from 'react'
import { api } from '../../lib/api'
import { notificationError, subscribeToPush } from '../../lib/notifications'
import type { ReminderChannel } from '../../types'
import { Sheet } from '../ui/Sheet'
import { ChannelCard } from './ChannelCard'

const CHANNELS: [ReminderChannel, string][] = [
  ['push', 'Push (navegador / PWA)'],
  ['telegram', 'Telegram (Bot)'],
  ['whatsapp', 'WhatsApp (CallMeBot)'],
]

async function test(channel: ReminderChannel, message: string) {
  try {
    if (channel === 'push') {
      const problem = await subscribeToPush()
      if (problem) return problem
    }
    return (await api.testNotification(channel, message)).message
  } catch (error) {
    return notificationError(error)
  }
}

export function NotificationPanel({ onClose }: { onClose: () => void }) {
  const [message, setMessage] = useState('Prueba de aviso desde Agenda Agustín')
  const text = message.trim()
  const empty = text.length === 0

  return (
    <Sheet title="Configurar y probar avisos" onClose={onClose}>
      <div className="space-y-3">
        <label className="field">Mensaje de prueba
          <input className="input" value={message} maxLength={200} onChange={(e) => setMessage(e.target.value)} />
        </label>
        {empty && <p className="text-sm text-yellow-200">Escribí un mensaje para probar.</p>}
        {CHANNELS.map(([channel, title]) => (
          <ChannelCard key={channel} title={title} disabled={empty} onTest={() => test(channel, text)} />
        ))}
      </div>
    </Sheet>
  )
}
