create or replace function public.get_public_blogger_settings()
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, public
as $function$
  select coalesce((
    select jsonb_build_object(
      'basic', jsonb_build_object(
        'title', coalesce(settings #>> '{basic,title}', 'TAMILAN CAREERS'),
        'description', coalesce(settings #>> '{basic,description}', ''),
        'language', coalesce(settings #>> '{basic,language}', 'English'),
        'favicon_url', coalesce(settings #>> '{basic,favicon_url}', '')
      ),
      'privacy', jsonb_build_object(
        'visible_to_search_engines', coalesce((settings #>> '{privacy,visible_to_search_engines}')::boolean, true)
      ),
      'posts', jsonb_build_object(
        'max_posts', coalesce((settings #>> '{posts,max_posts}')::integer, 5),
        'lazy_load_images', coalesce((settings #>> '{posts,lazy_load_images}')::boolean, true),
        'image_lightbox', coalesce((settings #>> '{posts,image_lightbox}')::boolean, true),
        'webp_serving', coalesce((settings #>> '{posts,webp_serving}')::boolean, false)
      ),
      'formatting', jsonb_build_object('timezone', coalesce(settings #>> '{formatting,timezone}', 'Asia/Kolkata')),
      'meta', jsonb_build_object(
        'enable_search_description', coalesce((settings #>> '{meta,enable_search_description}')::boolean, true),
        'search_description', coalesce(settings #>> '{meta,search_description}', '')
      ),
      'errors', jsonb_build_object(
        'custom_404', coalesce(settings #>> '{errors,custom_404}', ''),
        'custom_redirects', coalesce(settings #>> '{errors,custom_redirects}', '')
      ),
      'crawlers', jsonb_build_object(
        'custom_robots_txt_enabled', coalesce((settings #>> '{crawlers,custom_robots_txt_enabled}')::boolean, false),
        'custom_robots_txt', coalesce(settings #>> '{crawlers,custom_robots_txt}', '')
      ),
      'monetization', jsonb_build_object(
        'custom_ads_txt_enabled', coalesce((settings #>> '{monetization,custom_ads_txt_enabled}')::boolean, false),
        'custom_ads_txt', coalesce(settings #>> '{monetization,custom_ads_txt}', '')
      )
    )
    from public.blogger_site_settings where singleton = true
  ), '{}'::jsonb);
$function$;

revoke all on function public.get_public_blogger_settings() from public;
grant execute on function public.get_public_blogger_settings() to anon, authenticated;
