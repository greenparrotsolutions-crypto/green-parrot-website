-- Run ONCE in Supabase Dashboard > SQL Editor, only after you approve it.
-- Creates one public storage bucket for website images; only admins can add or remove files.
insert into storage.buckets (id, name, public)
values ('site-images', 'site-images', true)
on conflict (id) do nothing;

drop policy if exists "site-images public read" on storage.objects;
drop policy if exists "site-images admin insert" on storage.objects;
drop policy if exists "site-images admin delete" on storage.objects;

create policy "site-images public read" on storage.objects
  for select using (bucket_id = 'site-images');

create policy "site-images admin insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'site-images' and exists (select 1 from public.admin_users a where a.user_id = auth.uid()));

create policy "site-images admin delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'site-images' and exists (select 1 from public.admin_users a where a.user_id = auth.uid()));
