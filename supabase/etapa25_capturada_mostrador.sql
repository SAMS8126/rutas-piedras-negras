-- GEORECON 2.0 - Etapa 25: boton "Capturada" en /productividad, para los
-- asociados de mostrador.
--
-- Pedido de Alex (2026-12-30): /productividad lo van a usar los asociados
-- de mostrador para llevar control de que membresias YA metieron al
-- sistema real (evitar capturarla dos veces). Se necesita una herramienta
-- visual de "ya capturadas" vs "pendientes", separadas en pestanas dentro
-- del mismo panel.
--
-- Esto es un estatus DISTINTO al "estatus_visita" (V/RC/CP/etc, que es el
-- resultado de la visita en campo) -- procesada_mostrador es el flujo de
-- mostrador: ya se tecleo esa membresia en el sistema real o no.
--
-- No hace falta tocar RLS: la politica de UPDATE para admins ya existe
-- desde la etapa 24 y cubre cualquier columna de la tabla.
--
-- Correr en Supabase Dashboard -> SQL Editor -> pegar todo -> Run

alter table public.visitas_campo
  add column if not exists procesada_mostrador boolean not null default false,
  add column if not exists procesada_mostrador_en timestamptz;

notify pgrst, 'reload schema';
