-- MovieMint Supabase schema
-- Apply in Supabase SQL Editor. The anon key is safe for these RLS policies;
-- never add a service_role key to VITE_* variables or browser code.

create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger language plpgsql security invoker as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  name text,
  is_admin boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_updated_at before update on public.profiles
for each row execute function public.set_updated_at();
alter table public.profiles enable row level security;
create policy "Profiles are viewable by owner" on public.profiles for select using (auth.uid() = id);
create policy "Profiles are insertable by owner" on public.profiles for insert with check (auth.uid() = id);
create policy "Profiles are editable by owner" on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);
create policy "Profiles are editable by owner" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);

create or replace function public.handle_new_auth_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, email, name, is_admin)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)), false)
  on conflict (id) do update set email = excluded.email, name = coalesce(excluded.name, public.profiles.name);
  return new;
end;
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_auth_user();

create table if not exists public.watchlist (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  content_id bigint not null,
  content_type text not null check (content_type in ('movie','tv')),
  title text not null,
  poster_url text,
  year text,
  rating real,
  added_at timestamptz not null default now(),
  unique (user_id, content_type, content_id)
);
create index if not exists watchlist_user_idx on public.watchlist(user_id, added_at desc);
alter table public.watchlist enable row level security;
create policy "Watchlist owner select" on public.watchlist for select using (auth.uid() = user_id);
create policy "Watchlist owner insert" on public.watchlist for insert with check (auth.uid() = user_id);
create policy "Watchlist owner update" on public.watchlist for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Watchlist owner delete" on public.watchlist for delete using (auth.uid() = user_id);

