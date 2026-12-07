-- =====================================================================
-- PushPact · esquema completo de Supabase
-- Pégalo entero en Supabase → SQL Editor → New query → Run.
-- Se puede volver a ejecutar sin romper nada (usa IF NOT EXISTS / OR REPLACE).
-- =====================================================================

-- ---------- Reto (una sola fila compartida) ----------
create table if not exists public.reto (
  id            int primary key default 1 check (id = 1),
  fecha_inicio  date not null default ((now() at time zone 'Europe/Madrid')::date),
  fecha_viaje   date,
  destino       text
);
insert into public.reto (id) values (1) on conflict (id) do nothing;

-- Día del reto (1..120) en hora de España. <= 0 = aún no ha empezado.
create or replace function public.dia_actual()
returns int language sql stable as $$
  select ((now() at time zone 'Europe/Madrid')::date - fecha_inicio) + 1
  from public.reto where id = 1
$$;

-- ---------- Perfiles ----------
create table if not exists public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  nombre        text not null check (char_length(nombre) between 1 and 40),
  avatar_url    text,
  peso_inicial  numeric(5,1),
  created_at    timestamptz not null default now()
);

-- ---------- Tests (día 0 = test inicial; 15, 30 … 120 = re-tests) ----------
create table if not exists public.tests (
  id          bigint generated always as identity primary key,
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  dia         int  not null check (dia between 0 and 120),
  max_reps    int  not null check (max_reps between 1 and 500),
  created_at  timestamptz not null default now(),
  unique (user_id, dia)
);

-- ---------- Series diarias ----------
create table if not exists public.daily_sets (
  user_id        uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  dia            int  not null check (dia between 1 and 120),
  numero_serie   int  not null check (numero_serie between 1 and 12),
  reps_objetivo  int  not null check (reps_objetivo >= 0),
  reps_hechas    int  not null default 0 check (reps_hechas >= 0),
  completada     boolean not null default false,
  es_castigo     boolean not null default false,
  updated_at     timestamptz not null default now(),
  primary key (user_id, dia, numero_serie)
);

-- ---------- Comodines: marcar el día de ayer (máx. 3 en todo el reto) ----------
create table if not exists public.comodines (
  user_id   uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  dia       int  not null check (dia between 1 and 120),
  usado_at  timestamptz not null default now(),
  primary key (user_id, dia)
);

create or replace function public.limitar_comodines()
returns trigger language plpgsql as $$
begin
  if (select count(*) from public.comodines where user_id = new.user_id) >= 3 then
    raise exception 'Ya has usado tus 3 comodines';
  end if;
  if new.dia <> public.dia_actual() - 1 then
    raise exception 'Solo puedes usar un comodín para el día de ayer';
  end if;
  return new;
end $$;
drop trigger if exists trg_limitar_comodines on public.comodines;
create trigger trg_limitar_comodines before insert on public.comodines
  for each row execute function public.limitar_comodines();

-- ---------- Castigos (los elige el otro cuando fallas un día) ----------
create table if not exists public.castigos (
  id           bigint generated always as identity primary key,
  user_id      uuid not null references public.profiles (id) on delete cascade, -- el castigado
  dia          int  not null check (dia between 1 and 120),                      -- día fallado
  elegido_por  uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  descripcion  text not null check (char_length(descripcion) between 1 and 120),
  cumplido     boolean not null default false,
  created_at   timestamptz not null default now(),
  unique (user_id, dia)
);

-- ---------- Peso ----------
create table if not exists public.weights (
  user_id  uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  fecha    date not null default ((now() at time zone 'Europe/Madrid')::date),
  peso     numeric(5,1) not null check (peso between 20 and 300),
  primary key (user_id, fecha)
);

-- ---------- Ánimos ("🔥 vamos") ----------
create table if not exists public.cheers (
  id          bigint generated always as identity primary key,
  from_user   uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  to_user     uuid not null references public.profiles (id) on delete cascade,
  emoji       text not null default '🔥',
  visto_at    timestamptz,
  created_at  timestamptz not null default now()
);

