-- Storage for catalog images (HOT REQ-346A08).
--
-- Path: {owner_id}/{catalog_id}/{file}. The bucket is public, so the viewer,
-- the downloaded ZIP and the CDN can load images by URL without signing.
-- Paths carry two UUIDs and a random file name, so an image of a draft is only
-- reachable by someone who already has its URL. There is no anonymous select
-- policy, so nobody can list the bucket. System template images are uploaded
-- with the service role, which bypasses these policies.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'catalog-images',
  'catalog-images',
  true,
  10485760, -- 10 MB
  array['image/webp', 'image/png', 'image/jpeg', 'image/avif']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- True when `name` sits in the caller's folder, under one of the caller's catalogs.
create or replace function public.owns_catalog_image(name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1 from public.catalogs c
      where c.id::text = (storage.foldername(name))[2]
        and c.owner_id = (select auth.uid())
    );
$$;

revoke all on function public.owns_catalog_image(text) from public;
grant execute on function public.owns_catalog_image(text) to authenticated;

create policy "catalog-images: owner reads"
  on storage.objects for select to authenticated
  using (bucket_id = 'catalog-images' and public.owns_catalog_image(name));

create policy "catalog-images: owner uploads"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'catalog-images' and public.owns_catalog_image(name));

create policy "catalog-images: owner updates"
  on storage.objects for update to authenticated
  using (bucket_id = 'catalog-images' and public.owns_catalog_image(name))
  with check (bucket_id = 'catalog-images' and public.owns_catalog_image(name));

create policy "catalog-images: owner deletes"
  on storage.objects for delete to authenticated
  using (bucket_id = 'catalog-images' and public.owns_catalog_image(name));
