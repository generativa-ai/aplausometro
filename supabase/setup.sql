-- Aplausómetro · votación remota del jurado
-- Pega TODO este archivo en Supabase → SQL Editor → Run. Es seguro volver a ejecutarlo.
--
-- Seguridad:
--  * Las tablas están cerradas (RLS activado, sin políticas, sin permisos para anon):
--    nadie puede leerlas ni escribirlas directamente con la clave pública.
--  * Todo pasa por las funciones de abajo, que validan una clave secreta:
--      - cada jurado tiene su propio token (se guarda solo su hash SHA-256);
--      - el panel de control tiene una clave de administrador (también como hash).
--  * Un jurado solo puede votar si la votación está abierta, a una startup publicada y dentro de la escala.

create table if not exists public.jury_admin (
  id       int primary key default 1 check (id = 1),
  key_hash text not null
);

create table if not exists public.jury_slots (
  slot       int primary key check (slot between 0 and 2),
  token_hash text not null,
  name       text,
  seen_at    timestamptz
);

create table if not exists public.jury_votes (
  slot       int  not null check (slot between 0 and 2),
  pid        text not null,
  score      int  not null,
  updated_at timestamptz not null default now(),
  primary key (slot, pid)
);

create table if not exists public.jury_state (
  id         int primary key default 1 check (id = 1),
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.jury_admin enable row level security;
alter table public.jury_slots enable row level security;
alter table public.jury_votes enable row level security;
alter table public.jury_state enable row level security;
revoke all on public.jury_admin, public.jury_slots, public.jury_votes, public.jury_state from anon, authenticated;

create or replace function public._jury_hash(p text) returns text
language sql immutable as $$ select encode(sha256(convert_to(coalesce(p, ''), 'UTF8')), 'hex') $$;

create or replace function public._jury_assert_admin(p_key text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from jury_admin where key_hash = _jury_hash(p_key)) then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
end $$;

create or replace function public._jury_slot_of(p_token text) returns int
language plpgsql security definer set search_path = public as $$
declare s int;
begin
  select slot into s from jury_slots where token_hash = _jury_hash(p_token);
  if s is null then raise exception 'invalid_token' using errcode = 'P0001'; end if;
  return s;
end $$;

-- El primer panel que se conecta reclama la clave de administrador.
create or replace function public.jury_claim(p_key text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if length(coalesce(p_key, '')) < 20 then raise exception 'weak_key' using errcode = 'P0001'; end if;
  if exists (select 1 from jury_admin) then raise exception 'already_claimed' using errcode = 'P0001'; end if;
  insert into jury_admin(id, key_hash) values (1, _jury_hash(p_key));
end $$;

-- Comprueba que la clave de administrador es válida (para reconectar un panel).
create or replace function public.jury_check(p_key text) returns boolean
language plpgsql security definer set search_path = public as $$
begin perform _jury_assert_admin(p_key); return true; end $$;

-- p_tokens: arreglo de 3 elementos; un null deja ese jurado sin cambios.
-- Un token nuevo invalida el anterior y borra el nombre de ese jurado.
create or replace function public.jury_set_slots(p_key text, p_tokens jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare i int; t text;
begin
  perform _jury_assert_admin(p_key);
  for i in 0..2 loop
    t := p_tokens ->> i;
    if t is not null then
      if length(t) < 20 then raise exception 'weak_token' using errcode = 'P0001'; end if;
      insert into jury_slots(slot, token_hash) values (i, _jury_hash(t))
      on conflict (slot) do update set token_hash = excluded.token_hash, name = null, seen_at = null;
    end if;
  end loop;
end $$;

-- El panel publica lo que ven los jurados: startups, cuál está en escena, escala y si la votación está abierta.
create or replace function public.jury_publish(p_key text, p_data jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform _jury_assert_admin(p_key);
  if length(p_data::text) > 50000 then raise exception 'too_big' using errcode = 'P0001'; end if;
  insert into jury_state(id, data, updated_at) values (1, p_data, now())
  on conflict (id) do update set data = excluded.data, updated_at = now();
end $$;

-- El jurado abre su link: valida el token y recibe el estado y sus propios votos.
create or replace function public.jury_get(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s int; nm text; st jsonb; v jsonb;
begin
  s := _jury_slot_of(p_token);
  update jury_slots set seen_at = now() where slot = s returning name into nm;
  select data into st from jury_state where id = 1;
  select coalesce(jsonb_agg(jsonb_build_object('pid', pid, 'score', score)), '[]'::jsonb)
    into v from jury_votes where slot = s;
  return jsonb_build_object('slot', s, 'name', nm, 'state', coalesce(st, '{}'::jsonb), 'votes', v);
end $$;

create or replace function public.jury_set_name(p_token text, p_name text) returns void
language plpgsql security definer set search_path = public as $$
declare s int; n text;
begin
  s := _jury_slot_of(p_token);
  n := left(btrim(regexp_replace(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]]', '', 'g'), '\s+', ' ', 'g')), 40);
  if n = '' then raise exception 'empty_name' using errcode = 'P0001'; end if;
  update jury_slots set name = n where slot = s;
end $$;

create or replace function public.jury_vote(p_token text, p_pid text, p_score int) returns bigint
language plpgsql security definer set search_path = public as $$
declare s int; st jsonb; mx int; ts timestamptz;
begin
  s := _jury_slot_of(p_token);
  select data into st from jury_state where id = 1;
  if st is null or coalesce((st ->> 'open')::boolean, false) is not true then
    raise exception 'closed' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from jsonb_array_elements(coalesce(st -> 'participants', '[]'::jsonb)) e
    where e ->> 'id' = p_pid and coalesce((e ->> 'absent')::boolean, false) is not true
  ) then raise exception 'unknown_participant' using errcode = 'P0001'; end if;
  mx := coalesce((st ->> 'max')::int, 10);
  if p_score is null or p_score < 1 or p_score > mx then raise exception 'bad_score' using errcode = 'P0001'; end if;
  if not exists (select 1 from jury_slots where slot = s and name is not null) then
    raise exception 'name_required' using errcode = 'P0001';
  end if;
  ts := clock_timestamp();
  insert into jury_votes(slot, pid, score, updated_at) values (s, p_pid, p_score, ts)
  on conflict (slot, pid) do update set score = excluded.score, updated_at = excluded.updated_at;
  return (extract(epoch from ts) * 1000000)::bigint;
end $$;

-- El panel recoge nombres y votos. ts = microsegundos desde 1970 (para aplicar solo lo nuevo).
create or replace function public.jury_pull(p_key text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare sl jsonb; v jsonb;
begin
  perform _jury_assert_admin(p_key);
  select coalesce(jsonb_agg(jsonb_build_object('slot', slot, 'name', name,
           'seen', case when seen_at is null then null else (extract(epoch from seen_at) * 1000)::bigint end) order by slot), '[]'::jsonb)
    into sl from jury_slots;
  select coalesce(jsonb_agg(jsonb_build_object('slot', slot, 'pid', pid, 'score', score,
           'ts', (extract(epoch from updated_at) * 1000000)::bigint)), '[]'::jsonb)
    into v from jury_votes;
  return jsonb_build_object('now', (extract(epoch from clock_timestamp()) * 1000)::bigint, 'slots', sl, 'votes', v);
end $$;

create or replace function public.jury_reset_votes(p_key text) returns void
language plpgsql security definer set search_path = public as $$
begin perform _jury_assert_admin(p_key); delete from jury_votes; end $$;

-- Solo las funciones públicas se pueden llamar con la clave anon; las internas (_jury_*) no.
revoke all on function public._jury_hash(text), public._jury_assert_admin(text), public._jury_slot_of(text) from public, anon, authenticated;
revoke all on function public.jury_claim(text), public.jury_check(text), public.jury_set_slots(text, jsonb), public.jury_publish(text, jsonb),
  public.jury_get(text), public.jury_set_name(text, text), public.jury_vote(text, text, int), public.jury_pull(text), public.jury_reset_votes(text)
  from public;
grant execute on function public.jury_claim(text), public.jury_check(text), public.jury_set_slots(text, jsonb), public.jury_publish(text, jsonb),
  public.jury_get(text), public.jury_set_name(text, text), public.jury_vote(text, text, int), public.jury_pull(text), public.jury_reset_votes(text)
  to anon, authenticated;

-- ============================================================================
-- Pantalla del público en otra computadora
-- El panel publica el estado de la pantalla y la otra computadora lo lee con su propio token.
-- Es seguro volver a ejecutarlo.
-- ============================================================================
create table if not exists public.jury_screen (
  id         int primary key default 1 check (id = 1),
  token_hash text,
  ver        bigint not null default 0,
  data       jsonb  not null default '{}'::jsonb,
  data_at    timestamptz not null default now(),
  lvl        jsonb  not null default '{}'::jsonb
);
alter table public.jury_screen enable row level security;
revoke all on public.jury_screen from anon, authenticated;

create or replace function public.screen_set_token(p_key text, p_token text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform _jury_assert_admin(p_key);
  if length(coalesce(p_token, '')) < 20 then raise exception 'weak_token' using errcode = 'P0001'; end if;
  insert into jury_screen(id, token_hash) values (1, _jury_hash(p_token))
  on conflict (id) do update set token_hash = excluded.token_hash;
end $$;

create or replace function public.screen_publish(p_key text, p_data jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform _jury_assert_admin(p_key);
  if length(p_data::text) > 4000000 then raise exception 'too_big' using errcode = 'P0001'; end if;
  insert into jury_screen(id, data, ver, data_at) values (1, p_data, 1, clock_timestamp())
  on conflict (id) do update set data = excluded.data, ver = jury_screen.ver + 1, data_at = clock_timestamp();
end $$;

-- Nivel del medidor de aplausos en vivo (liviano: se llama varias veces por segundo).
create or replace function public.screen_level(p_key text, p_lvl jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform _jury_assert_admin(p_key);
  if length(p_lvl::text) > 200 then raise exception 'too_big' using errcode = 'P0001'; end if;
  insert into jury_screen(id, lvl) values (1, p_lvl)
  on conflict (id) do update set lvl = excluded.lvl;
end $$;

-- La pantalla pide el estado; solo recibe los datos si su versión (p_ver) cambió.
create or replace function public.screen_get(p_token text, p_ver bigint default 0) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r jury_screen;
begin
  select * into r from jury_screen where id = 1 and token_hash is not null and token_hash = _jury_hash(p_token);
  if not found then raise exception 'invalid_token' using errcode = 'P0001'; end if;
  return jsonb_build_object(
    'ver', r.ver,
    'now', (extract(epoch from clock_timestamp()) * 1000)::bigint,
    'pub', (extract(epoch from r.data_at) * 1000)::bigint,
    'lvl', r.lvl,
    'data', case when r.ver <> coalesce(p_ver, 0) then r.data else null end);
end $$;

revoke all on function public.screen_set_token(text, text), public.screen_publish(text, jsonb),
  public.screen_level(text, jsonb), public.screen_get(text, bigint) from public;
grant execute on function public.screen_set_token(text, text), public.screen_publish(text, jsonb),
  public.screen_level(text, jsonb), public.screen_get(text, bigint) to anon, authenticated;