-- ---------- Feed de actividad ----------
create table if not exists public.actividad (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  tipo        text not null,  -- dia_completado | test | castigo | insignia
  dia         int,
  texto       text not null,
  created_at  timestamptz not null default now()
);

-- ---------- Insignias ----------
create table if not exists public.insignias (
  user_id        uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  codigo         text not null,
  conseguida_at  timestamptz not null default now(),
  primary key (user_id, codigo)
);

-- =====================================================================
-- Triggers que rellenan el feed solos
-- =====================================================================
create or replace function public.nombre_de(uid uuid)
returns text language sql stable as $$
  select coalesce((select nombre from public.profiles where id = uid), 'Alguien')
$$;

-- Día completado: todas las series marcadas y las reps hechas llegan al objetivo del día
create or replace function public.feed_dia_completado()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.completada
     and not exists (select 1 from daily_sets
                     where user_id = new.user_id and dia = new.dia and not completada)
     and (select sum(reps_hechas) >= sum(reps_objetivo) from daily_sets
          where user_id = new.user_id and dia = new.dia)
     and not exists (select 1 from actividad
                     where user_id = new.user_id and dia = new.dia and tipo = 'dia_completado') then
    insert into actividad (user_id, tipo, dia, texto)
    values (new.user_id, 'dia_completado', new.dia,
            nombre_de(new.user_id) || ' ha completado el día ' || new.dia || ' 💪');
  end if;
  return new;
end $$;
drop trigger if exists trg_feed_dia on public.daily_sets;
create trigger trg_feed_dia after insert or update on public.daily_sets
  for each row execute function public.feed_dia_completado();

-- Test / re-test
create or replace function public.feed_test()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into actividad (user_id, tipo, dia, texto)
  values (new.user_id, 'test', new.dia,
          case when new.dia = 0
            then nombre_de(new.user_id) || ' ha hecho el test inicial: ' || new.max_reps || ' flexiones 🎯'
            else nombre_de(new.user_id) || ' ha hecho el re-test del día ' || new.dia || ': ' || new.max_reps || ' flexiones 📈'
          end);
  return new;
end $$;
drop trigger if exists trg_feed_test on public.tests;
create trigger trg_feed_test after insert on public.tests
  for each row execute function public.feed_test();

-- Castigo asignado
create or replace function public.feed_castigo()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into actividad (user_id, tipo, dia, texto)
  values (new.user_id, 'castigo', new.dia,
          nombre_de(new.elegido_por) || ' le ha puesto un castigo a ' || nombre_de(new.user_id)
          || ': ' || new.descripcion || ' 😈');
  return new;
end $$;
drop trigger if exists trg_feed_castigo on public.castigos;
create trigger trg_feed_castigo after insert on public.castigos
  for each row execute function public.feed_castigo();

-- Insignia conseguida
create or replace function public.feed_insignia()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into actividad (user_id, tipo, texto)
  values (new.user_id, 'insignia', nombre_de(new.user_id) || ' ha conseguido la insignia ' ||
          case new.codigo
            when 'racha_7'       then '🔥 Semana perfecta'
            when 'mil_flexiones' then '💯 Club de los 1.000'
            when 'primer_retest' then '📈 Más fuerte'
            when 'dia_60'        then '⛰️ Mitad del camino'
            when 'dia_120'       then '🏆 Reto completado'
            else new.codigo
          end);
  return new;
end $$;
drop trigger if exists trg_feed_insignia on public.insignias;
create trigger trg_feed_insignia after insert on public.insignias
  for each row execute function public.feed_insignia();

-- =====================================================================
-- Row Level Security: los dos leéis todo, cada uno escribe lo suyo
-- =====================================================================
alter table public.reto        enable row level security;
alter table public.profiles    enable row level security;
alter table public.tests       enable row level security;
alter table public.daily_sets  enable row level security;
alter table public.comodines   enable row level security;
alter table public.castigos    enable row level security;
alter table public.weights     enable row level security;
alter table public.cheers      enable row level security;
alter table public.actividad   enable row level security;
alter table public.insignias   enable row level security;

