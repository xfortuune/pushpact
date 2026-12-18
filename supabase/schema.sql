-- =====================================================================
-- PushPact · esquema completo de Supabase
-- Pégalo entero en Supabase → SQL Editor → New query → Run.
-- Se puede volver a ejecutar sin romper nada (usa IF NOT EXISTS / OR REPLACE).
-- ¿Base de datos de antes de las partidas? Ejecuta antes migracion_partidas.sql.
--
-- Cada persona tiene hasta 3 PARTIDAS (retos solo o cooperativos de 2 a 4).
-- El entreno es de la persona y va por FECHA: lo que haces un día cuenta en
-- todas tus partidas. Comodines, castigos, insignias y hucha son de cada partida.
-- Solo ves los datos de la gente con la que compartes alguna partida.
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
-- Sin tope: si alguien se une con el código y ya estabais todos, el grupo crece
alter table public.retos drop constraint if exists retos_jugadores_check;
alter table public.retos add constraint retos_jugadores_check check (jugadores >= 1);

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
-- Estilo de entrenamiento de cada persona: muchas series cortas o 3 series largas
alter table public.profiles add column if not exists estilo text not null default 'series' check (estilo in ('series', 'reps'));

-- ---------- Partidas: los retos de cada persona (hasta 3 ranuras) ----------
create table if not exists public.partidas (
  user_id     uuid not null references public.profiles (id) on delete cascade,
  reto_id     uuid not null references public.retos (id) on delete cascade,
  ranura      int  not null check (ranura between 1 and 3),
  created_at  timestamptz not null default now(),
  primary key (user_id, reto_id),
  unique (user_id, ranura)
);
-- Primer día que juegas en la partida (los que se unen a mitad empiezan ese día)
alter table public.partidas add column if not exists desde date;
update public.partidas p set desde = r.fecha_inicio from public.retos r where r.id = p.reto_id and p.desde is null;
create index if not exists partidas_reto_idx on public.partidas (reto_id);

-- ---------- Tests de máximo (uno por fecha; el primero es el inicial) ----------
create table if not exists public.tests (
  id          bigint generated always as identity primary key,
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  fecha       date not null default ((now() at time zone 'Europe/Madrid')::date),
  max_reps    int  not null check (max_reps between 1 and 500),
  created_at  timestamptz not null default now(),
  unique (user_id, fecha)
);

-- ---------- Series del entreno de cada día (por fecha: cuentan en todas tus partidas) ----------
create table if not exists public.daily_sets (
  user_id        uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  fecha          date not null,
  numero_serie   int  not null check (numero_serie between 1 and 12),
  reps_objetivo  int  not null check (reps_objetivo >= 0),
  reps_hechas    int  not null default 0 check (reps_hechas >= 0),
  completada     boolean not null default false,
  es_castigo     boolean not null default false,
  updated_at     timestamptz not null default now(),
  primary key (user_id, fecha, numero_serie)
);
-- Variante de flexión de la serie (diamante, declinadas…); null = normal
alter table public.daily_sets add column if not exists variante text check (char_length(variante) <= 30);

-- ---------- Comodines: marcar el día de ayer (cada partida tiene los suyos) ----------
create table if not exists public.comodines (
  user_id   uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  reto_id   uuid not null references public.retos (id) on delete cascade,
  dia       int  not null check (dia between 1 and 120),
  usado_at  timestamptz not null default now(),
  primary key (user_id, reto_id, dia)
);

-- ---------- Castigos (los elige un compañero de la partida cuando fallas un día) ----------
create table if not exists public.castigos (
  id           bigint generated always as identity primary key,
  reto_id      uuid not null references public.retos (id) on delete cascade,
  user_id      uuid not null references public.profiles (id) on delete cascade, -- el castigado
  dia          int  not null check (dia between 1 and 120),                      -- día fallado
  elegido_por  uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  descripcion  text not null check (char_length(descripcion) between 1 and 120),
  cumplido     boolean not null default false,
  created_at   timestamptz not null default now(),
  unique (reto_id, user_id, dia)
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
  reto_id     uuid references public.retos (id) on delete cascade, -- solo lo que es de una partida
  fecha       date,
  dia         int,           -- (antiguo)
  texto       text not null,
  created_at  timestamptz not null default now()
);

-- ---------- Insignias (de cada partida) ----------
create table if not exists public.insignias (
  user_id        uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  reto_id        uuid not null references public.retos (id) on delete cascade,
  codigo         text not null,
  conseguida_at  timestamptz not null default now(),
  primary key (user_id, reto_id, codigo)
);

