/* TAMILAN CAREERS · Job Writing & SEO Studio
 * Admin-only enhancement. SEO values are editor suggestions; DB persistence requires
 * the reviewed SEO metadata migration and is intentionally not faked here.
 */
(()=> {
 'use strict';
 const $=(s,r=document)=>r.querySelector(s), esc=s=>String(s||'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
 const boot=()=>{
  const form=$('#adminJobPostForm'); if(!form||form.dataset.writingStudio==='ready')return;
  form.dataset.writingStudio='ready';
  const path=location.pathname.toLowerCase(),kind=path.includes('government')?'government':path.includes('international')?'international':'private';
  const title=form.elements.job_title,locationField=form.elements.location,description=form.elements.description;
  if(!description||!title)return;
  const style=document.createElement('style');style.textContent=`
  .tc-writing-studio{margin:18px 0;padding:16px;border:1px solid #3c6385;border-radius:12px;background:#0a1b30}
  .tc-writing-studio h3{margin:0 0 10px;color:#7dd3fc}.tc-studio-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
  .tc-studio-grid label{display:flex;flex-direction:column;gap:6px;color:#c9e6f8;font-weight:600}.tc-studio-grid input,.tc-studio-grid textarea{width:100%;min-width:0;padding:10px;border:1px solid #45627e;border-radius:7px;background:#071426;color:#fff}
  .tc-wide{grid-column:1/-1}.tc-toolbar{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0}.tc-toolbar button{padding:6px 10px;background:#244362}
  .tc-editor{min-height:220px;padding:12px;border:1px solid #45627e;border-radius:8px;background:#fff;color:#152536;line-height:1.6;outline:none}
  .tc-preview{padding:12px;border:1px solid #38536e;border-radius:8px;background:#071426;margin-top:10px;overflow-wrap:anywhere}.tc-preview h4{margin:0 0 6px;color:#8fc8ff}
  .tc-studio-tabs{display:flex;gap:7px;flex-wrap:wrap;margin:12px 0}.tc-studio-tabs button{background:#244362}.tc-studio-tabs button[aria-pressed=true]{background:#087fbd}
  @media(max-width:650px){.tc-studio-grid{grid-template-columns:1fr}.tc-wide{grid-column:auto}}
  `;document.head.append(style);
  const panel=document.createElement('section');panel.className='tc-writing-studio';panel.innerHTML=`
   <h3>Writing Editor · SEO · Preview</h3>
   <p class="muted">Write the full job article below. SEO fields are editable suggestions generated only from details entered here. Unknown facts are never invented.</p>
   <div class="tc-toolbar" aria-label="Text formatting">
    <button type="button" data-cmd="bold"><b>B</b></button><button type="button" data-cmd="italic"><i>I</i></button>
    <button type="button" data-block="h2">Heading</button><button type="button" data-block="h3">Subheading</button>
    <button type="button" data-block="p">Paragraph</button><button type="button" data-cmd="insertUnorderedList">• Bullet list</button>
    <button type="button" data-cmd="insertOrderedList">1. Numbered list</button>
   </div>
   <div class="tc-editor" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Full job article"></div>
   <div class="tc-studio-tabs"><button type="button" data-tab="seo" aria-pressed="true">SEO Settings</button><button type="button" data-tab="preview" aria-pressed="false">Google & Website Preview</button></div>
   <div data-pane="seo" class="tc-studio-grid">
    <label>SEO Title<input data-seo="title" name="seo_title" maxlength="70"></label>
    <label>URL Slug<input data-seo="slug" name="seo_slug" maxlength="120"></label>
    <label class="tc-wide">Meta Description<textarea data-seo="description" name="meta_description" rows="2" maxlength="160"></textarea></label>
    <label class="tc-wide">Google Search Keywords<input data-seo="keywords" name="seo_keywords"></label>
    <label class="tc-wide">Tags<input data-seo="tags" name="seo_tags" placeholder="Comma-separated tags"></label>
    <div class="tc-wide"><button type="button" data-generate>Generate SEO Suggestions</button> <button type="button" data-save-local>Save Writing Draft on This Device</button><span class="muted" data-message></span></div>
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
  const makeSuggestions=()=>{
   const job=value('job_title'),place=value('location')||(kind==='government'?value('state_name'):value('country_name')),qual=value('education_level')||value('qualification_tags'),employer=value('employer_name');
   const scope=kind==='government'?'Government Jobs':kind==='international'?'International Jobs':'Private Jobs';
   const parts=[job,place,scope].filter(Boolean);
   if(!job){msg.textContent='Enter the job title first.';return}
   if(!seo('title').value)seo('title').value=parts.join(' | ').slice(0,70);
   if(!seo('slug').value)seo('slug').value=slug([job,place,employer].filter(Boolean).join(' '));
   if(!seo('description').value)seo('description').value=[job,place,qual,employer].filter(Boolean).join(' · ').slice(0,160);
   if(!seo('keywords').value)seo('keywords').value=[job,place,qual,scope,employer].filter(Boolean).join(', ');
   if(!seo('tags').value)seo('tags').value=[scope,place,qual,job].filter(Boolean).join(', ');
   refresh();msg.textContent='Suggestions ready. Review and edit before publishing.';
  };
  const refresh=()=>{
   description.value=editor.innerText.trim();
   $('[data-google-title]',panel).textContent=seo('title').value||value('job_title')||'Job title';
   $('[data-google-url]',panel).textContent='tamilancareers.in/jobs/'+(seo('slug').value||'job-title');
   $('[data-google-desc]',panel).textContent=seo('description').value;
   $('[data-article-title]',panel).textContent=value('job_title')||'Job title';
   $('[data-article-body]',panel).textContent=editor.innerText;
  };
  title.addEventListener('input',()=>{if(!seo('title').value)makeSuggestions()});
  [locationField,form.elements.state_name,form.elements.country_name,form.elements.education_level,form.elements.qualification_tags,form.elements.employer_name].filter(Boolean).forEach(el=>el.addEventListener('input',()=>{refresh()}));
  editor.addEventListener('input',refresh);
  panel.addEventListener('click',e=>{
   const cmd=e.target.closest('[data-cmd]');if(cmd){editor.focus();document.execCommand(cmd.dataset.cmd,false,null);refresh();return}
   const block=e.target.closest('[data-block]');if(block){editor.focus();document.execCommand('formatBlock',false,block.dataset.block);refresh();return}
   const tab=e.target.closest('[data-tab]');if(tab){panel.querySelectorAll('[data-pane]').forEach(p=>p.hidden=p.dataset.pane!==tab.dataset.tab);panel.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b===tab)));refresh();return}
   if(e.target.closest('[data-generate]'))makeSuggestions();
   if(e.target.closest('[data-save-local]')){
    const data={kind,fields:Object.fromEntries(new FormData(form).entries()),article:editor.innerHTML,seo:Object.fromEntries(['title','slug','description','keywords','tags'].map(k=>[k,seo(k).value]))};
    try{localStorage.setItem('tc-writing-draft-'+kind,JSON.stringify(data));msg.textContent='Draft saved on this device. Server SEO storage is not enabled yet.'}catch(err){msg.textContent='Device storage unavailable; use Save as Draft below.'}
   }
  });
  const cached=(()=>{try{return JSON.parse(localStorage.getItem('tc-writing-draft-'+kind)||'null')}catch{return null}})();
  if(cached){if(!description.value&&cached.article){editor.innerHTML=cached.article;refresh()}for(const k of ['title','slug','description','keywords','tags'])if(cached.seo?.[k])seo(k).value=cached.seo[k]}
  else if(description.value)editor.textContent=description.value;
  ['input','change'].forEach(ev=>form.addEventListener(ev,refresh));
  refresh();
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();
