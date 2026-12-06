/* TAMILAN CAREERS · Original Content & SEO Studio
 * Admin-side writing helper. It does not call an AI service or claim a web-wide plagiarism scan.
 * Existing form fields and the current government_jobs save path remain unchanged.
 */
(()=> {
 'use strict';
 const $=(s,r=document)=>r.querySelector(s);
 const boot=()=>{
  const form=$('#adminJobPostForm');
  if(!form||form.dataset.writingStudio==='ready')return;
  form.dataset.writingStudio='ready';
  const path=location.pathname.toLowerCase();
  const kind=path.includes('government')?'government':path.includes('international')?'international':'private';
  const title=form.elements.job_title,locationField=form.elements.location,description=form.elements.description;
  if(!description||!title)return;
  const style=document.createElement('style');
  style.textContent=`
  .tc-writing-studio{margin:18px 0;padding:16px;border:1px solid #3c6385;border-radius:12px;background:#0a1b30}
  .tc-writing-studio h3{margin:0 0 10px;color:#7dd3fc}.tc-studio-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
  .tc-studio-grid label{display:flex;flex-direction:column;gap:6px;color:#c9e6f8;font-weight:600}.tc-studio-grid input,.tc-studio-grid textarea{width:100%;min-width:0;padding:10px;border:1px solid #45627e;border-radius:7px;background:#071426;color:#fff}
  .tc-wide{grid-column:1/-1}.tc-toolbar{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0}.tc-toolbar button{padding:6px 10px;background:#244362}
  .tc-editor{min-height:220px;padding:12px;border:1px solid #45627e;border-radius:8px;background:#fff;color:#152536;line-height:1.6;outline:none}
  .tc-preview,.tc-audit{padding:12px;border:1px solid #38536e;border-radius:8px;background:#071426;margin-top:10px;overflow-wrap:anywhere}
  .tc-preview h4,.tc-audit h4{margin:0 0 6px;color:#8fc8ff}
  .tc-studio-tabs{display:flex;gap:7px;flex-wrap:wrap;margin:12px 0}.tc-studio-tabs button{background:#244362}.tc-studio-tabs button[aria-pressed=true]{background:#087fbd}
  .tc-checklist{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px;margin:12px 0}
  .tc-checklist label{display:flex;gap:8px;align-items:flex-start;padding:9px;border:1px solid #38536e;border-radius:8px;color:#d9eafa;font-weight:400}
  .tc-checklist input{margin-top:3px;accent-color:#38bdf8}
  .tc-audit ul{margin:8px 0;padding-left:20px}.tc-audit li{margin:5px 0}
  .tc-good{color:#86efac}.tc-warn{color:#fcd34d}
  @media(max-width:650px){.tc-studio-grid,.tc-checklist{grid-template-columns:1fr}.tc-wide{grid-column:auto}}
  `;
  document.head.append(style);
  const panel=document.createElement('section');
  panel.className='tc-writing-studio';
  panel.innerHTML=`
   <h3>Original Content Studio · SEO · Review</h3>
   <p class="muted">Write an original explanation using verified recruitment facts. SEO suggestions use only the details entered in this form; unknown facts are not invented.</p>
   <div class="tc-toolbar" aria-label="Text formatting">
    <button type="button" data-cmd="bold"><b>B</b></button><button type="button" data-cmd="italic"><i>I</i></button>
    <button type="button" data-block="h2">Heading</button><button type="button" data-block="h3">Subheading</button>
    <button type="button" data-block="p">Paragraph</button><button type="button" data-cmd="insertUnorderedList">• Bullet list</button>
    <button type="button" data-cmd="insertOrderedList">1. Numbered list</button>
   </div>
   <div class="tc-editor" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Original job article"></div>
   <div class="tc-studio-tabs">
    <button type="button" data-tab="seo" aria-pressed="true">SEO Settings</button>
    <button type="button" data-tab="review" aria-pressed="false">Originality & Fact Review</button>
    <button type="button" data-tab="preview" aria-pressed="false">Google & Website Preview</button>
   </div>
   <div data-pane="seo" class="tc-studio-grid">
    <label>SEO Title<input data-seo="title" name="seo_title" maxlength="70"></label>
    <label>URL Slug<input data-seo="slug" name="seo_slug" maxlength="120"></label>
    <label class="tc-wide">Meta Description<textarea data-seo="description" name="meta_description" rows="2" maxlength="160"></textarea></label>
    <label class="tc-wide">Google Search Keywords<input data-seo="keywords" name="seo_keywords"></label>
    <label class="tc-wide">Tags<input data-seo="tags" name="seo_tags" placeholder="Comma-separated tags"></label>
    <div class="tc-wide"><button type="button" data-generate>Generate SEO Suggestions</button> <button type="button" data-save-local>Save Writing Draft on This Device</button> <span class="muted" data-message></span></div>
   </div>
   <div data-pane="review" hidden>
    <p class="muted">This review checks the draft itself for repeated wording and missing details. It does not search Google or certify that the whole internet contains no similar text.</p>
    <div class="tc-checklist" aria-label="Official fact verification checklist">
     <label><input type="checkbox" data-fact="notification"> Notification PDF / official notice opened and checked</label>
     <label><input type="checkbox" data-fact="vacancies"> Total and trade-wise vacancies checked</label>
     <label><input type="checkbox" data-fact="eligibility"> Education, age and relaxation checked</label>
     <label><input type="checkbox" data-fact="dates"> Opening date and deadline checked</label>
     <label><input type="checkbox" data-fact="fee"> Fee and selection stages checked</label>
     <label><input type="checkbox" data-fact="apply"> Official application link tested</label>
    </div>
    <button type="button" data-audit>Run Content Quality Check</button>
    <div class="tc-audit" data-audit-result aria-live="polite"><h4>Review not run yet</h4><div>Run the check after entering the article and recruitment details.</div></div>
   </div>
   <div data-pane="preview" hidden>
    <div class="tc-preview"><h4>Google Search Preview</h4><div data-google-title style="color:#8ab4f8"></div><div data-google-url class="muted"></div><div data-google-desc></div></div>
    <div class="tc-preview"><h4>Website Job Article Preview</h4><div data-article-title></div><div data-article-body style="white-space:pre-wrap;margin-top:8px"></div></div>
   </div>`;
  description.parentElement.insertAdjacentElement('afterend',panel);
  description.hidden=true;
  const editor=$('.tc-editor',panel),msg=$('[data-message]',panel);
  const seo=k=> $('[data-seo="'+k+'"]',panel);
  const value=n=>form.elements[n]?.value?.trim()||'';
  const slug=s=>s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,110);
  const refresh=()=>{
   description.value=editor.innerText.trim();
   $('[data-google-title]',panel).textContent=seo('title').value||value('job_title')||'Job title';
   $('[data-google-url]',panel).textContent='tamilancareers.in/jobs/'+(seo('slug').value||'job-title');
   $('[data-google-desc]',panel).textContent=seo('description').value;
   $('[data-article-title]',panel).textContent=value('job_title')||'Job title';
   $('[data-article-body]',panel).textContent=editor.innerText;
  };
  const makeSuggestions=()=>{
   const job=value('job_title'),place=value('location')||(kind==='government'?value('state_name'):value('country_name'));
   const qual=value('education_level')||value('qualification_tags'),employer=value('employer_name');
   const scope=kind==='government'?'Government Jobs':kind==='international'?'International Jobs':'Private Jobs';
   if(!job){msg.textContent='Enter the job title first.';return}
   if(!seo('title').value)seo('title').value=[job,place,scope].filter(Boolean).join(' | ').slice(0,70);
   if(!seo('slug').value)seo('slug').value=slug([job,place,employer].filter(Boolean).join(' '));
   if(!seo('description').value)seo('description').value=[job,place,qual,employer].filter(Boolean).join(' · ').slice(0,160);
   if(!seo('keywords').value)seo('keywords').value=[job,place,qual,scope,employer].filter(Boolean).join(', ');
   if(!seo('tags').value)seo('tags').value=[scope,place,qual,job].filter(Boolean).join(', ');
   refresh();msg.textContent='Suggestions ready. Review and edit before publishing.';
  };
  const runAudit=()=>{
   const text=editor.innerText.replace(/\s+/g,' ').trim(),words=text?text.split(' ').filter(Boolean):[];
   const normalized=text.toLowerCase().replace(/[^a-z0-9\s]/g,' ').replace(/\s+/g,' ').trim();
   const tokens=normalized.split(' ').filter(Boolean),phrases=new Map();
   for(let i=0;i<=tokens.length-6;i++){const p=tokens.slice(i,i+6).join(' ');if(p.length>24)phrases.set(p,(phrases.get(p)||0)+1)}
   const repeats=[...phrases].filter(([,n])=>n>1).sort((a,b)=>b[1]-a[1]).slice(0,4);
   const paragraphs=text.split(/\n+/).map(x=>x.trim().toLowerCase()).filter(x=>x.length>45);
   const duplicateParagraphs=paragraphs.filter((p,i)=>paragraphs.indexOf(p)!==i);
   const facts=[...panel.querySelectorAll('[data-fact]')],checked=facts.filter(x=>x.checked).length;
   const source=value('official_notification_url')||value('official_website_url'),apply=value('application_url');
   const issues=[];
   if(words.length<180)issues.push('Article is short. Add useful, job-specific explanations rather than filler.');
   if(!/eligib|qualification|education|தகுதி/i.test(text))issues.push('Add a clear eligibility / qualification section.');
   if(!/deadline|last date|closing date|கடைசி தேதி/i.test(text))issues.push('Explain the application deadline clearly.');
   if(!/how to apply|application process|விண்ணப்பிக்கும்/i.test(text))issues.push('Add step-by-step application instructions.');
   if(!source)issues.push('Add the official notification or recruitment website URL.');
   if(!apply)issues.push('Add the official application URL, if the authority provides one.');
   if(repeats.length)issues.push('Repeated six-word phrases were found inside this draft. Review the wording.');
   if(duplicateParagraphs.length)issues.push('A paragraph is repeated inside this draft.');
   const pass=issues.length===0&&checked===facts.length;
   const html='<h4>'+(pass?'Draft checks passed':'Review needed')+'</h4>'+
    '<p><b>'+words.length+'</b> words · <b>'+checked+'/'+facts.length+'</b> official fact checks ticked</p>'+
    (issues.length?'<ul>'+issues.map(x=>'<li class="tc-warn">'+x+'</li>').join('')+'</ul>':'<p class="tc-good">No basic content-quality issues detected in this draft.</p>')+
    (repeats.length?'<p><b>Repeated phrases:</b> '+repeats.map(([p,n])=>p+' ('+n+'×)').join(' · ')+'</p>':'')+
    (duplicateParagraphs.length?'<p><b>Repeated paragraphs:</b> '+duplicateParagraphs.length+'</p>':'')+
    '<p class="muted">Scope: checks only this draft and the entered form fields. It is not a web-wide plagiarism scan, official-source crawler, or Google ranking guarantee. Confirm every fact against the actual official notice.</p>';
   $('[data-audit-result]',panel).innerHTML=html;
  };
  title.addEventListener('input',()=>{if(!seo('title').value)makeSuggestions()});
  [locationField,form.elements.state_name,form.elements.country_name,form.elements.education_level,form.elements.employer_name].filter(Boolean).forEach(el=>el.addEventListener('input',refresh));
  editor.addEventListener('input',refresh);
  panel.addEventListener('click',e=>{
   const cmd=e.target.closest('[data-cmd]');if(cmd){editor.focus();document.execCommand(cmd.dataset.cmd,false,null);refresh();return}
   const block=e.target.closest('[data-block]');if(block){editor.focus();document.execCommand('formatBlock',false,block.dataset.block);refresh();return}
   const tab=e.target.closest('[data-tab]');if(tab){panel.querySelectorAll('[data-pane]').forEach(p=>p.hidden=p.dataset.pane!==tab.dataset.tab);panel.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b===tab)));refresh();return}
   if(e.target.closest('[data-generate]'))makeSuggestions();
   if(e.target.closest('[data-audit]'))runAudit();
   if(e.target.closest('[data-save-local]')){
    const data={kind,fields:Object.fromEntries(new FormData(form).entries()),article:editor.innerHTML,seo:Object.fromEntries(['title','slug','description','keywords','tags'].map(k=>[k,seo(k).value])),facts:Object.fromEntries([...panel.querySelectorAll('[data-fact]')].map(x=>[x.dataset.fact,x.checked]))};
    try{localStorage.setItem('tc-writing-draft-'+kind,JSON.stringify(data));msg.textContent='Writing draft saved on this device. Use the form Save as Draft button to save the job record to the server.'}catch(err){msg.textContent='Device storage unavailable; use Save as Draft below.'}
   }
  });
  const cached=(()=>{try{return JSON.parse(localStorage.getItem('tc-writing-draft-'+kind)||'null')}catch{return null}})();
  if(cached){
   if(!description.value&&cached.article){editor.innerHTML=cached.article;refresh()}
   for(const k of ['title','slug','description','keywords','tags'])if(cached.seo?.[k])seo(k).value=cached.seo[k];
   for(const box of panel.querySelectorAll('[data-fact]'))box.checked=!!cached.facts?.[box.dataset.fact];
  }else if(description.value)editor.textContent=description.value;
  ['input','change'].forEach(ev=>form.addEventListener(ev,refresh));
  refresh();
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();
