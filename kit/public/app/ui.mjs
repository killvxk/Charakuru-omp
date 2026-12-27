// Building blocks shared by every screen (the mock's panel, viewport, section, tool button, dialog), tooltips and toasts.
import {icon} from './icons.mjs';
import {t} from './i18n.mjs';

export const $=s=>document.querySelector(s);
export const I=icon;
export const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Tooltip: a name and one line, shown on hover (the mock's two-layer text rule).
export const tipAttr=(title,desc='')=>`data-tip="${esc(String(title).replace(/\|/g,'/'))}|${esc(desc)}"`;

export const panel=(cls,title,body='',acts='')=>`<section class="k-panel ${cls}">${title?`<header class="k-ph"><span class="k-pt">${title}</span>${acts?`<span class="k-tools">${acts}</span>`:''}</header>`:''}<div class="k-pb">${body}</div></section>`;
export const viewport=(name,title,acts='',cls='',foot='')=>`<section class="k-vpc ${cls}"><header class="k-ph"><span class="k-pt">${title}</span>${acts?`<span class="k-tools">${acts}</span>`:''}</header><div class="k-vp" data-vp="${name}"></div>${foot}</section>`;
export const sec=(title,body)=>`<section class="k-sec"><h4>${title}</h4>${body}</section>`;
export const tb=(c,ic,label,on=false)=>`<button class="ib sm ${on?'on':''}" data-c="${c}" aria-label="${esc(label)}" ${tipAttr(label)}>${I(ic,16)}</button>`;
export const rph=(ic,title,desc)=>`<header class="k-rph"><span class="k-rpi" ${desc?tipAttr(title.replace(/<[^>]+>/g,''),desc):''}>${I(ic,19)}</span><b>${title}</b></header>`;
// A dialog in the middle of the screen. closable=false keeps it open until its own button is used (the first-launch question).
export const dlg=(title,body,foot,cls='',{closable=true,head=''}={})=>`<div class="k-modal" ${closable?'data-c="closeModal"':''}><div class="k-dlg ${cls}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><header><h2>${title}</h2>${head}${closable?`<button class="ib" data-c="closeModal" aria-label="${esc(t('common.close'))}">${I('x')}</button>`:''}</header>${body}<footer>${foot}</footer></div></div>`;

/* ---------- toast ---------- */
let toastTimer=0;
export function toast(ic,title,desc='',bad=false){
 const el=$('#toast');el.innerHTML=`<span class="ti ${bad?'bad':''}">${I(ic,16)}</span><div><b>${esc(title)}</b>${desc?`<span>${esc(desc)}</span>`:''}</div>`;el.hidden=false;
 el.animate([{opacity:0,transform:'translate(-50%,-8px)'},{opacity:1,transform:'translate(-50%,0)'}],{duration:260,easing:'ease-out'});
 clearTimeout(toastTimer);toastTimer=setTimeout(()=>{el.hidden=true;},bad?6000:3200);
}

/* ---------- tooltips ---------- */
let tipTimer=0;
export function showTip(title,desc,r,where){
 const el=$('#tip');el.querySelector('b').textContent=title;el.querySelector('span').textContent=desc||'';el.hidden=false;
 const p=el.getBoundingClientRect();let x,y;
 if(where==='left'){x=r.left-p.width-12;y=r.top+r.height/2-p.height/2;}
 else{x=r.left+r.width/2-p.width/2;y=r.bottom+10;if(y+p.height>innerHeight-8)y=r.top-p.height-10;}
 el.style.left=`${Math.max(8,Math.min(innerWidth-p.width-8,x))}px`;el.style.top=`${Math.max(8,Math.min(innerHeight-p.height-8,y))}px`;
}
export function hideTip(){clearTimeout(tipTimer);$('#tip').hidden=true;}
export function bindTips(){
 document.addEventListener('pointerover',e=>{const el=e.target.closest?.('[data-tip]');if(!el||el.contains(e.relatedTarget))return;clearTimeout(tipTimer);tipTimer=setTimeout(()=>{if(!el.isConnected)return;const [a,b]=el.dataset.tip.split('|');showTip(a,b,el.getBoundingClientRect());},420);});
 document.addEventListener('pointerout',e=>{const el=e.target.closest?.('[data-tip]');if(el&&!el.contains(e.relatedTarget))hideTip();});
}

// The one-line status: the old line slides up and out, the new one comes in from below.
export function swapStatus(text){
 document.querySelectorAll('[data-status]').forEach(box=>{
  const old=box.lastElementChild;if(old?.textContent===text)return;
  const n=document.createElement('span');n.textContent=text;n.className='in';box.appendChild(n);
  if(old){old.className='out';setTimeout(()=>old.remove(),450);}
 });
}
