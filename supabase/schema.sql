-- =====================================================================
-- PushPact · esquema completo de Supabase
-- Pégalo entero en Supabase → SQL Editor → New query → Run.
-- Se puede volver a ejecutar sin romper nada (usa IF NOT EXISTS / OR REPLACE).
--
-- Cada persona pertenece a un "reto" (solo o cooperativo de 2) y SOLO ve
-- los datos de la gente de su reto. Los retos cooperativos se comparten
-- con un código de 6 letras.
-- =====================================================================

-- ---------- Código de invitación (6 caracteres sin letras confusas) ----------
create or replace function public.nuevo_codigo()
returns text language plpgsql volatile as $$
declare
  letras constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  c text;
begin
  loop
    c := '';
    for i in 1..6 loop
      c := c || substr(letras, 1 + floor(random() * length(letras))::int, 1);
    end loop;
    exit when not exists (select 1 from public.retos where codigo = c);
  end loop;
  return c;
end $$;

-- ---------- Retos (el "camino": modo, duración, dificultad) ----------
create table if not exists public.retos (
  id               uuid primary key default gen_random_uuid(),
  codigo           text not null unique default public.nuevo_codigo(),
  creado_por       uuid not null references auth.users (id) on delete cascade,
  modo             text not null check (modo in ('solo', 'coop')),
  duracion         int  not null check (duracion in (30, 60, 90, 120)),
  dificultad       text not null check (dificultad in ('facil', 'moderada', 'dificil')),
  fecha_inicio     date not null,
  fecha_viaje      date,
  destino          text check (char_length(destino) <= 60),
  euros_por_fallo  numeric(6,2) not null default 2 check (euros_por_fallo between 0 and 1000),
  created_at       timestamptz not null default now()
);

-- Cuántas personas hacen el reto: 1 (solo) o de 2 a 4 (cooperativo)
alter table public.retos add column if not exists jugadores int not null default 1 check (jugadores between 1 and 4);
update public.retos set jugadores = 2 where modo = 'coop' and jugadores < 2;

-- Versión antigua (un único reto compartido): ya no se usa
drop table if exists public.reto;

-- ---------- Perfiles ----------
create table if not exists public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  nombre        text not null check (char_length(nombre) between 1 and 40),
  avatar_url    text,
  peso_inicial  numeric(5,1),
  created_at    timestamptz not null default now()
);
alter table public.profiles add column if not exists reto_id uuid references public.retos (id) on delete set null;
create index if not exists profiles_reto_idx on public.profiles (reto_id);
-- Estilo de entrenamiento de cada persona: muchas series cortas o 3 series largas
alter table public.profiles add column if not exists estilo text not null default 'series' check (estilo in ('series', 'reps'));

-- ---------- Tests (día 0 = test inicial; 15, 30 … = re-tests) ----------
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

-- ---------- Comodines: marcar el día de ayer ----------
create table if not exists public.comodines (
  user_id   uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  dia       int  not null check (dia between 1 and 120),
  usado_at  timestamptz not null default now(),
  primary key (user_id, dia)
);

-- ---------- Castigos (los elige el compañero cuando fallas un día) ----------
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
  tipo        text not null,  -- dia_completado | test | castigo | insignia | extra | foto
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

-- ---------- Series extra opcionales (variantes desbloqueadas) ----------
create table if not exists public.extras (
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  dia         int  not null check (dia between 1 and 120),
  variante    text not null,
  reps        int  not null check (reps between 1 and 500),
  created_at  timestamptz not null default now(),
  primary key (user_id, dia, variante)
);

-- ---------- Fotos antes / después ----------
create table if not exists public.fotos (
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  tipo        text not null check (tipo in ('antes', 'despues')),
  path        text not null,
  created_at  timestamptz not null default now(),
  primary key (user_id, tipo)
);

-- =====================================================================
-- Funciones de ayuda (security definer: las usan las políticas RLS)
-- =====================================================================

-- Mi reto
create or replace function public.mi_reto()
returns uuid language sql stable security definer set search_path = public as $$
  select reto_id from profiles where id = auth.uid()
$$;

