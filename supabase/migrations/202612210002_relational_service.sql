begin;

-- Block writes to the old store while taking the migration snapshot and replacing its API.
lock table public.restroqr_service_v1 in access exclusive mode;
alter table public.restroqr_service_v1 rename to restroqr_service_v1_archive;
revoke all on table public.restroqr_service_v1_archive from public, anon, authenticated, service_role;

create schema restroqr_internal;
revoke all on schema restroqr_internal from public, anon, authenticated, service_role;

create table public.restaurant_settings (
  id text primary key check (id = 'main'),
  revision uuid,
  profile jsonb check (jsonb_typeof(profile) = 'object'),
  spare_chairs integer not null default 0 check (spare_chairs >= 0),
  has_guest_members boolean not null default false
);
alter table public.restaurant_settings enable row level security;
revoke all on table public.restaurant_settings from public, anon, authenticated, service_role;
insert into public.restaurant_settings (id) values ('main');

-- Keep flexible fields with each record while exposing its identity and relational keys.
do $tables$
declare relation text;
begin
  foreach relation in array array[
    'dining_tables', 'visits', 'visit_tables', 'menu_items', 'menu_drafts',
    'orders', 'order_items', 'payments', 'service_requests', 'chair_moves',
    'audit_events', 'staff_profiles', 'guest_members'
  ] loop
    execute format(
      'create table public.%I (
        id text primary key,
        position bigint not null check (position > 0),
        data jsonb not null check (jsonb_typeof(data) = ''object'' and data ? ''id'' and data->>''id'' = id)
      )', relation
    );
    execute format('alter table public.%I enable row level security', relation);
    execute format('revoke all on table public.%I from public, anon, authenticated, service_role', relation);
  end loop;
end;
$tables$;

alter table public.visit_tables
  add column visit_id text generated always as (data->>'visitId') stored not null
    references public.visits(id) deferrable initially deferred,
  add column table_id text generated always as (data->>'tableId') stored not null
    references public.dining_tables(id) deferrable initially deferred,
  add unique (visit_id, table_id);
create index visit_tables_table_idx on public.visit_tables (table_id);

alter table public.orders
  add column visit_id text generated always as (data->>'visitId') stored not null
    references public.visits(id) deferrable initially deferred,
  add column created_at_ms bigint generated always as ((data->>'created')::bigint) stored;
create index orders_visit_idx on public.orders (visit_id);

alter table public.order_items
  add column order_id text generated always as (data->>'orderId') stored not null
    references public.orders(id) deferrable initially deferred,
  add column menu_item_id text generated always as (data->>'itemId') stored not null
    references public.menu_items(id) deferrable initially deferred;
create index order_items_order_idx on public.order_items (order_id, position);
create index order_items_menu_idx on public.order_items (menu_item_id);

alter table public.payments
  add column visit_id text generated always as (data->>'visitId') stored not null
    references public.visits(id) deferrable initially deferred,
  add column amount_minor bigint generated always as ((data->>'amount')::bigint) stored,
  add column status text generated always as (data->>'status') stored;
create index payments_visit_idx on public.payments (visit_id);

alter table public.service_requests
  add column visit_id text generated always as (data->>'visitId') stored not null
    references public.visits(id) deferrable initially deferred;
create index service_requests_visit_idx on public.service_requests (visit_id);

alter table public.guest_members
  add column visit_id text generated always as (data->>'visitId') stored not null
    references public.visits(id) deferrable initially deferred,
  add column table_id text generated always as (data->>'tableId') stored not null
    references public.dining_tables(id) deferrable initially deferred;
create index guest_members_visit_idx on public.guest_members (visit_id);
create index guest_members_table_idx on public.guest_members (table_id);

alter table public.staff_profiles
  add column username text generated always as (data->>'username') stored not null unique,
  add column auth_user_id uuid generated always as ((data->>'authUserId')::uuid) stored unique,
  add column role text generated always as (data->>'role') stored not null;

create function restroqr_internal.sync_records(target regclass, entries jsonb)
returns void language plpgsql set search_path = ''
as $$
begin
  execute format(
    'insert into %s as saved (id, position, data)
     select entry->>''id'', position, entry from jsonb_array_elements($1) with ordinality as incoming(entry, position)
     on conflict (id) do update set position = excluded.position, data = excluded.data
     where (saved.position, saved.data) is distinct from (excluded.position, excluded.data)', target
  ) using entries;

  execute format(
    'delete from %s as saved where not exists (
       select 1 from jsonb_array_elements($1) as incoming(entry) where entry->>''id'' = saved.id
     )', target
  ) using entries;
end;
$$;

create function restroqr_internal.read_records(target regclass)
returns jsonb language plpgsql stable set search_path = ''
as $$
declare records jsonb;
begin
  execute format('select coalesce(jsonb_agg(data order by position), ''[]''::jsonb) from %s', target) into records;
  return records;
end;
$$;

create function public.restroqr_read_service()
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('revision', settings.revision, 'state',
    jsonb_build_object(
      'profile', settings.profile,
      'spare', settings.spare_chairs,
      'tables', restroqr_internal.read_records('public.dining_tables'),
      'visits', (select coalesce(jsonb_agg(visit.data || jsonb_build_object('tables',
        (select coalesce(jsonb_agg(link.table_id order by link.position), '[]'::jsonb)
         from public.visit_tables link where link.visit_id = visit.id)) order by visit.position), '[]'::jsonb)
        from public.visits visit),
      'menu', restroqr_internal.read_records('public.menu_items'),
      'drafts', (select coalesce(jsonb_object_agg(id, data), '{}'::jsonb) from public.menu_drafts),
      'orders', (select coalesce(jsonb_agg(ticket.data || jsonb_build_object('lines',
        (select coalesce(jsonb_agg(item.data - 'orderId' order by item.position), '[]'::jsonb)
         from public.order_items item where item.order_id = ticket.id)) order by ticket.position), '[]'::jsonb)
        from public.orders ticket),
      'payments', restroqr_internal.read_records('public.payments'),
      'requests', restroqr_internal.read_records('public.service_requests'),
      'moves', restroqr_internal.read_records('public.chair_moves'),
      'audit', restroqr_internal.read_records('public.audit_events'),
      'staff', restroqr_internal.read_records('public.staff_profiles')
    ) || case when settings.has_guest_members
      then jsonb_build_object('members', restroqr_internal.read_records('public.guest_members'))
      else '{}'::jsonb end)
  from public.restaurant_settings settings where id = 'main' and revision is not null;
