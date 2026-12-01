-- GEORECON 2.0 - Piedras Negras 8126
-- Esquema inicial: asignaciones diarias + reportes GPS + seguridad (RLS)
-- Correr UNA sola vez en: Supabase Dashboard -> SQL Editor -> pegar todo -> Run

-- 0) Extension necesaria para calcular distancias GPS contra la geometria de la ruta
create extension if not exists postgis;

-- 1) Catalogo de empleados (mismo patron que ya usas en CajaChica_Transporte_Asociados)
create table if not exists public.empleados (
  numero_empleado text primary key,
  nombre_completo  text not null,
  puesto           text,
  activo           boolean not null default true,
  creado_en        timestamptz not null default now()
);

-- 2) Espejo liviano del catalogo de 893 rutas que YA existe en GitHub Pages.
--    No duplicamos todo el JSON, solo lo necesario para el panel + la geometria
--    (geom) para poder calcular distancias con SQL en vez de volver a leer el JSON.
create table if not exists public.rutas_catalogo (
  ruta_id      text primary key,
  colonia      text not null,
  turno        integer not null,
  archivo_json text not null,
  geom         geography(linestring, 4326),
  activa       boolean not null default true,
  creado_en    timestamptz not null default now()
);

-- 3) Asignaciones diarias: FECHA + EMPLEADO + RUTA. Un empleado SI puede tener
--    mas de una ruta el mismo dia (confirmado por Alex), por eso el UNIQUE es
--    sobre las 3 columnas juntas (evita capturar la misma ruta dos veces, nada mas).
create table if not exists public.asignaciones_diarias (
  id              uuid primary key default gen_random_uuid(),
  fecha           date not null,
  numero_empleado text not null references public.empleados(numero_empleado),
  ruta_id         text not null references public.rutas_catalogo(ruta_id),
  creado_por      uuid references auth.users(id),
  creado_en       timestamptz not null default now(),
  eliminada       boolean not null default false,
  unique (fecha, numero_empleado, ruta_id)
);

create index if not exists idx_asignaciones_fecha_empleado
  on public.asignaciones_diarias (fecha, numero_empleado)
  where not eliminada;

-- 4) Reportes de GPS voluntarios. El estado se calcula UNA vez al insertar
--    (margen fijo de 150m, ver nota al final de este archivo).
create table if not exists public.reportes_gps (
  id                  uuid primary key default gen_random_uuid(),
  asignacion_id       uuid not null references public.asignaciones_diarias(id),
  latitud             numeric not null,
  longitud            numeric not null,
  precision_metros    numeric,
  distancia_a_ruta_m  numeric,
  estado              text not null check (estado in ('EN_RUTA','FUERA_DE_RUTA','PRECISION_INSUFICIENTE')),
  creado_en           timestamptz not null default now()
);

create index if not exists idx_reportes_asignacion on public.reportes_gps (asignacion_id);

-- 5) Quien es administrador. Una sola fila por ahora (Alex).
--    Las filas aqui SOLO se agregan a mano desde el SQL Editor, nunca desde la app.
create table if not exists public.admins (
  user_id uuid primary key references auth.users(id),
  nombre  text
);

-- 6) Funcion auxiliar: "la persona que esta llamando ahora, es admin?"
--    security definer = puede leer la tabla admins aunque el que llama no tenga
--    permiso directo sobre ella (evita exponer la tabla admins por la API).
create or replace function public.is_admin()
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- 7) Seguridad: RLS activo en TODO. Por defecto nadie ve nada hasta que una
--    policy lo permita explicitamente.
alter table public.empleados            enable row level security;
alter table public.rutas_catalogo       enable row level security;
alter table public.asignaciones_diarias enable row level security;
alter table public.reportes_gps         enable row level security;
alter table public.admins               enable row level security;

-- Admin puede ver su propia fila (para que el panel sepa "si soy admin o no")
create policy "admins_select_self" on public.admins
  for select using (user_id = auth.uid());

-- Solo el admin puede tocar estas 3 tablas desde el navegador (panel admin)
create policy "empleados_admin_all" on public.empleados
  for all using (public.is_admin()) with check (public.is_admin());

create policy "rutas_admin_all" on public.rutas_catalogo
  for all using (public.is_admin()) with check (public.is_admin());

create policy "asignaciones_admin_all" on public.asignaciones_diarias
  for all using (public.is_admin()) with check (public.is_admin());

-- Reportes GPS: el admin solo puede LEER (los inserts de los asociados entraran
-- por una Edge Function aparte, usando la llave secreta del servidor, nunca
-- desde el navegador del asociado -- por eso aqui no hay policy de insert).
create policy "reportes_admin_select" on public.reportes_gps
  for select using (public.is_admin());

-- NOTA margen de tolerancia GPS: queda fijo en 150 metros, definido en el
-- codigo de la Edge Function (Etapa 4), no en esta base de datos. Si algun dia
-- se quiere cambiar, es una sola linea de codigo, no hace falta tocar tablas.
