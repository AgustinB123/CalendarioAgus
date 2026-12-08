-- Agenda Agustín · esquema para Supabase.
-- Ejecutar completo en SQL Editor. Se puede volver a ejecutar sin perder datos.

create table if not exists public.categories (
  id         text primary key,
  name       text not null check (char_length(name) between 1 and 30),
  color_hex  text not null check (color_hex ~ '^#[0-9a-fA-F]{6}$'),
  created_at timestamptz not null default now()
);
create unique index if not exists categories_name_key on public.categories (lower(name));

create table if not exists public.events (
  id              text primary key,
  title           text not null check (char_length(title) between 1 and 80),
  description     text check (char_length(description) <= 500),
  location        text check (char_length(location) <= 200),
  category_id     text not null references public.categories (id),
  start_date      date not null,
  schedule        jsonb not null,
  recurrence      jsonb not null,              -- sin `excludedDates`
  excluded_dates  date[] not null default '{}',
  allow_overlap   boolean not null default false,
  reminder        jsonb,
  created_at      timestamptz not null default now(),
  created_by_role text not null check (created_by_role in ('guest', 'admin')),
  updated_at      timestamptz,
  updated_by_role text check (updated_by_role in ('guest', 'admin'))
);

-- `event_id` no es clave foránea: el historial sobrevive a las actividades borradas.
create table if not exists public.event_logs (
  id            text primary key,
  seq           bigint generated always as identity,
  event_id      text not null,
  action        text not null check (action in ('create', 'update', 'delete', 'undo')),
  actor_role    text not null check (actor_role in ('guest', 'admin')),
  actor_name    text not null,
  previous_data jsonb,
  new_data      jsonb,
  created_at    timestamptz not null default now(),
  scope         text check (scope in ('day', 'week', 'series')),
  dates         date[],
  undone_log_id text
);
create index if not exists event_logs_seq_idx on public.event_logs (seq desc);
-- Un registro solo se puede deshacer una vez, aun con pedidos simultáneos.
create unique index if not exists event_logs_undone_key on public.event_logs (undone_log_id) where undone_log_id is not null;

create table if not exists public.push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  created_at timestamptz not null default now()
);

-- Avisos ya enviados: evita repetir un recordatorio. Sin clave foránea, como el historial.
create table if not exists public.sent_reminders (
  event_id         text not null,
  occurrence_start text not null,            -- 'YYYY-MM-DDTHH:mm', hora de Argentina
  minutes_before   integer not null default 0, -- anticipación de este aviso (1 = el aviso fijo)
  sent_at          timestamptz not null default now(),
  primary key (event_id, occurrence_start, minutes_before)
);

-- Migración para bases creadas antes de los recordatorios múltiples: suma la columna y
-- pasa la clave primaria de (actividad, ocurrencia) a (actividad, ocurrencia, anticipación).
alter table public.sent_reminders add column if not exists minutes_before integer not null default 0;
do $$
declare
  pk text;
begin
  select conname into pk from pg_constraint
   where conrelid = 'public.sent_reminders'::regclass and contype = 'p';
  if pk is not null and not exists (
    select 1 from pg_index i
      join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any (i.indkey)
     where i.indrelid = 'public.sent_reminders'::regclass and i.indisprimary and a.attname = 'minutes_before'
  ) then
    execute format('alter table public.sent_reminders drop constraint %I', pk);
    alter table public.sent_reminders add primary key (event_id, occurrence_start, minutes_before);
  end if;
end $$;
create index if not exists sent_reminders_sent_at_idx on public.sent_reminders (sent_at);

-- Intentos de PIN y altas de invitados, para limitar abusos. La clave no guarda la IP en claro.
create table if not exists public.rate_limits (
  key        text not null,
  created_at timestamptz not null default now()
);
create index if not exists rate_limits_key_idx on public.rate_limits (key, created_at);

-- Tareas pendientes ("cosas por hacer"): sin horario fijo, con fecha límite opcional.
create table if not exists public.tasks (
  id           text primary key,
  title        text not null check (char_length(title) between 1 and 100),
  notes        text check (char_length(notes) <= 500),
  due_date     date,
  completed    boolean not null default false,
  completed_at timestamptz,
  created_by   text not null check (created_by in ('guest', 'admin')),
  created_at   timestamptz not null default now()
);
create index if not exists tasks_completed_idx on public.tasks (completed, due_date);

