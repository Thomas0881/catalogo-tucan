-- Collaboration: the owner of a catalog invites other users as editors or
-- viewers. Editors change the content and upload images; viewers only read.
-- Only the owner publishes, shares and deletes (a trigger guards the columns
-- an editor could otherwise change through "update own").

create table public.catalog_members (
  catalog_id uuid not null references public.catalogs (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'editor' check (role in ('editor', 'viewer')),
  invited_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (catalog_id, user_id)
);

create index catalog_members_user_idx on public.catalog_members (user_id);

alter table public.catalog_members enable row level security;

-- The caller's role in a catalog: owner | editor | viewer | null. Security
-- definer, so policies can use it without recursing through RLS.
create or replace function public.catalog_role(p_catalog uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when c.owner_id = (select auth.uid()) then 'owner'
    else (select m.role from public.catalog_members m where m.catalog_id = c.id and m.user_id = (select auth.uid()))
  end
  from public.catalogs c
  where c.id = p_catalog;
$$;

revoke all on function public.catalog_role(uuid) from public, anon;
grant execute on function public.catalog_role(uuid) to authenticated;

-- ── catalogs: participants read; editors write ──

drop policy "catalogs: read own and system templates" on public.catalogs;
create policy "catalogs: read own, shared and system templates"
  on public.catalogs for select to authenticated
  using (
    owner_id = (select auth.uid())
    or (owner_id is null and is_template)
    or public.catalog_role(id) in ('editor', 'viewer')
  );

drop policy "catalogs: update own" on public.catalogs;
create policy "catalogs: update own or as editor"
  on public.catalogs for update to authenticated
  using (owner_id = (select auth.uid()) or public.catalog_role(id) = 'editor')
  with check (owner_id = (select auth.uid()) or public.catalog_role(id) = 'editor');

-- Who saved last («Ana guardó cambios») and a version of `data` alone, so the
-- editor can tell when someone else saved the content (renaming or publishing
-- does not count).
alter table public.catalogs
  add column updated_by uuid references public.profiles (id) on delete set null,
  add column data_version integer not null default 0;

create or replace function public.guard_catalog_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select auth.uid()) is not null then
    new.updated_by := (select auth.uid());
  end if;
  if new.data is distinct from old.data then
    new.data_version := old.data_version + 1;
  end if;
  if (select auth.uid()) is not null then
    if old.owner_id is distinct from (select auth.uid()) and (
      new.owner_id is distinct from old.owner_id
      or new.published is distinct from old.published
      or new.slug is distinct from old.slug
      or new.is_template is distinct from old.is_template
      or new.template_category is distinct from old.template_category
    ) then
      raise exception 'Solo el dueño del catálogo puede cambiar esto.' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

create trigger catalogs_guard_update
  before update on public.catalogs
  for each row execute function public.guard_catalog_update();

-- ── catalog_members ──

create policy "catalog_members: participants read"
  on public.catalog_members for select to authenticated
  using (user_id = (select auth.uid()) or public.catalog_role(catalog_id) is not null);

-- Only the owner adds people, never to a template and never itself.
create policy "catalog_members: owner invites"
  on public.catalog_members for insert to authenticated
  with check (
    public.catalog_role(catalog_id) = 'owner'
    and user_id <> (select auth.uid())
    and not exists (select 1 from public.catalogs c where c.id = catalog_id and c.is_template)
  );

create policy "catalog_members: owner changes roles"
  on public.catalog_members for update to authenticated
  using (public.catalog_role(catalog_id) = 'owner')
  with check (public.catalog_role(catalog_id) = 'owner');

-- The owner removes anyone; a participant can leave.
create policy "catalog_members: owner removes or member leaves"
  on public.catalog_members for delete to authenticated
  using (user_id = (select auth.uid()) or public.catalog_role(catalog_id) = 'owner');

-- ── Storage: editors upload into the owner's folder of the catalog ──

create or replace function public.owns_catalog_image(name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.catalogs c
    where c.id::text = (storage.foldername(name))[2]
      and c.owner_id::text = (storage.foldername(name))[1]
      and (
        c.owner_id = (select auth.uid())
        or exists (
          select 1 from public.catalog_members m
          where m.catalog_id = c.id and m.user_id = (select auth.uid()) and m.role = 'editor'
        )
      )
  );
$$;

-- ── RPCs (other users' profiles are not readable through the table) ──

-- Owner and participants of a catalog, for its «Compartir» dialog and the
-- presence avatars. Only for someone who takes part in it.
create or replace function public.catalog_participants(p_catalog uuid)
returns table (user_id uuid, name text, username text, avatar_url text, role text, is_me boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.name, p.username, p.avatar_url, 'owner', p.id = (select auth.uid())
  from public.catalogs c
  join public.profiles p on p.id = c.owner_id
  where c.id = p_catalog and public.catalog_role(p_catalog) is not null
  union all
  select p.id, p.name, p.username, p.avatar_url, m.role, p.id = (select auth.uid())
  from public.catalog_members m
  join public.profiles p on p.id = m.user_id
  where m.catalog_id = p_catalog and public.catalog_role(p_catalog) is not null;
$$;

revoke all on function public.catalog_participants(uuid) from public, anon;
grant execute on function public.catalog_participants(uuid) to authenticated;

-- People to invite: an exact email (any account) or, by @username or name,
-- the public profiles. Never the caller. No emails in the answer.
create or replace function public.find_invitees(p_query text)
returns table (user_id uuid, name text, username text, avatar_url text)
language sql
stable
security definer
set search_path = ''
as $$
  with q as (
    select lower(trim(coalesce(p_query, ''))) as raw,
           '%' || replace(replace(replace(lower(trim(ltrim(coalesce(p_query, ''), '@'))), '\', '\\'), '%', '\%'), '_', '\_') || '%' as pattern
  )
  select p.id, p.name, p.username, p.avatar_url
  from public.profiles p
  join auth.users u on u.id = p.id
  cross join q
  where char_length(q.raw) >= 2
    and p.id <> (select auth.uid())
    and (
      lower(u.email) = q.raw
      or p.username = ltrim(q.raw, '@')
      or (p.is_public and (p.username like q.pattern or lower(p.name) like q.pattern))
    )
  order by (lower(u.email) = q.raw or p.username = ltrim(q.raw, '@')) desc, p.name
  limit 6;
$$;

revoke all on function public.find_invitees(text) from public, anon;
grant execute on function public.find_invitees(text) to authenticated;

-- Catalogs shared with the caller, most recently edited first.
create or replace function public.shared_catalogs()
returns table (
  id uuid, title text, accent text, cover_url text, published boolean, slug text,
  created_at timestamptz, updated_at timestamptz, stats jsonb, role text,
  owner_id uuid, owner_name text, owner_username text, owner_avatar_url text
)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.title, c.accent, c.cover_url, c.published, c.slug, c.created_at, c.updated_at, c.stats, m.role,
         o.id, o.name, o.username, o.avatar_url
  from public.catalog_members m
  join public.catalogs c on c.id = m.catalog_id
  join public.profiles o on o.id = c.owner_id
  where m.user_id = (select auth.uid())
  order by c.updated_at desc;
$$;

revoke all on function public.shared_catalogs() from public, anon;
grant execute on function public.shared_catalogs() to authenticated;

-- ── Realtime: presence in the editor, only for participants ──
-- Private channel «catalog:{id}».

create policy "realtime: catalog participants listen"
  on realtime.messages for select to authenticated
  using (
    realtime.topic() ~ '^catalog:[0-9a-f-]{36}$'
    and public.catalog_role(split_part(realtime.topic(), ':', 2)::uuid) is not null
  );

create policy "realtime: catalog participants send"
  on realtime.messages for insert to authenticated
  with check (
    realtime.topic() ~ '^catalog:[0-9a-f-]{36}$'
    and public.catalog_role(split_part(realtime.topic(), ':', 2)::uuid) is not null
  );
