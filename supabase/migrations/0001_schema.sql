-- ============================================================
-- Dijital Gardiyan — şema
-- Tüm tarihler UTC (timestamptz). Kullanıcının yerel saat dilimi
-- profiles.timezone alanında ayrıca saklanır.
-- ============================================================

create extension if not exists "pgcrypto";

-- ---------- Profiller ----------
create table if not exists public.profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  username      citext unique not null check (char_length(username) between 3 and 24),
  display_name  text not null default '',
  avatar_url    text,
  country       text,
  timezone      text not null default 'UTC',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table if not exists public.user_settings (
  user_id                uuid primary key references public.profiles(id) on delete cascade,
  daily_goal_seconds     integer not null default 14400 check (daily_goal_seconds between 900 and 86400),
  language               text not null default 'tr' check (language in ('tr','en')),
  theme                  text not null default 'paper' check (theme in ('paper','ink')),
  privacy_settings       jsonb not null default '{"share_usage_with_friends": false}'::jsonb,
  notification_settings  jsonb not null default '{"daily_goal": true, "limit_alerts": true, "challenges": true, "weekly_report": true}'::jsonb,
  updated_at             timestamptz not null default now()
);

-- ---------- Kullanım ----------
create table if not exists public.daily_usage (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.profiles(id) on delete cascade,
  usage_date     date not null,
  total_seconds  integer not null default 0 check (total_seconds >= 0),
  goal_seconds   integer not null default 14400,
  focus_seconds  integer not null default 0,
  source         text not null default 'device' check (source in ('device','import')),
  created_at     timestamptz not null default now(),
  unique (user_id, usage_date)
);

create table if not exists public.app_usage (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references public.profiles(id) on delete cascade,
  usage_date        date not null,
  app_identifier    text not null,
  app_display_name  text not null default '',
  duration_seconds  integer not null check (duration_seconds >= 0),
  created_at        timestamptz not null default now(),
  unique (user_id, usage_date, app_identifier)
);

create table if not exists public.app_limits (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references public.profiles(id) on delete cascade,
  app_identifier      text not null,
  app_display_name    text not null default '',
  daily_limit_seconds integer not null check (daily_limit_seconds between 60 and 86400),
  schedule            jsonb not null default '{}'::jsonb,   -- {"start":"22:00","end":"07:00","weekdays":[1,2,3,4,5]}
  lock_during_focus   boolean not null default true,
  enabled             boolean not null default true,
  created_at          timestamptz not null default now(),
  unique (user_id, app_identifier)
);

-- ---------- Odak ----------
create table if not exists public.focus_sessions (
  id                     uuid primary key default gen_random_uuid(),
  user_id                uuid not null references public.profiles(id) on delete cascade,
  duration_seconds       integer not null check (duration_seconds between 60 and 21600),
  actual_duration_seconds integer not null default 0 check (actual_duration_seconds >= 0),
  blocking_active        boolean not null default false,
  started_at             timestamptz not null,
  completed_at           timestamptz,
  status                 text not null default 'running' check (status in ('running','completed','abandoned')),
  created_at             timestamptz not null default now()
);

-- ---------- Oyunlaştırma ----------
create table if not exists public.tasks (
  id            uuid primary key default gen_random_uuid(),
  code          text unique not null,
  title_tr      text not null,
  title_en      text not null,
  cadence       text not null check (cadence in ('daily','weekly')),
  metric        text not null check (metric in ('screen_time_under','focus_minutes','no_phone_minutes','goal_days','focus_sessions','social_reduction')),
  target_value  integer not null,
  xp_reward     integer not null check (xp_reward between 1 and 500),
  active        boolean not null default true
);

create table if not exists public.user_tasks (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles(id) on delete cascade,
  task_id      uuid not null references public.tasks(id) on delete cascade,
  period_start date not null,
  period_end   date not null,
  progress     integer not null default 0,
  completed_at timestamptz,
  xp_awarded   integer not null default 0,
  unique (user_id, task_id, period_start)
);

