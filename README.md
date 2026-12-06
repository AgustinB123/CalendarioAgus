# mi-Calendario

Agenda virtual personal online con asistente de IA (**Groq**), soporte de recurrencias flexibles, superposición intencional de actividades para evaluar opciones o conflictos, vista dual (**Calendario + Lista del día**), categorías con color, historial/deshacer y control de roles (**Invitado** vs. **Agustín Brites** con PIN).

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
- `src/App.tsx`: pantalla inicial.

### Variables de entorno y seguridad

Hoy no se necesita ninguna. Las claves y el PIN se configurarán más adelante como variables de entorno del servidor; nunca se guardan en el repositorio ni llevan el prefijo `VITE_`.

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
- Crear formulario manual de carga y edición con recurrencias y opción de permitir superposición (con acciones de edición/borrado solo en modo ).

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