-- ¿Esta persona soy yo o está en mi reto?
create or replace function public.mismo_reto(uid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select uid = auth.uid()
      or exists (select 1 from profiles p
                 where p.id = uid and p.reto_id is not null and p.reto_id = public.mi_reto())
$$;

-- Igual, con el id en texto (carpetas de Storage)
create or replace function public.mismo_reto_texto(uid text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles p
                 where p.id::text = uid
                   and (p.id = auth.uid() or (p.reto_id is not null and p.reto_id = public.mi_reto())))
$$;

-- Día del reto (1..duración) en hora de España para quien llama. <= 0 = aún no ha empezado.
create or replace function public.dia_actual()
returns int language sql stable security definer set search_path = public as $$
  select ((now() at time zone 'Europe/Madrid')::date - r.fecha_inicio) + 1
  from retos r where r.id = public.mi_reto()
$$;

create or replace function public.nombre_de(uid uuid)
returns text language sql stable as $$
  select coalesce((select nombre from public.profiles where id = uid), 'Alguien')
$$;

-- =====================================================================
-- Crear un reto / unirse con código (únicas formas de entrar en un reto)
-- =====================================================================
drop function if exists public.crear_reto(text, int, text, date);
create or replace function public.crear_reto(
  p_modo text, p_duracion int, p_dificultad text, p_fecha_inicio date, p_jugadores int default 2
)
returns public.retos language plpgsql security definer set search_path = public as $$
declare r retos;
begin
  if auth.uid() is null then raise exception 'Inicia sesión primero'; end if;
  if not exists (select 1 from profiles where id = auth.uid()) then
    raise exception 'Primero crea tu perfil';
  end if;
  if (select reto_id from profiles where id = auth.uid()) is not null then
    raise exception 'Ya estás en un reto';
  end if;
  if p_fecha_inicio < (now() at time zone 'Europe/Madrid')::date then
    raise exception 'La fecha de inicio no puede ser anterior a hoy';
  end if;
  if p_modo = 'coop' and (p_jugadores is null or p_jugadores not between 2 and 4) then
    raise exception 'En cooperativo sois de 2 a 4 personas';
  end if;
  insert into retos (creado_por, modo, duracion, dificultad, fecha_inicio, jugadores)
  values (auth.uid(), p_modo, p_duracion, p_dificultad, p_fecha_inicio,
          case when p_modo = 'coop' then p_jugadores else 1 end)
  returning * into r;
  update profiles set reto_id = r.id where id = auth.uid();
  return r;
end $$;

-- Ver un reto por su código antes de unirse (sin unirse aún)
drop function if exists public.ver_reto_por_codigo(text);
create or replace function public.ver_reto_por_codigo(p_codigo text)
returns table (modo text, duracion int, dificultad text, fecha_inicio date, creador text, miembros int, jugadores int)
language sql stable security definer set search_path = public as $$
  select r.modo, r.duracion, r.dificultad, r.fecha_inicio, nombre_de(r.creado_por),
         (select count(*)::int from profiles p where p.reto_id = r.id),
         r.jugadores
  from retos r where r.codigo = upper(trim(p_codigo))
$$;

create or replace function public.unirse_a_reto(p_codigo text)
returns public.retos language plpgsql security definer set search_path = public as $$
declare r retos;
begin
  if auth.uid() is null then raise exception 'Inicia sesión primero'; end if;
  if not exists (select 1 from profiles where id = auth.uid()) then
    raise exception 'Primero crea tu perfil';
  end if;
  if (select reto_id from profiles where id = auth.uid()) is not null then
    raise exception 'Ya estás en un reto';
  end if;
  select * into r from retos where codigo = upper(trim(p_codigo)) for update; -- evita que entren dos a la vez en la última plaza
  if not found then raise exception 'Código no válido'; end if;
  if r.modo <> 'coop' then raise exception 'Ese reto es individual'; end if;
  if (select count(*) from profiles where reto_id = r.id) >= r.jugadores then
    raise exception 'Ese reto ya está completo';
  end if;
  if (now() at time zone 'Europe/Madrid')::date > r.fecha_inicio then
    raise exception 'Ese reto ya ha empezado';
  end if;
  update profiles set reto_id = r.id where id = auth.uid();
  return r;
end $$;

-- Salir del reto: borra lo que es de ESE reto (series, comodines, castigos, ánimos,
-- extras, insignias, feed y tests), guarda tu último máximo como test inicial del
-- siguiente y te deja sin reto para crear o unirte a otro. El peso y las fotos se quedan.
-- Si eras el último del reto, el reto se borra.
create or replace function public.salir_del_reto()
returns void language plpgsql security definer set search_path = public as $$
declare
  yo uuid := auth.uid();
  r uuid;
  ultimo int;
begin
  if yo is null then raise exception 'Inicia sesión primero'; end if;
  select reto_id into r from profiles where id = yo;
  if r is null then raise exception 'No estás en ningún reto'; end if;

  select max_reps into ultimo from tests where user_id = yo order by dia desc limit 1;

  update profiles set reto_id = null where id = yo;
  delete from daily_sets where user_id = yo;
  delete from comodines  where user_id = yo;
  delete from castigos   where user_id = yo or elegido_por = yo;
  delete from cheers     where from_user = yo or to_user = yo;
  delete from extras     where user_id = yo;
  delete from insignias  where user_id = yo;
  delete from tests      where user_id = yo;
  if ultimo is not null then
    insert into tests (user_id, dia, max_reps) values (yo, 0, ultimo);
  end if;
  delete from actividad  where user_id = yo; -- al final: el test de arriba también genera feed

  if not exists (select 1 from profiles where reto_id = r) then
    delete from retos where id = r;
  end if;
end $$;

-- El camino (duración, fecha de inicio) solo se cambia antes de empezar; la dificultad, siempre.
create or replace function public.proteger_camino()
returns trigger language plpgsql as $$
declare hoy date := (now() at time zone 'Europe/Madrid')::date;
begin
  if old.fecha_inicio <= hoy
     and (new.fecha_inicio is distinct from old.fecha_inicio or new.duracion is distinct from old.duracion) then
    raise exception 'El reto ya ha empezado: solo se puede cambiar la dificultad';
  end if;
  if new.fecha_inicio is distinct from old.fecha_inicio and new.fecha_inicio < hoy then
    raise exception 'La fecha de inicio no puede ser anterior a hoy';
  end if;
  return new;
end $$;
drop trigger if exists trg_proteger_camino on public.retos;
create trigger trg_proteger_camino before update on public.retos
  for each row execute function public.proteger_camino();

-- Comodines: según la dificultad (fácil 5, moderada 3, difícil 1) y solo para ayer
create or replace function public.limitar_comodines()
returns trigger language plpgsql security definer set search_path = public as $$
declare limite int;
begin
  select case r.dificultad when 'facil' then 5 when 'dificil' then 1 else 3 end
    into limite
    from retos r join profiles p on p.reto_id = r.id where p.id = new.user_id;
  if (select count(*) from comodines where user_id = new.user_id) >= coalesce(limite, 3) then
    raise exception 'Ya has usado todos tus comodines';
  end if;
  if new.dia <> public.dia_actual() - 1 then
    raise exception 'Solo puedes usar un comodín para el día de ayer';
  end if;
  return new;
end $$;
drop trigger if exists trg_limitar_comodines on public.comodines;
create trigger trg_limitar_comodines before insert on public.comodines
  for each row execute function public.limitar_comodines();

-- =====================================================================
-- Triggers que rellenan el feed solos
-- =====================================================================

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
            when 'mitad'         then '⛰️ Mitad del camino'
            when 'final'         then '🏆 Reto completado'
            else new.codigo
          end);
  return new;
