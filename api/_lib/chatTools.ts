import type { Category, UserRole } from '../../src/types/index.js'

const text = (description: string) => ({ type: 'string', description })

function eventFields(categories: Category[]) {
  return {
    title: text('Título'),
    category: text(`Nombre visible de la categoría. Existentes: ${categories.map((c) => c.name).join(', ')}. Si la persona se equivoca al escribirla, usá la más parecida.`),
    date: text('Fecha de inicio YYYY-MM-DD'),
    startTime: text('HH:mm, 24 h'),
    endTime: text('HH:mm, 24 h'),
    allDay: { type: 'boolean' },
    location: text('Lugar'),
    notes: text('Notas'),
    recurrence: {
      type: 'object',
      properties: {
        type: { type: 'string', enum: ['none', 'daily', 'weekly', 'monthly', 'yearly', 'dateRange', 'specificDates'] },
        interval: { type: 'integer', description: 'Cada cuántos días, semanas, meses o años' },
        weekdays: { type: 'array', items: { type: 'integer' }, description: '0 = domingo … 6 = sábado' },
        until: text('Último día YYYY-MM-DD'),
        dates: { type: 'array', items: { type: 'string' }, description: 'Fechas adicionales para specificDates' },
      },
      required: ['type'],
    },
    reminder: {
      type: 'object',
      description: 'Avisos ADICIONALES (toda actividad de Admin ya avisa por Telegram 1 minuto antes, sin pedirlo). Para quitar los adicionales: before vacío.',
      properties: {
        before: {
          type: 'array',
          items: {
            type: 'object',
            properties: { amount: { type: 'integer', description: 'Cantidad, mayor a 0' }, unit: { type: 'string', enum: ['minutes', 'hours', 'days'] } },
            required: ['amount', 'unit'],
          },
        },
        channels: { type: 'array', items: { type: 'string', enum: ['push', 'telegram', 'whatsapp'] }, description: 'Por defecto telegram' },
      },
      required: ['before'],
    },
  }
}

const tool = (name: string, description: string, properties: object, required: string[]) => ({
  type: 'function',
  function: { name, description, parameters: { type: 'object', properties, required } },
})

/** Un invitado ni siquiera recibe las herramientas de edición y borrado. */
export function toolsFor(role: UserRole, categories: Category[]) {
  const fields = eventFields(categories)
  const tools = [
    tool('check_availability', 'Dice si un horario está disponible a cualquier hora del día y con qué actividad choca. Sin horario, lista el día.', { date: fields.date, startTime: fields.startTime, endTime: fields.endTime }, ['date']),
    tool('create_event', 'Prepara UNA actividad nueva. El sistema muestra el resumen y la guarda cuando la persona confirma.', fields, ['title', 'category', 'date']),
  ]
  tools.push(
    tool('create_task', 'Prepara una TAREA PENDIENTE: algo por hacer SIN horario fijo (con o sin fecha límite). Para algo con día y hora usá create_event. El sistema muestra el resumen y la guarda cuando la persona confirma.', {
      title: text('Qué hay que hacer, breve'),
      dueDate: text('Fecha límite YYYY-MM-DD (opcional). "Antes del 18 de agosto" = esa fecha.'),
      notes: text('Notas (opcional)'),
    }, ['title']),
    tool('complete_task', 'Prepara marcar una tarea pendiente como hecha (o volver a ponerla pendiente con completed false). Usá el taskId de la lista de TAREAS. Se confirma antes de guardar.', {
      taskId: text('id de la tarea existente'),
      completed: { type: 'boolean', description: 'true (por defecto) = hecha; false = volver a pendiente' },
    }, ['taskId']),
  )
  tools.splice(2, 0, tool('create_events_batch', 'Prepara VARIAS actividades nuevas de un mismo pedido. El sistema muestra un único resumen numerado.', {
    events: { type: 'array', items: { type: 'object', properties: fields, required: ['title', 'category', 'date'] } },
  }, ['events']))
  if (role === 'admin') {
    const eventId = text('id de la actividad existente')
    tools.push(
      tool('update_event', 'Prepara un cambio. Mandá solo los campos que cambian.', { eventId, ...fields }, ['eventId']),
      tool('create_category', 'Prepara una categoría nueva (el sistema le asigna un color libre). Usala junto con create_event si la persona pide una categoría que no existe; en ese create_event poné el mismo nombre en "category".', {
        name: text('Nombre de la categoría, hasta 30 caracteres'),
      }, ['name']),
      tool('edit_events_batch', 'Prepara VARIOS cambios (ediciones y borrados) de un mismo pedido, con una sola confirmación.', {
        changes: {
          type: 'array',
          items: {
            type: 'object',
            properties: { action: { type: 'string', enum: ['update', 'delete'] }, eventId, scope: { type: 'string', enum: ['day', 'week', 'series'] }, ...fields },
            required: ['action', 'eventId'],
          },
        },
      }, ['changes']),
      tool('delete_event', 'Prepara un borrado.', {
        eventId,
        scope: { type: 'string', enum: ['day', 'week', 'series'], description: 'Solo para actividades que se repiten' },
        date: text('Fecha de la ocurrencia YYYY-MM-DD'),
      }, ['eventId']),
    )
  }
  return tools
}
