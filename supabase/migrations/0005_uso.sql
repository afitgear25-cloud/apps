-- Espacio usado (para el indicador de Ajustes). Solo coordinación.
create function public.uso_espacio() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if privado.mi_rol() is distinct from 'coordinacion' then
    raise exception 'Solo coordinación';
  end if;
  return jsonb_build_object(
    'base', pg_database_size(current_database()),
    'fotos', coalesce((select sum((metadata ->> 'size')::bigint) from storage.objects where bucket_id in ('fotos', 'publico')), 0),
    'carpetas', coalesce((
      select jsonb_object_agg(carpeta, bytes) from (
        select split_part(name, '/', 1) as carpeta, sum((metadata ->> 'size')::bigint) as bytes, count(*) as n
        from storage.objects where bucket_id = 'fotos' group by 1
      ) x
    ), '{}'::jsonb),
    'cantidad', (select count(*) from storage.objects where bucket_id = 'fotos')
  );
end $$;
revoke all on function public.uso_espacio() from public, anon;
grant execute on function public.uso_espacio() to authenticated;

-- Los entrenadores pueden borrar las fotos de Comunidad (al borrar un álbum o quitar una foto se libera el espacio).
create policy "fotos: borrar comunidad" on storage.objects for delete to authenticated
  using (bucket_id = 'fotos' and name like 'comunidad/%' and (select privado.mi_rol()) in ('coordinacion', 'entrenador'));
