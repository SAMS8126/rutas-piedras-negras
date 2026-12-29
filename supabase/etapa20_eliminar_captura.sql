-- GEORECON 2.0 - Etapa 20: permitir al administrador eliminar capturas
-- erroneas desde /productividad.
--
-- Pedido de Alex (2026-12-29): varios asociados se equivocaron en algunas
-- capturas y hace falta poder borrarlas. Se agrego el boton "Eliminar esta
-- captura" en el modal de detalle de /productividad, pero hacia falta esto:
-- visitas_campo tiene RLS activado y hasta ahora SOLO existia la politica
-- de lectura para admins (visitas_campo_admin_select) -- sin una politica
-- de DELETE, Supabase bloqueaba el borrado aunque el boton ya estuviera ahi.
--
-- Es borrado definitivo (no hay papelera ni "eliminada=true"): nada mas
-- referencia esta tabla por llave foranea, asi que no hay riesgo de romper
-- otros datos, pero no hay forma de deshacerlo -- por eso el boton en
-- productividad.js pide confirmacion explicita antes de borrar.
--
-- Correr en Supabase Dashboard -> SQL Editor -> pegar todo -> Run

create policy "visitas_campo_admin_delete" on public.visitas_campo
  for delete using (public.is_admin());

notify pgrst, 'reload schema';
