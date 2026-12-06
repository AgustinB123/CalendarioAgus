# mi-Calendario

Agenda virtual personal online con el asistente **AgusBot** (IA con **Groq**), recordatorios por **Push/PWA, Telegram y WhatsApp**, soporte de recurrencias flexibles, superposición intencional de actividades para evaluar opciones o conflictos, vista dual (**Calendario + Lista del día**), categorías con color, historial/deshacer y control de roles (**Invitado** vs. **Agustín Brites** con PIN).

## Web y Mobile

Diseñada para abrirse y verse excelente tanto en **escritorio** (calendario principal y panel lateral de resumen y espacios libres) como en **celular** (mobile-first, táctil y sin scroll horizontal).

## Funciones actuales

- Foto de perfil, vista previa al compartir y fondos temáticos según la categoría filtrada.
- Horarios en formato 24 h, con selector propio y atajos de duración.
- Vistas **Semana**, **Mes** y **Próximos 7 días**, con filtros por categoría.
- Repeticiones, aviso de superposiciones y espacios libres de 08:00 a 23:00.
- Alta de actividades; edición y borrado solo en modo admin.
- Borrado de series por día, por semana o completo, con historial y **Deshacer** (modo admin).
- Categorías propias con nombre y color; el modo admin puede eliminarlas. Se guardan en el navegador (cada dispositivo tiene las suyas).
- **AgusBot**, asistente con IA (Groq): consulta disponibilidad y agenda conversando; en Modo Admin también edita, elimina y crea categorías nuevas. Siempre pide confirmación antes de guardar.
- Recordatorios: toda actividad de Admin con hora avisa por Telegram 1 minuto antes, y se pueden sumar varios avisos (minutos, horas o días antes) por Push, Telegram o WhatsApp, desde el formulario o pidiéndoselo a AgusBot.

Con Supabase configurado, actividades, categorías e historial se comparten entre dispositivos. Sin configurar, `npm run dev` usa datos ficticios en memoria.

## Cómo inicializar el proyecto

### Requisitos

