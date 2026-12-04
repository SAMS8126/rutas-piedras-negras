-- GEORECON 2.0 - Etapa 10: Registro de Cartas (Coordinadora de Membresias)
-- Digitaliza el formato en papel "DATOS, HISTORIAL Y SEGUIMIENTO DE GRUPOS
-- CALIFICADOS" (DHS.xlsx) que llena la Coordinadora de Membresias cuando
-- entrega la carta de afiliacion a una empresa/organizacion y le da
-- seguimiento en el tiempo.
--
-- Se dejaron FUERA del digital los campos del papel que son datos duros de
-- RRHH/financieros de la empresa que NO aportan al reporte de seguimiento en
-- si (rotacion promedio anual, salario promedio mensual, aportacion mensual
-- al grupo, otras prestaciones). El numero de empleados POTENCIALES SI se
-- incluye -- marca el techo/saturacion de ventas de membresia en esa empresa.
--
-- Tambien se reemplazo la rejilla rigida de "1er/2do/3er/4to trimestre" del
-- papel por una bitacora de seguimientos con fecha libre (mejor que forzar
-- 4 columnas fijas, y sigue permitiendo sacar el mismo reporte trimestral
-- despues agrupando por fecha).
--
-- Mismo patron de seguridad que las etapas anteriores:
--   - Tablas con RLS activo, SOLO el admin puede leer directo (is_admin()).
--   - La coordinadora (anon, sin login) solo entra por funciones RPC
--     "security definer", nunca toca las tablas directo.
-- Correr en Supabase Dashboard -> SQL Editor -> pegar todo -> Run

-- 1) Empresa / "Grupo Calificado" -- se crea una vez, se actualiza si cambian
--    datos de contacto. El historial de seguimiento vive aparte (tabla 2).
create table if not exists public.grupos_calificados (
  id                          uuid primary key default gen_random_uuid(),

  nombre_comercial            text not null,
  razon_social                text,
  domicilio                   text,
  telefono                    text,
  correo_electronico          text,

  persona_contacto            text,  -- quien solicito la calificacion
  puesto_contacto             text,
  presidente_dueno            text,
  gerente_compras             text,
  numero_integrantes          integer,
  numero_empleados_potenciales integer,  -- techo de saturacion de ventas

  tiene_membresia_negocio     boolean not null default false,
  numero_membresia_negocio    text,
  es_proveedor_walmart        boolean not null default false,

  numero_empleado_coordinador text references public.empleados(numero_empleado),

  activo                      boolean not null default true,
  creado_en                   timestamptz not null default now(),
  actualizado_en              timestamptz not null default now()
);

create index if not exists idx_grupos_calificados_coordinador
  on public.grupos_calificados (numero_empleado_coordinador) where activo;

create index if not exists idx_grupos_calificados_nombre
  on public.grupos_calificados (lower(nombre_comercial));

