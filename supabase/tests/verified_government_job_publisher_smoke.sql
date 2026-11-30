\set ON_ERROR_STOP on
insert into public.government_notice_sources(id,authority,scope,state,base_url,enabled)
values ('central-demo','Central Recruitment Authority','central',null,'https://recruitment.gov.in/notifications',true);
insert into public.government_notice_reviews(
 id,source_id,title,official_url,category,notice_reference,notice_date,application_start,application_end,
 vacancies,eligibility_summary,details,verification,status,ai_extraction_status,verified_by,verified_at
) values (
 '22222222-2222-4222-8222-222222222222','central-demo','Assistant Recruitment 2026',
 'https://recruitment.gov.in/notifications/notice-1','recruitment','CRA/01/2026','2026-11-01','2026-11-05','2026-12-31',
 25,'Degree qualification with relevant eligibility criteria.',
 jsonb_build_object(
  'pdf_extraction',jsonb_build_object('text',repeat('Official recruitment notice content ',10)),
  'verified_notice_facts',jsonb_build_object(
   'notice_reference','CRA/01/2026','notice_date','2026-11-01','application_start','2026-11-05',
   'application_end','2026-12-31','vacancies',25,
   'eligibility_summary','Degree qualification with relevant eligibility criteria.',
   'official_apply_url','https://apply.recruitment.gov.in/form',
   'public_title','Assistant Recruitment 2026',
   'public_description',repeat('Verified public job details and eligibility information. ',3),
   'original_source_content',repeat('Official recruitment notice content ',10),
   'verified_by','11111111-1111-4111-8111-111111111111',
   'verified_at','2026-11-20T10:00:00Z'
  )
 ),
 jsonb_build_object(
  'notice_document_opened',true,'notification_number_verified',true,'dates_verified',true,
  'vacancies_verified',true,'eligibility_verified',true,'application_link_verified',true,
  'verified_official_apply_url','https://apply.recruitment.gov.in/form','apply_url_host_verified',true,
  'duplicate_checked',true,'duplicate_status','no_exact_duplicate_found','authenticity_risk','low',
  'verified_by','11111111-1111-4111-8111-111111111111','verified_at','2026-11-20T10:00:00Z'
 ),'pending','completed','11111111-1111-4111-8111-111111111111','2026-11-20T10:00:00Z'
);
update public.mangai_control_modules set enabled=false where module_key='global_automation';
set request.jwt.claims='{"role":"service_role"}';
set role service_role;
do $pause$
declare blocked boolean := false;
begin
 begin
  perform public.tc_publish_verified_government_notice('22222222-2222-4222-8222-222222222222');
 exception when others then
  if position('paused' in lower(sqlerrm)) > 0 then blocked := true; else raise; end if;
 end;
 if not blocked then raise exception 'Global pause did not block Government publication'; end if;
end $pause$;
reset role;
do $assert$ begin
 if (select status from public.government_notice_reviews where id='22222222-2222-4222-8222-222222222222') <> 'pending' then
  raise exception 'Global pause modified Government review state';
 end if;
end $assert$;
update public.mangai_control_modules set enabled=true where module_key='global_automation';

update public.mangai_control_modules set enabled=false where module_key='government_jobs';
set request.jwt.claims='{"role":"service_role"}';
set role service_role;
do $pause$
declare blocked boolean := false;
begin
 begin
  perform public.tc_publish_verified_government_notice('22222222-2222-4222-8222-222222222222');
 exception when others then
  if position('paused' in lower(sqlerrm)) > 0 then blocked := true; else raise; end if;
 end;
 if not blocked then raise exception 'Government publisher ignored the Owner pause control'; end if;
end $pause$;
reset role;
do $assert$ begin
 if (select status from public.government_notice_reviews where id='22222222-2222-4222-8222-222222222222') <> 'pending' then
  raise exception 'Paused Government review row was modified';
 end if;
 if exists (select 1 from public.government_jobs where status='published') then
  raise exception 'Paused Government notice was published';
 end if;
end $assert$;
update public.mangai_control_modules set enabled=true where module_key='government_jobs';
set role service_role;
select public.tc_publish_verified_government_notice('22222222-2222-4222-8222-222222222222');
select public.tc_publish_verified_government_notice('22222222-2222-4222-8222-222222222222');
reset role;
do $$
begin
 if (select count(*) from public.government_jobs where status='published') <> 1 then
  raise exception 'Government publisher did not create exactly one published job';
 end if;
 if (select status from public.government_notice_reviews where id='22222222-2222-4222-8222-222222222222') <> 'published' then
  raise exception 'Government review row was not atomically marked published';
 end if;
 if (select details #>> '{publication,job_id}' from public.government_notice_reviews where id='22222222-2222-4222-8222-222222222222')
   is distinct from (select id::text from public.government_jobs limit 1) then
  raise exception 'Publication audit job id does not match inserted job';
 end if;
end $$;
