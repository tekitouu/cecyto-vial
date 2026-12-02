-- CECyTO Vial: ajustes de permisos y almacenamiento
-- Ejecutar una sola vez en Supabase SQL Editor.

alter table public.profiles add column if not exists avatar_url text;
alter table public.reglamento add column if not exists image_url text;

grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.reglamento to authenticated;
grant select, insert, update, delete on public.conductores to authenticated;
grant select, insert on public.evaluaciones to authenticated;
grant select, insert on public.respuestas_evaluacion to authenticated;
grant usage, select on all sequences in schema public to authenticated;

create or replace function public.es_administrador()
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.profiles where id = auth.uid() and rol = 'Administrador'); $$;

create or replace function public.rol_actual()
returns text language sql stable security definer set search_path = public
as $$ select rol from public.profiles where id = auth.uid(); $$;
revoke all on function public.es_administrador() from public;
revoke all on function public.rol_actual() from public;
grant execute on function public.es_administrador() to authenticated;
grant execute on function public.rol_actual() to authenticated;

alter table public.profiles enable row level security;
alter table public.reglamento enable row level security;
alter table public.conductores enable row level security;

drop policy if exists "Perfil propio o administrador" on public.profiles;
create policy "Perfil propio o administrador" on public.profiles for select to authenticated
using (id = auth.uid() or public.es_administrador());

drop policy if exists "Actualizar perfil propio sin cambiar rol" on public.profiles;
create policy "Actualizar perfil propio sin cambiar rol" on public.profiles for update to authenticated
using (id = auth.uid()) with check (id = auth.uid() and rol = public.rol_actual());

drop policy if exists "Reglamento visible para usuarios autenticados" on public.reglamento;
create policy "Reglamento visible para usuarios autenticados" on public.reglamento for select to authenticated using (true);
drop policy if exists "Administrador administra reglas" on public.reglamento;
create policy "Administrador administra reglas" on public.reglamento for all to authenticated
using (public.es_administrador()) with check (public.es_administrador());

drop policy if exists "Administrador administra conductores" on public.conductores;
create policy "Administrador administra conductores" on public.conductores for all to authenticated
using (public.es_administrador()) with check (public.es_administrador());
drop policy if exists "Conductor consulta sus registros" on public.conductores;
create policy "Conductor consulta sus registros" on public.conductores for select to authenticated
using (perfil_id = auth.uid());

insert into storage.buckets (id, name, public) values ('avatars', 'avatars', true)
on conflict (id) do update set public = true;
drop policy if exists "Avatar público visible" on storage.objects;
create policy "Avatar público visible" on storage.objects for select to public using (bucket_id = 'avatars');
drop policy if exists "Usuario sube su avatar" on storage.objects;
create policy "Usuario sube su avatar" on storage.objects for insert to authenticated
with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "Usuario actualiza su avatar" on storage.objects;
create policy "Usuario actualiza su avatar" on storage.objects for update to authenticated
using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "Usuario elimina su avatar" on storage.objects;
create policy "Usuario elimina su avatar" on storage.objects for delete to authenticated
using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);


