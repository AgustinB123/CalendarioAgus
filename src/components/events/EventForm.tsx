import { useState, type FormEvent } from 'react'
import { formatDate, toTime, weekdayOf } from '../../lib/dates'
import { initialValues, toEvent, validate, type Draft, type FormValues } from '../../lib/eventForm'
import { findConflicts } from '../../lib/scheduleEngine'
import type { Category, EventItem, ISODate, UserRole } from '../../types'
import { CategorySelect } from '../categories/CategorySelect'
import { ReminderFields } from '../reminders/ReminderFields'
import { Sheet } from '../ui/Sheet'
import { RecurrenceFields } from './RecurrenceFields'
import { TimeRangeFields } from './TimeRangeFields'

interface EventFormProps {
  event?: EventItem
  draft: Draft
  events: EventItem[]
  categories: Category[]
  onCreateCategory: (data: Omit<Category, 'id'>) => Promise<Category | null>
  role: UserRole
  /** Devuelve el mensaje de error, o `null` si se guardó. */
  onSave: (event: EventItem) => Promise<string | null>
  onClose: () => void
}

export function EventForm({ event, draft, events, categories, onCreateCategory, role, onSave, onClose }: EventFormProps) {
  const [values, setValues] = useState(() => initialValues(event, draft, categories[0]?.id ?? ''))
  const [submitted, setSubmitted] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const set = <K extends keyof FormValues>(key: K, value: FormValues[K]) => setValues((v) => ({ ...v, [key]: value }))

  const error = validate(values)
  // El aviso de choque aparece aunque todavía falte el título.
  const probe = { ...values, title: values.title.trim() || 'x' }
  const conflicts = validate(probe) ? [] : findConflicts(toEvent(probe, role, event), events)
  const blocked = conflicts.length > 0 && !values.allowOverlap
  const change = (changes: Partial<FormValues>) => setValues((v) => ({ ...v, ...changes }))

  /** Si no se tocaron los días, siguen a la fecha de inicio. */
  function changeDate(date: ISODate | '') {
    setValues((v) => {
      const untouched = v.date && v.weekdays.length === 1 && v.weekdays[0] === weekdayOf(v.date)
      return { ...v, date, weekdays: date && untouched ? [weekdayOf(date)] : v.weekdays }
    })
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setSubmitted(true)
    if (error || blocked || saving) return
    setSaving(true)
    setSaveError(null)
    // Si falla, el formulario queda abierto con lo escrito.
    const problem = await onSave(toEvent(values, role, event))
    setSaveError(problem)
    setSaving(false)
  }

  return (
    <Sheet
      title={event ? 'Editar actividad' : 'Nueva actividad'}
      onClose={onClose}
      footer={
        <>
          {saveError && <p role="alert" className="mb-2 text-sm text-red-400">{saveError}</p>}
          {submitted && error && <p role="alert" className="mb-2 text-sm text-red-400">{error}</p>}
          {blocked && <p className="mb-2 text-sm text-yellow-200">Hay superposición: activá el permiso para guardar.</p>}
          <div className="grid grid-cols-2 gap-3">
            <button type="button" className="btn btn-ghost" onClick={onClose}>Cancelar</button>
            <button type="submit" form="event-form" className="btn btn-gold" disabled={blocked || saving}>{saving ? 'Guardando…' : 'Guardar'}</button>
          </div>
        </>
      }
    >
      <form id="event-form" onSubmit={submit} noValidate className="space-y-4">
        {event && event.recurrence.type !== 'none' && (
          <p className="text-sm text-amber-300">Los cambios se aplican a toda la serie.</p>
        )}
        <label className="field">Título
          <input className="input" value={values.title} maxLength={80} onChange={(e) => set('title', e.target.value)} />
        </label>
        <CategorySelect categories={categories} value={values.categoryId}
          onChange={(id) => set('categoryId', id)} onCreate={onCreateCategory} />
        <label className="field">Fecha de inicio
          <input type="date" className="input" value={values.date} onChange={(e) => changeDate(e.target.value as ISODate)} />
        </label>
        <label className="flex min-h-10 items-center gap-2 text-sm">
          <input type="checkbox" className="size-4 accent-amber-400" checked={values.allDay} onChange={(e) => set('allDay', e.target.checked)} />
          Todo el día
        </label>
        {!values.allDay && <TimeRangeFields values={values} onChange={change} />}
        <RecurrenceFields values={values} onChange={change} hasSpecificDates={event?.recurrence.type === 'specificDates'} />
        <label className="flex min-h-10 items-center justify-between gap-3 text-sm">
          Permitir superposición (evaluando / conflicto)
          <input type="checkbox" role="switch" className="switch" checked={values.allowOverlap} onChange={(e) => set('allowOverlap', e.target.checked)} />
        </label>
        {conflicts.length > 0 && (
          <div role="alert" className="fade-in rounded-lg border border-amber-400/50 bg-amber-400/10 p-3 text-sm text-amber-200">
            <p className="font-medium">Se superpone con otras actividades:</p>
            <ul className="mt-1 space-y-0.5">
              {conflicts.slice(0, 3).map((c, i) => (
                <li key={i}>{formatDate(c.date, { day: 'numeric', month: 'short' })} · {c.title} ({toTime(c.start)}–{toTime(c.end)})</li>
              ))}
            </ul>
            {conflicts.length > 3 && <p>y {conflicts.length - 3} coincidencias más.</p>}
          </div>
        )}
        <ReminderFields values={values} onChange={change} isAdmin={role === 'admin'} />
      </form>
    </Sheet>
  )
}
