-- Hardening migration for MovieMint
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select p.is_admin from public.profiles p where p.id = auth.uid()), false);
$$;

create policy "profiles_owner_update_safe" on public.profiles
for update to authenticated
using (auth.uid() = id)
with check (auth.uid() = id);

create or replace function public.preserve_profile_admin()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() and (new.is_admin is distinct from old.is_admin) then
    new.is_admin := old.is_admin;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_preserve_admin on public.profiles;
create trigger profiles_preserve_admin before update on public.profiles
for each row execute function public.preserve_profile_admin();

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

drop policy if exists "Contact insert for anon or authenticated" on public.contact_messages;
create policy "Contact insert for anon or authenticated" on public.contact_messages for insert to anon, authenticated
with check (auth.role() in ('anon','authenticated'));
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
alter table public.watch_party_participants drop constraint if exists party_participant_name_length;
alter table public.watch_party_participants add constraint party_participant_name_length check (display_name is null or char_length(display_name) <= 60);

drop policy if exists "Party participants insert" on public.watch_party_participants;
create policy "Party participants insert" on public.watch_party_participants for insert to anon, authenticated
with check (
  (auth.uid() is not null and user_id = auth.uid())
  or (auth.uid() is null and guest_key is not null and char_length(guest_key) between 8 and 128)
);
drop policy if exists "Party participants delete self" on public.watch_party_participants;
create policy "Party participants delete self" on public.watch_party_participants for delete to authenticated using (auth.uid() = user_id);

drop policy if exists "Party messages insert" on public.watch_party_messages;
create policy "Party messages insert" on public.watch_party_messages for insert to anon, authenticated
with check (
  (auth.uid() is not null and user_id = auth.uid())
  or (auth.uid() is null and guest_name is not null and char_length(guest_name) <= 60)
);

drop policy if exists "Custom content admin write" on public.custom_content;
create policy "Custom content admin insert" on public.custom_content for insert to authenticated with check (public.is_admin());
create policy "Custom content admin update" on public.custom_content for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "Custom content admin delete" on public.custom_content for delete to authenticated using (public.is_admin());

drop policy if exists "Live TV cache admin insert" on public.live_tv_cache;
create policy "Live TV cache admin insert" on public.live_tv_cache for insert to authenticated with check (public.is_admin());
create policy "Live TV cache admin update" on public.live_tv_cache for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "Live TV cache admin delete" on public.live_tv_cache for delete to authenticated using (public.is_admin());

drop policy if exists "Sports cache admin insert" on public.sports_football_cache;
create policy "Sports cache admin insert" on public.sports_football_cache for insert to authenticated with check (public.is_admin());
create policy "Sports cache admin update" on public.sports_football_cache for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "Sports cache admin delete" on public.sports_football_cache for delete to authenticated using (public.is_admin());
