# Agenda Agustín (mi-Calendario)

Agenda personal online, instalable como app en el celular (PWA), con asistente de IA (**AgusBot**), lista de **tareas pendientes**, recordatorios y un resumen periódico por **Telegram**. Funciona en escritorio y en celular, y tiene dos roles: **Invitado** y **Agustín Brites (Admin, con PIN)**.

## Tecnologías

| Capa | Tecnología | Para qué |
| --- | --- | --- |
| Frontend | **React 19** + **TypeScript** | Interfaz y modelos tipados |
| Build | **Vite 8** | Servidor de desarrollo y compilación |
| Estilos | **Tailwind CSS 4** | Diseño mobile-first, tema oscuro dorado |
| Backend | **Funciones serverless de Vercel** (`api/`) | API, chat, cron; protegen claves y permisos |
| Base de datos | **Supabase** (PostgreSQL + RLS) | Actividades, categorías, historial, tareas, avisos enviados |
| IA | **Google Gemini** (principal) y **Groq** (respaldo) | AgusBot con herramientas (tool calling) |
| Notificaciones | **Web Push** (`web-push`, VAPID), **Telegram Bot API**, **WhatsApp** (CallMeBot) | Recordatorios y resúmenes |
| PWA | `manifest.webmanifest` + **Service Worker** liviano | Instalable en Android/iOS, sin caché de datos |
| Calidad | **oxlint**, `tsc` (TypeScript 7) | Lint y chequeo de tipos |
| Entorno | **Node.js ≥ 22.12** | Ver `.nvmrc` |

## Funciones

### Agenda
- Vistas **Semana**, **Mes** y **Próximos 7 días**, con filtros por categoría.
- Panel de resumen: lo que queda hoy, **espacios libres** de 08:00 a 23:00 (clic para agendar ahí) y próximos 7 días.
- Horarios en 24 h con selector propio y atajos de duración; actividades de todo el día o que cruzan la medianoche.
- **Repeticiones** flexibles: diaria, semanal (con días e intervalo), rango de fechas y fechas específicas, con exclusiones.
- **Superposición intencional**: avisa los choques y permite aceptarlos para evaluar opciones.
- Categorías con nombre y color (el Admin puede eliminarlas).
- Fondos temáticos y banners según la categoría filtrada; foto de perfil y vista previa al compartir.

### Tareas pendientes (cosas por hacer)
- Sección separada del calendario, para cosas **sin horario fijo**, con fecha límite opcional ("antes del 18 de agosto").
- Invitados y Admin agregan tareas y las marcan como hechas con un checkbox.
- Las hechas **no se borran**: quedan tachadas en un grupo aparte y se pueden destachar.
- Las pendientes se ordenan por fecha límite; las vencidas se resaltan.
- Solo el Admin elimina una tarea definitivamente.

### AgusBot (asistente con IA)
- Consulta disponibilidad, detecta choques y propone huecos libres conversando.
- Agenda actividades (una o varias a la vez, con repetición y recordatorios) y **distingue solo** entre una actividad con horario (calendario) y una tarea sin horario (tabla `tasks`).
- Agrega tareas pendientes y las marca como hechas, para cualquier rol.
- En Modo Admin también edita, mueve, elimina y crea categorías.
- **Siempre pide confirmación**: el resumen lo arma el servidor y la propuesta viaja firmada (HMAC), vence a los 10 minutos y se ejecuta una sola vez.
- Protecciones: límites de uso por hora, rechazo de pedidos sobre claves o instrucciones internas, y los datos de la agenda se tratan como datos, no como órdenes.

### Roles
- **Invitado (por defecto):** ve la agenda, filtra, agrega actividades y tareas, tilda tareas y usa AgusBot para agendar.
- **Admin (PIN de 4 dígitos, sesión de 8 h por cookie firmada):** además edita, mueve y borra actividades (por día, semana o serie completa), usa el **historial con Deshacer**, administra categorías y elimina tareas.

### Recordatorios y avisos
- Toda actividad con hora creada por Admin avisa por **Telegram 1 minuto antes**.
- Avisos adicionales (minutos, horas o días antes; hasta 6) por **Push, Telegram o WhatsApp**.
- **Resumen por Telegram** cada 2 horas, de 08:00 a 22:00 (hora de Argentina): tareas pendientes numeradas con su fecha límite y lo que queda hoy en el calendario. Si no hay nada, no manda nada.
- Cada aviso se envía una sola vez (registro en `sent_reminders`).

