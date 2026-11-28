-- Imágenes de propaganda (sponsors, eventos) que rotan en la app de las familias.
-- Reemplazan a los álbumes de fotos (las fotos de los partidos se comparten por WhatsApp).
create table public.banners (
  id text primary key,
  data jsonb not null,
  equipo_id text,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
alter table public.banners enable row level security;
create trigger sellar before insert or update on public.banners for each row execute function privado.sellar();
create policy "leer" on public.banners for select to authenticated using ((select privado.mi_rol()) in ('coordinacion', 'entrenador'));
create policy "crear" on public.banners for insert to authenticated with check (privado.puede_publicar(data -> 'equipos'));
create policy "editar" on public.banners for update to authenticated using (privado.puede_publicar(data -> 'equipos')) with check (privado.puede_publicar(data -> 'equipos'));
create policy "borrar" on public.banners for delete to authenticated using (privado.puede_publicar(data -> 'equipos'));
alter publication supabase_realtime add table public.banners;
drop trigger if exists avisar on public.albumes;
