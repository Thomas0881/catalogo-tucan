-- Profiles and catalogs (HOT REQ-ED34C8).
--
-- A catalog keeps its whole tree (sections -> pages -> blocks) in `data`, in
-- the same shape the app's normalize() produces. A template is a catalog with
-- is_template = true; system templates have no owner and every signed-in user
-- can read them. Published catalogs are read through get_published_catalog(),
-- so anonymous visitors can open one by slug but cannot list them all.

-- ── helpers ──

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ── profiles ──

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null default '' check (char_length(name) <= 120),
  avatar_url text check (char_length(avatar_url) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "profiles: read own"
  on public.profiles for select to authenticated
  using ((select auth.uid()) = id);

create policy "profiles: update own"
  on public.profiles for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create trigger profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Every new auth user gets a profile, named from the sign-up form or OAuth.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, name, avatar_url)
  values (
    new.id,
    left(coalesce(new.raw_user_meta_data ->> 'name', new.raw_user_meta_data ->> 'full_name', ''), 120),
    new.raw_user_meta_data ->> 'avatar_url'
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ── catalogs ──

create table public.catalogs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users (id) on delete cascade default auth.uid(),
  title text not null default 'Sin título' check (char_length(title) between 1 and 200),
  accent text not null default '#8c6d31' check (accent ~ '^#[0-9a-fA-F]{6}$'),
  cover_url text check (char_length(cover_url) <= 2000),
  data jsonb not null default '{"sections": []}'::jsonb
    check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 2000000),
  is_template boolean not null default false,
  template_category text check (char_length(template_category) <= 60),
  published boolean not null default false,
  slug text unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Only system templates may lack an owner.
  constraint catalogs_owner_or_template check (owner_id is not null or is_template),
  -- A published catalog needs a slug to be found by.
  constraint catalogs_published_slug check (not published or slug is not null)
);

create index catalogs_owner_updated_idx on public.catalogs (owner_id, updated_at desc);
create index catalogs_templates_idx on public.catalogs (template_category) where is_template;

alter table public.catalogs enable row level security;

create policy "catalogs: read own and system templates"
  on public.catalogs for select to authenticated
  using (owner_id = (select auth.uid()) or (owner_id is null and is_template));

create policy "catalogs: insert own"
  on public.catalogs for insert to authenticated
  with check (owner_id = (select auth.uid()));

create policy "catalogs: update own"
  on public.catalogs for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy "catalogs: delete own"
  on public.catalogs for delete to authenticated
  using (owner_id = (select auth.uid()));

create trigger catalogs_updated_at
  before update on public.catalogs
  for each row execute function public.set_updated_at();

-- Public viewer (/c/[slug]): one published catalog by its slug.
create or replace function public.get_published_catalog(p_slug text)
returns table (id uuid, title text, accent text, cover_url text, data jsonb, updated_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.title, c.accent, c.cover_url, c.data, c.updated_at
  from public.catalogs c
  where c.slug = p_slug and c.published;
$$;

revoke all on function public.get_published_catalog(text) from public;
grant execute on function public.get_published_catalog(text) to anon, authenticated;
