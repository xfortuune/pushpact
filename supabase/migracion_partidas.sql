-- =====================================================================
-- PushPact · migración a PARTIDAS (hasta 3 retos por persona, sincronizados)
--
-- Solo hace falta si tu base de datos es de antes de las partidas (tenía
-- profiles.reto_id). Ejecútala UNA vez y justo después ejecuta schema.sql.
-- Si ya está migrada, no hace nada.
--
-- Qué cambia:
--   - profiles.reto_id → tabla partidas (persona, reto, ranura 1..3)
--   - El entreno es tuyo y va por FECHA (no por día del reto): daily_sets,
--     tests y extras pasan de "dia" a "fecha". Así un mismo entreno cuenta
--     para todas tus partidas.
--   - Comodines, castigos e insignias son de cada partida (llevan reto_id).
-- =====================================================================

create table if not exists public.partidas (
  user_id     uuid not null references public.profiles (id) on delete cascade,
  reto_id     uuid not null references public.retos (id) on delete cascade,
  ranura      int  not null check (ranura between 1 and 3),
  created_at  timestamptz not null default now(),
  primary key (user_id, reto_id),
  unique (user_id, ranura)
);

do $$
begin
  -- Ya migrada: no hay nada que hacer
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'profiles' and column_name = 'reto_id') then
    raise notice 'Ya estaba migrada';
    return;
  end if;

  -- Los triggers del feed se vuelven a crear en schema.sql
  drop trigger if exists trg_feed_dia on public.daily_sets;
  drop trigger if exists trg_feed_test on public.tests;
  drop trigger if exists trg_feed_extra on public.extras;
  drop trigger if exists trg_feed_castigo on public.castigos;
  drop trigger if exists trg_feed_insignia on public.insignias;
  drop trigger if exists trg_limitar_comodines on public.comodines;

  -- 1. Cada persona con reto → partida en la ranura 1
  insert into public.partidas (user_id, reto_id, ranura)
  select id, reto_id, 1 from public.profiles where reto_id is not null
  on conflict do nothing;

  -- 2. Series: dia → fecha
  alter table public.daily_sets add column if not exists fecha date;
  update public.daily_sets s set fecha = r.fecha_inicio + s.dia - 1
    from public.profiles p join public.retos r on r.id = p.reto_id
    where p.id = s.user_id;
  delete from public.daily_sets where fecha is null;
  alter table public.daily_sets drop column dia cascade; -- se lleva la clave y las políticas viejas
  alter table public.daily_sets alter column fecha set not null;
  alter table public.daily_sets add primary key (user_id, fecha, numero_serie);

  -- 3. Tests: el inicial (día 0) con la fecha en que se hizo; los re-tests con su fecha
  alter table public.tests add column if not exists fecha date;
  update public.tests t set fecha = case
      when t.dia = 0 then least((t.created_at at time zone 'Europe/Madrid')::date, r.fecha_inicio)
      else r.fecha_inicio + t.dia - 1 end
    from public.profiles p join public.retos r on r.id = p.reto_id
    where p.id = t.user_id;
  update public.tests set fecha = (created_at at time zone 'Europe/Madrid')::date where fecha is null;
  alter table public.tests drop column dia cascade;
  alter table public.tests alter column fecha set not null;
  alter table public.tests alter column fecha set default ((now() at time zone 'Europe/Madrid')::date);
  alter table public.tests add constraint tests_user_fecha_key unique (user_id, fecha);

  -- 4. Series extra: dia → fecha
  alter table public.extras add column if not exists fecha date;
  update public.extras e set fecha = r.fecha_inicio + e.dia - 1
    from public.profiles p join public.retos r on r.id = p.reto_id
    where p.id = e.user_id;
  delete from public.extras where fecha is null;
  alter table public.extras drop column dia cascade;
  alter table public.extras alter column fecha set not null;
  alter table public.extras add primary key (user_id, fecha, variante);

  -- 5. Comodines de cada partida
  alter table public.comodines add column if not exists reto_id uuid references public.retos (id) on delete cascade;
  update public.comodines c set reto_id = p.reto_id from public.profiles p where p.id = c.user_id;
  delete from public.comodines where reto_id is null;
  alter table public.comodines drop constraint if exists comodines_pkey;
  alter table public.comodines alter column reto_id set not null;
  alter table public.comodines add primary key (user_id, reto_id, dia);

  -- 6. Castigos de cada partida
  alter table public.castigos add column if not exists reto_id uuid references public.retos (id) on delete cascade;
  update public.castigos c set reto_id = p.reto_id from public.profiles p where p.id = c.user_id;
  delete from public.castigos where reto_id is null;
  alter table public.castigos drop constraint if exists castigos_user_id_dia_key;
  alter table public.castigos alter column reto_id set not null;
  alter table public.castigos add constraint castigos_reto_user_dia_key unique (reto_id, user_id, dia);

  -- 7. Insignias de cada partida
  alter table public.insignias add column if not exists reto_id uuid references public.retos (id) on delete cascade;
  update public.insignias i set reto_id = p.reto_id from public.profiles p where p.id = i.user_id;
  delete from public.insignias where reto_id is null;
  alter table public.insignias drop constraint if exists insignias_pkey;
  alter table public.insignias alter column reto_id set not null;
  alter table public.insignias add primary key (user_id, reto_id, codigo);

  -- 8. Feed: de qué partida es (castigos, insignias) y de qué fecha
  alter table public.actividad add column if not exists reto_id uuid references public.retos (id) on delete cascade;
  alter table public.actividad add column if not exists fecha date;

  -- 9. Fuera profiles.reto_id (las políticas que lo usaban se rehacen en schema.sql)
  alter table public.profiles drop column reto_id cascade;
end $$;
