alter table public.site_settings add column if not exists layout_config jsonb not null default '{"hidden_sections":[]}'::jsonb;
