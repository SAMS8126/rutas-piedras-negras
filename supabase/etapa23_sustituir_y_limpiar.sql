-- GEORECON 2.0 - Etapa 23: la captura mas reciente SUSTITUYE a la anterior
-- del mismo articulo+marca+tienda (no se va acumulando historial), y un
-- boton de "limpiar todo" para resetear el tablero completo.
-- Corre en Supabase Dashboard -> SQL Editor -> pegar todo -> Run

-- 1) registrar_captura_competencia: antes insertaba una fila nueva SIEMPRE,
--    y el comparativo nomas se quedaba viendo la mas reciente (la vieja
--    seguia ahi, solo escondida). Ahora, si ya existe una captura activa
--    del mismo articulo+marca+tienda (sin importar acentos/mayusculas), esa
--    fila se ACTUALIZA en vez de crear una nueva -- asi el tablero siempre
--    tiene una sola fila "viva" por producto+tienda, se haya capturado hoy
--    o la semana pasada.
create or replace function public.registrar_captura_competencia(
  p_numero_empleado text,
  p_articulo text,
  p_marca text,
  p_tienda text,
  p_piezas_por_paquete numeric,
  p_presentacion numeric,
  p_unidad_captura text,
  p_precio numeric,
  p_notas text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_presentacion numeric;
  v_unidad text;
  v_articulo text;
  v_marca text;
  v_tienda text;
  v_existente_id uuid;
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

  case lower(coalesce(p_unidad_captura, 'kg'))
    when 'g'  then v_presentacion := p_presentacion / 1000.0; v_unidad := 'kg';
    when 'ml' then v_presentacion := p_presentacion / 1000.0; v_unidad := 'lt';
    when 'kg' then v_presentacion := p_presentacion;          v_unidad := 'kg';
    when 'lt' then v_presentacion := p_presentacion;          v_unidad := 'lt';
    when 'pz' then v_presentacion := p_presentacion;          v_unidad := 'pz';
    else
      raise exception 'Unidad no reconocida: % (usa kg, g, lt, ml o pz)', p_unidad_captura;
  end case;

  v_articulo := trim(p_articulo);
  v_marca := nullif(trim(p_marca), '');
  v_tienda := trim(p_tienda);

  select id into v_existente_id
  from public.capturas_competencia
  where activa
    and lower(unaccent(articulo)) = lower(unaccent(v_articulo))
    and lower(unaccent(coalesce(marca, ''))) = lower(unaccent(coalesce(v_marca, '')))
    and lower(unaccent(tienda)) = lower(unaccent(v_tienda))
  limit 1;

  if v_existente_id is not null then
    update public.capturas_competencia
    set numero_empleado    = p_numero_empleado,
        articulo           = v_articulo,
        marca              = v_marca,
        tienda             = v_tienda,
        piezas_por_paquete = p_piezas_por_paquete,
        presentacion       = v_presentacion,
        unidad             = v_unidad,
        precio             = p_precio,
        notas              = nullif(trim(p_notas), ''),
        creado_en          = now()
    where id = v_existente_id;
    v_id := v_existente_id;
  else
    insert into public.capturas_competencia (
      numero_empleado, articulo, marca, tienda,
      piezas_por_paquete, presentacion, unidad, precio, notas
    ) values (
      p_numero_empleado, v_articulo, v_marca, v_tienda,
      p_piezas_por_paquete, v_presentacion, v_unidad, p_precio, nullif(trim(p_notas), '')
    )
    returning id into v_id;
  end if;

  return v_id;
end;
$$;

revoke all on function public.registrar_captura_competencia from public;
grant execute on function public.registrar_captura_competencia to anon;

-- 2) limpiar_capturas_competencia: deja el tablero en blanco (soft-delete,
--    activa = false para todas) -- no se vuelve a abrir con tablas de
--    admin, pero el dato no se destruye a nivel fisico por si algun dia
--    hace falta revisarlo a mano. Disponible para cualquiera que entre con
--    su numero de empleado (igual que registrar_captura_competencia); el
--    frontend pide escribir "BORRAR" como confirmacion extra.
create or replace function public.limpiar_capturas_competencia(
  p_numero_empleado text
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_afectadas integer;
begin
  if not exists (
    select 1 from public.empleados
    where numero_empleado = p_numero_empleado and activo
  ) then
    raise exception 'Numero de empleado no reconocido o inactivo';
  end if;

  update public.capturas_competencia
  set activa = false
  where activa;

  get diagnostics v_afectadas = row_count;
  return v_afectadas;
end;
$$;

revoke all on function public.limpiar_capturas_competencia from public;
grant execute on function public.limpiar_capturas_competencia to anon;

notify pgrst, 'reload schema';
