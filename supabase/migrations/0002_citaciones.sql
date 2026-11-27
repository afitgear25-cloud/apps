-- Citaciones a partidos (por equipo y competición) y respuestas de transporte de las familias.
-- Las familias responden desde su app a través de una función del servidor (no acceden a estas tablas).

do $$
declare t text;
begin
  foreach t in array array['citaciones','respuestas'] loop
    execute format('create table public.%I (
      id text primary key,
      data jsonb not null,
      equipo_id text,
      updated_at timestamptz not null default now(),
      updated_by uuid
    )', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('create trigger sellar before insert or update on public.%I for each row execute function privado.sellar()', t);
    execute format('create index on public.%I (equipo_id)', t);
    -- Coordinación ve y edita todo; el entrenador, solo lo de sus equipos.
    execute format('create policy "leer" on public.%I for select to authenticated using ((select privado.mi_rol()) = ''coordinacion'' or ((select privado.mi_rol()) = ''entrenador'' and equipo_id = any(privado.mis_equipos())))', t);
    execute format('create policy "crear" on public.%I for insert to authenticated with check ((select privado.mi_rol()) = ''coordinacion'' or ((select privado.mi_rol()) = ''entrenador'' and equipo_id = any(privado.mis_equipos())))', t);
    execute format('create policy "editar" on public.%I for update to authenticated using ((select privado.mi_rol()) = ''coordinacion'' or ((select privado.mi_rol()) = ''entrenador'' and equipo_id = any(privado.mis_equipos()))) with check ((select privado.mi_rol()) = ''coordinacion'' or ((select privado.mi_rol()) = ''entrenador'' and equipo_id = any(privado.mis_equipos())))', t);
    execute format('create policy "borrar" on public.%I for delete to authenticated using ((select privado.mi_rol()) = ''coordinacion'' or ((select privado.mi_rol()) = ''entrenador'' and equipo_id = any(privado.mis_equipos())))', t);
  end loop;
end $$;

alter publication supabase_realtime add table public.citaciones, public.respuestas;

-- Teléfono del entrenador (para el botón "Avisar al entrenador" de la app de familias).
alter table public.perfiles add column telefono text not null default '';
