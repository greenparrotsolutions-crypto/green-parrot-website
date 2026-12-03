-- Green Parrot Solutions — backend setup
-- Run ONCE in Supabase Dashboard > SQL Editor (safe to re-run).
-- Requires the existing public.admin_users table (user_id uuid).
--
-- Creates / updates:
--   1. leads             — contact-form enquiries (public can submit, only admins can read)
--   2. portfolio_projects — homepage portfolio cards (public reads published, admins manage)
--   3. service_pages     — admin edits for /services/:slug pages (public read, admins write)
--   4. clients           — makes sure the columns + policies the admin panel needs exist

-- ---------------------------------------------------------------
-- 1. LEADS
-- ---------------------------------------------------------------
create table if not exists public.leads (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 100),
  business    text not null check (char_length(business) between 1 and 150),
  phone       text not null check (char_length(phone) between 1 and 40),
  email       text check (email is null or char_length(email) <= 200),
  service     text not null check (char_length(service) between 1 and 150),
  budget      text check (budget is null or char_length(budget) <= 100),
  message     text check (message is null or char_length(message) <= 2000),
  status      text not null default 'new' check (status in ('new','contacted','won','lost')),
  notes       text check (notes is null or char_length(notes) <= 4000),
  created_at  timestamptz not null default now()
);
create index if not exists leads_created_at_idx on public.leads (created_at desc);

alter table public.leads enable row level security;

drop policy if exists "leads public insert" on public.leads;
drop policy if exists "leads admin read"    on public.leads;
drop policy if exists "leads admin update"  on public.leads;
drop policy if exists "leads admin delete"  on public.leads;

-- Visitors can only INSERT a new enquiry (always as status 'new'); they can never read leads.
create policy "leads public insert" on public.leads
  for insert to anon, authenticated
  with check (status = 'new' and notes is null);

create policy "leads admin read" on public.leads
  for select to authenticated
  using (exists (select 1 from public.admin_users a where a.user_id = auth.uid()));

create policy "leads admin update" on public.leads
  for update to authenticated
  using      (exists (select 1 from public.admin_users a where a.user_id = auth.uid()))
  with check (exists (select 1 from public.admin_users a where a.user_id = auth.uid()));

create policy "leads admin delete" on public.leads
  for delete to authenticated
  using (exists (select 1 from public.admin_users a where a.user_id = auth.uid()));

-- ---------------------------------------------------------------
-- 2. PORTFOLIO PROJECTS
-- ---------------------------------------------------------------
create table if not exists public.portfolio_projects (
  id            uuid primary key default gen_random_uuid(),
  title         text not null check (char_length(title) between 1 and 120),
  category      text check (category is null or char_length(category) <= 120),
  description   text check (description is null or char_length(description) <= 600),
  project_url   text not null,
  image_url     text,
  group_key     text not null default 'website' check (group_key in ('website','ecommerce')),
  is_published  boolean not null default true,
  display_order integer not null default 0,
  created_at    timestamptz not null default now()
);

alter table public.portfolio_projects enable row level security;

drop policy if exists "projects public read"  on public.portfolio_projects;
drop policy if exists "projects admin read"   on public.portfolio_projects;
drop policy if exists "projects admin insert" on public.portfolio_projects;
drop policy if exists "projects admin update" on public.portfolio_projects;
drop policy if exists "projects admin delete" on public.portfolio_projects;

create policy "projects public read" on public.portfolio_projects
  for select to anon, authenticated using (is_published = true);

create policy "projects admin read" on public.portfolio_projects
  for select to authenticated
  using (exists (select 1 from public.admin_users a where a.user_id = auth.uid()));

create policy "projects admin insert" on public.portfolio_projects
  for insert to authenticated
  with check (exists (select 1 from public.admin_users a where a.user_id = auth.uid()));

create policy "projects admin update" on public.portfolio_projects
  for update to authenticated
  using      (exists (select 1 from public.admin_users a where a.user_id = auth.uid()))
  with check (exists (select 1 from public.admin_users a where a.user_id = auth.uid()));

create policy "projects admin delete" on public.portfolio_projects
  for delete to authenticated
  using (exists (select 1 from public.admin_users a where a.user_id = auth.uid()));

