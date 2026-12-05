(function(){
'use strict';
const palettes=Array.from({length:365},(_,i)=>{
 const h=(i*137.508)%360;
 const hue=(n)=>((n%360)+360)%360;
 return {
  navy:'hsl('+hue(h)+' 52% '+(19+(i%4)*2)+'%)',
  blue:'hsl('+hue(h+22)+' 68% '+(38+(i%5)*2)+'%)',
  cyan:'hsl('+hue(h+48)+' 82% 66%)',
  green:'hsl('+hue(h+145)+' 58% 34%)',
  bg:'hsl('+hue(h+8)+' 24% 97%)',
  ink:'hsl('+hue(h)+' 32% 18%)',
  muted:'hsl('+hue(h+8)+' 14% 43%)',
  line:'hsl('+hue(h+12)+' 28% 89%)'
 };
});
function indiaDay(){
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
 const p={};parts.forEach(x=>p[x.type]=x.value);
 const day=Math.floor((Date.UTC(+p.year,+p.month-1,+p.day)-Date.UTC(+p.year,0,1))/86400000)+1;
 return day===366?0:day-1;
}
function apply(){
 const p=palettes[indiaDay()],root=document.documentElement;
 Object.keys(p).forEach(k=>root.style.setProperty('--tc-theme-'+k,p[k]));
 root.dataset.dailyTheme=String(indiaDay()+1).padStart(3,'0');
 const meta=document.querySelector('meta[name="theme-color"]');
 if(meta)meta.content=p.navy;
}
apply();
let last=indiaDay();
setInterval(()=>{const now=indiaDay();if(now!==last){last=now;apply();}},60000);
})();