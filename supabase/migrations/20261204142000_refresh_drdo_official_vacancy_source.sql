-- Refresh the registered DRDO source to its official vacancies listing.
-- The apex host permits the official www redirect while remaining within the same domain.
update public.government_notice_sources
set base_url = 'https://drdo.gov.in/drdo/offerings/vacancies',
    updated_at = now()
where id = 'drdo'
  and authority = 'Defence Research and Development Organisation';
