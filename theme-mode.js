(function(){
'use strict';
const KEY='tc-color-mode',root=document.documentElement;
function apply(mode){
 const value=mode==='dark'?'dark':'light';root.dataset.colorMode=value;
 try{localStorage.setItem(KEY,value)}catch(e){}
 const pill=document.querySelector('.theme-mode-pill');
 if(pill)pill.querySelectorAll('button').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.mode===value)));
 const meta=document.querySelector('meta[name="theme-color"]');
 if(meta)meta.content=value==='dark'?'#101827':(getComputedStyle(root).getPropertyValue('--tc-theme-navy').trim()||'#101d3a');
}
let saved='light';try{saved=localStorage.getItem(KEY)||'light'}catch(e){}apply(saved);
function mount(){
 const header=document.querySelector('.site-header,body > header,body > .top,header,.top');if(!header||header.querySelector('.theme-mode-pill'))return;
 const pill=document.createElement('div');pill.className='theme-mode-pill';pill.setAttribute('role','group');pill.setAttribute('aria-label','Color theme');
 pill.innerHTML='<button type="button" data-mode="light" aria-pressed="false" aria-label="Light mode" title="Light mode"><span aria-hidden="true">☀</span></button><button type="button" data-mode="dark" aria-pressed="false" aria-label="Dark Night mode" title="Dark Night"><span aria-hidden="true">☾</span></button>';
 pill.addEventListener('click',function(event){const btn=event.target.closest('button[data-mode]');if(btn)apply(btn.dataset.mode)});
 const brand=header.querySelector('.site-brand, h1');if(brand&&brand.parentElement===header){brand.insertAdjacentElement('afterend',pill)}else{header.appendChild(pill)}
 apply(root.dataset.colorMode||saved);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})();