insert into public.categories (id, name, color_hex) values
  ('work-study', 'Trabajo/Facultad', '#2563eb'),
  ('sport',      'Deporte',          '#16a34a'),
  ('projects',   'Proyectos',        '#9333ea'),
  ('personal',   'Personal',         '#ea580c')
on conflict do nothing;

-- Row Level Security: lectura pública solo de la agenda; ninguna escritura desde el cliente.
alter table public.categories         enable row level security;
alter table public.events             enable row level security;
alter table public.event_logs         enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.rate_limits        enable row level security;
alter table public.sent_reminders     enable row level security;
alter table public.tasks              enable row level security;

revoke all on public.categories, public.events, public.event_logs, public.push_subscriptions, public.rate_limits, public.sent_reminders, public.tasks
  from anon, authenticated;
grant select on public.categories, public.events, public.tasks to anon, authenticated;
grant all on public.categories, public.events, public.event_logs, public.push_subscriptions, public.rate_limits, public.sent_reminders, public.tasks
  to service_role;

drop policy if exists "lectura publica" on public.categories;
create policy "lectura publica" on public.categories for select to anon, authenticated using (true);
drop policy if exists "lectura publica" on public.events;
create policy "lectura publica" on public.events for select to anon, authenticated using (true);
drop policy if exists "lectura publica" on public.tasks;
create policy "lectura publica" on public.tasks for select to anon, authenticated using (true);

-- Aplica cambios de actividades y sus registros en una sola transacción.
-- p_changes: [{ "event_id": text, "event": fila | null, "log": fila }]
create or replace function public.apply_changes(p_changes jsonb, p_delete_category text default null)
returns void language plpgsql set search_path = public as $$
declare
  change jsonb;
  e public.events;
  l public.event_logs;
begin
  for change in select * from jsonb_array_elements(p_changes) loop
    if jsonb_typeof(change -> 'event') = 'object' then
      e := jsonb_populate_record(null::public.events, change -> 'event');
      insert into public.events values (e.*)
      on conflict (id) do update set
        title = e.title, description = e.description, location = e.location, category_id = e.category_id,
        start_date = e.start_date, schedule = e.schedule, recurrence = e.recurrence,
        excluded_dates = e.excluded_dates, allow_overlap = e.allow_overlap, reminder = e.reminder,
        updated_at = e.updated_at, updated_by_role = e.updated_by_role;
    else
      delete from public.events where id = change ->> 'event_id';
    end if;
    l := jsonb_populate_record(null::public.event_logs, change -> 'log');
    insert into public.event_logs
      (id, event_id, action, actor_role, actor_name, previous_data, new_data, created_at, scope, dates, undone_log_id)
    values
      (l.id, l.event_id, l.action, l.actor_role, l.actor_name, l.previous_data, l.new_data, l.created_at, l.scope, l.dates, l.undone_log_id);
  end loop;

  if p_delete_category is not null then
    lock table public.categories in share row exclusive mode;
    if (select count(*) from public.categories) <= 1 then
      raise exception 'last_category';
    end if;
    delete from public.categories where id = p_delete_category;
  end if;
end $$;

-- Registra un intento y devuelve cuántos hubo en la ventana, sin carreras entre pedidos.
create or replace function public.register_hit(p_key text, p_window_seconds int)
returns int language plpgsql set search_path = public as $$
declare total int;
begin
  perform pg_advisory_xact_lock(hashtext(p_key));
  delete from public.rate_limits where key = p_key and created_at < now() - make_interval(secs => p_window_seconds);
  insert into public.rate_limits (key) values (p_key);
  select count(*) into total from public.rate_limits where key = p_key;
  return total;
end $$;

revoke execute on function public.apply_changes(jsonb, text), public.register_hit(text, int) from public, anon, authenticated;
grant execute on function public.apply_changes(jsonb, text), public.register_hit(text, int) to service_role;
