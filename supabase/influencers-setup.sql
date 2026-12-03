-- Green Parrot Solutions — Models & Influencers
-- Run ONCE in Supabase Dashboard > SQL Editor (safe to re-run).
-- Requires the existing public.admin_users table (user_id uuid).
--
-- PRIVACY DESIGN
--   * Phone numbers (and admin notes, consent record) can only be read by admins.
--     This is enforced by the database itself: the public "anon" role is only
--     granted SELECT on the safe columns listed below. Even a buggy page or a
--     hand-written API call using the public key gets "permission denied" if it
--     asks for phone.  New columns added later are private by default.
--   * Visitors can only INSERT a new application (always "pending").
--   * Only profiles an admin has approved are readable by the public.

create table if not exists public.influencers (
  id                   uuid primary key default gen_random_uuid(),
  slug                 text not null unique,
  profile_type         text not null default 'influencer' check (profile_type in ('model','influencer','both')),
  full_name            text not null check (char_length(full_name) between 1 and 100),
  photo_url            text,
  city                 text not null check (char_length(city) between 1 and 60),
  service_areas        text[] not null default '{}' check (cardinality(service_areas) <= 10),
  interests            text[] not null default '{}' check (cardinality(interests) <= 12),
  instagram_handle     text not null check (instagram_handle ~ '^[A-Za-z0-9._]{1,30}$'),
  followers            integer check (followers is null or followers between 0 and 1000000000),
  ready_to_collaborate boolean not null default true,
  past_work            text check (past_work is null or char_length(past_work) <= 1500),
  work_links           text[] not null default '{}' check (cardinality(work_links) <= 5),
  about                text not null check (char_length(about) between 1 and 1500),

  -- ---- PRIVATE (admins only) ----
  phone                text not null check (char_length(phone) between 6 and 30),
  admin_notes          text check (admin_notes is null or char_length(admin_notes) <= 4000),
  consent_at           timestamptz,
  source               text not null default 'form' check (source in ('form','admin')),

  status               text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

create index if not exists influencers_status_idx  on public.influencers (status);
create index if not exists influencers_created_idx on public.influencers (created_at desc);

alter table public.influencers enable row level security;

-- ---- column-level privileges for the public role ----
revoke all on public.influencers from anon;
grant insert on public.influencers to anon;
grant select (
  id, slug, profile_type, full_name, photo_url, city, service_areas, interests,
  instagram_handle, followers, ready_to_collaborate, past_work, work_links, about,
  status, created_at
) on public.influencers to anon;

-- ---- row-level policies ----
drop policy if exists "influencers public read"    on public.influencers;
drop policy if exists "influencers public apply"   on public.influencers;
drop policy if exists "influencers admin read"     on public.influencers;
drop policy if exists "influencers admin insert"   on public.influencers;
drop policy if exists "influencers admin update"   on public.influencers;
drop policy if exists "influencers admin delete"   on public.influencers;

create policy "influencers public read" on public.influencers
  for select to anon, authenticated using (status = 'approved');

-- Applications from the public form: always pending, always with consent recorded.
create policy "influencers public apply" on public.influencers
  for insert to anon, authenticated
  with check (status = 'pending' and source = 'form' and admin_notes is null and consent_at is not null);

create policy "influencers admin read" on public.influencers
  for select to authenticated
  using (exists (select 1 from public.admin_users a where a.user_id = auth.uid()));

create policy "influencers admin insert" on public.influencers
  for insert to authenticated
  with check (exists (select 1 from public.admin_users a where a.user_id = auth.uid()));

create policy "influencers admin update" on public.influencers
  for update to authenticated
  using      (exists (select 1 from public.admin_users a where a.user_id = auth.uid()))
  with check (exists (select 1 from public.admin_users a where a.user_id = auth.uid()));

create policy "influencers admin delete" on public.influencers
  for delete to authenticated
  using (exists (select 1 from public.admin_users a where a.user_id = auth.uid()));

-- ---------------------------------------------------------------
-- PHOTO STORAGE (public bucket; files are named <uuid>.jpg/png/webp)
-- ---------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('influencer-photos', 'influencer-photos', true, 3145728, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
  set file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "influencer-photos upload"       on storage.objects;
drop policy if exists "influencer-photos admin delete" on storage.objects;

-- Anyone may upload ONE new file with a uuid name (the website server does this for the
-- application form). Nobody can overwrite, list or delete through the public key.
create policy "influencer-photos upload" on storage.objects
  for insert to anon, authenticated
  with check (
    bucket_id = 'influencer-photos'
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$'
  );

create policy "influencer-photos admin delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'influencer-photos'
         and exists (select 1 from public.admin_users a where a.user_id = auth.uid()));
