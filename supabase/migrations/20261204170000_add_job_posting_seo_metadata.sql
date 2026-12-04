-- Persist editable SEO metadata independently for each job category.
-- Existing public-read and super-admin RLS policies continue to govern these columns.
alter table public.government_jobs
  add column if not exists seo_title text,
  add column if not exists meta_description text,
  add column if not exists seo_keywords text[] not null default '{}',
  add column if not exists seo_tags text[] not null default '{}';
alter table public.private_jobs
  add column if not exists seo_title text,
  add column if not exists meta_description text,
  add column if not exists seo_keywords text[] not null default '{}',
  add column if not exists seo_tags text[] not null default '{}';
alter table public.international_jobs
  add column if not exists seo_title text,
  add column if not exists meta_description text,
  add column if not exists seo_keywords text[] not null default '{}',
  add column if not exists seo_tags text[] not null default '{}';
