-- Wealth OS — Supabase schema (PREPARED, NOT YET CONNECTED)
--
-- Mirrors the domain model in src/lib/data/types.ts so a `supabaseAdapter`
-- can implement the StorageAdapter interface (src/lib/data/storage.ts).
-- Conventions: money in integer cents (bigint), calendar dates as `date`.
-- Every table is protected by Row Level Security: a user only sees their own rows.

create type account_kind as enum ('bank', 'cash');
create type transaction_type as enum ('income', 'expense', 'transfer');
create type transaction_source as enum ('manual', 'import', 'demo', 'bank_sync');

create table accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind account_kind not null,
  name text not null check (char_length(name) between 1 and 80),
  institution text not null default '',
  balance bigint not null,
  currency char(3) not null default 'EUR',
  balance_updated_at date not null default current_date,
  created_at timestamptz not null default now()
);

create table investments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  type text not null,
  invested bigint not null check (invested >= 0),
  current_value bigint not null check (current_value >= 0),
  updated_at date not null default current_date,
  created_at timestamptz not null default now()
);

create table investment_valuations (
  investment_id uuid not null references investments (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  date date not null,
  value bigint not null check (value >= 0),
  primary key (investment_id, date)
);

create table transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  type transaction_type not null,
  description text not null check (char_length(description) between 1 and 80),
  amount bigint not null check (amount > 0),
  date date not null,
  category text not null,
  account_id uuid not null references accounts (id) on delete cascade,
  to_account_id uuid references accounts (id) on delete cascade,
  source transaction_source not null default 'manual',
  created_at timestamptz not null default now(),
  constraint transfer_has_destination check (
    (type = 'transfer' and to_account_id is not null and to_account_id <> account_id)
    or (type <> 'transfer' and to_account_id is null)
  )
);
create index transactions_user_date_idx on transactions (user_id, date desc);

create table goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  target bigint not null check (target > 0),
  saved bigint not null default 0 check (saved >= 0),
  deadline date,
  created_at timestamptz not null default now()
);

create table user_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  currency char(3) not null default 'EUR',
  date_format text not null default 'numeric',
  theme text not null default 'system',
  hide_amounts boolean not null default false,
  show_decimals boolean not null default true
);

-- Row Level Security: owner-only access on every table.
do $$
declare t text;
begin
  foreach t in array array['accounts', 'investments', 'investment_valuations', 'transactions', 'goals', 'user_settings'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy "%s_owner" on %I for all using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t, t);
  end loop;
end $$;
