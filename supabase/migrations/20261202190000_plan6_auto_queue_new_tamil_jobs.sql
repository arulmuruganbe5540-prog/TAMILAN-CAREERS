-- Plan 6: automatically enqueue only newly inserted eligible regional jobs.
-- This does NOT translate or publish content. It preserves the original source snapshot
-- and creates a draft for the Super Admin translation workspace. Existing jobs are untouched.

create or replace function private.enqueue_tamil_translation_for_new_job()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'government_jobs' then
    if lower(btrim(coalesce(new.state_name, ''))) in ('tamil nadu', 'tamilnadu', 'tn')
       and lower(btrim(coalesce(new.government_scope, ''))) in ('state', 'state government') then
      insert into public.government_job_translations
        (job_id, language_code, translated_content, source_snapshot, translation_status, translation_method)
      values
        (new.id, 'ta', '{}'::jsonb, pg_catalog.to_jsonb(new), 'draft', 'automatic_new_job_queue')
      on conflict (job_id, language_code) do nothing;
    end if;
  elsif tg_table_name = 'private_jobs' then
    if lower(btrim(coalesce(new.country_name, ''))) in ('', 'india')
       and lower(btrim(coalesce(new.location, ''))) !~* '([,[:space:]])(usa|u\\.s\\.a\\.?|united states( of america)?|uk|u\\.k\\.?|united kingdom|canada|australia|uae|united arab emirates|singapore|malaysia|germany|france|japan|china|saudi arabia|qatar|kuwait|oman|bahrain|new zealand|ireland|south africa)$'
       and (
         lower(btrim(coalesce(new.country_name, ''))) = 'india'
         or (
           lower(btrim(coalesce(new.country_name, ''))) = ''
           and (
             lower(btrim(coalesce(new.location, ''))) = 'india'
             or lower(btrim(coalesce(new.location, ''))) like '%, india'
             or lower(btrim(coalesce(new.location, ''))) like '% india'
           )
         )
       )
       and (
         lower(coalesce(new.location, '')) like '%tamil nadu%'
         or lower(coalesce(new.location, '')) like '%tamilnadu%'
         or lower(btrim(coalesce(new.location, ''))) ~ '^(chennai|salem|namakkal|coimbatore|madurai|erode|vellore|tiruppur|thanjavur|tirunelveli|kanchipuram|cuddalore|dindigul|karur|krishnagiri|dharmapuri|villupuram|kallakurichi|perambalur|ariyalur|sivaganga|virudhunagar|thoothukudi|tenkasi|nilgiris|ooty|ranipet|chengalpattu|tiruvallur|mayiladuthurai|nagapattinam|pudukkottai|ramanathapuram|tiruchirappalli|trichy)([ ,|]|$)'
       ) then
      insert into public.private_job_translations
        (job_id, language_code, translated_content, source_snapshot, translation_status, translation_method)
      values
        (new.id, 'ta', '{}'::jsonb, pg_catalog.to_jsonb(new), 'draft', 'automatic_new_job_queue')
      on conflict (job_id, language_code) do nothing;
    end if;
  end if;
  return new;
end;
$$;

revoke all on function private.enqueue_tamil_translation_for_new_job() from public, anon, authenticated;

drop trigger if exists government_jobs_enqueue_tamil_translation on public.government_jobs;
create trigger government_jobs_enqueue_tamil_translation
after insert on public.government_jobs
for each row execute function private.enqueue_tamil_translation_for_new_job();

drop trigger if exists private_jobs_enqueue_tamil_translation on public.private_jobs;
create trigger private_jobs_enqueue_tamil_translation
after insert on public.private_jobs
for each row execute function private.enqueue_tamil_translation_for_new_job();

comment on function private.enqueue_tamil_translation_for_new_job() is
  'Queues a draft Tamil translation snapshot for newly inserted Tamil Nadu State Government and Tamil Nadu-located Indian Private jobs. Does not translate or publish.';