end $$;
drop trigger if exists trg_feed_insignia on public.insignias;
create trigger trg_feed_insignia after insert on public.insignias
  for each row execute function public.feed_insignia();

-- Serie extra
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

-- Foto subida
create or replace function public.feed_foto()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into actividad (user_id, tipo, texto)
  values (new.user_id, 'foto', nombre_de(new.user_id) || ' ha subido su foto del '
          || case new.tipo when 'antes' then 'antes' else 'después' end || ' 📸');
  return new;
end $$;
drop trigger if exists trg_feed_foto on public.fotos;
create trigger trg_feed_foto after insert on public.fotos
  for each row execute function public.feed_foto();

-- =====================================================================
-- Permisos por columna: entrar en un reto solo se hace con las funciones de arriba
-- =====================================================================
revoke insert, update, delete on public.retos from anon, authenticated;
grant update (fecha_inicio, fecha_viaje, destino, euros_por_fallo, duracion, dificultad)
  on public.retos to authenticated;

revoke insert, update on public.profiles from anon, authenticated;
grant insert (id, nombre, avatar_url, peso_inicial, estilo) on public.profiles to authenticated;
grant update (id, nombre, avatar_url, peso_inicial, estilo) on public.profiles to authenticated;

revoke execute on function public.crear_reto(text, int, text, date, int) from anon, public;
revoke execute on function public.unirse_a_reto(text) from anon, public;
revoke execute on function public.ver_reto_por_codigo(text) from anon, public;
revoke execute on function public.salir_del_reto() from anon, public;
grant execute on function public.crear_reto(text, int, text, date, int) to authenticated;
grant execute on function public.unirse_a_reto(text) to authenticated;
grant execute on function public.ver_reto_por_codigo(text) to authenticated;
grant execute on function public.salir_del_reto() to authenticated;

