import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { BannerTheme } from '../../data/banners'
import { api, ApiError } from '../../lib/api'
import { BannerImage } from '../ambience/BannerImage'
import { Sheet } from '../ui/Sheet'

interface AssistantPanelProps {
  theme: BannerTheme
  /** El bot guardó un cambio: hay que recargar la agenda. */
  onChanged: () => void
  onClose: () => void
}

interface Message {
  role: 'user' | 'assistant'
  content: string
  /** Los avisos de error no se envían como contexto. */
  failed?: boolean
}

const QUICK = ['¿Qué tengo libre hoy?', 'Buscar hueco de 2 hs', 'Agendar actividad', 'Agregar tarea pendiente']

function problem(error: unknown) {
  const status = error instanceof ApiError ? error.status : -1
  if (status === 0) return 'No hay conexión. Probá de nuevo.'
  if (status === 429) return 'Hay muchas consultas seguidas. Esperá un momento.'
  return 'No puedo responder en este momento. Probá más tarde.'
}

/** El rol lo determina el servidor a partir de la sesión; el chat no lo envía. */
export function AssistantPanel({ theme, onChanged, onClose }: AssistantPanelProps) {
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [waiting, setWaiting] = useState(false)
  /** Propuesta firmada por el servidor, a la espera de confirmación. */
  const [pending, setPending] = useState<string>()
  const endRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'nearest' })
  }, [messages, waiting])

  async function send(text: string) {
    const content = text.trim()
    if (!content || waiting) return
    const next: Message[] = [...messages, { role: 'user', content }]
    setMessages(next)
    setInput('')
    setWaiting(true)
    try {
      const context = next.filter((m) => !m.failed).slice(-8).map(({ role, content }) => ({ role, content }))
      const result = await api.chat(context, pending)
      setPending(result.pending)
      setMessages((m) => [...m, { role: 'assistant', content: result.reply }])
      if (result.mutated) onChanged()
    } catch (error) {
      // Pudo haberse guardado aunque la respuesta no llegara.
      onChanged()
      setMessages((m) => [...m, { role: 'assistant', content: problem(error), failed: true }])
    }
    setWaiting(false)
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    void send(input)
  }

  const bubble = 'fade-in w-fit max-w-[90%] rounded-2xl px-3 py-2 text-sm whitespace-pre-line wrap-break-word'

  return (
    <Sheet title="AgusBot" variant="drawer" onClose={onClose}
      background={<BannerImage key={theme} theme={theme} shape="tall" opacity={0.16} />}>
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto" aria-live="polite">
        <div className={`${bubble} bg-white/5`}>
          Hola, soy AgusBot. Preguntame por horarios libres o contame qué querés agendar o dejar como tarea pendiente. Antes de guardar te pido confirmación. Respondo con inteligencia artificial: puedo equivocarme.
        </div>
        {messages.map((m, i) => (
          <div key={i} className={`${bubble} ${m.role === 'user' ? 'ml-auto bg-amber-400/20' : 'bg-white/5'}`}>
            {m.content}
          </div>
        ))}
        {waiting && <div className={`${bubble} bg-white/5 text-zinc-400`}>Pensando…</div>}
        {pending && !waiting && (
          <div className="flex gap-2">
            <button type="button" className="btn btn-gold" onClick={() => void send('Dale')}>Confirmar</button>
            <button type="button" className="btn btn-ghost" onClick={() => {
              setPending(undefined)
              setMessages((m) => [...m, { role: 'assistant', content: 'Descartado, no guardé nada.' }])
            }}>Cancelar</button>
          </div>
        )}
        <div ref={endRef} />
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {QUICK.map((q) => <button key={q} type="button" className="btn btn-ghost" disabled={waiting} onClick={() => void send(q)}>{q}</button>)}
      </div>
      <form onSubmit={submit} className="mt-3 flex gap-2">
        <input className="input min-w-0 flex-1" value={input} maxLength={300} aria-label="Mensaje" placeholder="Escribí tu consulta…" onChange={(e) => setInput(e.target.value)} />
        <button type="submit" className="btn btn-gold" disabled={waiting}>Enviar</button>
      </form>
    </Sheet>
  )
}
