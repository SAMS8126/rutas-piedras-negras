-- GEORECON 2.0 - Etapa 18: Captura de precios de competencia + comparativo automatico
-- Digitaliza la "Calculadora" de Excel que ya usaba Alex: cada quien captura
-- lo que ya traia en su tabla (tienda, articulo, marca, piezas por paquete,
-- presentacion, precio) y el sistema hace toda la "magia" de equivalencias.
-- Correr en Supabase Dashboard -> SQL Editor -> pegar todo -> Run

-- 1) Tabla de capturas. Cada fila = una lectura de precio de una tienda para
--    un articulo, en un momento dado. No se edita: para corregir, se captura
--    de nuevo (el comparativo siempre usa la mas reciente por articulo+tienda)
--    o un admin "apaga" la fila vieja con activa = false.
create table if not exists public.capturas_competencia (
  id                  uuid primary key default gen_random_uuid(),
  numero_empleado     text not null references public.empleados(numero_empleado),
  articulo            text not null,
  marca               text,
  tienda              text not null,
  piezas_por_paquete  numeric not null check (piezas_por_paquete > 0),
  presentacion        numeric not null check (presentacion > 0),
  unidad              text not null default 'kg' check (unidad in ('kg', 'lt', 'pz')),
  precio              numeric not null check (precio > 0),
  notas               text,
  activa              boolean not null default true,
  creado_en           timestamptz not null default now()
);

create index if not exists idx_capturas_competencia_vigentes
  on public.capturas_competencia (articulo, tienda, creado_en desc)
  where activa;

-- 2) Seguridad: nada de PII ni de ubicacion aqui, es solo precio publico de
--    anaquel -- se puede leer en claro sin login (igual que el catalogo de
--    rutas). Inserts y bajas SIEMPRE pasan por las funciones de abajo.
alter table public.capturas_competencia enable row level security;

create policy "capturas_competencia_lee_publico" on public.capturas_competencia
  for select using (activa);

create policy "capturas_competencia_admin_all" on public.capturas_competencia
  for all using (public.is_admin()) with check (public.is_admin());

-- 3) Registrar una captura nueva. Security definer para poder validar contra
--    empleados (que no es de lectura publica) sin tener que abrir esa tabla.
create or replace function public.registrar_captura_competencia(
  p_numero_empleado text,
  p_articulo text,
  p_marca text,
  p_tienda text,
  p_piezas_por_paquete numeric,
  p_presentacion numeric,
  p_unidad text,
  p_precio numeric,
  p_notas text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_nuevo_id uuid;
begin
  if not exists (
    select 1 from public.empleados
    where numero_empleado = p_numero_empleado and activo
  ) then
    raise exception 'Numero de empleado no reconocido o inactivo';
  end if;

  if p_articulo is null or trim(p_articulo) = '' then
    raise exception 'Falta el nombre del articulo';
  end if;

  if p_tienda is null or trim(p_tienda) = '' then
    raise exception 'Falta el nombre de la tienda';
  end if;

  if p_piezas_por_paquete is null or p_piezas_por_paquete <= 0 then
    raise exception 'Piezas por paquete debe ser mayor a 0';
  end if;

  if p_presentacion is null or p_presentacion <= 0 then
    raise exception 'La presentacion/gramaje debe ser mayor a 0';
  end if;

  if p_precio is null or p_precio <= 0 then
    raise exception 'El precio debe ser mayor a 0';
  end if;

  insert into public.capturas_competencia (
    numero_empleado, articulo, marca, tienda,
    piezas_por_paquete, presentacion, unidad, precio, notas
  ) values (
    p_numero_empleado, trim(p_articulo), nullif(trim(p_marca), ''), trim(p_tienda),
    p_piezas_por_paquete, p_presentacion, coalesce(p_unidad, 'kg'), p_precio, nullif(trim(p_notas), '')
  )
  returning id into v_nuevo_id;

  return v_nuevo_id;
end;
$$;

revoke all on function public.registrar_captura_competencia from public;
grant execute on function public.registrar_captura_competencia to anon;

-- 4) El comparativo automatico -- es la MISMA formula que ya se valido a mano
--    en el Excel, nomas que aqui corre sola cada vez que alguien la consulta:
--
--    precio_unitario_competencia = (precio / piezas) / presentacion
--    precio_equivalente_pieza    = precio_unitario_competencia * presentacion_de_SAMS
--    precio_equivalente_paquete  = precio_equivalente_pieza * piezas_de_SAMS
--    diferencia_pieza/paquete    = equivalente - precio real de Sam's
--
--    "Sam's Club" es la tienda de referencia fija (ajustar aqui si algun dia
--    cambia cual es "la mia" -- un solo lugar que tocar, nada de duplicar).
create or replace function public.comparativo_competencia()
returns table (
  articulo text,
  marca_referencia text,
  piezas_referencia numeric,
  presentacion_referencia numeric,
  unidad_referencia text,
  precio_paquete_referencia numeric,
  precio_pieza_referencia numeric,
  tienda_competencia text,
  marca_competencia text,
  piezas_competencia numeric,
  presentacion_competencia numeric,
  precio_paquete_competencia numeric,
  precio_pieza_equivalente numeric,
  precio_paquete_equivalente numeric,
  diferencia_pieza numeric,
  diferencia_paquete numeric,
  actualizado_referencia timestamptz,
  actualizado_competencia timestamptz
)
language sql
security definer
set search_path = public
as $$
  with ultimas as (
    select distinct on (articulo, tienda)
      articulo, marca, tienda, piezas_por_paquete, presentacion, unidad, precio, creado_en
    from public.capturas_competencia
    where activa
    order by articulo, tienda, creado_en desc
  ),
  referencia as (
    select * from ultimas where tienda = 'Sam''s Club'
  )
  select
    r.articulo,
    r.marca,
    r.piezas_por_paquete,
    r.presentacion,
    r.unidad,
    r.precio,
    round(r.precio / r.piezas_por_paquete, 4)                                                              as precio_pieza_referencia,
    c.tienda,
    c.marca,
    c.piezas_por_paquete,
    c.presentacion,
    c.precio,
    round(((c.precio / c.piezas_por_paquete) / c.presentacion) * r.presentacion, 4)                        as precio_pieza_equivalente,
    round((((c.precio / c.piezas_por_paquete) / c.presentacion) * r.presentacion) * r.piezas_por_paquete, 4) as precio_paquete_equivalente,
    round(
      (((c.precio / c.piezas_por_paquete) / c.presentacion) * r.presentacion)
      - (r.precio / r.piezas_por_paquete), 4)                                                              as diferencia_pieza,
    round(
      ((((c.precio / c.piezas_por_paquete) / c.presentacion) * r.presentacion) * r.piezas_por_paquete)
      - r.precio, 4)                                                                                       as diferencia_paquete,
    r.creado_en,
    c.creado_en
  from referencia r
  join ultimas c on c.articulo = r.articulo and c.tienda <> r.tienda
  order by r.articulo, c.tienda;
$$;

revoke all on function public.comparativo_competencia from public;
grant execute on function public.comparativo_competencia to anon;

-- 5) Dar de baja una captura equivocada (soft delete). Solo admin, igual
--    criterio que "eliminar empleado" en admin.js.
create or replace function public.eliminar_captura_competencia(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede eliminar capturas';
  end if;

  update public.capturas_competencia set activa = false where id = p_id;
end;
$$;

revoke all on function public.eliminar_captura_competencia from public;
grant execute on function public.eliminar_captura_competencia to authenticated;

notify pgrst, 'reload schema';