create table if not exists public.analytics_events (
  id uuid primary key default gen_random_uuid(),
  event_name text not null,
  properties jsonb not null default '{}'::jsonb,
  page_path text,
  user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists analytics_created_idx on public.analytics_events(created_at desc);
create index if not exists analytics_name_idx on public.analytics_events(event_name);
alter table public.analytics_events enable row level security;
create policy "Analytics insert for anon or authenticated" on public.analytics_events for insert
with check (auth.role() in ('anon','authenticated'));

create table if not exists public.watch_parties (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  host_user_id uuid references auth.users(id) on delete set null,
  title_type text check (title_type in ('movie','tv')),
  title_id bigint,
  title text,
  season integer,
  episode integer,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger watch_parties_updated_at before update on public.watch_parties
for each row execute function public.set_updated_at();
alter table public.watch_parties enable row level security;
create policy "Watch parties public read" on public.watch_parties for select to anon, authenticated using (true);
create policy "Watch parties authenticated create" on public.watch_parties for insert to authenticated with check (auth.uid() = host_user_id);
create policy "Watch parties host update" on public.watch_parties for update to authenticated using (auth.uid() = host_user_id) with check (auth.uid() = host_user_id);
create policy "Watch parties host delete" on public.watch_parties for delete to authenticated using (auth.uid() = host_user_id);

create table if not exists public.watch_party_participants (
  party_id uuid not null references public.watch_parties(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,
  guest_key text,
  display_name text,
  joined_at timestamptz not null default now(),
  primary key (party_id, user_id),
  check (user_id is not null or guest_key is not null)
);
alter table public.watch_party_participants enable row level security;
create policy "Party participants public read" on public.watch_party_participants for select to anon, authenticated using (true);
create policy "Party participants insert" on public.watch_party_participants for insert to anon, authenticated
with check ((auth.uid() is not null and user_id = auth.uid()) or (auth.uid() is null and guest_key is not null and char_length(guest_key) between 8 and 128));
create policy "Party participants delete self" on public.watch_party_participants for delete to authenticated using (auth.uid() = user_id);

create table if not exists public.watch_party_messages (
  id uuid primary key default gen_random_uuid(),
  party_id uuid not null references public.watch_parties(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  guest_name text,
  message text not null,
  created_at timestamptz not null default now()
);
create index if not exists party_messages_idx on public.watch_party_messages(party_id, created_at);
alter table public.watch_party_messages enable row level security;
create policy "Party messages public read" on public.watch_party_messages for select to anon, authenticated using (true);
create policy "Party messages insert" on public.watch_party_messages for insert to anon, authenticated
with check ((auth.uid() is not null and user_id = auth.uid()) or (auth.uid() is null and guest_name is not null and char_length(guest_name) <= 60));

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  body text,
  href text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.notifications enable row level security;
create policy "Notifications owner select" on public.notifications for select using (auth.uid() = user_id);
create policy "Notifications owner update" on public.notifications for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Notifications owner delete" on public.notifications for delete using (auth.uid() = user_id);

create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text,
  email text,
  message text not null,
  created_at timestamptz not null default now()
);
alter table public.contact_messages enable row level security;
create policy "Contact insert for anon or authenticated" on public.contact_messages for insert
with check (auth.role() in ('anon','authenticated'));

create table if not exists public.live_tv_cache (
  key text primary key,
  payload jsonb not null default '{}'::jsonb,
  expires_at timestamptz,
  updated_at timestamptz not null default now()
);
create trigger live_tv_cache_updated_at before update on public.live_tv_cache
for each row execute function public.set_updated_at();
alter table public.live_tv_cache enable row level security;
create policy "Live TV cache public read" on public.live_tv_cache for select using (true);

create table if not exists public.sports_football_cache (
  key text primary key,
  payload jsonb not null default '{}'::jsonb,
  expires_at timestamptz,
  updated_at timestamptz not null default now()
);
create trigger sports_cache_updated_at before update on public.sports_football_cache
for each row execute function public.set_updated_at();
alter table public.sports_football_cache enable row level security;
create policy "Sports cache public read" on public.sports_football_cache for select using (true);

create table if not exists public.custom_content (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  content jsonb not null default '{}'::jsonb,
  published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger custom_content_updated_at before update on public.custom_content
for each row execute function public.set_updated_at();
alter table public.custom_content enable row level security;
create policy "Published custom content public read" on public.custom_content for select using (published = true);

-- Optional Phase 2 RPCs: implement in edge functions or SQL later:
-- get_watch_party_state(party_id uuid)
-- upsert_watch_progress(...)
-- rotate analytics/export through a server-side service role only.
-- Cache tables are server-maintained; browser clients have read-only public access.

-- Idempotent security hardening for deployed projects.
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public
as $$ select coalesce((select p.is_admin from public.profiles p where p.id = auth.uid()), false); $$;

-- Idempotent security hardening for deployed projects.
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public
as $$ select coalesce((select p.is_admin from public.profiles p where p.id = auth.uid()), false); $$;

drop policy if exists "Profiles are editable by owner" on public.profiles;
create policy "Profiles are editable by owner" on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

alter table public.analytics_events drop constraint if exists analytics_event_name_length;
alter table public.analytics_events add constraint analytics_event_name_length check (char_length(event_name) between 1 and 64);
alter table public.analytics_events drop constraint if exists analytics_properties_size;
alter table public.analytics_events add constraint analytics_properties_size check (pg_column_size(properties) < 4096);

alter table public.contact_messages drop constraint if exists contact_message_name_length;
alter table public.contact_messages add constraint contact_message_name_length check (name is null or char_length(name) <= 120);
alter table public.contact_messages drop constraint if exists contact_message_email_length;
alter table public.contact_messages add constraint contact_message_email_length check (email is null or char_length(email) <= 254);
alter table public.contact_messages drop constraint if exists contact_message_body_length;
alter table public.contact_messages add constraint contact_message_body_length check (char_length(message) between 1 and 5000);

drop policy if exists "Contact admin select" on public.contact_messages;
create policy "Contact admin select" on public.contact_messages for select to authenticated using (public.is_admin());
drop policy if exists "Contact admin update" on public.contact_messages;
create policy "Contact admin update" on public.contact_messages for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "Contact admin delete" on public.contact_messages;
create policy "Contact admin delete" on public.contact_messages for delete to authenticated using (public.is_admin());

alter table public.watch_party_messages drop constraint if exists party_message_length;
alter table public.watch_party_messages add constraint party_message_length check (char_length(message) between 1 and 500);
alter table public.watch_party_messages drop constraint if exists party_guest_name_length;
alter table public.watch_party_messages add constraint party_guest_name_length check (guest_name is null or char_length(guest_name) <= 60);

drop policy if exists "Party participants insert" on public.watch_party_participants;
create policy "Party participants insert" on public.watch_party_participants for insert to anon, authenticated
with check ((auth.uid() is not null and user_id = auth.uid()) or (auth.uid() is null and guest_key is not null and char_length(guest_key) between 8 and 128));
drop policy if exists "Party messages insert" on public.watch_party_messages;
create policy "Party messages insert" on public.watch_party_messages for insert to anon, authenticated
with check ((auth.uid() is not null and user_id = auth.uid()) or (auth.uid() is null and guest_name is not null and char_length(guest_name) <= 60));

-- Cache/custom table writes are admin-only; public reads remain for cache and published custom content.
drop policy if exists "Custom content admin insert" on public.custom_content;
create policy "Custom content admin insert" on public.custom_content for insert to authenticated with check (public.is_admin());
drop policy if exists "Custom content admin update" on public.custom_content;
create policy "Custom content admin update" on public.custom_content for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "Custom content admin delete" on public.custom_content;
create policy "Custom content admin delete" on public.custom_content for delete to authenticated using (public.is_admin());
