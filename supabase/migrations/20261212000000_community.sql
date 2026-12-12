-- Community: public profiles (@username, headline, bio…), follows and the
-- directory of creators.
--
-- Profiles stay private to their owner at the table level: other users read
-- them only through the security definer functions below, which return the
-- public fields and the email only when its owner chose to show it.

-- ── profiles: public fields ──

alter table public.profiles
  add column username text unique check (username ~ '^[a-z0-9_]{3,30}$'),
  add column headline text not null default '' check (char_length(headline) <= 80),
  add column bio text not null default '' check (char_length(bio) <= 400),
  add column location text not null default '' check (char_length(location) <= 80),
  add column website text not null default '' check (char_length(website) <= 200 and (website = '' or website ~* '^https?://')),
  add column show_email boolean not null default false,
  add column is_public boolean not null default true;

-- A free username from any text: "María José" -> "mariajose", "mariajose2"…
create or replace function public.make_username(base text)
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  stem text;
  candidate text;
  n int := 1;
begin
  stem := lower(translate(coalesce(base, ''), 'ÁÀÄÂÉÈËÊÍÌÏÎÓÒÖÔÚÙÜÛÑÇáàäâéèëêíìïîóòöôúùüûñç', 'AAAAEEEEIIIIOOOOUUUUNCaaaaeeeeiiiioooouuuunc'));
  stem := left(regexp_replace(stem, '[^a-z0-9_]', '', 'g'), 24);
  if char_length(stem) < 3 then stem := 'creador' || stem; end if;
  candidate := stem;
  while exists (select 1 from public.profiles where username = candidate) loop
    n := n + 1;
    candidate := stem || n;
  end loop;
  return candidate;
end;
$$;

revoke all on function public.make_username(text) from public, anon, authenticated;

-- One row at a time, so each new name sees the ones before it.
do $$
declare r record;
begin
  for r in select p.id, u.email from public.profiles p join auth.users u on u.id = p.id where p.username is null order by p.created_at loop
    update public.profiles set username = public.make_username(split_part(coalesce(r.email, ''), '@', 1)) where id = r.id;
  end loop;
end;
$$;

alter table public.profiles alter column username set not null;

-- New users get a username from their email.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, name, avatar_url, username)
  values (
    new.id,
    left(coalesce(new.raw_user_meta_data ->> 'name', new.raw_user_meta_data ->> 'full_name', ''), 120),
    new.raw_user_meta_data ->> 'avatar_url',
    public.make_username(split_part(coalesce(new.email, ''), '@', 1))
  );
  return new;
end;
$$;

-- ── catalogs: when it was published ──

alter table public.catalogs add column published_at timestamptz;
update public.catalogs set published_at = updated_at where published;

create or replace function public.set_published_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.published and (tg_op = 'INSERT' or not old.published) then
    new.published_at := now();
  elsif not new.published then
    new.published_at := null;
  end if;
  return new;
end;
$$;

create trigger catalogs_published_at
  before insert or update of published on public.catalogs
  for each row execute function public.set_published_at();

-- ── follows ──

create table public.follows (
  follower_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  following_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  constraint follows_not_self check (follower_id <> following_id)
);

create index follows_following_idx on public.follows (following_id);

alter table public.follows enable row level security;

