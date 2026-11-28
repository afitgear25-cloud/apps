-- Comunidad: comunicados, álbumes de fotos y códigos de acceso por categoría para la app de las familias.
-- Las familias nunca leen estas tablas directamente: todo pasa por la función `familias` del servidor.

-- ¿Puede este usuario publicar algo dirigido a estas categorías?
-- Coordinación: siempre. Entrenador: solo si todas las categorías son suyas (y no es para todo el club).
create function privado.puede_publicar(equipos jsonb) returns boolean
language sql stable security definer set search_path = ''
as $$
  select case privado.mi_rol()
    when 'coordinacion' then true
    when 'entrenador' then jsonb_typeof(equipos) = 'array' and jsonb_array_length(equipos) > 0
      and (select bool_and(e = any(privado.mis_equipos())) from jsonb_array_elements_text(equipos) e)
    else false
  end
$$;
revoke all on function privado.puede_publicar(jsonb) from public;
grant execute on function privado.puede_publicar(jsonb) to authenticated;

do $$
declare t text;
begin
  foreach t in array array['comunicados','albumes','codigos'] loop
    execute format('create table public.%I (
      id text primary key,
      data jsonb not null,
      equipo_id text,
      updated_at timestamptz not null default now(),
      updated_by uuid
    )', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('create trigger sellar before insert or update on public.%I for each row execute function privado.sellar()', t);
  end loop;

  -- Comunicados y álbumes: coordinación y entrenadores los ven todos; cada uno publica según sus categorías.
  foreach t in array array['comunicados','albumes'] loop
    execute format('create policy "leer" on public.%I for select to authenticated using ((select privado.mi_rol()) in (''coordinacion'', ''entrenador''))', t);
    execute format('create policy "crear" on public.%I for insert to authenticated with check (privado.puede_publicar(data -> ''equipos''))', t);
    execute format('create policy "editar" on public.%I for update to authenticated using (privado.puede_publicar(data -> ''equipos'')) with check (privado.puede_publicar(data -> ''equipos''))', t);
    execute format('create policy "borrar" on public.%I for delete to authenticated using (privado.puede_publicar(data -> ''equipos''))', t);
  end loop;
end $$;

-- Códigos: uno por categoría (id = equipo). Coordinación todos; el entrenador, los de sus equipos.
create policy "leer" on public.codigos for select to authenticated
  using ((select privado.mi_rol()) = 'coordinacion' or ((select privado.mi_rol()) = 'entrenador' and equipo_id = any(privado.mis_equipos())));
create policy "crear" on public.codigos for insert to authenticated
  with check ((select privado.mi_rol()) = 'coordinacion' or ((select privado.mi_rol()) = 'entrenador' and equipo_id = any(privado.mis_equipos())));
create policy "editar" on public.codigos for update to authenticated
  using ((select privado.mi_rol()) = 'coordinacion' or ((select privado.mi_rol()) = 'entrenador' and equipo_id = any(privado.mis_equipos())))
  with check ((select privado.mi_rol()) = 'coordinacion' or ((select privado.mi_rol()) = 'entrenador' and equipo_id = any(privado.mis_equipos())));
create unique index codigos_unicos on public.codigos (upper(data ->> 'codigo'));

alter publication supabase_realtime add table public.comunicados, public.albumes, public.codigos;

-- Intentos fallidos de verificación de DNI (solo los usa la función del servidor; nadie más puede leerla).
create table public.intentos (
  clave text primary key,
  fallos int not null default 0,
  desde timestamptz not null default now()
);
alter table public.intentos enable row level security;
