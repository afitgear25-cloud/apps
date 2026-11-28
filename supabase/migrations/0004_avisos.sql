-- Notificaciones (push) para la app de las familias.
-- Los valores secretos (claves VAPID, secreto compartido, URL de la función) se cargan aparte, nunca en el repositorio:
--   insert into privado.secretos (clave, valor) values ('vapid_publico', '…'), ('vapid_privado', '…'),
--     ('avisos_secreto', '…'), ('avisos_url', 'https://<proyecto>.supabase.co/functions/v1/avisos');

create extension if not exists pg_net;
create extension if not exists pg_cron;

-- Secretos que solo lee el servidor.
create table privado.secretos (clave text primary key, valor text not null);
revoke all on privado.secretos from public, anon, authenticated;

create function public.leer_secreto(nombre text) returns text
language sql stable security definer set search_path = ''
as $$ select valor from privado.secretos where clave = nombre $$;
revoke all on function public.leer_secreto(text) from public, anon, authenticated;
grant execute on function public.leer_secreto(text) to service_role;

-- Celulares suscriptos a los avisos, con las categorías que siguen. Solo la usa el servidor.
create table public.suscripciones (
  id text primary key, -- hash del endpoint
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  equipos text[] not null default '{}',
  creado timestamptz not null default now(),
  actualizado timestamptz not null default now()
);
alter table public.suscripciones enable row level security;
create index on public.suscripciones using gin (equipos);

-- Cuando se publica o cambia algo, se le avisa a la función `avisos`, que decide si manda notificación.
create function privado.avisar() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  destino text;
  secreto text;
begin
  select valor into destino from privado.secretos where clave = 'avisos_url';
  select valor into secreto from privado.secretos where clave = 'avisos_secreto';
  if destino is null or secreto is null then return null; end if;
  perform net.http_post(
    url := destino,
    body := jsonb_build_object(
      'accion', 'cambio', 'tabla', tg_table_name, 'op', tg_op,
      'nuevo', case when tg_op <> 'DELETE' then new.data end,
      'viejo', case when tg_op <> 'INSERT' then old.data end
    ),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-avisos', secreto)
  );
  return null;
end $$;

create trigger avisar after insert or update on public.comunicados for each row execute function privado.avisar();
create trigger avisar after insert or update on public.citaciones for each row execute function privado.avisar();
create trigger avisar after insert on public.albumes for each row execute function privado.avisar();

-- Todos los días a las 9:47 (Argentina): recordatorio de los partidos de mañana con citados sin confirmar.
select cron.schedule(
  'recordatorio-citaciones',
  '47 12 * * *',
  $$ select net.http_post(
       url := (select valor from privado.secretos where clave = 'avisos_url'),
       body := '{"accion":"recordatorios"}'::jsonb,
       headers := jsonb_build_object('Content-Type', 'application/json', 'x-avisos', (select valor from privado.secretos where clave = 'avisos_secreto'))
     ) $$
);
