-- Reclassify already-analyzed unpublished external candidates only when the official
-- job page's extracted location label explicitly ends in a recognized country.
-- Never modify published jobs or candidates without an explicit country label.

with country_labels as (
  select
    id,
    btrim(regexp_replace(
      verification #>> '{analysis,fields,location}',
      E'\\s*[,/|]\\s*(United States of America|United States|USA|US|Mexico|Canada|United Kingdom|UK|Great Britain|Singapore|Costa Rica|Portugal|Australia|Germany|France|Ireland|Netherlands|Spain|Poland|Brazil|Philippines|Malaysia|United Arab Emirates|UAE|Japan|India)\\s*$',
      '',
      'i'
    )) as verified_region,
    case
      when (verification #>> '{analysis,fields,location}') ~* E'[,/|]\\s*(United States of America|United States|USA|US)\\s*$' then 'United States'
      when (verification #>> '{analysis,fields,location}') ~* E'[,/|]\\s*Mexico\\s*$' then 'Mexico'
      when (verification #>> '{analysis,fields,location}') ~* E'[,/|]\\s*Canada\\s*$' then 'Canada'
      when (verification #>> '{analysis,fields,location}') ~* E'[,/|]\\s*(United Kingdom|UK|Great Britain)\\s*$' then 'United Kingdom'
      when (verification #>> '{analysis,fields,location}') ~* E'[,/|]\\s*Singapore\\s*$' then 'Singapore'
      when (verification #>> '{analysis,fields,location}') ~* E'[,/|]\\s*Costa Rica\\s*$' then 'Costa Rica'
      when (verification #>> '{analysis,fields,location}') ~* E'[,/|]\\s*Portugal\\s*$' then 'Portugal'
      when (verification #>> '{analysis,fields,location}') ~* E'[,/|]\\s*Australia\\s*$' then 'Australia'
      when (verification #>> '{analysis,fields,location}') ~* E'[,/|]\\s*Germany\\s*$' then 'Germany'
      when (verification #>> '{analysis,fields,location}') ~* E'[,/|]\\s*France\\s*$' then 'France'
      when (verification #>> '{analysis,fields,location}') ~* E'[,/|]\\s*Ireland\\s*$' then 'Ireland'
      when (verification #>> '{analysis,fields,location}') ~* E'[,/|]\\s*Netherlands\\s*$' then 'Netherlands'
      when (verification #>> '{analysis,fields,location}') ~* E'[,/|]\\s*Spain\\s*$' then 'Spain'
      when (verification #>> '{analysis,fields,location}') ~* E'[,/|]\\s*Poland\\s*$' then 'Poland'
      when (verification #>> '{analysis,fields,location}') ~* E'[,/|]\\s*Brazil\\s*$' then 'Brazil'
      when (verification #>> '{analysis,fields,location}') ~* E'[,/|]\\s*Philippines\\s*$' then 'Philippines'
      when (verification #>> '{analysis,fields,location}') ~* E'[,/|]\\s*Malaysia\\s*$' then 'Malaysia'
      when (verification #>> '{analysis,fields,location}') ~* E'[,/|]\\s*(United Arab Emirates|UAE)\\s*$' then 'United Arab Emirates'
      when (verification #>> '{analysis,fields,location}') ~* E'[,/|]\\s*Japan\\s*$' then 'Japan'
      when (verification #>> '{analysis,fields,location}') ~* E'[,/|]\\s*India\\s*$' then 'India'
    end as verified_country
  from public.external_job_candidates
  where status = 'pending'
    and published_job_id is null
    and source_type = 'india_company'
    and country = 'India'
    and coalesce(verification #>> '{analysis,fields,location}', '') ~* E'[,/|]\\s*(United States of America|United States|USA|US|Mexico|Canada|United Kingdom|UK|Great Britain|Singapore|Costa Rica|Portugal|Australia|Germany|France|Ireland|Netherlands|Spain|Poland|Brazil|Philippines|Malaysia|United Arab Emirates|UAE|Japan)\\s*$'
)
update public.external_job_candidates c
set country = x.verified_country,
    region = nullif(x.verified_region, ''),
    source_type = case when x.verified_country = 'India' then 'india_company' else 'international_company' end,
    verification = jsonb_set(
      jsonb_set(
        jsonb_set(coalesce(c.verification, '{}'::jsonb), '{analysis,fields,country}', to_jsonb(x.verified_country), true),
        '{analysis,fields,region}', to_jsonb(coalesce(nullif(x.verified_region, ''), x.verified_country)), true
      ),
      '{analysis,fields,country_from_location_label}', to_jsonb(x.verified_country), true
    ),
    updated_at = now()
from country_labels x
where c.id = x.id
  and x.verified_country is not null;
