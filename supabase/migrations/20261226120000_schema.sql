-- Calorie Log schema: per-user data guarded by RLS, written only through push_changes.
-- Ids come from the device (UUIDs; a weigh-in's id is its day), so primary keys are
-- (user_id, id): re-sends and re-imports update rows instead of duplicating them.
-- updated_at is the device's change time in ms (newest wins); synced_at is server time, the pull cursor.
-- Deleted records stay as markers (deleted = true) so deletes reach other devices.
-- Entry nutrients are per 100 g when grams is set, absolute for a quick-add (grams null).

create table public.settings (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  kcal double precision not null default 2000,
  protein double precision not null default 120,
  carbs double precision not null default 220,
  fat double precision not null default 70,
  water_ml double precision not null default 2000,
  water_step_ml double precision not null default 250,
  updated_at bigint not null default 0,
  synced_at timestamptz not null default now()
);

create table public.foods (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id text not null,
  name text not null default '',
  kcal double precision not null default 0,
  protein double precision not null default 0,
  carbs double precision not null default 0,
  fat double precision not null default 0,
  serving_name text,
  serving_grams double precision,
  updated_at bigint not null,
  deleted boolean not null default false,
  synced_at timestamptz not null default now(),
  primary key (user_id, id)
);

create table public.entries (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id text not null,
  day date not null default '1970-01-01',
  meal text not null default 'snacks' check (meal in ('breakfast', 'lunch', 'dinner', 'snacks')),
  food_id text,
  name text not null default '',
  grams double precision,
  servings double precision,
  serving_name text,
  kcal double precision not null default 0,
  protein double precision not null default 0,
  carbs double precision not null default 0,
  fat double precision not null default 0,
  updated_at bigint not null,
  deleted boolean not null default false,
  synced_at timestamptz not null default now(),
  primary key (user_id, id)
);

create table public.water (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id text not null,
  day date not null default '1970-01-01',
  ml double precision not null default 0,
  updated_at bigint not null,
  deleted boolean not null default false,
  synced_at timestamptz not null default now(),
  primary key (user_id, id)
);

create table public.exercise (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id text not null,
  day date not null default '1970-01-01',
  name text not null default '',
  kcal double precision not null default 0,
  updated_at bigint not null,
  deleted boolean not null default false,
  synced_at timestamptz not null default now(),
  primary key (user_id, id)
);

create table public.weights (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id text not null,
  day date not null default '1970-01-01',
  kg double precision not null default 0,
  updated_at bigint not null,
  deleted boolean not null default false,
  synced_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index on public.settings (user_id, synced_at);
create index on public.foods (user_id, synced_at);
create index on public.entries (user_id, synced_at);
create index on public.water (user_id, synced_at);
create index on public.exercise (user_id, synced_at);
create index on public.weights (user_id, synced_at);

-- Row Level Security: each person sees and changes only their own rows.
do $$
declare t text;
begin
  foreach t in array array['settings', 'foods', 'entries', 'water', 'exercise', 'weights'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy "Own rows only" on public.%I for all to authenticated
         using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;

-- Sync --------------------------------------------------------------------------
-- Both functions run as the caller (security invoker), so RLS applies inside them too.
-- A change older than the stored row is ignored, and the stored row's synced_at is bumped so the
-- sender pulls the newer version next time (otherwise it would believe its change was accepted).
-- When a column is added later: a push without that key must keep the stored value
-- (case when r ? 'key' ...), so older app versions can't erase it.

/** Applies a batch of device changes in one transaction. A change older than the stored row is ignored. */
create function public.push_changes(payload jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  uid uuid := auth.uid();
  r jsonb;
  s jsonb := payload->'settings';
  n int;
begin
  if uid is null then
    raise exception 'Not signed in';
  end if;

  if jsonb_typeof(s) = 'object' then
    insert into public.settings as t (user_id, kcal, protein, carbs, fat, water_ml, water_step_ml, updated_at, synced_at)
    values (uid, (s->>'kcal')::float8, (s->>'protein')::float8, (s->>'carbs')::float8, (s->>'fat')::float8,
            (s->>'waterMl')::float8, (s->>'waterStepMl')::float8, (s->>'updatedAt')::bigint, now())
    on conflict (user_id) do update
      set kcal = excluded.kcal, protein = excluded.protein, carbs = excluded.carbs, fat = excluded.fat,
          water_ml = excluded.water_ml, water_step_ml = excluded.water_step_ml,
          updated_at = excluded.updated_at, synced_at = now()
      where t.updated_at < excluded.updated_at;
    get diagnostics n = row_count;
    if n = 0 then
      update public.settings set synced_at = now() where user_id = uid;
    end if;
  end if;

  for r in select value from jsonb_array_elements(coalesce(payload->'foods', '[]')) loop
    insert into public.foods as t (user_id, id, name, kcal, protein, carbs, fat, serving_name, serving_grams, updated_at, deleted, synced_at)
    values (uid, r->>'id', r->>'name', (r->>'kcal')::float8, (r->>'protein')::float8, (r->>'carbs')::float8, (r->>'fat')::float8,
            r->>'servingName', (r->>'servingGrams')::float8, (r->>'updatedAt')::bigint, false, now())
    on conflict (user_id, id) do update
      set name = excluded.name, kcal = excluded.kcal, protein = excluded.protein, carbs = excluded.carbs, fat = excluded.fat,
          serving_name = excluded.serving_name, serving_grams = excluded.serving_grams,
          updated_at = excluded.updated_at, deleted = false, synced_at = now()
      where t.updated_at < excluded.updated_at;
    get diagnostics n = row_count;
    if n = 0 then
      update public.foods set synced_at = now() where user_id = uid and id = r->>'id';
    end if;
  end loop;

  for r in select value from jsonb_array_elements(coalesce(payload->'entries', '[]')) loop
    insert into public.entries as t (user_id, id, day, meal, food_id, name, grams, servings, serving_name, kcal, protein, carbs, fat, updated_at, deleted, synced_at)
    values (uid, r->>'id', (r->>'day')::date, r->>'meal', r->>'foodId', r->>'name', (r->>'grams')::float8, (r->>'servings')::float8,
            r->>'servingName', (r->>'kcal')::float8, (r->>'protein')::float8, (r->>'carbs')::float8, (r->>'fat')::float8,
            (r->>'updatedAt')::bigint, false, now())
    on conflict (user_id, id) do update
      set day = excluded.day, meal = excluded.meal, food_id = excluded.food_id, name = excluded.name, grams = excluded.grams,
          servings = excluded.servings, serving_name = excluded.serving_name, kcal = excluded.kcal, protein = excluded.protein,
          carbs = excluded.carbs, fat = excluded.fat, updated_at = excluded.updated_at, deleted = false, synced_at = now()
      where t.updated_at < excluded.updated_at;
    get diagnostics n = row_count;
    if n = 0 then
      update public.entries set synced_at = now() where user_id = uid and id = r->>'id';
    end if;
  end loop;

  for r in select value from jsonb_array_elements(coalesce(payload->'water', '[]')) loop
    insert into public.water as t (user_id, id, day, ml, updated_at, deleted, synced_at)
    values (uid, r->>'id', (r->>'day')::date, (r->>'ml')::float8, (r->>'updatedAt')::bigint, false, now())
    on conflict (user_id, id) do update
      set day = excluded.day, ml = excluded.ml, updated_at = excluded.updated_at, deleted = false, synced_at = now()
      where t.updated_at < excluded.updated_at;
    get diagnostics n = row_count;
    if n = 0 then
      update public.water set synced_at = now() where user_id = uid and id = r->>'id';
    end if;
  end loop;

  for r in select value from jsonb_array_elements(coalesce(payload->'exercise', '[]')) loop
    insert into public.exercise as t (user_id, id, day, name, kcal, updated_at, deleted, synced_at)
    values (uid, r->>'id', (r->>'day')::date, r->>'name', (r->>'kcal')::float8, (r->>'updatedAt')::bigint, false, now())
    on conflict (user_id, id) do update
      set day = excluded.day, name = excluded.name, kcal = excluded.kcal, updated_at = excluded.updated_at, deleted = false, synced_at = now()
      where t.updated_at < excluded.updated_at;
    get diagnostics n = row_count;
    if n = 0 then
      update public.exercise set synced_at = now() where user_id = uid and id = r->>'id';
    end if;
  end loop;

  for r in select value from jsonb_array_elements(coalesce(payload->'weights', '[]')) loop
    insert into public.weights as t (user_id, id, day, kg, updated_at, deleted, synced_at)
    values (uid, r->>'id', (r->>'day')::date, (r->>'kg')::float8, (r->>'updatedAt')::bigint, false, now())
    on conflict (user_id, id) do update
      set day = excluded.day, kg = excluded.kg, updated_at = excluded.updated_at, deleted = false, synced_at = now()
      where t.updated_at < excluded.updated_at;
    get diagnostics n = row_count;
    if n = 0 then
      update public.weights set synced_at = now() where user_id = uid and id = r->>'id';
    end if;
  end loop;

  -- Deletes leave a marker row. The table name comes from a fixed list, never from the payload as-is.
  for r in select value from jsonb_array_elements(coalesce(payload->'deletes', '[]')) loop
    if r->>'kind' not in ('foods', 'entries', 'water', 'exercise', 'weights') then
      raise exception 'Unknown kind %', r->>'kind';
    end if;
    execute format(
      'insert into public.%I as t (user_id, id, updated_at, deleted, synced_at) values ($1, $2, $3, true, now())
       on conflict (user_id, id) do update set deleted = true, updated_at = excluded.updated_at, synced_at = now()
       where t.updated_at < excluded.updated_at', r->>'kind')
    using uid, r->>'id', (r->>'updatedAt')::bigint;
    get diagnostics n = row_count;
    if n = 0 then
      execute format('update public.%I set synced_at = now() where user_id = $1 and id = $2', r->>'kind') using uid, r->>'id';
    end if;
  end loop;
end $$;

/** Everything of the caller's that reached the server after `since`, deletions included. */
create function public.pull_changes(since timestamptz) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'now', now(),
    'settings', (
      select jsonb_build_object('kcal', s.kcal, 'protein', s.protein, 'carbs', s.carbs, 'fat', s.fat,
        'waterMl', s.water_ml, 'waterStepMl', s.water_step_ml, 'updatedAt', s.updated_at)
      from public.settings s where s.user_id = auth.uid() and s.synced_at > since),
    'foods', coalesce((
      select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'kcal', t.kcal, 'protein', t.protein, 'carbs', t.carbs,
        'fat', t.fat, 'servingName', t.serving_name, 'servingGrams', t.serving_grams, 'updatedAt', t.updated_at, 'deleted', t.deleted))
      from public.foods t where t.user_id = auth.uid() and t.synced_at > since), '[]'),
    'entries', coalesce((
      select jsonb_agg(jsonb_build_object('id', t.id, 'day', to_char(t.day, 'YYYY-MM-DD'), 'meal', t.meal, 'foodId', t.food_id,
        'name', t.name, 'grams', t.grams, 'servings', t.servings, 'servingName', t.serving_name, 'kcal', t.kcal,
        'protein', t.protein, 'carbs', t.carbs, 'fat', t.fat, 'updatedAt', t.updated_at, 'deleted', t.deleted))
      from public.entries t where t.user_id = auth.uid() and t.synced_at > since), '[]'),
    'water', coalesce((
      select jsonb_agg(jsonb_build_object('id', t.id, 'day', to_char(t.day, 'YYYY-MM-DD'), 'ml', t.ml,
        'updatedAt', t.updated_at, 'deleted', t.deleted))
      from public.water t where t.user_id = auth.uid() and t.synced_at > since), '[]'),
    'exercise', coalesce((
      select jsonb_agg(jsonb_build_object('id', t.id, 'day', to_char(t.day, 'YYYY-MM-DD'), 'name', t.name, 'kcal', t.kcal,
        'updatedAt', t.updated_at, 'deleted', t.deleted))
      from public.exercise t where t.user_id = auth.uid() and t.synced_at > since), '[]'),
    'weights', coalesce((
      select jsonb_agg(jsonb_build_object('id', t.id, 'day', to_char(t.day, 'YYYY-MM-DD'), 'kg', t.kg,
        'updatedAt', t.updated_at, 'deleted', t.deleted))
      from public.weights t where t.user_id = auth.uid() and t.synced_at > since), '[]')
  )
$$;

revoke execute on function public.push_changes(jsonb), public.pull_changes(timestamptz) from public, anon;
grant execute on function public.push_changes(jsonb), public.pull_changes(timestamptz) to authenticated;
