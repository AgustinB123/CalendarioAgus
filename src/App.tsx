import { useCallback, useState } from 'react'
import { AgendaView } from './components/agenda/AgendaView'
import { SummaryPanel } from './components/agenda/SummaryPanel'
import type { AgendaContext } from './components/agenda/types'
import { AssistantPanel } from './components/assistant/AssistantPanel'
import { TasksPanel } from './components/tasks/TasksPanel'
import { PinModal } from './components/auth/PinModal'
import { DeleteScopeSheet } from './components/events/DeleteScopeSheet'
import { EventForm } from './components/events/EventForm'
import { BackgroundAmbience } from './components/ambience/BackgroundAmbience'
import { CategoryManager } from './components/categories/CategoryManager'
import { CategoryFilter } from './components/filters/CategoryFilter'
import { HistoryPanel } from './components/history/HistoryPanel'
import { Header } from './components/layout/Header'
import { NotificationPanel } from './components/notifications/NotificationPanel'
import { AppSkeleton } from './components/skeletons/AppSkeleton'
import { Banner, LoadError } from './components/status/Notices'
import { useAgenda } from './hooks/useAgenda'
import { useBannerTheme } from './hooks/useBannerTheme'
import { useInitialLoading } from './hooks/useInitialLoading'
import { now } from './lib/dates'
import type { Draft } from './lib/eventForm'
import type { EventItem, ISODate } from './types'

interface Editing {
  draft: Draft
  event?: EventItem
}

export default function App() {
  const minimumElapsed = !useInitialLoading()
  // El rol sale de la sesión del servidor; ocultar botones es solo interfaz.
  const agenda = useAgenda()
  const { data, role } = agenda
  const [historyOpen, setHistoryOpen] = useState(false)
  const [deleting, setDeleting] = useState<{ event: EventItem; date: ISODate } | null>(null)
  const [managerOpen, setManagerOpen] = useState(false)
  const [pinOpen, setPinOpen] = useState(false)
  const [selectedCategoryId, setCategoryId] = useState<string | null>(null)
  const [editing, setEditing] = useState<Editing | null>(null)
  const [chatOpen, setChatOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)

  const categories = data?.categories ?? []
  const categoryId = categories.some((c) => c.id === selectedCategoryId) ? selectedCategoryId : null
  const theme = useBannerTheme(categoryId)

  const { refresh } = agenda
  const grantAdmin = useCallback(() => {
    setPinOpen(false)
    void refresh()
  }, [refresh])

  if (!data && agenda.loadError && minimumElapsed) return <LoadError message={agenda.loadError} onRetry={() => void refresh()} />
  if (!data || !minimumElapsed) return <AppSkeleton categoryCount={data?.categories.length ?? 4} />

  const { events } = data
  const today = now().date

  async function save(event: EventItem) {
    const problem = await agenda.save(event, !events.some((e) => e.id === event.id))
    if (!problem) setEditing(null)
    return problem
  }

  const ctx: AgendaContext = {
    events,
    categories,
    categoryId,
    role,
    today,
    theme,
    onCreate: (draft) => setEditing({ draft }),
    onEdit: (event) => role === 'admin' && setEditing({ event, draft: { date: event.startDate } }),
    onDelete: (event, date) => {
      if (role !== 'admin') return
      if (event.recurrence.type === 'none') void agenda.remove(event.id, 'series', date)
      else setDeleting({ event, date })
    },
  }

  return (
    <>
      <BackgroundAmbience theme={theme} />
      <Header role={role} onRequestAdmin={() => setPinOpen(true)} onExitAdmin={() => void agenda.logout()}
        onOpenNotifications={() => setNotificationsOpen(true)} onOpenHistory={() => setHistoryOpen(true)} />
      <main className="fade-in mx-auto max-w-7xl space-y-4 p-4 pb-24">
        {data.demo && <Banner message="Modo de prueba: los cambios no quedan guardados." />}
        {agenda.loadError && <Banner message={`${agenda.loadError} Se muestran los últimos datos.`} />}
        {agenda.actionError && <Banner message={agenda.actionError} onDismiss={agenda.dismissError} />}
        <CategoryFilter categories={categories} selectedId={categoryId} onSelect={setCategoryId}
          onManage={role === 'admin' ? () => setManagerOpen(true) : undefined} />
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <details className="panel lg:hidden">
            <summary className="min-h-6 cursor-pointer font-semibold">Resumen: hoy y próximos 7 días</summary>
            <div className="mt-3"><SummaryPanel ctx={ctx} /></div>
          </details>
          <div className="min-w-0 space-y-4">
            <AgendaView ctx={ctx} />
            <TasksPanel tasks={data.tasks} today={today} isAdmin={role === 'admin'} onAdd={agenda.addTask}
              onToggle={agenda.setTaskCompleted} onDelete={(id) => void agenda.removeTask(id)} />
          </div>
          <aside className="panel hidden lg:block" aria-label="Resumen"><SummaryPanel ctx={ctx} /></aside>
        </div>
      </main>

      <button type="button" onClick={() => setChatOpen(true)}
        className="btn btn-gold fixed right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-10 min-h-14 shadow-[0_0_24px] shadow-amber-500/50">
        ✦ AgusBot
      </button>

      {chatOpen && (
        <AssistantPanel theme={theme} onClose={() => setChatOpen(false)}
          onChanged={() => void agenda.refresh()} />
      )}
      {editing && (
        <EventForm event={editing.event} draft={editing.draft} events={events} categories={categories} onCreateCategory={agenda.createCategory}
          role={role} onSave={save} onClose={() => setEditing(null)} />
      )}
      {notificationsOpen && role === 'admin' && <NotificationPanel onClose={() => setNotificationsOpen(false)} />}
      {managerOpen && role === 'admin' && (
        <CategoryManager categories={categories} events={events} onClose={() => setManagerOpen(false)}
          onDelete={(id) => void agenda.removeCategory(id)} />
      )}
      {deleting && role === 'admin' && (
        <DeleteScopeSheet event={deleting.event} date={deleting.date} onClose={() => setDeleting(null)}
          onDelete={(scope) => {
            void agenda.remove(deleting.event.id, scope, deleting.date)
            setDeleting(null)
          }} />
      )}
      {historyOpen && role === 'admin' && (
        <HistoryPanel history={data.history} categories={categories} onClose={() => setHistoryOpen(false)}
          onUndo={(logId) => void agenda.undo(logId)} />
      )}
      {pinOpen && <PinModal onClose={() => setPinOpen(false)} onSuccess={grantAdmin} />}
    </>
  )
}
