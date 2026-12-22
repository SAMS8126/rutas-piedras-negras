-- GEORECON 2.0 - Etapa 20: comparativo de competencia insensible a
-- acentos/mayusculas en "articulo" y "tienda".
--
-- Contexto: el campo "Marca" es solo informativo (se muestra entre
-- parentesis junto a la tienda) y NO participa en el join del comparativo,
-- asi que no necesita escribirse identico entre capturas.
--
-- El campo que SI se usa para juntar capturas de distintas tiendas es
-- "articulo" (y el nombre fijo de la tienda de referencia, 'Sam''s Club').
-- Antes el join/distinct era EXACTO (case + acentos), asi que "Jalapeño"
-- vs "jalapeno" vs "JALAPEÑO" se trataban como productos distintos y no se
-- comparaban entre si. Esta etapa lo vuelve insensible a mayusculas y
-- acentos, sin tocar el texto que se guarda ni lo que se ve en pantalla.

create extension if not exists unaccent;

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
    select distinct on (lower(unaccent(articulo)), lower(unaccent(tienda)))
      articulo, marca, tienda, piezas_por_paquete, presentacion, unidad, precio, creado_en
    from public.capturas_competencia
    where activa
    order by lower(unaccent(articulo)), lower(unaccent(tienda)), creado_en desc
  ),
  referencia as (
    select * from ultimas where lower(unaccent(tienda)) = lower(unaccent('Sam''s Club'))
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
  join ultimas c
    on lower(unaccent(c.articulo)) = lower(unaccent(r.articulo))
   and lower(unaccent(c.tienda)) <> lower(unaccent(r.tienda))
  order by r.articulo, c.tienda;
$$;

revoke all on function public.comparativo_competencia from public;
grant execute on function public.comparativo_competencia to anon;

notify pgrst, 'reload schema';