do $$
declare t text;
begin
  foreach t in array array['reto','profiles','tests','daily_sets','comodines','castigos',
                           'weights','cheers','actividad','insignias'] loop
    execute format('drop policy if exists "leer_%1$s" on public.%1$I', t);
    execute format('create policy "leer_%1$s" on public.%1$I for select to authenticated using (true)', t);
  end loop;
end $$;

-- reto: cualquiera de los dos puede ajustar fechas y destino
drop policy if exists "editar_reto" on public.reto;
create policy "editar_reto" on public.reto for update to authenticated using (true) with check (true);

-- profiles
drop policy if exists "crear_perfil" on public.profiles;
create policy "crear_perfil" on public.profiles for insert to authenticated with check (id = auth.uid());
drop policy if exists "editar_perfil" on public.profiles;
create policy "editar_perfil" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- tests: el inicial (día 0) o el re-test del día de hoy
drop policy if exists "crear_test" on public.tests;
create policy "crear_test" on public.tests for insert to authenticated
  with check (user_id = auth.uid() and (dia = 0 or dia = public.dia_actual()));
drop policy if exists "editar_test" on public.tests;
create policy "editar_test" on public.tests for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and (dia = 0 or dia = public.dia_actual()));

-- daily_sets: solo el día de hoy, o ayer si has gastado un comodín para ese día
drop policy if exists "crear_series" on public.daily_sets;
create policy "crear_series" on public.daily_sets for insert to authenticated
  with check (user_id = auth.uid() and (
    dia = public.dia_actual()
    or (dia = public.dia_actual() - 1
        and exists (select 1 from public.comodines c where c.user_id = auth.uid() and c.dia = daily_sets.dia))));
drop policy if exists "editar_series" on public.daily_sets;
create policy "editar_series" on public.daily_sets for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and (
    dia = public.dia_actual()
    or (dia = public.dia_actual() - 1
        and exists (select 1 from public.comodines c where c.user_id = auth.uid() and c.dia = daily_sets.dia))));

-- quitar la serie castigo de hoy si recuperas ayer con un comodín
drop policy if exists "borrar_serie_castigo" on public.daily_sets;
create policy "borrar_serie_castigo" on public.daily_sets for delete to authenticated
  using (user_id = auth.uid() and es_castigo and dia = public.dia_actual());

-- comodines
drop policy if exists "usar_comodin" on public.comodines;
create policy "usar_comodin" on public.comodines for insert to authenticated with check (user_id = auth.uid());

-- castigos: lo pone el otro; el castigado lo marca como cumplido
drop policy if exists "poner_castigo" on public.castigos;
create policy "poner_castigo" on public.castigos for insert to authenticated
  with check (elegido_por = auth.uid() and user_id <> auth.uid());
drop policy if exists "cumplir_castigo" on public.castigos;
create policy "cumplir_castigo" on public.castigos for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- weights
drop policy if exists "crear_peso" on public.weights;
create policy "crear_peso" on public.weights for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "editar_peso" on public.weights;
create policy "editar_peso" on public.weights for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "borrar_peso" on public.weights;
create policy "borrar_peso" on public.weights for delete to authenticated using (user_id = auth.uid());

-- cheers: los mandas tú; el que lo recibe lo marca como visto
drop policy if exists "mandar_cheer" on public.cheers;
create policy "mandar_cheer" on public.cheers for insert to authenticated
  with check (from_user = auth.uid() and to_user <> auth.uid());
drop policy if exists "ver_cheer" on public.cheers;
create policy "ver_cheer" on public.cheers for update to authenticated
  using (to_user = auth.uid()) with check (to_user = auth.uid());

-- insignias
drop policy if exists "ganar_insignia" on public.insignias;
create policy "ganar_insignia" on public.insignias for insert to authenticated with check (user_id = auth.uid());

-- actividad: solo la escriben los triggers (no hay política de insert)

