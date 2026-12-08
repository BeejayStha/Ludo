-- Only the Edge Function may access these documents. Each CAS update commits
-- the board, turn, idempotency receipt and capture records together.
create table public.ludo_rooms (
  code text primary key check (code ~ '^[A-Z2-9]{6}$'),
  version bigint not null default 0,
  document jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.ludo_rooms enable row level security;
revoke all on public.ludo_rooms from public, anon, authenticated;
grant select, insert, update, delete on public.ludo_rooms to service_role;
