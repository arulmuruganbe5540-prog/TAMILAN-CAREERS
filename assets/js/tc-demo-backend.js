/* TAMILAN CAREERS — Supabase data adapter for the approved demo UI.
   Uses only the publishable key. Never place a service-role key in browser code. */
(function (global) {
  'use strict';

  const SUPABASE_URL = 'https://qkmljuuusfjowexvybvy.supabase.co';
  const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_Wi6gltM_xFm1m4Dlgq727Q_83Rn58y2';

  if (!global.supabase || typeof global.supabase.createClient !== 'function') {
    throw new Error('Supabase client library must load before tc-demo-backend.js');
  }

  const db = global.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });

  const categoryToDb = { govt: 'government', pvt: 'private', intl: 'international' };
  const categoryToUi = { government: 'govt', private: 'pvt', international: 'intl' };

  function requireUser(user) {
    if (!user || !user.id) throw new Error('உள்நுழைந்த பிறகே இந்த வசதியைப் பயன்படுத்த முடியும்.');
    return user;
  }

  async function currentUser() {
    const result = await db.auth.getUser();
    if (result.error) throw result.error;
    return result.data.user || null;
  }

  async function getProfile(userId) {
    const result = await db.from('profiles').select('*').eq('id', userId).maybeSingle();
    if (result.error) throw result.error;
    return result.data;
  }

  async function getEmployer(userId) {
    const result = await db.from('employers').select('*').eq('owner_id', userId).order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (result.error) throw result.error;
    return result.data;
  }

  async function getAdminRole(userId) {
    const result = await db.from('admin_roles').select('role').eq('user_id', userId).maybeSingle();
    if (result.error && result.error.code !== 'PGRST116') throw result.error;
    return result.data ? result.data.role : null;
  }

  async function sessionContext() {
    const user = await currentUser();
    if (!user) return { user: null, role: null, profile: null, employer: null };
    const [profile, adminRole] = await Promise.all([
      getProfile(user.id), getAdminRole(user.id)
    ]);
    let employer = await getEmployer(user.id);
    const pendingApplication = user.user_metadata && user.user_metadata.employer_application;
    if (!employer && pendingApplication && typeof pendingApplication === 'object') {
      employer = await completeEmployerRegistration(pendingApplication);
    }
    return {
      user,
      profile,
      employer,
      role: adminRole === 'super_admin' ? 'super' : (adminRole ? 'admin' : (employer ? 'employer' : 'seeker')),
      adminRole
    };
  }

  function normalizeJob(row) {
    return {
      id: row.id,
      employerId: row.employer_id || null,
      posted: row.created_at || null,
      views: 0,
      type: categoryToUi[row.category] || row.category,
      level: row.government_level,
      dept: row.department,
      org: row.organization,
      post: row.title,
      vac: row.vacancies,
      salary: row.salary_text,
      qual: row.qualification ? row.qualification.split(',').map(x => x.trim()).filter(Boolean) : [],
      age: row.age_limit,
      city: row.location,
      state: row.state,
      country: row.country,
      jtype: row.employment_type,
      lastDate: row.application_end,
      applyUrl: row.official_apply_url,
      pdfUrl: row.official_notification_url,
      sourceUrl: row.source_url,
      status: row.status,
      slug: row.slug,
      title: row.meta_title || row.title,
      metaDesc: row.meta_description,
      keywords: row.keywords || [],
      cat: row.job_subcategory,
      exp: row.experience_required,
      mode: row.work_mode,
      noticeDate: row.notice_date,
      examDate: row.exam_date,
      fee: row.application_fee_text,
      image: row.image_url,
      visa: row.visa_details,
      acc: row.accommodation_provided,
      food: row.food_provided,
      ticket: row.ticket_provided,
      lic: row.agency_license_number,
      sourceType: row.source_type,
      sourceVerifiedAt: row.source_verified_at,
      metadata: row.metadata || {}
    };
  }

  function jobPayload(job, userId, employerId, status) {
    const type = job.type || 'govt';
    const category = categoryToDb[type];
    if (!category) throw new Error('வேலை வகை சரியாகத் தேர்வு செய்யப்படவில்லை.');
    const title = String(job.post || job.title || '').trim();
    if (!title) throw new Error('பதவி பெயர் அவசியம்.');
    const officialApply = String(job.applyUrl || '').trim();
    const officialNotice = String(job.pdfUrl || '').trim();
    const sourceUrl = String(job.sourceUrl || officialNotice || '').trim();
    if (category === 'government' && !officialNotice && !sourceUrl) {
      throw new Error('அரசு வேலைக்கு அதிகாரப்பூர்வ அறிவிப்பு இணைப்பு அவசியம்.');
    }
    const slugBase = String(job.slug || job.slugText || title)
      .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 100);
    return {
      employer_id: employerId || null,
      created_by: userId,
      title,
      slug: slugBase || null,
      category,
      government_level: category === 'government' ? (job.level === 'state' ? 'state' : 'central') : null,
      department: job.dept || null,
      organization: job.org || null,
      description: job.desc || job.description || '',
      vacancies: Number.isFinite(Number(job.vac)) && Number(job.vac) > 0 ? Number(job.vac) : null,
      salary_text: job.salary || null,
      qualification: Array.isArray(job.qual) ? job.qual.join(', ') : (job.qual || null),
      age_limit: job.age || null,
      location: job.city || job.location || null,
      state: job.state || null,
      country: job.country || null,
      employment_type: job.jtype || null,
      application_start: job.startDate || null,
      application_end: job.lastDate || null,
      selection_process: job.sel || job.selection_process || null,
      application_method: job.applicationMethod || null,
      official_notification_url: officialNotice || null,
      official_apply_url: officialApply || null,
      source_url: sourceUrl || null,
      status: status || 'pending',
      job_subcategory: job.cat || null,
      experience_required: job.exp || job.contract || null,
      work_mode: job.mode || null,
      notice_date: job.noticeDate || null,
      exam_date: job.examDate || null,
      application_fee_text: job.fee || null,
      meta_title: job.seoTitle || job.title || title,
      meta_description: job.metaDesc || null,
      keywords: Array.isArray(job.keywords) ? job.keywords : [],
      image_url: job.imageUrl || null,
      visa_details: job.visa || null,
      accommodation_provided: typeof job.acc === 'boolean' ? job.acc : null,
      food_provided: typeof job.food === 'boolean' ? job.food : null,
      ticket_provided: typeof job.ticket === 'boolean' ? job.ticket : null,
      agency_license_number: job.lic || null,
      source_type: category === 'government' ? 'official_notice' : 'employer_submission',
      metadata: {
        gender: job.gender || null,
        interview: job.interview || null,
        contract: job.contract || null
      }
    };
  }

  async function signIn(email, password) {
    const result = await db.auth.signInWithPassword({ email: String(email).trim(), password });
    if (result.error) throw result.error;
    return sessionContext();
  }

  async function signUp(email, password, profile) {
    const metadata = {
      full_name: profile.full_name || profile.name || '',
      phone: profile.phone || profile.mobile || '',
      city: profile.city || '',
      state: profile.state || '',
      dob: profile.date_of_birth || profile.dob || '',
      gender: profile.gender || '',
      marital_status: profile.marital_status || '',
      qualification: profile.qualification || profile.qual || '',
      experience_years: profile.experience_years || profile.exp || '',
      skills: Array.isArray(profile.skills) ? profile.skills : String(profile.skills || '').split(',').map(x => x.trim()).filter(Boolean),
      job_preferences: Array.isArray(profile.job_preferences) ? profile.job_preferences : (profile.pref || []),
      passport_available: profile.passport_available ?? profile.passport ?? ''
    };
    const result = await db.auth.signUp({
      email: String(email).trim(),
      password,
      options: { data: metadata, emailRedirectTo: global.location.origin + '/#seeker' }
    });
    if (result.error) throw result.error;
    return {
      user: result.data.user,
      session: result.data.session,
      needsEmailConfirmation: !result.data.session
    };
  }

  async function registerEmployer(email, password, application) {
    const metadata = {
      full_name: application.contact_person || application.person || application.company_name || '',
      phone: application.phone || application.mobile || '',
      city: application.city || '',
      state: application.state || '',
      employer_application: application
    };
    const result = await db.auth.signUp({
      email: String(email).trim(),
      password,
      options: { data: metadata, emailRedirectTo: global.location.origin + '/#employer' }
    });
    if (result.error) throw result.error;
    if (!result.data.session) {
      return { user: result.data.user, session: null, employer: null, needsEmailConfirmation: true };
    }
    const employer = await completeEmployerRegistration(application);
    return { user: result.data.user, session: result.data.session, employer, needsEmailConfirmation: false };
  }

  async function signOut() {
    const result = await db.auth.signOut();
    if (result.error) throw result.error;
  }

  async function updateProfile(fields) {
    const user = requireUser(await currentUser());
    const allowed = [
      'full_name','phone','city','state','pincode','date_of_birth','gender',
      'marital_status','qualification','experience_years','skills',
      'job_preferences','passport_available','resume_path','avatar_url','headline','bio','metadata'
    ];
    const patch = {};
    allowed.forEach(key => { if (Object.prototype.hasOwnProperty.call(fields, key)) patch[key] = fields[key]; });
    const result = await db.from('profiles').update(patch).eq('id', user.id).select('*').single();
    if (result.error) throw result.error;
    return result.data;
  }

  async function completeEmployerRegistration(application) {
    const user = requireUser(await currentUser());
    const existing = await getEmployer(user.id);
    if (existing) return existing;
    const payload = {
      owner_id: user.id,
      company_name: String(application.company_name || application.name || '').trim(),
      description: application.description || '',
      website: application.website || application.site || null,
      email: user.email,
      phone: application.phone || application.mobile || null,
      city: application.city || null,
      state: application.state || null,
      country: application.country || null,
      company_type: application.company_type || application.type || 'in',
      industry: application.industry || null,
      registration_number: application.registration_number || application.reg || null,
      contact_person: application.contact_person || application.person || null,
      designation: application.designation || application.desg || null,
      address: application.address || application.addr || null,
      founded_year: application.founded_year || application.year || null,
      license_document_path: application.license_document_path || null,
      verification_status: 'pending',
      metadata: { submitted_from: 'demo-employer-registration' }
    };
    const result = await db.from('employers').insert(payload).select('*').single();
    if (result.error) throw result.error;
    return result.data;
  }

  function randomHex(byteCount) {
    const bytes = new Uint8Array(byteCount);
    global.crypto.getRandomValues(bytes);
    return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  }

  async function uploadResume(file) {
    const user = requireUser(await currentUser());
    if (!file) throw new Error('Resume கோப்பைத் தேர்வு செய்யுங்கள்.');
    const extension = String(file.name || '').split('.').pop().toLowerCase();
    if (!['pdf', 'doc', 'docx'].includes(extension)) throw new Error('PDF, DOC அல்லது DOCX கோப்புகள் மட்டுமே அனுமதி.');
    if (file.size > 8 * 1024 * 1024) throw new Error('Resume கோப்பு 8 MB-க்குள் இருக்க வேண்டும்.');
    const path = user.id + '/' + global.crypto.randomUUID() + '-' + randomHex(3) + '.' + extension;
    const upload = await db.storage.from('candidate-resumes').upload(path, file, {
      upsert: false,
      contentType: file.type || 'application/octet-stream'
    });
    if (upload.error) throw upload.error;
    await updateProfile({ resume_path: path });
    return path;
  }

  async function createVerificationRequest(employerId) {
    const user = requireUser(await currentUser());
    const result = await db.from('employer_verification_requests').insert({
      employer_id: employerId, submitted_by: user.id, status: 'pending', documents: {}
    }).select('*').single();
    if (result.error) throw result.error;
    return result.data;
  }

  async function uploadCompanyVerificationFile(employerId, requestId, documentType, file) {
    const user = requireUser(await currentUser());
    const allowedTypes = [
      'business_registration','tax_registration','registered_address_proof',
      'authorized_signatory_id','recruitment_license','work_authorization','additional'
    ];
    if (!allowedTypes.includes(documentType)) throw new Error('ஆவண வகை சரியாக இல்லை.');
    if (!file) throw new Error('ஆவணக் கோப்பைத் தேர்வு செய்யுங்கள்.');
    let extension = String(file.name || '').split('.').pop().toLowerCase();
    if (extension === 'jpeg') extension = 'jpg';
    if (!['pdf','jpg','png','webp'].includes(extension)) throw new Error('PDF, JPG, PNG அல்லது WEBP கோப்புகள் மட்டுமே அனுமதி.');
    if (file.size > 10 * 1024 * 1024) throw new Error('சரிபார்ப்பு ஆவணம் 10 MB-க்குள் இருக்க வேண்டும்.');
    const path = [
      employerId, user.id, requestId,
      documentType + '-' + Date.now() + '-' + randomHex(4) + '.' + extension
    ].join('/');
    const upload = await db.storage.from('company-verification').upload(path, file, {
      upsert: false,
      contentType: file.type || 'application/octet-stream'
    });
    if (upload.error) throw upload.error;

    const current = await db.from('employer_verification_requests')
      .select('documents').eq('id', requestId).single();
    if (current.error) throw current.error;
    const documents = Object.assign({}, current.data.documents || {}, { [documentType]: path });
    const update = await db.from('employer_verification_requests')
      .update({ documents }).eq('id', requestId).select('*').single();
    if (update.error) throw update.error;
    return path;
  }

  async function submitEmployerVerification(application, files) {
    const user = requireUser(await currentUser());
    const employer = await completeEmployerRegistration(application || {});
    if (employer.verification_status === 'verified') throw new Error('இந்த நிறுவனம் ஏற்கனவே சரிபார்க்கப்பட்டுள்ளது.');
    const existing = await db.from('employer_verification_requests')
      .select('id,documents,status').eq('employer_id', employer.id).eq('submitted_by', user.id)
      .in('status', ['pending','under_review','more_information'])
      .order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (existing.error) throw existing.error;
    const request = existing.data || await createVerificationRequest(employer.id);
    const uploaded = {};
    for (const [documentType, file] of Object.entries(files || {})) {
      if (file) uploaded[documentType] = await uploadCompanyVerificationFile(employer.id, request.id, documentType, file);
    }
    if (!Object.keys(uploaded).length && !Object.keys(request.documents || {}).length) {
      throw new Error('சரிபார்ப்பு ஆவணத்தைத் தேர்வு செய்யுங்கள்.');
    }
    return { employer, request, uploaded };
  }

  async function listPublicJobs(filters) {
    let query = db.from('jobs').select('*').eq('status', 'published').order('created_at', { ascending: false });
    if (filters && filters.type && categoryToDb[filters.type]) query = query.eq('category', categoryToDb[filters.type]);
    if (filters && filters.state) query = query.eq('state', filters.state);
    if (filters && filters.level) query = query.eq('government_level', filters.level);
    if (filters && filters.search) query = query.textSearch('title', filters.search, { type: 'websearch', config: 'simple' });
    const result = await query;
    if (result.error) throw result.error;
    return (result.data || []).map(normalizeJob);
  }

  async function getPublicJob(id) {
    const result = await db.from('jobs').select('*').eq('id', id).eq('status', 'published').maybeSingle();
    if (result.error) throw result.error;
    return result.data ? normalizeJob(result.data) : null;
  }

  async function createJob(job, options) {
    const user = requireUser(await currentUser());
    const context = await sessionContext();
    const isAdmin = Boolean(context.adminRole);
    const employer = context.employer;
    if (!isAdmin && (!employer || employer.verification_status !== 'verified')) {
      throw new Error('நிறுவனச் சரிபார்ப்பு முடிந்த பிறகே வேலைப் பதிவிட முடியும்.');
    }
    const status = isAdmin ? (options && options.status || 'draft') : 'pending';
    const payload = jobPayload(job, user.id, employer && employer.id, status);
    const result = await db.from('jobs').insert(payload).select('*').single();
    if (result.error) throw result.error;
    return normalizeJob(result.data);
  }

  async function listMyJobs() {
    const user = requireUser(await currentUser());
    const context = await sessionContext();
    let query = db.from('jobs').select('*').order('created_at', { ascending: false });
    if (context.employer) query = query.eq('employer_id', context.employer.id);
    else if (context.adminRole) {
      // RLS restricts editors to their assigned category; Super Admin sees all rows.
    } else {
      throw new Error('நிறுவன அல்லது Admin அனுமதி தேவை.');
    }
    const result = await query;
    if (result.error) throw result.error;
    return (result.data || []).map(normalizeJob);
  }

  async function listEmployerApplications() {
    const context = await sessionContext();
    if (!context.employer && !context.adminRole) throw new Error('நிறுவன அல்லது Admin அனுமதி தேவை.');
    let query = db.from('job_applications')
      .select('*, jobs!inner(id,title,organization,employer_id,category)')
      .order('created_at', { ascending: false });
    if (context.employer) query = query.eq('jobs.employer_id', context.employer.id);
    const result = await query;
    if (result.error) throw result.error;
    return result.data || [];
  }

  async function updateApplicationStatus(applicationId, status) {
    const allowed = ['reviewing','shortlisted','rejected','selected'];
    if (!allowed.includes(status)) throw new Error('விண்ணப்ப நிலை சரியாக இல்லை.');
    const context = await sessionContext();
    requireUser(context.user);
    if (!context.employer && !context.adminRole) throw new Error('நிறுவன அல்லது Admin அனுமதி தேவை.');
    if (context.employer) {
      const owned = await db.from('job_applications')
        .select('id,jobs!inner(employer_id)')
        .eq('id', applicationId)
        .eq('jobs.employer_id', context.employer.id)
        .maybeSingle();
      if (owned.error) throw owned.error;
      if (!owned.data) throw new Error('இந்த விண்ணப்பத்தை மாற்ற அனுமதி இல்லை.');
    }
    const result = await db.from('job_applications').update({ status }).eq('id', applicationId).select('*').single();
    if (result.error) throw result.error;
    return result.data;
  }

  async function updateJobStatus(jobId, status) {
    const allowed = ['draft','pending','published','rejected','closed'];
    if (!allowed.includes(status)) throw new Error('வேலை நிலை சரியாக இல்லை.');
    const context = await sessionContext();
    requireUser(context.user);
    if (!context.employer && !context.adminRole) throw new Error('நிறுவன அல்லது Admin அனுமதி தேவை.');
    const patch = { status };
    if (status === 'published') patch.published_at = new Date().toISOString();
    if (status === 'draft' || status === 'pending') patch.published_at = null;
    let query = db.from('jobs').update(patch).eq('id', jobId);
    if (context.employer) query = query.eq('employer_id', context.employer.id);
    const result = await query.select('*').single();
    if (result.error) throw result.error;
    return normalizeJob(result.data);
  }

  async function saveSiteSetting(key, value) {
    const user = requireUser(await currentUser());
    const result = await db.from('site_settings').upsert({
      key, value, updated_by: user.id, updated_at: new Date().toISOString()
    }, { onConflict: 'key' }).select('*').single();
    if (result.error) throw result.error;
    return result.data;
  }

  async function getSiteSetting(key) {
    const result = await db.from('site_settings').select('key,value').eq('key', key).maybeSingle();
    if (result.error) throw result.error;
    return result.data ? result.data.value : null;
  }

  async function submitApplication(jobId, coverNote, resumePath) {
    const user = requireUser(await currentUser());
    const result = await db.from('job_applications').insert({
      job_id: jobId, applicant_id: user.id,
      cover_note: coverNote || null, resume_path: resumePath || null
    }).select('*').single();
    if (result.error) {
      if (result.error.code === '23505') throw new Error('இந்த வேலைக்கு ஏற்கனவே விண்ணப்பித்துள்ளீர்கள்.');
      throw result.error;
    }
    return result.data;
  }

  async function listMyApplications() {
    const user = requireUser(await currentUser());
    const result = await db.from('job_applications').select('*, jobs(title, organization, category, application_end)').eq('applicant_id', user.id).order('created_at', { ascending: false });
    if (result.error) throw result.error;
    return result.data || [];
  }

  async function withdrawApplication(applicationId) {
    const user = requireUser(await currentUser());
    const result = await db.from('job_applications').update({ status: 'withdrawn' })
      .eq('id', applicationId).eq('applicant_id', user.id).select('*').single();
    if (result.error) throw result.error;
    return result.data;
  }

  async function listSavedJobs() {
    const user = requireUser(await currentUser());
    const result = await db.from('saved_jobs').select('job_id, jobs(*)').eq('user_id', user.id);
    if (result.error) throw result.error;
    return (result.data || []).map(row => row.jobs).filter(Boolean).map(normalizeJob);
  }

  async function toggleSavedJob(jobId, saved) {
    const user = requireUser(await currentUser());
    if (saved) {
      const result = await db.from('saved_jobs').upsert({ user_id: user.id, job_id: jobId }, { onConflict: 'user_id,job_id' });
      if (result.error) throw result.error;
    } else {
      const result = await db.from('saved_jobs').delete().eq('user_id', user.id).eq('job_id', jobId);
      if (result.error) throw result.error;
    }
  }

  async function getJobAlertPreferences() {
    const user = requireUser(await currentUser());
    const result = await db.from('tc_job_alert_preferences')
      .select('state,qualification,channels,updated_at')
      .eq('user_id', user.id)
      .maybeSingle();
    if (result.error) throw result.error;
    return result.data || { state: '', qualification: '', channels: [] };
  }

  async function saveJobAlertPreferences(preferences) {
    const user = requireUser(await currentUser());
    const allowedChannels = new Set(['wa', 'mail', 'push']);
    const channels = [...new Set((Array.isArray(preferences.channels) ? preferences.channels : [])
      .filter(channel => allowedChannels.has(channel)))];
    const payload = {
      user_id: user.id,
      state: String(preferences.state || '').trim().slice(0, 80),
      qualification: String(preferences.qualification || '').trim().slice(0, 120),
      channels,
      updated_at: new Date().toISOString()
    };
    const result = await db.from('tc_job_alert_preferences')
      .upsert(payload, { onConflict: 'user_id' })
      .select('state,qualification,channels,updated_at')
      .single();
    if (result.error) throw result.error;
    return result.data;
  }

  async function listEmployerVerificationRequests() {
    const context = await sessionContext();
    if (!context.adminRole) throw new Error('Admin அனுமதி தேவை.');
    const result = await db.from('employer_verification_requests')
      .select('id,employer_id,submitted_by,status,documents,reviewer_notes,created_at,updated_at,employers!inner(company_name,email,phone,city,state,country,company_type,industry,registration_number,contact_person,designation,website,verification_status)')
      .order('created_at', { ascending: false });
    if (result.error) throw result.error;
    return await Promise.all((result.data || []).map(async row => {
      const documentLinks = [];
      for (const [kind, path] of Object.entries(row.documents || {})) {
        if (typeof path !== 'string' || !path) continue;
        const signed = await db.storage.from('company-verification').createSignedUrl(path, 300);
        if (!signed.error && signed.data && signed.data.signedUrl) documentLinks.push({ kind, url: signed.data.signedUrl });
      }
      return Object.assign({}, row, { employer: row.employers, documentLinks });
    }));
  }

  async function reviewEmployerVerification(requestId, status, notes) {
    const context = await sessionContext();
    if (!context.adminRole) throw new Error('Admin அனுமதி தேவை.');
    const allowed = ['under_review', 'more_information', 'verified', 'rejected'];
    if (!allowed.includes(status)) throw new Error('சரிபார்ப்பு நிலை சரியாக இல்லை.');
    const result = await db.rpc('review_employer_verification_request', {
      p_request_id: requestId,
      p_status: status,
      p_notes: String(notes || '').trim().slice(0, 1000) || null
    });
    if (result.error) throw result.error;
    return result.data;
  }

  async function listAdminNotifications() {
    const context = await sessionContext();
    if (context.adminRole !== 'super_admin') throw new Error('Super Admin அனுமதி தேவை.');
    const result = await db.from('notifications').select('id,title,body,target_url,read_at,created_at').order('created_at', { ascending: false }).limit(50);
    if (result.error) throw result.error;
    return result.data || [];
  }

  async function sendBroadcastNotification(title, body, targetUrl) {
    const context = await sessionContext();
    if (context.adminRole !== 'super_admin') throw new Error('Super Admin அனுமதி தேவை.');
    const result = await db.rpc('tc_send_broadcast_notification', {
      p_title: String(title || '').trim(),
      p_body: String(body || '').trim(),
      p_target_url: String(targetUrl || '').trim() || null
    });
    if (result.error) throw result.error;
    return Number(result.data || 0);
  }
  async function listNotifications() {
    const user = requireUser(await currentUser());
    const result = await db.from('notifications').select('*').eq('user_id', user.id).order('created_at', { ascending: false });
    if (result.error) throw result.error;
    return result.data || [];
  }

  async function markNotificationRead(notificationId) {
    const user = requireUser(await currentUser());
    const result = await db.from('notifications').update({ read_at: new Date().toISOString() })
      .eq('id', notificationId).eq('user_id', user.id).select('*').single();
    if (result.error) throw result.error;
    return result.data;
  }

  global.TCDemoBackend = Object.freeze({
    client: db,
    sessionContext,
    signIn,
    signUp,
    registerEmployer,
    signOut,
    updateProfile,
    completeEmployerRegistration,
    createVerificationRequest,
    uploadCompanyVerificationFile,
    submitEmployerVerification,
    uploadResume,
    listPublicJobs,
    getPublicJob,
    createJob,
    listMyJobs,
    listEmployerApplications,
    updateApplicationStatus,
    updateJobStatus,
    saveSiteSetting,
    getSiteSetting,
    submitApplication,
    listMyApplications,
    withdrawApplication,
    listSavedJobs,
    toggleSavedJob,
    getJobAlertPreferences,
    saveJobAlertPreferences,
    listEmployerVerificationRequests,
    reviewEmployerVerification,
    listAdminNotifications,
    sendBroadcastNotification,
    listNotifications,
    markNotificationRead
  });
})(window);