-- =====================================================================
-- Realtime: tablas que se escuchan en vivo
-- =====================================================================
do $$
declare t text;
begin
  foreach t in array array['daily_sets','cheers','actividad','castigos','tests','profiles'] loop
    if not exists (select 1 from pg_publication_tables
                   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- =====================================================================
-- Mejoras: hucha del viaje, series extra (variantes) y fotos antes/después
-- =====================================================================

-- ---------- Hucha: euros por cada día fallado ----------
alter table public.reto add column if not exists euros_por_fallo numeric(6,2) not null default 2
  check (euros_por_fallo between 0 and 1000);

-- ---------- Series extra opcionales (variantes desbloqueadas) ----------
create table if not exists public.extras (
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  dia         int  not null check (dia between 1 and 120),
  variante    text not null,
  reps        int  not null check (reps between 1 and 500),
  created_at  timestamptz not null default now(),
  primary key (user_id, dia, variante)
);
alter table public.extras enable row level security;
drop policy if exists "leer_extras" on public.extras;
create policy "leer_extras" on public.extras for select to authenticated using (true);
drop policy if exists "hacer_extra" on public.extras;
create policy "hacer_extra" on public.extras for insert to authenticated
  with check (user_id = auth.uid() and dia = public.dia_actual());
drop policy if exists "deshacer_extra" on public.extras;
create policy "deshacer_extra" on public.extras for delete to authenticated
  using (user_id = auth.uid() and dia = public.dia_actual());

create or replace function public.feed_extra()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from actividad where user_id = new.user_id and dia = new.dia and tipo = 'extra'
                 and texto like '%' || new.variante || '%') then
    insert into actividad (user_id, tipo, dia, texto)
    values (new.user_id, 'extra', new.dia,
            nombre_de(new.user_id) || ' ha hecho una serie extra: ' || new.reps || ' ' ||
            case new.variante
              when 'diamante'   then 'diamante 💎'
              when 'declinadas' then 'declinadas 🪑'
              when 'arquero'    then 'arquero 🏹'
              when 'palmada'    then 'con palmada 👏'
              else new.variante
            end || ' ⭐');
  end if;
  return new;
end $$;
drop trigger if exists trg_feed_extra on public.extras;
create trigger trg_feed_extra after insert on public.extras
  for each row execute function public.feed_extra();

-- ---------- Fotos antes / después (Storage privado, solo vosotros dos) ----------
create table if not exists public.fotos (
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  tipo        text not null check (tipo in ('antes', 'despues')),
  path        text not null,
  created_at  timestamptz not null default now(),
  primary key (user_id, tipo)
);
alter table public.fotos enable row level security;
drop policy if exists "leer_fotos" on public.fotos;
create policy "leer_fotos" on public.fotos for select to authenticated using (true);
drop policy if exists "subir_foto" on public.fotos;
create policy "subir_foto" on public.fotos for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "cambiar_foto" on public.fotos;
create policy "cambiar_foto" on public.fotos for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "borrar_foto" on public.fotos;
create policy "borrar_foto" on public.fotos for delete to authenticated using (user_id = auth.uid());

create or replace function public.feed_foto()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into actividad (user_id, tipo, texto)
    values (new.user_id, 'foto', nombre_de(new.user_id) || ' ha subido su foto del '
            || case new.tipo when 'antes' then 'antes' else 'después' end || ' 📸');
  end if;
  return new;
end $$;
drop trigger if exists trg_feed_foto on public.fotos;
create trigger trg_feed_foto after insert on public.fotos
  for each row execute function public.feed_foto();

-- Bucket privado: cada uno sube a su carpeta (<su id>/...), los dos pueden ver
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "fotos_leer" on storage.objects;
create policy "fotos_leer" on storage.objects for select to authenticated
  using (bucket_id = 'fotos');
drop policy if exists "fotos_subir" on storage.objects;
create policy "fotos_subir" on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "fotos_cambiar" on storage.objects;
create policy "fotos_cambiar" on storage.objects for update to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "fotos_borrar" on storage.objects;
create policy "fotos_borrar" on storage.objects for delete to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = auth.uid()::text);