-- 2) Historial / bitacora de seguimiento de cada grupo calificado: una fila
--    por cada entrega de carta, visita, llamada, modulo, etc.
create table if not exists public.seguimientos_cartas (
  id                        uuid primary key default gen_random_uuid(),
  grupo_id                  uuid not null references public.grupos_calificados(id),
  numero_empleado           text references public.empleados(numero_empleado),

  fecha                     date not null default (now() at time zone 'America/Matamoros')::date,

  -- Formas de comunicacion/seguimiento usadas en este evento (puede ser mas
  -- de una), mismo catalogo que traia el formato en papel + entrega de
  -- carta / visita presencial que es lo nuevo que se pidio capturar.
  formas_contacto           text[] not null default '{}',

  resultado                 text not null check (resultado in (
    'PENDIENTE', 'CARTA_ENTREGADA', 'EN_SEGUIMIENTO', 'INTERESADO',
    'NO_INTERESADO', 'MODULO_PROGRAMADO', 'MODULO_REALIZADO', 'SIN_RESPUESTA'
  )),
  observaciones             text,
  proxima_fecha_seguimiento date,

  -- Solo aplica cuando resultado = MODULO_REALIZADO (seccion "Asociado que
  -- trabajo Modulo" del papel).
  modulo_asociado_nombre    text,
  modulo_horario            text,
  modulo_resultado_monto    numeric,
  modulo_numero_membresias  integer,

  creado_en                 timestamptz not null default now()
);

create index if not exists idx_seguimientos_cartas_grupo on public.seguimientos_cartas (grupo_id, fecha desc);

alter table public.grupos_calificados  enable row level security;
alter table public.seguimientos_cartas enable row level security;

-- Solo admin lee directo de las tablas (igual que visitas_campo) -- la
-- coordinadora siempre entra por las funciones RPC de abajo.
create policy "grupos_calificados_admin_select" on public.grupos_calificados
  for select using (public.is_admin());

create policy "seguimientos_cartas_admin_select" on public.seguimientos_cartas
  for select using (public.is_admin());

-- 3) Alta / actualizacion de un grupo calificado. Si p_id viene vacio, crea
--    uno nuevo; si viene, actualiza el existente (ej. cambio de telefono).
create or replace function public.registrar_grupo_calificado(
  p_nombre_comercial            text,
  p_razon_social                text,
  p_domicilio                   text,
  p_telefono                    text,
  p_correo_electronico          text,
  p_persona_contacto            text,
  p_puesto_contacto             text,
  p_presidente_dueno            text,
  p_gerente_compras             text,
  p_numero_integrantes          integer,
  p_numero_empleados_potenciales integer,
  p_tiene_membresia_negocio     boolean,
  p_numero_membresia_negocio    text,
  p_es_proveedor_walmart        boolean,
  p_numero_empleado_coordinador text,
  p_id                          uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if p_nombre_comercial is null or btrim(p_nombre_comercial) = '' then
    raise exception 'El nombre comercial del grupo calificado es obligatorio';
  end if;

  if p_id is null then
    insert into public.grupos_calificados (
      nombre_comercial, razon_social, domicilio, telefono, correo_electronico,
      persona_contacto, puesto_contacto, presidente_dueno, gerente_compras,
      numero_integrantes, numero_empleados_potenciales,
      tiene_membresia_negocio, numero_membresia_negocio,
      es_proveedor_walmart, numero_empleado_coordinador
    ) values (
      p_nombre_comercial, p_razon_social, p_domicilio, p_telefono, p_correo_electronico,
      p_persona_contacto, p_puesto_contacto, p_presidente_dueno, p_gerente_compras,
      p_numero_integrantes, p_numero_empleados_potenciales,
      p_tiene_membresia_negocio, p_numero_membresia_negocio,
      p_es_proveedor_walmart, p_numero_empleado_coordinador
    )
    returning id into v_id;
  else
    update public.grupos_calificados set
      nombre_comercial = p_nombre_comercial,
      razon_social = p_razon_social,
      domicilio = p_domicilio,
      telefono = p_telefono,
      correo_electronico = p_correo_electronico,
      persona_contacto = p_persona_contacto,
      puesto_contacto = p_puesto_contacto,
      presidente_dueno = p_presidente_dueno,
      gerente_compras = p_gerente_compras,
      numero_integrantes = p_numero_integrantes,
      numero_empleados_potenciales = p_numero_empleados_potenciales,
      tiene_membresia_negocio = p_tiene_membresia_negocio,
      numero_membresia_negocio = p_numero_membresia_negocio,
      es_proveedor_walmart = p_es_proveedor_walmart,
      numero_empleado_coordinador = p_numero_empleado_coordinador,
      actualizado_en = now()
    where id = p_id
    returning id into v_id;

    if v_id is null then
      raise exception 'No se encontro el grupo calificado a actualizar';
    end if;
  end if;

  return v_id;
end;
$$;

revoke all on function public.registrar_grupo_calificado from public;
grant execute on function public.registrar_grupo_calificado to anon;

-- 4) Buscar grupos calificados. Sin texto -> trae los que coordina ese
--    numero de empleado ("mis empresas"). Con texto -> busca por nombre en
--    todos los activos (por si varias coordinadoras colaboran en la misma
--    cuenta y necesitan encontrarla).
create or replace function public.buscar_grupos_calificados(
  p_numero_empleado text,
  p_texto           text default null
)
returns setof public.grupos_calificados
language sql
security definer
set search_path = public
as $$
  select *
  from public.grupos_calificados
  where activo
    and (
      (coalesce(btrim(p_texto), '') = '' and numero_empleado_coordinador = p_numero_empleado)
      or (coalesce(btrim(p_texto), '') <> '' and nombre_comercial ilike '%' || btrim(p_texto) || '%')
    )
  order by nombre_comercial
  limit 50;
$$;

revoke all on function public.buscar_grupos_calificados from public;
grant execute on function public.buscar_grupos_calificados to anon;

-- 5) Historial de seguimiento de un grupo (para que la coordinadora vea lo
--    que ya se hizo antes de capturar un nuevo evento).
create or replace function public.listar_seguimientos_grupo(p_grupo_id uuid)
returns setof public.seguimientos_cartas
language sql
security definer
set search_path = public
as $$
  select *
  from public.seguimientos_cartas
  where grupo_id = p_grupo_id
  order by fecha desc, creado_en desc;
$$;

revoke all on function public.listar_seguimientos_grupo from public;
grant execute on function public.listar_seguimientos_grupo to anon;

-- 6) Registrar un nuevo evento de seguimiento (entrega de carta, llamada,
--    visita, resultado de modulo, etc).
create or replace function public.registrar_seguimiento_carta(
  p_grupo_id                  uuid,
  p_numero_empleado           text,
  p_formas_contacto           text[],
  p_resultado                 text,
  p_observaciones             text,
  p_proxima_fecha_seguimiento date default null,
  p_modulo_asociado_nombre    text default null,
  p_modulo_horario            text default null,
  p_modulo_resultado_monto    numeric default null,
  p_modulo_numero_membresias  integer default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if not exists (select 1 from public.grupos_calificados where id = p_grupo_id) then
    raise exception 'Ese grupo calificado no existe';
  end if;

  insert into public.seguimientos_cartas (
    grupo_id, numero_empleado, fecha, formas_contacto, resultado, observaciones,
    proxima_fecha_seguimiento, modulo_asociado_nombre, modulo_horario,
    modulo_resultado_monto, modulo_numero_membresias
  ) values (
    p_grupo_id, p_numero_empleado, (now() at time zone 'America/Matamoros')::date,
    coalesce(p_formas_contacto, '{}'), p_resultado, p_observaciones,
    p_proxima_fecha_seguimiento, p_modulo_asociado_nombre, p_modulo_horario,
    p_modulo_resultado_monto, p_modulo_numero_membresias
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.registrar_seguimiento_carta from public;
grant execute on function public.registrar_seguimiento_carta to anon;

notify pgrst, 'reload schema';
