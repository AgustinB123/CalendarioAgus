# CLAUDE.md — mi-Calendario

## Visión general del proyecto

`mi-Calendario` es una agenda virtual personal online con el asistente de IA **AgusBot** (**Groq**), recordatorios por **Push/PWA, Telegram y WhatsApp**, recurrencias flexibles, superposición intencional de actividades para evaluar opciones o conflictos, vista dual (**Calendario + Lista del día**), categorías con color, historial/deshacer y control de roles (**Invitado** vs. **Agustín Brites** con PIN).

## Plataformas objetivo: Web y Mobile

La aplicación tiene que abrirse y verse excelente en **Web (escritorio)** y en **Mobile (celular)**. Todo cambio de interfaz se revisa en ambos.

- **Escritorio:** aprovechar el ancho con columnas (calendario principal + panel lateral de resumen y espacios libres).
- **Celular:** diseño mobile-first y táctil (objetivos de toque de ~40 px), con **cero scroll horizontal**.

## Arquitectura y orden de construcción

- **Frontend:** React + TypeScript + Vite + Tailwind CSS, con enfoque **mobile-first** y **sin scroll horizontal** incómodo en móvil.
- **Backend / API Routes:** Endpoints serverless en **Vercel** (`/api/chat`, `/api/events`, `/api/auth/verify-pin`, `/api/logs/undo`) en etapas posteriores para proteger claves secretas y validar permisos del lado del servidor.
- **Base de datos:** **Supabase** (PostgreSQL) para persistir categorías, eventos, recurrencias, superposiciones e historial de cambios.
- **IA:** **Groq** para consultar disponibilidad, detectar choques de horarios, proponer huecos libres, clasificar actividades por categoría y aplicar reglas según el rol activo.
- **Estrategia de desarrollo:** Construir y validar primero el frontend completo por etapas (usando mocks y estado local) antes de conectar Supabase y Groq.

## Estructura modular esperada

- `src/types/`: Modelos en TypeScript (`Category`, `EventItem`, `RecurrenceConfig`, `HistoryLog`, `UserRole`).
- `src/data/`: Datos mock iniciales con recurrencias y casos de superposición.
- `src/utils/` o `src/lib/`: Motor de expansión de recurrencias, detección de superposiciones, cálculo de huecos libres y helpers de fecha.
- `src/components/`: Componentes de cabecera/rol, filtros de categoría, vista dual (calendario + lista del día), formularios, historial/deshacer y chat de IA.
- `docs/`: Documentación complementaria de dominio, UI y arquitectura.

## Reglas de negocio y roles

- **Modo Invitado (por defecto):**
  - Puede ver la agenda y filtrar por categorías.
  - Puede crear actividades nuevas y consultar disponibilidad o superposiciones.
  - **No** puede editar ni borrar actividades existentes.
- **Modo Admin ("Soy Agustín Brites" + PIN):**
  - Permite editar, mover y eliminar actividades.
  - Permite acceder al historial de cambios y usar **Deshacer**.
