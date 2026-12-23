-- GEORECON 2.0 - Etapa 22: el comparativo ya no se pisa entre marcas del
-- mismo articulo.
--
-- Problema: comparativo_competencia() se quedaba solo con la captura MAS
-- RECIENTE por (articulo, tienda), sin importar la marca. Si capturabas
-- "Leche Lala" en Sam's y despues "Leche Nutrileche" en Sam's, la segunda
-- borraba a la primera de la vista del comparativo (el dato seguia en la
-- tabla capturas_competencia, nomas ya no se mostraba).
--
-- Fix: el "ultimo por tienda" ahora se calcula por (articulo, tienda, marca)
-- -- asi cada marca conserva su propio renglon. Y el join entre tiendas
-- ahora intenta emparejar por la MISMA marca cuando ambos lados la tienen
-- capturada (asi comparas Lala-vs-Lala, no Lala-vs-Nutrileche); si a
-- cualquiera de los dos lados le falta la marca, sigue comparando de forma
-- permisiva (como antes) para no perder capturas viejas sin marca.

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
    select distinct on (
      lower(unaccent(articulo)),
      lower(unaccent(tienda)),
      lower(unaccent(coalesce(marca, '')))
    )
      articulo, marca, tienda, piezas_por_paquete, presentacion, unidad, precio, creado_en
    from public.capturas_competencia
    where activa
    order by
      lower(unaccent(articulo)),
      lower(unaccent(tienda)),
      lower(unaccent(coalesce(marca, ''))),
      creado_en desc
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
   and (
         r.marca is null or c.marca is null
         or lower(unaccent(r.marca)) = lower(unaccent(c.marca))
       )
  order by r.articulo, r.marca, c.tienda;
$$;

revoke all on function public.comparativo_competencia from public;
grant execute on function public.comparativo_competencia to anon;

notify pgrst, 'reload schema';
