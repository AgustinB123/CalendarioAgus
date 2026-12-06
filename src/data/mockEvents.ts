import type { EventItem } from '../types/index.js'

/** Datos ficticios para desarrollo. */
export const mockEvents: EventItem[] = [
  // Sin recurrencia
  {
    id: 'dentist',
    reminder: { enabled: true, minutesBefore: [60], channels: ['push', 'whatsapp'] },
    title: 'Turno con el dentista',
    categoryId: 'personal',
    startDate: '2026-12-09',
    schedule: { allDay: false, startTime: '11:00', endTime: '12:00', endDayOffset: 0 },
    recurrence: { type: 'none' },
    allowOverlap: false,
    createdAt: '2026-12-01T10:00:00-03:00',
    createdByRole: 'admin',
  },
  // Días seguidos, todo el día
  {
    id: 'finals',
    title: 'Semana de finales',
    categoryId: 'work-study',
    startDate: '2026-12-14',
    schedule: { allDay: true, endDayOffset: 0 },
    recurrence: { type: 'dateRange', until: '2026-12-18' },
    allowOverlap: true,
    createdAt: '2026-12-01T10:00:00-03:00',
    createdByRole: 'admin',
  },
  // Días salteados: lunes, miércoles y viernes, con una fecha excluida
  {
    id: 'gym',
    title: 'Gimnasio',
    categoryId: 'sport',
    startDate: '2026-12-07',
    schedule: { allDay: false, startTime: '18:00', endTime: '19:30', endDayOffset: 0 },
    recurrence: { type: 'weekly', interval: 1, weekdays: [1, 3, 5], excludedDates: ['2026-12-25'] },
    allowOverlap: false,
    createdAt: '2026-12-01T10:00:00-03:00',
    createdByRole: 'admin',
  },
  // Semanal
  {
    id: 'team-meeting',
    title: 'Reunión de equipo',
    categoryId: 'work-study',
    startDate: '2026-12-08',
    schedule: { allDay: false, startTime: '09:00', endTime: '10:00', endDayOffset: 0 },
    recurrence: { type: 'weekly', interval: 1, weekdays: [2] },
    allowOverlap: false,
    createdAt: '2026-12-01T10:00:00-03:00',
    createdByRole: 'admin',
  },
  // Diaria
  {
    id: 'reading',
    title: 'Lectura',
    categoryId: 'personal',
    startDate: '2026-12-07',
    schedule: { allDay: false, startTime: '22:30', endTime: '23:00', endDayOffset: 0 },
    recurrence: { type: 'daily', interval: 1 },
    allowOverlap: false,
    createdAt: '2026-12-01T10:00:00-03:00',
    createdByRole: 'admin',
  },
  // Cada N días
  {
    id: 'running',
    title: 'Salir a correr',
    categoryId: 'sport',
    startDate: '2026-12-08',
    schedule: { allDay: false, startTime: '07:00', endTime: '07:45', endDayOffset: 0 },
    recurrence: { type: 'daily', interval: 2, until: '2026-12-30' },
    allowOverlap: false,
    createdAt: '2026-12-01T10:00:00-03:00',
    createdByRole: 'admin',
  },
  // Superposición: choca con Gimnasio el miércoles 9
  {
    id: 'project-call',
    title: 'Llamada de proyecto (opción a evaluar)',
    categoryId: 'projects',
    startDate: '2026-12-09',
    schedule: { allDay: false, startTime: '18:30', endTime: '19:30', endDayOffset: 0 },
    recurrence: { type: 'none' },
    allowOverlap: true,
    createdAt: '2026-12-01T10:00:00-03:00',
    createdByRole: 'guest',
  },
  // Cruza la medianoche
  {
    id: 'deploy-night',
    title: 'Noche de despliegue',
    categoryId: 'projects',
    startDate: '2026-12-12',
    schedule: { allDay: false, startTime: '23:00', endTime: '02:00', endDayOffset: 1 },
    recurrence: { type: 'none' },
    allowOverlap: false,
    createdAt: '2026-12-01T10:00:00-03:00',
    createdByRole: 'admin',
  },
  // Fechas sueltas
  {
    id: 'family',
    title: 'Almuerzo familiar',
    categoryId: 'personal',
    startDate: '2026-12-13',
    schedule: { allDay: false, startTime: '13:00', endTime: '15:00', endDayOffset: 0 },
    recurrence: { type: 'specificDates', dates: ['2026-12-24', '2026-12-31'] },
    allowOverlap: false,
    createdAt: '2026-12-01T10:00:00-03:00',
    createdByRole: 'admin',
  },
]