- **Recurrencias:** Soportar eventos sin recurrencia, diarios, semanales, días salteados / días de la semana específicos, rangos de días seguidos, "cada N días / semanas" y fechas excluidas. Los eventos pueden ser con horario, de todo el día o cruzar la medianoche.
- **Superposición:** Permitir que coexistan actividades superpuestas (`allow_overlap`) cuando el usuario esté evaluando opciones o decida mantener un choque, mostrando qué eventos se superponen y sugiriendo huecos libres.
- **Motor de agenda (`src/lib/scheduleEngine.ts`):** las actividades de todo el día son informativas (no ocupan horas ni generan choques). Los huecos libres se calculan entre 08:00 y 23:00 con **todas** las actividades, sin importar el filtro activo.
- **Categorías dinámicas:** `mockCategories` es solo el valor inicial. Se guardan en Supabase y el servidor las valida. Cualquiera puede crear; solo Admin puede borrar, debe quedar al menos una y las actividades huérfanas pasan a `Personal` o a la primera disponible. La API exige sesión de admin para borrar y limita las altas de invitados.
- **Categorías con color:** **Trabajo/Facultad**, **Deporte**, **Proyectos**, **Personal** (más opción _Todas_), integradas tanto en filtros visuales como en la clasificación del asistente de IA.
- **AgusBot:** nombre del asistente. `api/chat.ts` usa tool calling con **Gemini como proveedor principal** (`gemini-3.5-flash-lite`; `gemini-2.5-flash` devuelve 404 en cuentas nuevas) y **Groq como respaldo** (`openai/gpt-oss-120b`; `llama-3.3-70b-versatile` está retirado). Ambos se configuran en `api/_lib/models.ts`; ante cualquier fallo del primero se reintenta con el segundo. Cada fallo se registra con `console.error` (proveedor, modelo, HTTP y mensaje de la API, sin claves) y «sin tokens» se muestra solo si todos fallaron por límite (429). Antes de cambiar de modelo, listar los disponibles con la clave real: los esquemas de herramientas deben ser válidos para Gemini (un `required` que no esté en `properties` da 400). Ambos reciben los mismos datos de la agenda. El prompt usa solo 8 mensajes de historial y 14 días de agenda para gastar pocos tokens. El rol sale de la cookie, nunca del cliente; `update_event`, `delete_event` y `create_category` solo existen para Admin. Las categorías se pasan al modelo y a las herramientas por su **nombre visible**, nunca por id, y el servidor las resuelve tolerando errores de tipeo (`closeMatch`). Disponibilidad: `check_availability` informa conflictos reales a cualquier hora; los huecos 08:00–23:00 son solo sugerencias y nunca limitan lo que se puede agendar. **El modelo nunca escribe:** una herramienta genera una propuesta firmada, el servidor redacta el resumen y la ejecuta solo si la persona confirma (`isConfirmation`), una única vez. Un mensaje con varias actividades se divide con `create_events_batch` (Admin: `edit_events_batch`); hasta 8 cambios por confirmación, con un único resumen numerado, y se guardan en una sola transacción (todo o nada). Los cambios usan `api/_lib/agendaActions.ts`, igual que `/api/events`, y quedan en `event_logs`. Títulos, lugares y notas son entradas no confiables.
- **Recordatorios:** toda actividad con hora creada o aprobada por Admin avisa **siempre** por Telegram 1 minuto antes de empezar (aviso fijo, sin configuración; las de todo el día no avisan). Además `EventItem.reminder` guarda hasta 6 avisos adicionales (`minutesBefore: number[]`, de 1 minuto a 30 días) y sus canales; el formato anterior (un solo número) se convierte al leer (`normalizeReminder`). `api/cron/reminders` (protegido con `CRON_SECRET`, comparación en tiempo constante, cerrado si falta) mira hacia adelante según el aviso más anticipado y registra cada envío en `sent_reminders` con clave `(event_id, occurrence_start, minutes_before)` para no repetirlo ni pisar el aviso fijo. Un invitado puede guardar recordatorios, pero no dispara mensajes. Los avisos de prueba van por `api/notifications/test` (solo Admin, 20 por hora) y `subscribe` registra dispositivos Web Push. Credenciales solo en el servidor; no registrar URLs que las contengan.
- **Interfaz sin detalles técnicos:** no mostrar en pantalla nombres de variables de entorno, etapas del proyecto ni proveedores de hosting. Lo simulado se indica con palabras simples. Los errores de avisos muestran un texto simple; los nombres de variables solo van al log del servidor.
- **Identidad visual:** acentos dorados y amarillos sobre fondo oscuro, con buen contraste.
- **Imágenes:** la app usa las copias de `public/images/banners/optimized/`; los originales quedan en `originales/` (ignorada por Git) y nunca van en `public/`. Los fondos son siempre decorativos, con baja opacidad y overlay oscuro. El tema por categoría está en `src/data/banners.ts`.
- **Historial / Deshacer:** Registrar altas, ediciones, eliminaciones y acciones de deshacer con rol, actor, marca de tiempo y datos anteriores/nuevos. La lógica está en `src/lib/history.ts`; cada cambio y su registro se guardan en una sola transacción (`apply_changes`). El panel muestra los últimos 200.
- **Borrado de series:** «solo este día» y «esta semana» (lunes a domingo de la ocurrencia elegida) agregan `excludedDates`; «toda la serie» elimina el evento. Solo Admin.