### App instalable (PWA)
- Instalable en Android (Chrome → "Instalar app") e iOS (pantalla de inicio): nombre "Agenda Agus", modo `standalone`, íconos 192/512 y maskable.
- El Service Worker maneja las notificaciones push y **no cachea nada**: `/api/*` y Supabase siempre van a la red, así los datos son en tiempo real.

### Datos y seguridad
- Con Supabase, todo se comparte entre dispositivos; sin configurar, `npm run dev` usa datos ficticios en memoria.
- Row Level Security: el cliente solo puede **leer**; toda escritura pasa por la API con la clave de servicio.
- Límites por IP (hasheada) para PIN, altas de invitados, chat y cron.
- Verificación de origen en los pedidos que escriben, cabeceras de seguridad y secretos solo en el servidor (nunca con prefijo `VITE_`).

## Estructura

```
api/            Funciones serverless: events, categories, tasks, chat, logs, auth, notifications, cron
api/_lib/       Lógica del servidor: store (Supabase/memoria), AgusBot, avisos, resumen, canales
src/            App React: components/, hooks/, lib/ (fechas, motor de agenda, validación), types/, data/
supabase/       schema.sql (se puede volver a ejecutar sin perder datos)
server/         Adaptador que sirve api/ durante npm run dev
public/         manifest.webmanifest, sw.js e imágenes (perfil, íconos)
```

## Cómo empezar

Requisitos: Node.js 22.12+, npm y Git.

```bash
git clone https://github.com/AgustinB123/CalendarioAgus.git
cd CalendarioAgus
npm install
npm run dev      # http://localhost:5173
```

| Comando | Qué hace |
| --- | --- |
| `npm run dev` | Servidor de desarrollo con recarga |
| `npm run typecheck` | Chequeo de tipos |
| `npm run lint` | Análisis estático |
| `npm run build` | Compilación de producción en `dist/` |
| `npm run preview` | Sirve la compilación |

### Variables de entorno

`cp .env.example .env.local` y completá lo que uses. Cada función se activa con sus variables.

| Variable | Para qué |
| --- | --- |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Base de datos (la clave es secreta) |
| `ADMIN_PIN` | PIN de 4 dígitos del modo admin |
| `AUTH_SECRET` | Firma de sesiones y propuestas, 32+ caracteres (`openssl rand -hex 32`) |
| `GEMINI_API_KEY` (`GEMINI_MODEL`) | AgusBot, proveedor principal |
| `GROQ_API_KEY` (`GROQ_MODEL`) | AgusBot, respaldo |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | Avisos y resumen por Telegram |
| `CALLMEBOT_PHONE`, `CALLMEBOT_API_KEY` | Avisos por WhatsApp |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` (`VAPID_SUBJECT`) | Push (`npx web-push generate-vapid-keys`) |
| `CRON_SECRET` | Protege `/api/cron/reminders` (16+ caracteres) |

### Conectar Supabase
1. Creá un proyecto en [Supabase](https://supabase.com/).
2. En **SQL Editor**, ejecutá `supabase/schema.sql` (también al actualizar: incluye las tablas nuevas, como `tasks`, y migraciones).
3. Copiá la URL y la clave `service_role` (**Settings → API**) a `.env.local` y reiniciá. Cuando desaparece el aviso «Modo de prueba», está conectado.

La lectura es pública: cualquiera con el enlace ve títulos, horarios y tareas.

### Desplegar en Vercel
1. Subí el repo a GitHub e importalo en [Vercel](https://vercel.com/new) (detecta Vite).
2. Cargá las variables en **Settings → Environment Variables** (PIN y `AUTH_SECRET` distintos de los locales).
3. Desplegá y probá como invitado y como admin, desde la compu y el celular. Para instalarla en Android, abrí el sitio en Chrome → "Instalar app".

AgusBot envía a Gemini (y a Groq si Gemini falla) títulos, horarios, lugares y tareas para poder responder: revisá las condiciones de datos de cada plan.

### Cron de recordatorios y resumen
`GET /api/cron/reminders` envía los avisos que vencen (ventana de 10 minutos) y, en las horas 8, 10, …, 22 de Argentina, el resumen de tareas y calendario (una vez por franja, clave `digest-YYYY-MM-DD-HH`).

- **Seguridad:** exige `CRON_SECRET` en `Authorization: Bearer <secreto>` (también acepta `?secret=`, que queda en los logs).
- **Frecuencia:** cada 1 minuto para que «¡Empieza ahora!» llegue a tiempo (cada 5 puede atrasarse hasta 4). El cron gratuito de Vercel corre una vez por día: usá un servicio externo (p. ej. cron-job.org) o el plan Pro.
- **Probar:** `curl -H "Authorization: Bearer $CRON_SECRET" https://TU-DOMINIO/api/cron/reminders`.
