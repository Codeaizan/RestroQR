begin;

create table public.restroqr_service_v1 (
  id text primary key check (id = 'main'),
  revision uuid not null,
  state jsonb not null check (jsonb_typeof(state) = 'object')
);

alter table public.restroqr_service_v1 enable row level security;
revoke all on table public.restroqr_service_v1 from public, anon, authenticated, service_role;
grant select, insert, update on table public.restroqr_service_v1 to service_role;

commit;
