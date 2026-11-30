-- Ejecutar una sola vez en Supabase > SQL Editor > New query.
-- Agrega estado de seguimiento y permite que administración consulte y actualice reportes.
alter table public.reportes_riesgo
  add column if not exists estado text not null default 'Pendiente';

drop policy if exists "Administrador consulta todos los reportes" on public.reportes_riesgo;
create policy "Administrador consulta todos los reportes"
on public.reportes_riesgo for select to authenticated
using (public.es_administrador());

drop policy if exists "Administrador actualiza estado de reportes" on public.reportes_riesgo;
create policy "Administrador actualiza estado de reportes"
on public.reportes_riesgo for update to authenticated
using (public.es_administrador())
with check (public.es_administrador());

grant select, insert, update on public.reportes_riesgo to authenticated;