-- Imágenes del catálogo: el administrador las sube desde su dispositivo.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('rule-images', 'rule-images', true, 5242880, array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do update set
  public = true,
  file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif'];

drop policy if exists "Imágenes del reglamento visibles" on storage.objects;
create policy "Imágenes del reglamento visibles" on storage.objects
for select to public using (bucket_id = 'rule-images');

drop policy if exists "Administrador sube imágenes del reglamento" on storage.objects;
create policy "Administrador sube imágenes del reglamento" on storage.objects
for insert to authenticated
with check (bucket_id = 'rule-images' and public.es_administrador());

drop policy if exists "Administrador actualiza imágenes del reglamento" on storage.objects;
create policy "Administrador actualiza imágenes del reglamento" on storage.objects
for update to authenticated
using (bucket_id = 'rule-images' and public.es_administrador())
with check (bucket_id = 'rule-images' and public.es_administrador());

drop policy if exists "Administrador elimina imágenes del reglamento" on storage.objects;
create policy "Administrador elimina imágenes del reglamento" on storage.objects
for delete to authenticated
using (bucket_id = 'rule-images' and public.es_administrador());


-- Gestión de cuentas de conductores desde el panel administrativo.
-- La eliminación del listado es lógica: conserva Auth y el historial.
alter table public.profiles add column if not exists activo boolean not null default true;

create or replace function public.admin_actualizar_conductor(p_perfil_id uuid, p_nombre text)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if not public.es_administrador() then
    raise exception 'Solo administración puede editar conductores.';
  end if;
  if p_nombre is null or length(trim(p_nombre)) = 0 then
    raise exception 'El nombre es obligatorio.';
  end if;
  update public.profiles
  set nombre = trim(p_nombre)
  where id = p_perfil_id and rol = 'Conductor' and activo = true;
  if not found then
    raise exception 'No se encontró un conductor activo.';
  end if;
end;
$$;

create or replace function public.admin_desactivar_conductor(p_perfil_id uuid)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if not public.es_administrador() then
    raise exception 'Solo administración puede eliminar conductores del listado.';
  end if;
  update public.profiles
  set activo = false
  where id = p_perfil_id and rol = 'Conductor' and activo = true;
  if not found then
    raise exception 'No se encontró un conductor activo.';
  end if;
end;
$$;

revoke all on function public.admin_actualizar_conductor(uuid, text) from public;
revoke all on function public.admin_desactivar_conductor(uuid) from public;
grant execute on function public.admin_actualizar_conductor(uuid, text) to authenticated;
grant execute on function public.admin_desactivar_conductor(uuid) to authenticated;


-- Funciones del panel del conductor: historial completo, checklist, favoritos y reportes.
alter table public.respuestas_evaluacion
  add column if not exists respuesta_correcta text;

create table if not exists public.reglas_guardadas (
  usuario_id uuid not null references public.profiles(id) on delete cascade,
  reglamento_id bigint not null references public.reglamento(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (usuario_id, reglamento_id)
);

create table if not exists public.checklists_vehiculo (
  usuario_id uuid primary key references public.profiles(id) on delete cascade,
  items integer[] not null default '{}',
  updated_at timestamptz not null default now()
);

create table if not exists public.reportes_riesgo (
  id bigint generated always as identity primary key,
  usuario_id uuid not null references public.profiles(id) on delete cascade,
  tipo text not null,
  ubicacion text not null,
  descripcion text not null,
  imagen_url text,
  created_at timestamptz not null default now()
);

alter table public.reglas_guardadas enable row level security;
alter table public.checklists_vehiculo enable row level security;
alter table public.reportes_riesgo enable row level security;

drop policy if exists "Usuario administra sus reglas guardadas" on public.reglas_guardadas;
create policy "Usuario administra sus reglas guardadas" on public.reglas_guardadas
for all to authenticated using (usuario_id = auth.uid())
with check (usuario_id = auth.uid());

drop policy if exists "Usuario administra su checklist" on public.checklists_vehiculo;
create policy "Usuario administra su checklist" on public.checklists_vehiculo
for all to authenticated using (usuario_id = auth.uid())
with check (usuario_id = auth.uid());

drop policy if exists "Usuario consulta sus reportes" on public.reportes_riesgo;
create policy "Usuario consulta sus reportes" on public.reportes_riesgo
for select to authenticated using (usuario_id = auth.uid());
drop policy if exists "Usuario crea sus reportes" on public.reportes_riesgo;
create policy "Usuario crea sus reportes" on public.reportes_riesgo
for insert to authenticated with check (usuario_id = auth.uid());

grant select, insert, delete on public.reglas_guardadas to authenticated;
grant select, insert, update on public.checklists_vehiculo to authenticated;
grant select, insert on public.reportes_riesgo to authenticated;
grant usage, select on sequence public.reportes_riesgo_id_seq to authenticated;
grant select, insert on public.respuestas_evaluacion to authenticated;

-- La política permite al usuario leer sus respuestas ligadas a sus propios intentos.
drop policy if exists "Usuario consulta respuestas de sus intentos" on public.respuestas_evaluacion;
create policy "Usuario consulta respuestas de sus intentos" on public.respuestas_evaluacion
for select to authenticated using (
  exists (select 1 from public.evaluaciones e
          where e.id = evaluacion_id and e.usuario_id = auth.uid())
);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('risk-reports', 'risk-reports', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set
  public = true,
  file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg','image/png','image/webp'];

drop policy if exists "Fotos de reportes visibles" on storage.objects;
create policy "Fotos de reportes visibles" on storage.objects
for select to public using (bucket_id = 'risk-reports');
drop policy if exists "Usuario sube foto de su reporte" on storage.objects;
create policy "Usuario sube foto de su reporte" on storage.objects
for insert to authenticated with check (
  bucket_id = 'risk-reports' and (storage.foldername(name))[1] = auth.uid()::text
);


-- Gestión administrativa de reportes viales. Ejecutar en Supabase SQL Editor.
alter table public.reportes_riesgo add column if not exists estado text not null default 'Pendiente';
drop policy if exists "Administrador consulta todos los reportes" on public.reportes_riesgo;
create policy "Administrador consulta todos los reportes" on public.reportes_riesgo
for select to authenticated using (public.es_administrador());
drop policy if exists "Administrador actualiza estado de reportes" on public.reportes_riesgo;
create policy "Administrador actualiza estado de reportes" on public.reportes_riesgo
for update to authenticated using (public.es_administrador()) with check (public.es_administrador());
grant update on public.reportes_riesgo to authenticated;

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
