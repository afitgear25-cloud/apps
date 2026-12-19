-- Sueldos de profesores, gastos e ingresos del club y planificación de entrenamientos.
-- Personal, sueldos y movimientos: solo coordinación y administración (datos sensibles).
-- Planificaciones: coordinación ve todo; cada entrenador, solo las de sus equipos.

create table public.personal (id text primary key, data jsonb not null, equipo_id text, updated_at timestamptz not null default now(), updated_by uuid);
create table public.sueldos (id text primary key, data jsonb not null, equipo_id text, updated_at timestamptz not null default now(), updated_by uuid);
create table public.movimientos (id text primary key, data jsonb not null, equipo_id text, updated_at timestamptz not null default now(), updated_by uuid);
create table public.planificaciones (id text primary key, data jsonb not null, equipo_id text, updated_at timestamptz not null default now(), updated_by uuid);

do $$
declare t text;
begin
  foreach t in array array['personal', 'sueldos', 'movimientos', 'planificaciones'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create trigger sellar before insert or update on public.%I for each row execute function privado.sellar()', t);
    execute format('alter publication supabase_realtime add table public.%I', t);
  end loop;
  foreach t in array array['personal', 'sueldos', 'movimientos'] loop
    execute format('create policy "leer" on public.%I for select to authenticated using ((select privado.mi_rol()) in (''coordinacion'', ''administracion''))', t);
    execute format('create policy "crear" on public.%I for insert to authenticated with check ((select privado.mi_rol()) in (''coordinacion'', ''administracion''))', t);
    execute format('create policy "editar" on public.%I for update to authenticated using ((select privado.mi_rol()) in (''coordinacion'', ''administracion'')) with check ((select privado.mi_rol()) in (''coordinacion'', ''administracion''))', t);
    execute format('create policy "borrar" on public.%I for delete to authenticated using ((select privado.mi_rol()) in (''coordinacion'', ''administracion''))', t);
  end loop;
end $$;

create policy "leer" on public.planificaciones for select to authenticated
  using ((select privado.mi_rol()) = 'coordinacion' or ((select privado.mi_rol()) = 'entrenador' and equipo_id = any(privado.mis_equipos())));
create policy "crear" on public.planificaciones for insert to authenticated
  with check ((select privado.mi_rol()) = 'coordinacion' or ((select privado.mi_rol()) = 'entrenador' and equipo_id = any(privado.mis_equipos())));
create policy "editar" on public.planificaciones for update to authenticated
  using ((select privado.mi_rol()) = 'coordinacion' or ((select privado.mi_rol()) = 'entrenador' and equipo_id = any(privado.mis_equipos())))
  with check ((select privado.mi_rol()) = 'coordinacion' or ((select privado.mi_rol()) = 'entrenador' and equipo_id = any(privado.mis_equipos())));
create policy "borrar" on public.planificaciones for delete to authenticated
  using ((select privado.mi_rol()) = 'coordinacion' or ((select privado.mi_rol()) = 'entrenador' and equipo_id = any(privado.mis_equipos())));

-- Administración puede borrar las fotos de comprobantes que reemplaza o elimina.
create policy "fotos: borrar comprobantes" on storage.objects for delete to authenticated
  using (bucket_id = 'fotos' and name like 'comprobantes/%' and (select privado.mi_rol()) in ('coordinacion', 'administracion'));
