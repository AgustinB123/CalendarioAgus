# CLAUDE.md — mi-Calendario

## Visión general del proyecto

`mi-Calendario` es una agenda virtual personal online con asistente de IA (**Groq**), recurrencias flexibles, superposición intencional de actividades para evaluar opciones o conflictos, vista dual (**Calendario + Lista del día**), categorías con color, historial/deshacer y control de roles (**Invitado** vs. **Agustín Brites** con PIN).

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
- **Categorías con color:** **Trabajo/Facultad**, **Deporte**, **Proyectos**, **Personal** (más opción _Todas_), integradas tanto en filtros visuales como en la clasificación del asistente de IA.
- **Historial / Deshacer:** Registrar altas, ediciones, eliminaciones y acciones de deshacer con rol, actor, marca de tiempo y datos anteriores/nuevos.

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
- **Antes de commitear:** revisar el diff, no incluir archivos `.env` y ejecutar `git` solo dentro de este repositorio.

## Comandos y convenciones

- Node 22.12+ (`.nvmrc`). `npm run dev`, `npm run typecheck`, `npm run lint`, `npm run build`.
- Tailwind CSS v4 mediante `@tailwindcss/vite`; el tema se define en `src/index.css`.
- Fechas `YYYY-MM-DD` y horas `HH:mm` en hora local de `America/Argentina/Buenos_Aires`; no derivar fechas con `toISOString()`.
- Botón de acceso admin: "Soy Agustín Brites".