-- Seed the six projects that are on the site today (only if the table is empty),
-- so the admin panel starts with your current portfolio.
insert into public.portfolio_projects (title, category, description, project_url, group_key, display_order)
select * from (values
  ('Nest Build', 'Construction / Container Homes',
   'A business website showcasing container homes, building solutions and customer enquiries.',
   'https://www.nestbuild.co.nz/', 'website', 1),
  ('Manchester Suites', 'Hospitality',
   'A hospitality website designed to present accommodation and make it easier for customers to explore the property.',
   'https://www.manchestersuites.in/', 'website', 2),
  ('Amora Graphix', 'Creative / Design',
   'A creative business website presenting design services and helping potential customers discover the brand.',
   'https://www.amoragraphix.com/', 'website', 3),
  ('Sockmakers', 'Fashion / Ecommerce',
   'An online shopping experience with product management that makes adding and updating products easier through the backend.',
   'https://sockmakers.com/', 'ecommerce', 4),
  ('DreamPro', 'Online Store',
   'An ecommerce website designed to showcase products and provide customers with an online shopping experience.',
   'https://dreampro.in/', 'ecommerce', 5),
  ('Poster Culture', 'Posters / Ecommerce',
   'An ecommerce experience for showcasing poster products and allowing customers to browse and shop online.',
   'https://posterculture.in/', 'ecommerce', 6)
) as seed(title, category, description, project_url, group_key, display_order)
where not exists (select 1 from public.portfolio_projects);

-- ---------------------------------------------------------------
-- 3. SERVICE PAGE EDITS
-- ---------------------------------------------------------------
create table if not exists public.service_pages (
  slug        text primary key,
  content     jsonb not null,
  updated_at  timestamptz not null default now()
);

alter table public.service_pages enable row level security;

drop policy if exists "service_pages public read"  on public.service_pages;
drop policy if exists "service_pages admin insert" on public.service_pages;
drop policy if exists "service_pages admin update" on public.service_pages;
drop policy if exists "service_pages admin delete" on public.service_pages;

create policy "service_pages public read" on public.service_pages
  for select to anon, authenticated using (true);

create policy "service_pages admin insert" on public.service_pages
  for insert to authenticated
  with check (exists (select 1 from public.admin_users a where a.user_id = auth.uid()));

create policy "service_pages admin update" on public.service_pages
  for update to authenticated
  using      (exists (select 1 from public.admin_users a where a.user_id = auth.uid()))
  with check (exists (select 1 from public.admin_users a where a.user_id = auth.uid()));

create policy "service_pages admin delete" on public.service_pages
  for delete to authenticated
  using (exists (select 1 from public.admin_users a where a.user_id = auth.uid()));

-- ---------------------------------------------------------------
-- 4. CLIENTS (table already exists — add anything missing + policies)
-- ---------------------------------------------------------------
alter table public.clients add column if not exists industry      text;
alter table public.clients add column if not exists website_url   text;
alter table public.clients add column if not exists logo_url      text;
alter table public.clients add column if not exists description   text;
alter table public.clients add column if not exists is_published  boolean not null default true;
alter table public.clients add column if not exists display_order integer not null default 0;

alter table public.clients enable row level security;

drop policy if exists "clients public read"  on public.clients;
drop policy if exists "clients admin read"   on public.clients;
drop policy if exists "clients admin insert" on public.clients;
drop policy if exists "clients admin update" on public.clients;
drop policy if exists "clients admin delete" on public.clients;

create policy "clients public read" on public.clients
  for select to anon, authenticated using (is_published = true);

create policy "clients admin read" on public.clients
  for select to authenticated
  using (exists (select 1 from public.admin_users a where a.user_id = auth.uid()));

create policy "clients admin insert" on public.clients
  for insert to authenticated
  with check (exists (select 1 from public.admin_users a where a.user_id = auth.uid()));

create policy "clients admin update" on public.clients
  for update to authenticated
  using      (exists (select 1 from public.admin_users a where a.user_id = auth.uid()))
  with check (exists (select 1 from public.admin_users a where a.user_id = auth.uid()));

create policy "clients admin delete" on public.clients
  for delete to authenticated
  using (exists (select 1 from public.admin_users a where a.user_id = auth.uid()));