-- =====================================================================
-- Row Level Security: cada uno ve lo de su reto y escribe solo lo suyo
-- =====================================================================
alter table public.retos       enable row level security;
alter table public.profiles    enable row level security;
alter table public.tests       enable row level security;
alter table public.daily_sets  enable row level security;
alter table public.comodines   enable row level security;
alter table public.castigos    enable row level security;
alter table public.weights     enable row level security;
alter table public.cheers      enable row level security;
alter table public.actividad   enable row level security;
alter table public.insignias   enable row level security;
alter table public.extras      enable row level security;
alter table public.fotos       enable row level security;

-- Lectura: lo tuyo y lo de tu compañero de reto
do $$
declare t text;
begin
  foreach t in array array['tests','daily_sets','comodines','castigos','weights',
                           'actividad','insignias','extras','fotos'] loop
    execute format('drop policy if exists "leer_%1$s" on public.%1$I', t);
    execute format('create policy "leer_%1$s" on public.%1$I for select to authenticated using (public.mismo_reto(user_id))', t);
  end loop;
end $$;

drop policy if exists "leer_retos" on public.retos;
create policy "leer_retos" on public.retos for select to authenticated using (id = public.mi_reto());
drop policy if exists "editar_reto" on public.retos;
create policy "editar_reto" on public.retos for update to authenticated
  using (id = public.mi_reto()) with check (id = public.mi_reto());

drop policy if exists "leer_profiles" on public.profiles;
create policy "leer_profiles" on public.profiles for select to authenticated using (public.mismo_reto(id));
drop policy if exists "crear_perfil" on public.profiles;
create policy "crear_perfil" on public.profiles for insert to authenticated with check (id = auth.uid());
drop policy if exists "editar_perfil" on public.profiles;
create policy "editar_perfil" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "leer_cheers" on public.cheers;
create policy "leer_cheers" on public.cheers for select to authenticated
  using (from_user = auth.uid() or to_user = auth.uid());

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

-- castigos: lo pone el compañero; el castigado lo marca como cumplido
drop policy if exists "poner_castigo" on public.castigos;
create policy "poner_castigo" on public.castigos for insert to authenticated
  with check (elegido_por = auth.uid() and user_id <> auth.uid() and public.mismo_reto(user_id));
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

-- cheers: los mandas tú a tu compañero; el que lo recibe lo marca como visto
drop policy if exists "mandar_cheer" on public.cheers;
create policy "mandar_cheer" on public.cheers for insert to authenticated
  with check (from_user = auth.uid() and to_user <> auth.uid() and public.mismo_reto(to_user));
drop policy if exists "ver_cheer" on public.cheers;
create policy "ver_cheer" on public.cheers for update to authenticated
  using (to_user = auth.uid()) with check (to_user = auth.uid());

-- insignias
drop policy if exists "ganar_insignia" on public.insignias;
create policy "ganar_insignia" on public.insignias for insert to authenticated with check (user_id = auth.uid());

-- extras: solo el día de hoy
drop policy if exists "hacer_extra" on public.extras;
create policy "hacer_extra" on public.extras for insert to authenticated
  with check (user_id = auth.uid() and dia = public.dia_actual());
drop policy if exists "deshacer_extra" on public.extras;
create policy "deshacer_extra" on public.extras for delete to authenticated
  using (user_id = auth.uid() and dia = public.dia_actual());

-- fotos
drop policy if exists "subir_foto" on public.fotos;
create policy "subir_foto" on public.fotos for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "cambiar_foto" on public.fotos;
create policy "cambiar_foto" on public.fotos for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "borrar_foto" on public.fotos;
create policy "borrar_foto" on public.fotos for delete to authenticated using (user_id = auth.uid());

-- actividad: solo la escriben los triggers (no hay política de insert)

-- =====================================================================
-- Storage: fotos en un bucket privado. Cada uno sube a su carpeta (<su id>/...),
-- y solo la gente de su reto puede verlas.
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "fotos_leer" on storage.objects;
create policy "fotos_leer" on storage.objects for select to authenticated
  using (bucket_id = 'fotos' and public.mismo_reto_texto((storage.foldername(name))[1]));
drop policy if exists "fotos_subir" on storage.objects;
create policy "fotos_subir" on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "fotos_cambiar" on storage.objects;
create policy "fotos_cambiar" on storage.objects for update to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "fotos_borrar" on storage.objects;
create policy "fotos_borrar" on storage.objects for delete to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = auth.uid()::text);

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