create table if not exists public.achievements (
  id           uuid primary key default gen_random_uuid(),
  code         text unique not null,
  title_tr     text not null,
  title_en     text not null,
  description_tr text not null default '',
  description_en text not null default '',
  icon         text not null default 'trophy',
  threshold    jsonb not null default '{}'::jsonb
);

create table if not exists public.user_achievements (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.profiles(id) on delete cascade,
  achievement_id uuid not null references public.achievements(id) on delete cascade,
  unlocked_at    timestamptz not null default now(),
  unique (user_id, achievement_id)
);

create table if not exists public.xp_ledger (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  amount     integer not null check (amount > 0),
  reason     text not null check (reason in ('focus_session','daily_goal','weekly_streak','task','achievement','challenge')),
  ref_id     uuid,
  created_at timestamptz not null default now()
);

-- ---------- Sosyal ----------
create table if not exists public.friendships (
  id            uuid primary key default gen_random_uuid(),
  requester_id  uuid not null references public.profiles(id) on delete cascade,
  receiver_id   uuid not null references public.profiles(id) on delete cascade,
  status        text not null default 'pending' check (status in ('pending','accepted','blocked','declined')),
  created_at    timestamptz not null default now(),
  responded_at  timestamptz,
  check (requester_id <> receiver_id),
  unique (requester_id, receiver_id)
);

create index if not exists friendships_receiver_idx on public.friendships (receiver_id, status);
create index if not exists friendships_requester_idx on public.friendships (requester_id, status);

create table if not exists public.challenges (
  id             uuid primary key default gen_random_uuid(),
  creator_id     uuid not null references public.profiles(id) on delete cascade,
  title          text not null check (char_length(title) between 3 and 60),
  description    text not null default '',
  challenge_type text not null default 'weekly_discipline' check (challenge_type in ('weekly_discipline','focus_marathon','goal_streak')),
  start_date     date not null,
  end_date       date not null,
  status         text not null default 'open' check (status in ('open','active','finished','cancelled')),
  created_at     timestamptz not null default now(),
  check (end_date > start_date)
);

create table if not exists public.challenge_participants (
  id              uuid primary key default gen_random_uuid(),
  challenge_id    uuid not null references public.challenges(id) on delete cascade,
  user_id         uuid not null references public.profiles(id) on delete cascade,
  points          integer not null default 0 check (points >= 0),
  completed_tasks integer not null default 0,
  joined_at       timestamptz not null default now(),
  unique (challenge_id, user_id)
);

create index if not exists challenge_participants_challenge_idx
  on public.challenge_participants (challenge_id, points desc);

-- ---------- Abonelik ----------
create table if not exists public.subscriptions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  entitlement text not null check (entitlement in ('pro','family')),
  product_id  text not null,
  status      text not null check (status in ('active','trialing','grace','expired','canceled')),
  store       text not null check (store in ('app_store','play_store','promo')),
  expires_at  timestamptz,
  updated_at  timestamptz not null default now(),
  unique (user_id, entitlement)
);

create index if not exists daily_usage_user_date_idx on public.daily_usage (user_id, usage_date desc);
create index if not exists app_usage_user_date_idx on public.app_usage (user_id, usage_date desc);
create index if not exists focus_sessions_user_idx on public.focus_sessions (user_id, started_at desc);
create index if not exists xp_ledger_user_idx on public.xp_ledger (user_id, created_at desc);

-- ---------- Yeni kullanıcı ----------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  uname text;
begin
  uname := coalesce(new.raw_user_meta_data->>'username', 'user_' || substr(new.id::text, 1, 8));
  -- kullanıcı adı çakışırsa sonuna kısa ek
  if exists (select 1 from public.profiles where username = uname) then
    uname := substr(uname, 1, 18) || '_' || substr(new.id::text, 1, 4);
  end if;

  insert into public.profiles (id, username, display_name, timezone)
  values (new.id, uname, coalesce(new.raw_user_meta_data->>'display_name', uname), coalesce(new.raw_user_meta_data->>'timezone', 'UTC'))
  on conflict (id) do nothing;

  insert into public.user_settings (user_id) values (new.id) on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();