-- ---------- Series extra opcionales (variantes desbloqueadas) ----------
create table if not exists public.extras (
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  fecha       date not null,
  variante    text not null,
  reps        int  not null check (reps between 1 and 500),
  created_at  timestamptz not null default now(),
  primary key (user_id, fecha, variante)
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

-- Hoy en España
create or replace function public.hoy()
returns date language sql stable as $$
  select (now() at time zone 'Europe/Madrid')::date
$$;

-- ¿Estoy en esta partida?
create or replace function public.en_reto(rid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from partidas where user_id = auth.uid() and reto_id = rid)
$$;

-- ¿Esta persona soy yo o comparte alguna partida conmigo?
create or replace function public.mismo_reto(uid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select uid = auth.uid()
      or exists (select 1 from partidas a join partidas b on b.reto_id = a.reto_id
                 where a.user_id = auth.uid() and b.user_id = uid)
$$;

-- Igual, con el id en texto (carpetas de Storage)
create or replace function public.mismo_reto_texto(uid text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles p where p.id::text = uid and public.mismo_reto(p.id))
$$;

-- Día de una partida (1..duración) en una fecha. <= 0 = aún no ha empezado.
create or replace function public.dia_de(rid uuid, f date default public.hoy())
returns int language sql stable security definer set search_path = public as $$
  select (f - r.fecha_inicio) + 1 from retos r where r.id = rid
$$;

create or replace function public.nombre_de(uid uuid)
returns text language sql stable as $$
  select coalesce((select nombre from public.profiles where id = uid), 'Alguien')
$$;

-- Primera ranura libre (1..3) de una persona, o null si tiene las 3 ocupadas
create or replace function public.ranura_libre(uid uuid)
returns int language sql stable security definer set search_path = public as $$
  select min(n) from generate_series(1, 3) n
  where not exists (select 1 from partidas where user_id = uid and ranura = n)
$$;

-- =====================================================================
-- Crear un reto / unirse con código / salir (únicas formas de tocar partidas)
-- =====================================================================
drop function if exists public.crear_reto(text, int, text, date);
create or replace function public.crear_reto(
  p_modo text, p_duracion int, p_dificultad text, p_fecha_inicio date, p_jugadores int default 2
)
returns public.retos language plpgsql security definer set search_path = public as $$
declare r retos; n int;
begin
  if auth.uid() is null then raise exception 'Inicia sesión primero'; end if;
  if not exists (select 1 from profiles where id = auth.uid()) then
    raise exception 'Primero crea tu perfil';
  end if;
  n := ranura_libre(auth.uid());
  if n is null then raise exception 'Ya tienes 3 partidas: borra una para crear otra'; end if;
  if p_fecha_inicio < hoy() then
    raise exception 'La fecha de inicio no puede ser anterior a hoy';
  end if;
  if p_modo = 'coop' and (p_jugadores is null or p_jugadores not between 2 and 4) then
    raise exception 'En cooperativo sois de 2 a 4 personas';
  end if;
  insert into retos (creado_por, modo, duracion, dificultad, fecha_inicio, jugadores)
  values (auth.uid(), p_modo, p_duracion, p_dificultad, p_fecha_inicio,
          case when p_modo = 'coop' then p_jugadores else 1 end)
  returning * into r;
  insert into partidas (user_id, reto_id, ranura, desde) values (auth.uid(), r.id, n, r.fecha_inicio);
  return r;
end $$;

-- Ver un reto por su código antes de unirse (sin unirse aún)
drop function if exists public.ver_reto_por_codigo(text);
create or replace function public.ver_reto_por_codigo(p_codigo text)
returns table (modo text, duracion int, dificultad text, fecha_inicio date, creador text, miembros int, jugadores int)
language sql stable security definer set search_path = public as $$
  select r.modo, r.duracion, r.dificultad, r.fecha_inicio, nombre_de(r.creado_por),
         (select count(*)::int from partidas p where p.reto_id = r.id),
         r.jugadores
  from retos r where r.codigo = upper(trim(p_codigo))
$$;

create or replace function public.unirse_a_reto(p_codigo text)
returns public.retos language plpgsql security definer set search_path = public as $$
declare r retos; n int;
begin
  if auth.uid() is null then raise exception 'Inicia sesión primero'; end if;
  if not exists (select 1 from profiles where id = auth.uid()) then
    raise exception 'Primero crea tu perfil';
  end if;
  select * into r from retos where codigo = upper(trim(p_codigo)) for update; -- evita que entren dos a la vez en la última plaza
  if not found then raise exception 'Código no válido'; end if;
  if r.modo <> 'coop' then raise exception 'Ese reto es individual'; end if;
  if exists (select 1 from partidas where user_id = auth.uid() and reto_id = r.id) then
    raise exception 'Ya estás en ese reto';
  end if;
  -- Nunca está «completo»: si ya estabais todos, el grupo crece una plaza
  if (select count(*) from partidas where reto_id = r.id) >= r.jugadores then
    update retos set jugadores = jugadores + 1 where id = r.id returning * into r;
  end if;
  -- Se puede entrar a mitad: empiezas hoy (los días anteriores no cuentan como fallados)
  if hoy() > r.fecha_inicio + r.duracion - 1 then
    raise exception 'Ese reto ya ha terminado';
  end if;
  n := ranura_libre(auth.uid());
  if n is null then raise exception 'Ya tienes 3 partidas: borra una para unirte a otra'; end if;
  insert into partidas (user_id, reto_id, ranura, desde) values (auth.uid(), r.id, n, greatest(r.fecha_inicio, hoy()));
  return r;
end $$;

-- Salir de una partida: borra lo que es de ESA partida (comodines, castigos,
-- insignias y su feed). Tu entreno, tests, peso y fotos son tuyos y se quedan.
-- Si eras el último, el reto se borra.
drop function if exists public.salir_del_reto();
create or replace function public.salir_del_reto(p_reto uuid)
returns void language plpgsql security definer set search_path = public as $$
declare yo uuid := auth.uid();
begin
  if yo is null then raise exception 'Inicia sesión primero'; end if;
  if not exists (select 1 from partidas where user_id = yo and reto_id = p_reto) then
    raise exception 'No estás en esa partida';
  end if;
  delete from partidas  where user_id = yo and reto_id = p_reto;
  delete from comodines where user_id = yo and reto_id = p_reto;
  delete from castigos  where reto_id = p_reto and (user_id = yo or elegido_por = yo);
  delete from insignias where user_id = yo and reto_id = p_reto;
  delete from actividad where user_id = yo and reto_id = p_reto;
  if not exists (select 1 from partidas where reto_id = p_reto) then
    delete from retos where id = p_reto;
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

-- Comodines: según la dificultad de la partida (fácil 5, moderada 3, difícil 1) y solo para ayer
create or replace function public.limitar_comodines()
returns trigger language plpgsql security definer set search_path = public as $$
declare limite int;
begin
  select case r.dificultad when 'facil' then 5 when 'dificil' then 1 else 3 end
    into limite from retos r where r.id = new.reto_id;
  if (select count(*) from comodines where user_id = new.user_id and reto_id = new.reto_id) >= coalesce(limite, 3) then
    raise exception 'Ya has usado todos tus comodines';
  end if;
  if new.dia <> public.dia_de(new.reto_id) - 1 then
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

-- Entreno completado: todas las series marcadas y las reps hechas llegan al objetivo del día
create or replace function public.feed_dia_completado()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.completada
     and not exists (select 1 from daily_sets
                     where user_id = new.user_id and fecha = new.fecha and not completada)
     and (select sum(reps_hechas) >= sum(reps_objetivo) from daily_sets
          where user_id = new.user_id and fecha = new.fecha)
     and not exists (select 1 from actividad
                     where user_id = new.user_id and fecha = new.fecha and tipo = 'dia_completado') then
    insert into actividad (user_id, tipo, fecha, texto)
    values (new.user_id, 'dia_completado', new.fecha,
            nombre_de(new.user_id) || ' ha completado su entreno del día 💪');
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
  insert into actividad (user_id, tipo, fecha, texto)
  values (new.user_id, 'test', new.fecha,
          case when not exists (select 1 from tests where user_id = new.user_id and fecha < new.fecha)
            then nombre_de(new.user_id) || ' ha hecho el test inicial: ' || new.max_reps || ' flexiones 🎯'
            else nombre_de(new.user_id) || ' ha hecho un re-test: ' || new.max_reps || ' flexiones 📈'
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
  insert into actividad (user_id, tipo, reto_id, dia, texto)
  values (new.user_id, 'castigo', new.reto_id, new.dia,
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
  insert into actividad (user_id, tipo, reto_id, texto)
  values (new.user_id, 'insignia', new.reto_id, nombre_de(new.user_id) || ' ha conseguido la insignia ' ||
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
  if not exists (select 1 from actividad where user_id = new.user_id and fecha = new.fecha and tipo = 'extra'
                 and texto like '%' || new.variante || '%') then
    insert into actividad (user_id, tipo, fecha, texto)
    values (new.user_id, 'extra', new.fecha,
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

revoke insert, update, delete on public.partidas from anon, authenticated;

revoke execute on function public.crear_reto(text, int, text, date, int) from anon, public;
revoke execute on function public.unirse_a_reto(text) from anon, public;
revoke execute on function public.ver_reto_por_codigo(text) from anon, public;
revoke execute on function public.salir_del_reto(uuid) from anon, public;
grant execute on function public.crear_reto(text, int, text, date, int) to authenticated;
grant execute on function public.unirse_a_reto(text) to authenticated;
grant execute on function public.ver_reto_por_codigo(text) to authenticated;
grant execute on function public.salir_del_reto(uuid) to authenticated;

-- =====================================================================
-- Row Level Security: cada uno ve lo de sus partidas y escribe solo lo suyo
-- =====================================================================
alter table public.retos       enable row level security;
alter table public.profiles    enable row level security;
alter table public.partidas    enable row level security;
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

-- Lectura: lo tuyo y lo de quien comparte alguna partida contigo
do $$
declare t text;
begin
  foreach t in array array['tests','daily_sets','comodines','castigos','weights',
                           'actividad','insignias','extras','fotos'] loop
    execute format('drop policy if exists "leer_%1$s" on public.%1$I', t);
    execute format('create policy "leer_%1$s" on public.%1$I for select to authenticated using (public.mismo_reto(user_id))', t);
  end loop;
end $$;

drop policy if exists "leer_partidas" on public.partidas;
create policy "leer_partidas" on public.partidas for select to authenticated using (public.en_reto(reto_id));

drop policy if exists "leer_retos" on public.retos;
create policy "leer_retos" on public.retos for select to authenticated using (public.en_reto(id));
drop policy if exists "editar_reto" on public.retos;
create policy "editar_reto" on public.retos for update to authenticated
  using (public.en_reto(id)) with check (public.en_reto(id));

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

-- tests: el de hoy (inicial o re-test)
drop policy if exists "crear_test" on public.tests;
create policy "crear_test" on public.tests for insert to authenticated
  with check (user_id = auth.uid() and fecha = public.hoy());
drop policy if exists "editar_test" on public.tests;
create policy "editar_test" on public.tests for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and fecha = public.hoy());

-- =====================================================================
-- Pases: chill pass (1 día de descanso por semana, de lunes a domingo) y
-- pase nocturno (turno de noche, con foto del cuadrante; máx. 3 por semana).
-- Son de la persona: valen para todas sus partidas a la vez, como el entreno.
-- =====================================================================
create table if not exists public.pases (
  user_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  fecha      date not null,
  tipo       text not null check (tipo in ('chill', 'nocturno')),
  -- nocturno: 'ampliado' = hasta las 14:00 del día siguiente; 'repartir' = en los 2 días siguientes
  modo       text check (modo in ('ampliado', 'repartir')),
  foto       text check (char_length(foto) <= 200), -- ruta en el bucket 'cuadrantes'
  created_at timestamptz not null default now(),
  primary key (user_id, fecha),
  constraint pases_forma check (
    (tipo = 'chill' and modo is null and foto is null) or
    (tipo = 'nocturno' and modo is not null and foto is not null))
);
alter table public.pases enable row level security;

-- Series extra que salen de repartir un turno de noche
alter table public.daily_sets add column if not exists es_deuda boolean not null default false;
-- Foto que acompaña a una actividad (el cuadrante del pase nocturno)
alter table public.actividad add column if not exists foto text;

-- Hora en España
create or replace function public.hora_madrid()
returns time language sql stable as $$
  select (now() at time zone 'Europe/Madrid')::time
$$;

-- Cuántos pases de un tipo llevas en la semana (lunes a domingo) de una fecha
create or replace function public.pases_en_semana(p_tipo text, f date)
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from pases
  where user_id = auth.uid() and tipo = p_tipo and date_trunc('week', fecha) = date_trunc('week', f)
$$;

-- ¿Ayer trabajaste de noche con horario ampliado y aún no son las 14:00?
create or replace function public.nocturno_ampliado(f date)
returns boolean language sql stable security definer set search_path = public as $$
  select f = hoy() - 1 and hora_madrid() < time '14:00'
     and exists (select 1 from pases where user_id = auth.uid() and fecha = f
                 and tipo = 'nocturno' and modo = 'ampliado')
$$;

drop policy if exists "leer_pases" on public.pases;
create policy "leer_pases" on public.pases for select to authenticated using (public.mismo_reto(user_id));
drop policy if exists "usar_pase" on public.pases;
create policy "usar_pase" on public.pases for insert to authenticated
  with check (user_id = auth.uid() and (
    (tipo = 'chill' and fecha in (public.hoy(), public.hoy() - 1)
     and public.pases_en_semana('chill', fecha) = 0)
    or
    (tipo = 'nocturno'
     and (fecha = public.hoy() or (fecha = public.hoy() - 1 and public.hora_madrid() < time '14:00'))
     and public.pases_en_semana('nocturno', fecha) < 3
     and (storage.foldername(foto))[1] = auth.uid()::text)));
-- Deshacer un pase de hoy (por si te equivocas)
drop policy if exists "quitar_pase" on public.pases;
create policy "quitar_pase" on public.pases for delete to authenticated
  using (user_id = auth.uid() and fecha = public.hoy());

-- Al feed
create or replace function public.feed_pase()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into actividad (user_id, tipo, fecha, texto, foto)
  values (new.user_id, 'pase', new.fecha,
          case when new.tipo = 'chill' then
            nombre_de(new.user_id) || ' se ha tomado su chill pass 😎'
            || case when new.fecha < hoy() then ' (para ayer)' else '' end
          else
            nombre_de(new.user_id) || ' trabaja de noche 🌙 · '
            || case new.modo when 'ampliado' then 'hará las flexiones al salir (hasta las 14:00)'
                             else 'reparte sus flexiones en los 2 próximos días' end
          end,
          case when new.tipo = 'nocturno' then new.foto end);
  return new;
end $$;
drop trigger if exists trg_feed_pase on public.pases;
create trigger trg_feed_pase after insert on public.pases
  for each row execute function public.feed_pase();

-- Fotos de los cuadrantes: bucket privado, cada uno en su carpeta, las ve la gente de sus partidas
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cuadrantes', 'cuadrantes', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
drop policy if exists "cuadrantes_leer" on storage.objects;
create policy "cuadrantes_leer" on storage.objects for select to authenticated
  using (bucket_id = 'cuadrantes' and public.mismo_reto_texto((storage.foldername(name))[1]));
drop policy if exists "cuadrantes_subir" on storage.objects;
create policy "cuadrantes_subir" on storage.objects for insert to authenticated
  with check (bucket_id = 'cuadrantes' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "cuadrantes_borrar" on storage.objects;
create policy "cuadrantes_borrar" on storage.objects for delete to authenticated
  using (bucket_id = 'cuadrantes' and (storage.foldername(name))[1] = auth.uid()::text);

-- =====================================================================
-- Rangos por músculo: XP de todas las flexiones que has hecho (series y extras,
-- de todas tus partidas, para siempre). Cada variante carga más un músculo.
-- Solo ves los de la gente de tus partidas (y los tuyos).
-- =====================================================================
create or replace function public.rangos(p_ids uuid[])
returns table (user_id uuid, musculo text, xp int, flexiones int)
language sql stable security definer set search_path = public as $$
  with hechas as (
    select s.user_id, coalesce(s.variante, 'normal') as v, sum(s.reps_hechas)::numeric as n
    from daily_sets s
    where s.user_id = any (p_ids) and public.mismo_reto(s.user_id) and s.reps_hechas > 0
    group by 1, 2
    union all
    select e.user_id, e.variante, sum(e.reps)::numeric
    from extras e
    where e.user_id = any (p_ids) and public.mismo_reto(e.user_id)
    group by 1, 2
  ),
  pesos (v, musculo, peso) as (values
    ('normal',     'pecho', 1.0), ('normal',     'triceps', 1.0), ('normal',     'hombros', 1.0), ('normal',     'core', 1.0),
    ('diamante',   'pecho', 0.6), ('diamante',   'triceps', 2.5), ('diamante',   'hombros', 0.7), ('diamante',   'core', 0.7),
    ('declinadas', 'pecho', 1.2), ('declinadas', 'triceps', 0.8), ('declinadas', 'hombros', 2.5), ('declinadas', 'core', 0.8),
    ('arquero',    'pecho', 2.0), ('arquero',    'triceps', 0.6), ('arquero',    'hombros', 1.0), ('arquero',    'core', 1.3),
    ('palmada',    'pecho', 1.6), ('palmada',    'triceps', 1.2), ('palmada',    'hombros', 1.3), ('palmada',    'core', 1.2)
  ),
  total as (select h.user_id, sum(h.n)::int as flexiones from hechas h group by 1)
  select h.user_id, p.musculo, round(sum(h.n * p.peso))::int, max(t.flexiones)
  from hechas h
  join pesos p on p.v = case when h.v in ('diamante', 'declinadas', 'arquero', 'palmada') then h.v else 'normal' end
  join total t on t.user_id = h.user_id
  group by 1, 2
$$;
revoke execute on function public.rangos(uuid[]) from anon, public;
grant execute on function public.rangos(uuid[]) to authenticated;

-- daily_sets: el entreno de hoy, o el de ayer si has gastado un comodín para ese día en alguna partida
-- o si trabajaste de noche con horario ampliado (hasta las 14:00)
create or replace function public.comodin_para(f date)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from comodines c join retos r on r.id = c.reto_id
                 where c.user_id = auth.uid() and r.fecha_inicio + c.dia - 1 = f)
$$;
drop policy if exists "crear_series" on public.daily_sets;
create policy "crear_series" on public.daily_sets for insert to authenticated
  with check (user_id = auth.uid() and (
    fecha = public.hoy() or (fecha = public.hoy() - 1 and (public.comodin_para(fecha) or public.nocturno_ampliado(fecha)))));
drop policy if exists "editar_series" on public.daily_sets;
create policy "editar_series" on public.daily_sets for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and (
    fecha = public.hoy() or (fecha = public.hoy() - 1 and (public.comodin_para(fecha) or public.nocturno_ampliado(fecha)))));

-- Borrar series de hoy: la serie castigo (si recuperas ayer) o las que no has empezado
-- (cuando cambias de estilo o de partidas y el entreno de hoy se rehace)
drop policy if exists "borrar_serie_castigo" on public.daily_sets;
drop policy if exists "rehacer_series" on public.daily_sets;
create policy "rehacer_series" on public.daily_sets for delete to authenticated
  using (user_id = auth.uid() and fecha = public.hoy()
         and (es_castigo or (not completada and reps_hechas = 0)));

-- comodines: en tus partidas
drop policy if exists "usar_comodin" on public.comodines;
create policy "usar_comodin" on public.comodines for insert to authenticated
  with check (user_id = auth.uid() and public.en_reto(reto_id));

-- castigos: lo pone un compañero de esa partida; el castigado lo marca como cumplido
drop policy if exists "poner_castigo" on public.castigos;
create policy "poner_castigo" on public.castigos for insert to authenticated
  with check (elegido_por = auth.uid() and user_id <> auth.uid() and public.en_reto(reto_id)
              and exists (select 1 from public.partidas p where p.user_id = castigos.user_id and p.reto_id = castigos.reto_id
                                 and castigos.dia >= public.dia_de(p.reto_id, coalesce(p.desde, public.hoy()))));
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

-- cheers: los mandas a un compañero; el que lo recibe lo marca como visto
drop policy if exists "mandar_cheer" on public.cheers;
create policy "mandar_cheer" on public.cheers for insert to authenticated
  with check (from_user = auth.uid() and to_user <> auth.uid() and public.mismo_reto(to_user));
drop policy if exists "ver_cheer" on public.cheers;
create policy "ver_cheer" on public.cheers for update to authenticated
  using (to_user = auth.uid()) with check (to_user = auth.uid());

-- insignias: las tuyas, en tus partidas
drop policy if exists "ganar_insignia" on public.insignias;
create policy "ganar_insignia" on public.insignias for insert to authenticated
  with check (user_id = auth.uid() and public.en_reto(reto_id));

-- extras: solo hoy
drop policy if exists "hacer_extra" on public.extras;
create policy "hacer_extra" on public.extras for insert to authenticated
  with check (user_id = auth.uid() and fecha = public.hoy());
drop policy if exists "deshacer_extra" on public.extras;
create policy "deshacer_extra" on public.extras for delete to authenticated
  using (user_id = auth.uid() and fecha = public.hoy());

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
-- y solo la gente de sus partidas puede verlas.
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
  foreach t in array array['daily_sets','cheers','actividad','castigos','tests','profiles','partidas','pases'] loop
    if not exists (select 1 from pg_publication_tables
                   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- Funciones de la versión de un solo reto que ya no se usan
drop function if exists public.mi_reto();
drop function if exists public.dia_actual();