$$;

create function public.restroqr_write_service(expected_revision uuid, next_revision uuid, next_state jsonb)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare
  current_revision uuid;
  entries jsonb;
begin
  select revision into strict current_revision from public.restaurant_settings where id = 'main' for update;
  if current_revision is distinct from expected_revision then return false; end if;
  if next_revision is null or next_revision is not distinct from current_revision then
    raise exception 'Expected a new service revision';
  end if;
  if jsonb_typeof(next_state->'profile') is distinct from 'object'
    or jsonb_typeof(next_state->'drafts') is distinct from 'object'
    or exists (select 1 from unnest(array[
      'tables', 'menu', 'visits', 'orders', 'payments', 'requests', 'moves', 'audit', 'staff'
    ]) as field(name) where jsonb_typeof(next_state->field.name) is distinct from 'array')
    or (next_state ? 'members' and jsonb_typeof(next_state->'members') is distinct from 'array') then
    raise exception 'Expected complete restaurant service data';
  end if;

  update public.restaurant_settings
    set revision = next_revision, profile = next_state->'profile', spare_chairs = (next_state->>'spare')::integer,
        has_guest_members = next_state ? 'members'
    where id = 'main';

  perform restroqr_internal.sync_records('public.dining_tables', next_state->'tables');
  perform restroqr_internal.sync_records('public.menu_items', next_state->'menu');
  select coalesce(jsonb_agg(value order by key), '[]'::jsonb) into entries from jsonb_each(next_state->'drafts');
  perform restroqr_internal.sync_records('public.menu_drafts', entries);

  select coalesce(jsonb_agg(entry - 'tables' order by position), '[]'::jsonb) into entries
    from jsonb_array_elements(next_state->'visits') with ordinality as visits(entry, position);
  perform restroqr_internal.sync_records('public.visits', entries);
  select coalesce(jsonb_agg(jsonb_build_object('id', (entry->>'id') || ':' || table_id, 'visitId', entry->>'id',
    'tableId', table_id) order by visit_position, table_position), '[]'::jsonb) into entries
    from jsonb_array_elements(next_state->'visits') with ordinality as visits(entry, visit_position)
    cross join lateral jsonb_array_elements_text(entry->'tables') with ordinality as links(table_id, table_position);
  perform restroqr_internal.sync_records('public.visit_tables', entries);

  select coalesce(jsonb_agg(entry - 'lines' order by position), '[]'::jsonb) into entries
    from jsonb_array_elements(next_state->'orders') with ordinality as orders(entry, position);
  perform restroqr_internal.sync_records('public.orders', entries);
  select coalesce(jsonb_agg(line || jsonb_build_object('orderId', entry->>'id')
    order by order_position, line_position), '[]'::jsonb) into entries
    from jsonb_array_elements(next_state->'orders') with ordinality as orders(entry, order_position)
    cross join lateral jsonb_array_elements(entry->'lines') with ordinality as items(line, line_position);
  perform restroqr_internal.sync_records('public.order_items', entries);

  perform restroqr_internal.sync_records('public.payments', next_state->'payments');
  perform restroqr_internal.sync_records('public.service_requests', next_state->'requests');
  perform restroqr_internal.sync_records('public.chair_moves', next_state->'moves');
  perform restroqr_internal.sync_records('public.audit_events', next_state->'audit');
  perform restroqr_internal.sync_records('public.staff_profiles', next_state->'staff');
  perform restroqr_internal.sync_records('public.guest_members', coalesce(next_state->'members', '[]'::jsonb));
  return true;
end;
$$;

revoke all on function public.restroqr_read_service() from public, anon, authenticated, service_role;
revoke all on function public.restroqr_write_service(uuid, uuid, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.restroqr_read_service() to service_role;
grant execute on function public.restroqr_write_service(uuid, uuid, jsonb) to service_role;

-- Verify the entire migrated service inside the transaction before making it available.
do $migration$
declare original public.restroqr_service_v1_archive%rowtype;
begin
  select * into original from public.restroqr_service_v1_archive where id = 'main';
  if found then
    perform public.restroqr_write_service(null, original.revision, original.state);
    if public.restroqr_read_service() is distinct from jsonb_build_object('revision', original.revision, 'state', original.state) then
      raise exception 'RestroQR migration did not reproduce the original service data';
    end if;
  end if;
end;
$migration$;

-- Older deployments can read and update the same records during rollout and rollback.
create view public.restroqr_service_v1 as
  select id, revision, public.restroqr_read_service()->'state' as state
  from public.restaurant_settings where revision is not null;

create function restroqr_internal.update_legacy_service()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if public.restroqr_write_service(old.revision, new.revision, new.state) then return new; end if;
  return null;
end;
$$;

create trigger update_legacy_service instead of update on public.restroqr_service_v1
for each row execute function restroqr_internal.update_legacy_service();
revoke all on table public.restroqr_service_v1 from public, anon, authenticated, service_role;
grant select, update on table public.restroqr_service_v1 to service_role;

notify pgrst, 'reload schema';

commit;