- [Node.js](https://nodejs.org/) 22.12 o superior (el repo incluye `.nvmrc`).
- npm y Git.

### Primera vez

```bash
git clone https://github.com/AgustinB123/CalendarioAgus.git
cd CalendarioAgus
nvm install   # opcional, si usás nvm
nvm use       # opcional, si usás nvm
npm install
npm run dev
```

La app queda disponible en la dirección que muestra la terminal (por defecto, http://localhost:5173). Para detenerla, `Ctrl + C`.

### Comandos

| Comando | Qué hace |
| --- | --- |
| `npm run dev` | Servidor de desarrollo con recarga automática |
| `npm run typecheck` | Chequeo de tipos |
| `npm run lint` | Análisis estático del código |
| `npm run build` | Compilación de producción en `dist/` |
| `npm run preview` | Sirve la compilación de producción |

### Estructura actual

- `src/types/`: modelos en TypeScript.
- `src/data/`: categorías y eventos ficticios.
- `src/components/`: cabecera, acceso, filtros, agenda, formulario y asistente.
- `src/lib/`: fechas, motor de agenda y asistente simulado.
- `api/`: funciones serverless (Vercel).
- `supabase/`: esquema SQL.
- `server/`: adaptador que sirve `api/` en desarrollo.
- `public/images/profile/`: fotos personales.

### Variables de entorno

```bash
cp .env.example .env.local
```

| Variable | Para qué |
| --- | --- |
| `SUPABASE_URL` | Dirección del proyecto de Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Clave secreta; solo en el servidor |
| `ADMIN_PIN` | PIN de 4 dígitos del modo admin |
| `AUTH_SECRET` | Firma de sesiones, 32 caracteres o más (`openssl rand -hex 32`) |

| `GEMINI_API_KEY` | AgusBot (proveedor principal). `GEMINI_MODEL` es opcional |
| `GROQ_API_KEY` | AgusBot (respaldo si Gemini falla o llega al límite). `GROQ_MODEL` es opcional |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | Avisos por Telegram |
| `CALLMEBOT_PHONE`, `CALLMEBOT_API_KEY` | Avisos por WhatsApp |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Notificaciones Push (`npx web-push generate-vapid-keys`) |
| `CRON_SECRET` | Recordatorios automáticos (16+ caracteres: `openssl rand -hex 24`) |

Cada función se activa con sus variables; las demás pueden faltar. Git ignora `.env.local`. Nunca se usan con el prefijo `VITE_`.

### Conectar Supabase

1. Creá un proyecto en [Supabase](https://supabase.com/).
2. En **SQL Editor**, pegá y ejecutá `supabase/schema.sql`.
3. Copiá la URL y la clave `service_role` (**Settings → API**) a `.env.local`.
4. Reiniciá `npm run dev`. Cuando desaparece el aviso «Modo de prueba», ya está conectado.

La agenda arranca vacía, con las cuatro categorías base. **La lectura es pública:** cualquiera con el enlace ve títulos y horarios.

## Desplegar en Vercel

1. Subí el repositorio a GitHub e importalo en [Vercel](https://vercel.com/new) (detecta Vite solo).
2. En **Settings → Environment Variables**, cargá las variables de la tabla. Usá un PIN y un `AUTH_SECRET` distintos de los locales.
3. Desplegá y probá en modo invitado y admin, desde la compu y el celular.

AgusBot envía a Google Gemini (y a Groq, si Gemini falla) los títulos, horarios y lugares de la agenda para poder responder. Revisá las condiciones de uso de datos de cada plan.

## Recordatorios automáticos

`GET /api/cron/reminders` revisa las actividades y manda los avisos que vencen en los últimos 10 minutos: el aviso fijo de 1 minuto antes (Telegram) y los adicionales de cada actividad por los canales elegidos que estén configurados. Cada aviso se envía una sola vez: queda registrado en la tabla `sent_reminders` por actividad, ocurrencia y anticipación. Si ya tenías esa tabla, volvé a ejecutar `supabase/schema.sql` (incluye la migración).

- **Seguridad:** exige `CRON_SECRET`. Enviá `Authorization: Bearer <secreto>`; también acepta `?secret=`, pero así queda en los registros del servidor. Sin el secreto configurado, el endpoint no funciona.
- **Quién avisa:** solo las actividades creadas o editadas por Admin, para que un invitado no pueda mandarte mensajes. Las de todo el día no avisan.
- **Frecuencia:** conviene llamarlo **cada minuto** para que el aviso de «¡Empieza ahora!» llegue a tiempo; con cada 5 minutos puede atrasarse hasta 4. El cron de Vercel en el plan gratuito solo corre una vez por día, así que usá un servicio externo gratuito (por ejemplo cron-job.org, con el header `Authorization`) o el plan Pro de Vercel.
- Probarlo a mano: `curl -H "Authorization: Bearer $CRON_SECRET" https://TU-DOMINIO/api/cron/reminders` devuelve cuántos avisos vencían, se enviaron, fallaron u omitieron.

## Stack y arquitectura

- **Frontend:** React + TypeScript + Vite + Tailwind CSS (mobile-first, sin scroll horizontal).
- **Backend / API Routes:** Endpoints serverless en **Vercel** (`/api/chat`, `/api/events`, `/api/auth/verify-pin`, `/api/logs/undo`) para mantener protegidas las claves y secretos.
- **Base de datos:** **Supabase** (PostgreSQL) en etapas posteriores, tras validar primero el frontend y el flujo de datos.
- **IA:** **Groq** para consultar disponibilidad, detectar choques de horarios, proponer huecos libres, clasificar actividades por categoría y respetar permisos según el rol activo.

## Reglas de roles y permisos

- **Modo Invitado (por defecto):**
  - Puede ver la agenda completa y filtrar por categorías.
  - Puede agregar actividades nuevas (y consultar si hay disponibilidad o superposiciones).
  - **No** puede editar ni borrar actividades existentes.
- **Modo Admin ("Soy Agustín Brites" + PIN):**
  - Habilita editar, mover y eliminar actividades.
  - Habilita revisar el historial de cambios y usar **Deshacer**.

## Plan de realización por etapas

### Etapa 1: Repo, entorno y base del proyecto

- Configurar el proyecto con **React + TypeScript + Vite + Tailwind CSS** en VS Code.
- Crear `CLAUDE.md` con las reglas de diseño, roles, recurrencias y superposiciones.
- Definir los tipos en TypeScript (`Category`, `EventItem`, `RecurrenceConfig`, `HistoryLog`, `UserRole`).
- Preparar datos mock iniciales con recurrencias (días seguidos, días salteados, semanal/diaria) y casos de superposición.

### Etapa 2: Cabecera, roles y filtros de categorías

- Implementar barra superior con estado actual (_Invitado_ / _Agustín Brites_), modal de acceso con PIN y botón para compartir enlace.
- Agregar filtros rápidos por categoría con color (_Todas_, _Trabajo/Facultad_, _Deporte_, _Proyectos_, _Personal_).
- Incorporar estados de carga limpios (skeletons) para evitar flashes de datos por defecto al iniciar.

### Etapa 3: Vista Dual (Calendario + Lista del día) y superposiciones

- Armar el resumen de **Hoy** y **Próximos 7 días** indicando horarios, recurrencias y marcas de superposición/evaluación.
- Construir la vista de calendario (semanal/mensual) adaptada a móvil y escritorio sin scroll horizontal molesto.
- Crear formulario manual de carga y edición con recurrencias y opción de permitir superposición (con acciones de edición/borrado solo en modo admin).

### Etapa 4: Simulación de IA, historial y ajuste fino de datos

- Simular el chat de IA para probar consultas de disponibilidad, detección de choques, sugerencia de huecos libres y bloqueo de ediciones en modo invitado.
- Implementar el registro de cambios (**Historial / Deshacer**) para validar qué información de auditoría conviene guardar.
- Ajustar el modelo de datos según lo que se pruebe en pantalla antes de conectar la base real.

### Etapa 5: Conexión a Supabase (Base de datos real)

- Crear el proyecto en **Supabase** y ejecutar el esquema SQL (`categories`, `events`, `event_logs`).
- Reemplazar los mocks por persistencia real y configurar políticas de acceso adecuadas.
- Verificar que recurrencias, exclusiones, superposiciones e historial persistan al recargar.

### Etapa 6: Conexión a Groq + Despliegue en Vercel

- Implementar las rutas serverless en Vercel (`/api/chat`, `/api/events`, `/api/auth/verify-pin`, `/api/logs/undo`) con variables de entorno (`GROQ_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_PIN`, etc.).
- Conectar el asistente a **Groq** con el contexto de fecha/hora, categorías, eventos activos y rol del usuario.
- Desplegar en **Vercel** y probar desde el celular en modo invitado y en modo admin.
