-- GEORECON 2.0 - Etapa 19: catalogo articulo->marca + unidades gramos/ml
-- Corre en Supabase Dashboard -> SQL Editor -> pegar todo -> Run

-- 1) Catalogo de articulos y sus marcas conocidas. Alimenta el menu en
--    cascada de competencia.html (elige "Leche" -> solo salen sus marcas).
--    No es una lista cerrada: el formulario siempre deja escribir algo que
--    no este aqui, esto solo da las sugerencias.
create table if not exists public.catalogo_articulos_marcas (
  id        uuid primary key default gen_random_uuid(),
  articulo  text not null,
  marca     text not null,
  activo    boolean not null default true,
  creado_en timestamptz not null default now(),
  unique (articulo, marca)
);

alter table public.catalogo_articulos_marcas enable row level security;

create policy "catalogo_art_marca_lee_publico" on public.catalogo_articulos_marcas
  for select using (activo);

create policy "catalogo_art_marca_admin_all" on public.catalogo_articulos_marcas
  for all using (public.is_admin()) with check (public.is_admin());

insert into public.catalogo_articulos_marcas (articulo, marca) values
  ('Aceite', 'Nutrioli'),
  ('Azucar', 'Zulka'),
  ('Azucar', 'HCF'),
  ('Cafe', 'Nescafe'),
  ('Leche', 'Alpura'),
  ('Leche', 'Santa Clara'),
  ('Leche', 'Lala'),
  ('Leche', 'Nutrileche'),
  ('Manteca', 'Inca'),
  ('Sal', 'La Fina'),
  ('Cereal', 'Zucaritas'),
  ('Jalapeno', 'La Costena'),
  ('Huevo', 'San Juan'),
  ('Huevo', 'Bachoco'),
  ('Detergente', 'Mas Color'),
  ('Detergente', 'Ariel'),
  ('Detergente', 'Ace'),
  ('Detergente', 'Foca'),
  ('Panales', 'KleenBebe Suavelastic'),
  ('Panales', 'Huggies'),
  ('Panales', 'Huggies Supreme'),
  ('Panales', 'BBtips')
on conflict (articulo, marca) do nothing;

-- 2) registrar_captura_competencia ahora acepta la unidad TAL CUAL se ve en
--    el empaque (kg, g, lt, ml, pz) y la normaliza antes de guardar.
--    Por que normalizar y no guardar "g"/"ml" directo? Porque la formula de
--    comparativo_competencia() multiplica presentaciones de dos tiendas entre
--    si -- si una tienda se captura en gramos y la otra en kilos, el
--    resultado saldria mal por un factor de 1000 sin que nadie se de cuenta.
--    Normalizando TODO a kg/lt/pz desde que entra, la formula de comparacion
--    no tiene que cambiar nunca y no hay forma de mezclar unidades por error.
drop function if exists public.registrar_captura_competencia(
  text, text, text, text, numeric, numeric, text, numeric, text
);

create or replace function public.registrar_captura_competencia(
  p_numero_empleado text,
  p_articulo text,
  p_marca text,
  p_tienda text,
  p_piezas_por_paquete numeric,
  p_presentacion numeric,
  p_unidad_captura text,   -- lo que eligio el usuario: kg, g, lt, ml o pz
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
  v_presentacion numeric;
  v_unidad text;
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

  -- Normalizacion de unidad: gramos -> kg, mililitros -> lt, el resto igual.
  case lower(coalesce(p_unidad_captura, 'kg'))
    when 'g'  then v_presentacion := p_presentacion / 1000.0; v_unidad := 'kg';
    when 'ml' then v_presentacion := p_presentacion / 1000.0; v_unidad := 'lt';
    when 'kg' then v_presentacion := p_presentacion;          v_unidad := 'kg';
    when 'lt' then v_presentacion := p_presentacion;          v_unidad := 'lt';
    when 'pz' then v_presentacion := p_presentacion;          v_unidad := 'pz';
    else
      raise exception 'Unidad no reconocida: % (usa kg, g, lt, ml o pz)', p_unidad_captura;
  end case;

  insert into public.capturas_competencia (
    numero_empleado, articulo, marca, tienda,
    piezas_por_paquete, presentacion, unidad, precio, notas
  ) values (
    p_numero_empleado, trim(p_articulo), nullif(trim(p_marca), ''), trim(p_tienda),
    p_piezas_por_paquete, v_presentacion, v_unidad, p_precio, nullif(trim(p_notas), '')
  )
  returning id into v_nuevo_id;

  return v_nuevo_id;
end;
$$;

revoke all on function public.registrar_captura_competencia from public;
grant execute on function public.registrar_captura_competencia to anon;

notify pgrst, 'reload schema';
