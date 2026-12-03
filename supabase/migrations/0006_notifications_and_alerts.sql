-- Alarm harga, notifikasi in-app, snapshot verdict, dan preferensi notifikasi per user.
-- Mengikuti konvensi schema `ezysaham` dan pola RLS milik sendiri seperti tabel watchlist/portfolio.

create schema if not exists ezysaham;
grant usage on schema ezysaham to authenticated, service_role;

create or replace function ezysaham.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 1. Alarm harga saham
create table if not exists ezysaham.price_alerts (
  id              text primary key,
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  symbol          text not null check (symbol ~ '^[A-Z0-9]{2,8}$'),
  stock_name      text,
  target_price    numeric(18, 4) not null check (target_price > 0),
  direction       text not null check (direction in ('above', 'below')),
  baseline_price  numeric(18, 4) not null default 0,
  note            text check (char_length(note) <= 300),
  status          text not null default 'active' check (status in ('active', 'triggered', 'cancelled')),
  triggered_at    timestamptz,
  triggered_price numeric(18, 4),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index if not exists price_alerts_user_status_idx on ezysaham.price_alerts (user_id, status);
create index if not exists price_alerts_symbol_idx on ezysaham.price_alerts (symbol);

drop trigger if exists price_alerts_updated_at on ezysaham.price_alerts;
create trigger price_alerts_updated_at
  before update on ezysaham.price_alerts
  for each row execute function ezysaham.set_updated_at();

alter table ezysaham.price_alerts enable row level security;

drop policy if exists "price_alerts_select_own" on ezysaham.price_alerts;
create policy "price_alerts_select_own" on ezysaham.price_alerts
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "price_alerts_insert_own" on ezysaham.price_alerts;
create policy "price_alerts_insert_own" on ezysaham.price_alerts
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "price_alerts_update_own" on ezysaham.price_alerts;
create policy "price_alerts_update_own" on ezysaham.price_alerts
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "price_alerts_delete_own" on ezysaham.price_alerts;
create policy "price_alerts_delete_own" on ezysaham.price_alerts
  for delete to authenticated using ((select auth.uid()) = user_id);

grant select, insert, update, delete on ezysaham.price_alerts to authenticated;
grant all on ezysaham.price_alerts to service_role;

-- 2. In-app notifications (termasuk alarm harga, perubahan verdict, dan ringkasan harian)
create table if not exists ezysaham.notifications (
  id          text primary key,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type        text not null check (type in ('price_alert', 'verdict_change', 'daily_digest')),
  symbol      text,
  title       text not null,
  message     text not null,
  reason      text,
  disclaimer  text not null,
  read        boolean not null default false,
  meta        jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);

create index if not exists notifications_user_created_idx on ezysaham.notifications (user_id, created_at desc);

alter table ezysaham.notifications enable row level security;

drop policy if exists "notifications_select_own" on ezysaham.notifications;
create policy "notifications_select_own" on ezysaham.notifications
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "notifications_insert_own" on ezysaham.notifications;
create policy "notifications_insert_own" on ezysaham.notifications
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "notifications_update_own" on ezysaham.notifications;
create policy "notifications_update_own" on ezysaham.notifications
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "notifications_delete_own" on ezysaham.notifications;
create policy "notifications_delete_own" on ezysaham.notifications
  for delete to authenticated using ((select auth.uid()) = user_id);

grant select, insert, update, delete on ezysaham.notifications to authenticated;
grant all on ezysaham.notifications to service_role;

-- 3. Preferensi notifikasi per user
create table if not exists ezysaham.notification_preferences (
  user_id                 uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  enabled_types           jsonb not null default '{"price_alert":true,"verdict_change":true,"daily_digest":true}'::jsonb,
  channels                jsonb not null default '{"in_app":true,"email":false,"whatsapp":false}'::jsonb,
  frequency               text not null default 'realtime' check (frequency in ('realtime', 'daily', 'weekly')),
  digest_hour_wib         integer not null default 17 check (digest_hour_wib between 0 and 23),
  screener_profile        text not null default 'fundamental' check (screener_profile in ('fundamental', 'accumulation', 'momentum', 'dividend')),
  email_address           text,
  whatsapp_number         text,
  max_daily_notifications integer not null default 10 check (max_daily_notifications between 1 and 30),
  cooldown_minutes        integer not null default 60 check (cooldown_minutes between 5 and 1440),
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);

drop trigger if exists notification_preferences_updated_at on ezysaham.notification_preferences;
create trigger notification_preferences_updated_at
  before update on ezysaham.notification_preferences
  for each row execute function ezysaham.set_updated_at();

alter table ezysaham.notification_preferences enable row level security;

drop policy if exists "notification_prefs_select_own" on ezysaham.notification_preferences;
create policy "notification_prefs_select_own" on ezysaham.notification_preferences
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "notification_prefs_insert_own" on ezysaham.notification_preferences;
create policy "notification_prefs_insert_own" on ezysaham.notification_preferences
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "notification_prefs_update_own" on ezysaham.notification_preferences;
create policy "notification_prefs_update_own" on ezysaham.notification_preferences
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

grant select, insert, update on ezysaham.notification_preferences to authenticated;
grant all on ezysaham.notification_preferences to service_role;

-- 4. Snapshot verdict terakhir per user & saham untuk mendeteksi perubahan signifikan
create table if not exists ezysaham.verdict_snapshots (
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  symbol            text not null check (symbol ~ '^[A-Z0-9]{2,8}$'),
  price             numeric(18, 4) not null,
  week_return       numeric(10, 4),
  fundamental_score integer,
  quality_score     integer,
  valuation_margin  numeric(10, 4),
  technical_status  text not null,
  rsi               numeric(8, 2),
  risk_level        text not null,
  overall_label     text not null,
  captured_at       timestamptz not null default now(),
  primary key (user_id, symbol)
);

alter table ezysaham.verdict_snapshots enable row level security;

drop policy if exists "verdict_snapshots_select_own" on ezysaham.verdict_snapshots;
create policy "verdict_snapshots_select_own" on ezysaham.verdict_snapshots
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "verdict_snapshots_insert_own" on ezysaham.verdict_snapshots;
create policy "verdict_snapshots_insert_own" on ezysaham.verdict_snapshots
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "verdict_snapshots_update_own" on ezysaham.verdict_snapshots;
create policy "verdict_snapshots_update_own" on ezysaham.verdict_snapshots
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

grant select, insert, update on ezysaham.verdict_snapshots to authenticated;
grant all on ezysaham.verdict_snapshots to service_role;

notify pgrst, 'reload schema';
