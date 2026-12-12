-- Summary of each catalog's tree, kept in sync by Postgres, so listings (Inicio)
-- show page counts, cover images and layout previews without loading `data`.
--   sections, pages: counts
--   filled:  pages with at least one image
--   images:  first two image URLs, in page order
--   layouts: layouts of the first two pages
create or replace function public.catalog_stats(d jsonb)
returns jsonb
language sql
immutable
parallel safe
set search_path = ''
as $$
  select jsonb_build_object(
    'sections', (select count(*) from jsonb_path_query(d, '$.sections[*]', '{}', true)),
    'pages', (select count(*) from jsonb_path_query(d, '$.sections[*].pages[*]', '{}', true)),
    'filled', (
      select count(*)
      from jsonb_path_query(d, '$.sections[*].pages[*]', '{}', true) as page
      where jsonb_path_exists(page, '$.blocks[*] ? (@.type == "image" && @.items[0].src != "")', '{}', true)
    ),
    'images', coalesce((
      select jsonb_agg(src)
      from (
        select src
        from jsonb_path_query(d, '$.sections[*].pages[*].blocks[*] ? (@.type == "image").items[0].src ? (@ != "")', '{}', true) as src
        limit 2
      ) as first_images
    ), '[]'::jsonb),
    'layouts', coalesce((
      select jsonb_agg(layout)
      from (
        select layout
        from jsonb_path_query(d, '$.sections[*].pages[*].layout', '{}', true) as layout
        limit 2
      ) as first_layouts
    ), '[]'::jsonb)
  );
$$;

alter table public.catalogs
  add column stats jsonb generated always as (public.catalog_stats(data)) stored;

-- ── System templates (no owner): page structures with empty image slots ──

create function pg_temp.tpl_id(prefix text)
returns text
language sql
as $$ select prefix || '_' || substr(md5(gen_random_uuid()::text), 1, 12) $$;

create function pg_temp.tpl_page(layout text)
returns jsonb
language sql
as $$
  select jsonb_build_object(
    'id', pg_temp.tpl_id('pg'),
    'title', '',
    'subtitle', '',
    'layout', layout,
    'blocks', (
      select jsonb_agg(jsonb_build_object(
        'id', pg_temp.tpl_id('blk'),
        'type', 'image',
        'columns', 1,
        'fit', 'cover',
        'items', jsonb_build_array(jsonb_build_object('id', pg_temp.tpl_id('it'), 'src', '', 'alt', '', 'hotspots', '[]'::jsonb))
      ))
      from generate_series(1, case layout when 'grid' then 4 when 'feature-left' then 3 when 'feature-right' then 3 when 'single' then 1 else 2 end)
    )
  )
$$;

create function pg_temp.tpl_section(title text, layouts text[])
returns jsonb
language sql
as $$
  select jsonb_build_object(
    'id', pg_temp.tpl_id('sec'),
    'title', title,
    'pages', (select jsonb_agg(pg_temp.tpl_page(l) order by n) from unnest(layouts) with ordinality as t(l, n))
  )
$$;

insert into public.catalogs (owner_id, is_template, title, template_category, data) values
  (null, true, 'Vitrina farmacia', 'Farmacia', jsonb_build_object('version', 1, 'sections', jsonb_build_array(
    pg_temp.tpl_section('Portada', array['single']),
    pg_temp.tpl_section('Ofertas', array['feature-left', 'grid']),
    pg_temp.tpl_section('Cuidado personal', array['grid', 'grid']),
    pg_temp.tpl_section('Bienestar', array['columns', 'feature-right'])
  ))),
  (null, true, 'Especial belleza', 'Belleza', jsonb_build_object('version', 1, 'sections', jsonb_build_array(
    pg_temp.tpl_section('Portada', array['single']),
    pg_temp.tpl_section('Maquillaje', array['feature-right', 'grid']),
    pg_temp.tpl_section('Cuidado facial', array['stack', 'feature-left']),
    pg_temp.tpl_section('Fragancias', array['columns', 'single'])
  ))),
  (null, true, 'Lookbook editorial', 'Moda', jsonb_build_object('version', 1, 'sections', jsonb_build_array(
    pg_temp.tpl_section('Portada', array['single']),
    pg_temp.tpl_section('Colección', array['single', 'columns']),
    pg_temp.tpl_section('Looks', array['feature-left', 'feature-right']),
    pg_temp.tpl_section('Detalles', array['grid', 'stack']),
    pg_temp.tpl_section('Cierre', array['single', 'single'])
  ))),
  (null, true, 'Catálogo minimal', 'Hogar', jsonb_build_object('version', 1, 'sections', jsonb_build_array(
    pg_temp.tpl_section('Portada', array['single']),
    pg_temp.tpl_section('Sala', array['stack', 'columns']),
    pg_temp.tpl_section('Cocina', array['feature-right', 'grid']),
    pg_temp.tpl_section('Dormitorio', array['single'])
  )));
