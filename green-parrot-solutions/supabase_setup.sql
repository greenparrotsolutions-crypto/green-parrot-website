-- Green Parrot Solutions: additive setup for the EXISTING project only.
-- Run only in the Green Parrot Supabase project.
-- Review your current schema first. This script does not create a project,
-- change admin credentials, or alter the existing gps-media storage bucket.

-- Add optional fields used by the team management form.
alter table if exists public.team_members
  add column if not exists skills jsonb default '[]'::jsonb,
  add column if not exists social_links jsonb default '{}'::jsonb,
  add column if not exists display_order integer default 0,
  add column if not exists is_published boolean default false,
  add column if not exists created_at timestamptz default now(),
  add column if not exists updated_at timestamptz default now();

-- Create testimonials only if it does not already exist.
create table if not exists public.testimonials (
  id uuid primary key default gen_random_uuid(),
  client_name text not null,
  role text,
  quote text not null,
  image_url text,
  rating integer,
  display_order integer default 0,
  is_published boolean default false,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Enable RLS. Existing policies are intentionally not dropped or replaced.
alter table if exists public.team_members enable row level security;
alter table if exists public.testimonials enable row level security;

-- Public can read only published team/testimonial entries.
drop policy if exists "Public can read published team members" on public.team_members;
create policy "Public can read published team members"
on public.team_members for select to anon, authenticated
using (is_published = true);

drop policy if exists "Public can read published testimonials" on public.testimonials;
create policy "Public can read published testimonials"
on public.testimonials for select to anon, authenticated
using (is_published = true);

-- Admin management: authenticated users listed in admin_users.
-- These policies use the existing admin_users allowlist. If your project
-- already uses public.is_admin(), you may instead keep your existing policies.
drop policy if exists "Admins manage team members" on public.team_members;
create policy "Admins manage team members"
on public.team_members for all to authenticated
using (
  exists (select 1 from public.admin_users au where au.user_id = auth.uid())
)
with check (
  exists (select 1 from public.admin_users au where au.user_id = auth.uid())
);

drop policy if exists "Admins manage testimonials" on public.testimonials;
create policy "Admins manage testimonials"
on public.testimonials for all to authenticated
using (
  exists (select 1 from public.admin_users au where au.user_id = auth.uid())
)
with check (
  exists (select 1 from public.admin_users au where au.user_id = auth.uid())
);

-- NOTE:
-- The existing clients, portfolio_projects, influencers, services, blog_posts
-- and enquiries tables should retain their current schema and RLS policies.
-- Check that their policies allow authenticated admin_users to manage rows.
-- Do not expose the service-role key in this application.