## Buenas prácticas de código y UX

- **TypeScript estricto y modular:** Evitar archivos monolíticos; separar lógica de fechas/conflictos de los componentes visuales y tipar explícitamente props, estados y respuestas.
- **UI limpia y sin flash inicial:** Usar estados de carga (skeletons) al iniciar para evitar que flasheen datos por defecto o estados vacíos antes de cargar.
- **Responsive estricto:** Probar que en pantallas móviles no haya desbordes ni scroll horizontal forzado.

## Seguridad (prioridad permanente)

Proteger la seguridad en **todo** cambio. Si un pedido la compromete, avisar antes de implementarlo y proponer una alternativa segura.

- **Sin secretos en el repositorio:** nunca escribir el PIN, claves ni tokens en código, mocks, documentación, tests, comentarios ni mensajes de commit.
- **Sin secretos en el frontend:** `GROQ_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY` y `ADMIN_PIN` viven solo en variables de entorno del servidor. Nunca usar el prefijo `VITE_` para un secreto, porque queda en el bundle público.
- **El PIN se valida en el servidor** (`/api/auth/verify-pin`), con límite de intentos. Hasta que exista, no simularlo con un PIN real.
- **Permisos en el servidor:** ocultar botones no es control de acceso. Cada operación de edición, borrado, historial y deshacer verifica el rol en la API y en las políticas RLS de Supabase.
- **Entradas no confiables:** validar los datos de usuarios e invitados y las respuestas de la IA; no usar `dangerouslySetInnerHTML`. La IA nunca amplía los permisos del rol activo.
- **Guardas de AgusBot (`api/_lib/chatGuard.ts`):** el prompt nunca incluye claves, variables de entorno ni el esquema. Se rechazan los pedidos sobre datos internos y se revisa cada respuesta del modelo. Si Groq agota el cupo, el chat avisa que se quedó sin tokens. Cualquier dato nuevo que se agregue al prompt se considera visible para un invitado.
- **Antes de commitear:** revisar el diff, no incluir archivos `.env` y ejecutar `git` solo dentro de este repositorio.

## Backend (Supabase + funciones en `api/`)

- `supabase/schema.sql` es la fuente del esquema; debe poder ejecutarse más de una vez.
- El navegador nunca habla con Supabase: todo pasa por `api/`, que usa `SUPABASE_SERVICE_ROLE_KEY`. RLS permite solo lectura pública de `categories` y `events`.
- Toda ruta que edite, borre o muestre historial llama a `requireAdmin`. La sesión es una cookie `HttpOnly` firmada con `AUTH_SECRET`.
- Los datos entrantes se reconstruyen con `src/lib/validation.ts`; id y autoría los pone el servidor.
- Los módulos que usa `api/` (`api/`, `src/types`, parte de `src/lib` y `src/data`) importan con extensión `.js`: Vercel los ejecuta como ESM.
- Sin variables de Supabase, solo `npm run dev` usa datos en memoria; en producción la API responde 503.

## Comandos y convenciones

- Node 22.12+ (`.nvmrc`). `npm run dev`, `npm run typecheck`, `npm run lint`, `npm run build`.
- Tailwind CSS v4 mediante `@tailwindcss/vite`; el tema se define en `src/index.css`.
- Fechas `YYYY-MM-DD` y horas `HH:mm` en hora local de `America/Argentina/Buenos_Aires`; no derivar fechas con `toISOString()`.
- Título visible de la app: «Agenda Agustín» (`mi-Calendario` es el nombre del proyecto).
- Las horas se eligen y muestran en 24 h con `TimePicker24h`; no usar `<input type="time">`. `24:00` solo como hora de fin.
- Botón de acceso admin: "Soy Agustín Brites".
