/* TAMILAN CAREERS — Responsive job-card presentation
   Converts data tables into stacked cards without changing data or handlers. */
(function(){
 if(window.__tcCardPresentationLoaded)return;window.__tcCardPresentationLoaded=true;
 const p=location.pathname.toLowerCase(),type=p.includes('international')?'international':p.includes('private')?'private':(p.includes('government')||p.includes('central-')||p.includes('state-')?'government':'generic');
 const css=`
 table.tc-card-view{display:block!important;width:100%!important;min-width:0!important;border:0!important;border-collapse:separate!important;border-spacing:0!important;background:transparent!important;table-layout:auto!important}
 table.tc-card-view thead{display:none!important}
 table.tc-card-view tbody{display:grid!important;grid-template-columns:repeat(auto-fit,minmax(min(100%,310px),1fr));gap:13px!important;width:100%!important}
 table.tc-card-view tbody tr{display:flex!important;flex-direction:column!important;min-width:0!important;margin:0!important;padding:0!important;border:1px solid #dce5ef!important;border-radius:14px!important;background:#fff!important;overflow:hidden!important;box-shadow:0 5px 16px rgba(16,29,58,.07)!important}
 table.tc-card-view tbody td,table.tc-card-view tbody th{display:block!important;width:auto!important;min-width:0!important;padding:10px 14px!important;border:0!important;border-bottom:1px solid #edf1f6!important;background:transparent!important;color:#24364d!important;text-align:left!important;white-space:normal!important;overflow-wrap:anywhere!important;line-height:1.55!important}
 table.tc-card-view tbody tr>td:last-child,table.tc-card-view tbody tr>th:last-child{border-bottom:0!important}
 table.tc-card-view tbody td[data-label]:before{content:attr(data-label);display:block;margin:0 0 3px;color:#718096;font-size:10px;font-weight:800;letter-spacing:.45px;text-transform:uppercase}
 table.tc-card-view tbody td:first-child{font-weight:700;color:#142f4b}
 table.tc-card-view tbody td:first-child a{font-weight:800}
 table.tc-card-view tbody tr:has(>th){display:grid!important;grid-template-columns:minmax(105px,.72fr) minmax(0,1.28fr)!important;align-items:start}
 table.tc-card-view tbody tr:has(>th)>th{background:#f5f8fc!important;color:#51647b!important;font-size:11px!important;font-weight:800!important}
 table.tc-card-view tbody tr:has(>th)>td{font-weight:600!important}
 table.tc-card-view.tc-card-private tbody td:nth-child(2):before{content:"Qualification"}
 table.tc-card-view.tc-card-private tbody td:nth-child(3):before{content:"Location"}
 table.tc-card-view.tc-card-international tbody td:nth-child(2):before{content:"Qualification"}
 table.tc-card-view.tc-card-international tbody td:nth-child(3):before{content:"Country"}
 table.tc-card-view.tc-card-international tbody td:nth-child(4):before{content:"Salary"}
 table.tc-card-view.tc-card-government tbody td:nth-child(2):before{content:"State"}
 table.tc-card-view.tc-card-government tbody td:nth-child(3):before{content:"Qualification"}
 table.tc-card-view.tc-card-government tbody td:nth-child(4):before{content:"Vacancies"}
 table.tc-card-view.tc-card-government tbody td:nth-child(5):before{content:"Last date"}
 table.tc-card-view.tc-card-government tbody td:nth-child(6):before{content:"Details"}
 table.tc-card-view tbody td[colspan]{text-align:center!important;padding:20px!important;color:#64748b!important}
 table.tc-card-view tbody td[colspan]:before{display:none!important}
 @media(max-width:640px){table.tc-card-view tbody{grid-template-columns:minmax(0,1fr)!important;gap:10px!important}table.tc-card-view tbody td,table.tc-card-view tbody th{padding:10px 12px!important}table.tc-card-view tbody tr:has(>th){grid-template-columns:minmax(95px,.75fr) minmax(0,1.25fr)!important}}
 `;
 const style=document.createElement('style');style.id='tc-card-presentation-style';style.textContent=css;document.head.appendChild(style);
 function enhance(){document.querySelectorAll('table').forEach(t=>{if(t.dataset.tcCardView==='1')return;t.dataset.tcCardView='1';t.classList.add('tc-card-view','tc-card-'+type);const h=Array.from(t.querySelectorAll('thead th')).map(x=>(x.textContent||'').trim());t.querySelectorAll('tbody tr').forEach(tr=>Array.from(tr.children).forEach((c,i)=>{if(c.tagName==='TD'&&h[i]&&!c.hasAttribute('data-label'))c.setAttribute('data-label',h[i]);}));});}
 enhance();new MutationObserver(enhance).observe(document.documentElement,{childList:true,subtree:true});document.addEventListener('DOMContentLoaded',enhance);
})();