-- Whether a profile shows in the community (used by the follow policy, which
-- cannot read other users' profiles itself).
create or replace function public.is_public_profile(p_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.profiles where id = p_id and is_public);
$$;

revoke all on function public.is_public_profile(uuid) from public, anon;
grant execute on function public.is_public_profile(uuid) to authenticated;

create policy "follows: read own"
  on public.follows for select to authenticated
  using ((select auth.uid()) in (follower_id, following_id));

create policy "follows: follow public profiles"
  on public.follows for insert to authenticated
  with check (follower_id = (select auth.uid()) and public.is_public_profile(following_id));

create policy "follows: unfollow"
  on public.follows for delete to authenticated
  using (follower_id = (select auth.uid()));

-- ── directory ──

-- Creators in the community. p_filter: todos | siguiendo | populares | nuevos.
-- p_sort: publicados | seguidores | recientes | nombre. `total` is the count
-- before the limit.
create or replace function public.community_creators(
  p_query text default '',
  p_filter text default 'todos',
  p_sort text default 'publicados',
  p_limit int default 24,
  p_offset int default 0
)
returns table (
  id uuid,
  username text,
  name text,
  avatar_url text,
  headline text,
  location text,
  email text,
  published int,
  followers int,
  is_following boolean,
  created_at timestamptz,
  total bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  with q as (
    select '%' || replace(replace(replace(lower(trim(coalesce(p_query, ''))), '\', '\\'), '%', '\%'), '_', '\_') || '%' as pattern,
           trim(coalesce(p_query, '')) = '' as empty
  ),
  base as (
    select
      p.id, p.username, p.name, p.avatar_url, p.headline, p.location, p.created_at,
      case when p.show_email then u.email::text end as email,
      (select count(*) from public.catalogs c where c.owner_id = p.id and c.published and not c.is_template)::int as published,
      (select count(*) from public.follows f where f.following_id = p.id)::int as followers,
      exists (select 1 from public.follows f where f.following_id = p.id and f.follower_id = (select auth.uid())) as is_following
    from public.profiles p
    join auth.users u on u.id = p.id
    cross join q
    where p.is_public
      and (q.empty
        or lower(p.name) like q.pattern
        or p.username like q.pattern
        or (p.show_email and lower(u.email) like q.pattern))
  )
  select b.id, b.username, b.name, b.avatar_url, b.headline, b.location, b.email,
         b.published, b.followers, b.is_following, b.created_at, count(*) over () as total
  from base b
  where case p_filter
    when 'siguiendo' then b.is_following
    when 'populares' then b.followers > 0
    when 'nuevos' then b.created_at > now() - interval '30 days'
    else true
  end
  order by
    case when p_sort = 'seguidores' then b.followers end desc nulls last,
    case when p_sort = 'recientes' then b.created_at end desc nulls last,
    case when p_sort = 'publicados' then b.published end desc nulls last,
    case when p_sort = 'publicados' then b.followers end desc nulls last,
    lower(nullif(b.name, '')) nulls last,
    b.username
  limit least(greatest(p_limit, 1), 100)
  offset greatest(p_offset, 0);
$$;

revoke all on function public.community_creators(text, text, text, int, int) from public, anon;
grant execute on function public.community_creators(text, text, text, int, int) to authenticated;

-- Totals for the stats row of the community page.
create or replace function public.community_stats()
returns table (creators bigint, public_catalogs bigint, new_this_week bigint, follows bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select
    (select count(*) from public.profiles where is_public),
    (select count(*) from public.catalogs c join public.profiles p on p.id = c.owner_id
      where c.published and not c.is_template and p.is_public),
    (select count(*) from public.profiles where is_public and created_at > now() - interval '7 days'),
    (select count(*) from public.follows);
$$;

revoke all on function public.community_stats() from public, anon;
grant execute on function public.community_stats() to authenticated;

-- One profile by username: public ones, or your own even if hidden.
create or replace function public.community_profile(p_username text)
returns table (
  id uuid,
  username text,
  name text,
  avatar_url text,
  headline text,
  bio text,
  location text,
  website text,
  email text,
  is_public boolean,
  created_at timestamptz,
  published int,
  followers int,
  following int,
  is_following boolean,
  is_me boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.id, p.username, p.name, p.avatar_url, p.headline, p.bio, p.location, p.website,
    case when p.show_email then u.email::text end,
    p.is_public, p.created_at,
    (select count(*) from public.catalogs c where c.owner_id = p.id and c.published and not c.is_template)::int,
    (select count(*) from public.follows f where f.following_id = p.id)::int,
    (select count(*) from public.follows f where f.follower_id = p.id)::int,
    exists (select 1 from public.follows f where f.following_id = p.id and f.follower_id = (select auth.uid())),
    p.id = (select auth.uid())
  from public.profiles p
  join auth.users u on u.id = p.id
  where p.username = lower(p_username)
    and (p.is_public or p.id = (select auth.uid()));
$$;

revoke all on function public.community_profile(text) from public, anon;
grant execute on function public.community_profile(text) to authenticated;

-- The published catalogs of a visible profile, newest first.
create or replace function public.community_catalogs(p_username text)
returns table (id uuid, title text, slug text, cover_url text, stats jsonb, published_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.title, c.slug, c.cover_url, c.stats, c.published_at
  from public.catalogs c
  join public.profiles p on p.id = c.owner_id
  where p.username = lower(p_username)
    and (p.is_public or p.id = (select auth.uid()))
    and c.published and not c.is_template
  order by c.published_at desc nulls last;
$$;

revoke all on function public.community_catalogs(text) from public, anon;
grant execute on function public.community_catalogs(text) to authenticated;
