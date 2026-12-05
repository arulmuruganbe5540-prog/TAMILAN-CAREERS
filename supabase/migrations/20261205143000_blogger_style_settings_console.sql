create table if not exists public.blogger_site_settings (
  singleton boolean primary key default true check (singleton),
  settings jsonb not null default '{}'::jsonb,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.blogger_site_settings enable row level security;
drop policy if exists "Super admins manage Blogger settings" on public.blogger_site_settings;
create policy "Super admins manage Blogger settings"
on public.blogger_site_settings
for all to authenticated
using (private.is_super_admin())
with check (private.is_super_admin());
grant select, insert, update, delete on public.blogger_site_settings to authenticated;
insert into public.blogger_site_settings(singleton,settings)
values (true, jsonb_build_object(
  'basic',jsonb_build_object('title','TAMILAN CAREERS','description','Verified job opportunities across India','language','English','adult_content',false,'adult_warning',true,'analytics_id',''),
  'privacy',jsonb_build_object('visible_to_search_engines',true),
  'posts',jsonb_build_object('max_posts',10,'archive_frequency','monthly','image_lightbox',true,'lazy_load_images',true,'webp_serving',true),
  'comments',jsonb_build_object('location','embedded','who_can_comment','google_accounts','moderation','never','moderation_after_days',14,'captcha',true,'form_message',''),
  'email',jsonb_build_object('post_by_email','disabled'),
  'formatting',jsonb_build_object('timezone','Asia/Kolkata','date_header_format','Saturday, December 05, 2026','archive_date_format','December 2026','timestamp_format','December 05, 2026','comment_timestamp_format','December 05, 2026 at 6:33 PM'),
  'meta',jsonb_build_object('enable_search_description',true,'search_description',''),
  'crawlers',jsonb_build_object('custom_robots_txt_enabled',false,'custom_robots_txt','','custom_robots_header_tags_enabled',false,'home_page_tags','index,follow','archive_search_tags','noindex,follow','post_page_tags','index,follow'),
  'monetization',jsonb_build_object('custom_ads_txt_enabled',false,'custom_ads_txt',''),
  'feed',jsonb_build_object('allow_feed','full','post_feed','full','comment_feed','full','per_post_comment_feed','full','post_feed_redirect_url','','post_feed_footer','','link_options',true),
  'general',jsonb_build_object('use_blogger_draft',false)
))
on conflict (singleton) do nothing;