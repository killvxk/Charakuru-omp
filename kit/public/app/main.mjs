// Charakuru 2.0 app: boots the screen, keeps it in step with the server (polling), draws it and answers the user's actions.
// The look and the behaviour are the mock's (redesign/charakuru.html on the mock branch); the data comes through api.mjs only.
import {t,setLang} from './i18n.mjs';
import {$,I,toast,bindTips,hideTip,showTip,swapStatus} from './ui.mjs';
import {api} from './api.mjs';
import {A,APP_VERSION,charOf,openChar,pickChar,jobOf,running,failed,busyOther,locked,shown} from './state.mjs';
import {requestInput,requestAttach} from './requests.mjs';
import * as V from './screens.mjs';
import {Stage} from './three/stage.mjs';
import {createViews} from './three/views.mjs';
import {HomeStage} from './three/home-stage.mjs';
import * as LATE from './steps/late.mjs';   // ⑥
import * as EARLY from './steps/early.mjs';   // ⑤

const POLL=1500;
let stage=null,views=null,homeStage=null;
const oops=e=>toast('alert',t('toast.error'),e?.message||'',true);

/* ---------- drawing ---------- */
// A place is redrawn only when its HTML changed, and not under the user's typing unless the user caused the change.
// keep: the same screen is redrawn, so the scrolled panels and lists stay where the user scrolled them.
function put(el,html,force,keep=false){
 if(el._html===html)return false;
 const a=document.activeElement;
 if(!force&&a&&el.contains(a)&&a.matches('input,textarea,select'))return false;
 const at=keep?scrolls(el):[];
 el.innerHTML=html;el._html=html;
 for(const [path,top,left] of at){let x=el;for(const i of path)x=x?.children[i];if(x){x.scrollTop=top;x.scrollLeft=left;}}
 return true;
}
// Every scrolled element in el, by its place in the tree (the redrawn tree has the same shape).
function scrolls(el){
 const out=[];
 for(const x of el.querySelectorAll('*'))if(x.scrollTop||x.scrollLeft){const path=[];for(let y=x;y!==el;y=y.parentElement)path.unshift([...y.parentElement.children].indexOf(y));out.push([path,x.scrollTop,x.scrollLeft]);}
 return out;
}
let screenKey='';
function render(force=false){
 if(A.screen==='char'&&!openChar()){A.screen='home';A.open=null;}
 const c=openChar(),inChar=A.screen==='char';
 const key=inChar?`${c.id}:${c.finished?`done:${A.mode}`:A.view}`:'home',fresh=key!==screenKey;screenKey=key;
 Object.assign(document.body.dataset,{screen:A.screen,lock:String(locked()),view:inChar?(c.finished?'done':A.view):''});
 const under=$('#under');
 if(put(under,inChar?V.workspace()+V.rightPanel():V.home(),force||fresh,!fresh)&&fresh)under.firstElementChild?.classList.add('in');
 put($('#uiTop'),V.top(),force);put($('#uiLock'),V.lock(),force);put($('#uiModal'),V.modal(),force);
 put($('#vpOver'),inChar?EARLY.over():V.overHome(),force);   // ⑤ the source inset on the proportion step
 requestAnimationFrame(()=>after(fresh));
}
function after(fresh){
 document.querySelectorAll('.k-card.on video').forEach(v=>v.play().catch(()=>{}));
 if(A.modal?.kind==='rename'&&!A.modal.focused){A.modal.focused=true;$('#renameInp')?.select();}
 if(fresh&&A.screen==='char'&&stage)stage.focus('home',0);
 wantRig();
 EARLY.after();   // ⑤
}
// Progress, the status line and the step list move without redrawing the page.
function live(){
 for(const c of A.chars){if(!running(c))continue;const p=`${Math.round((jobOf(c).progress||0)*100)}%`;document.querySelectorAll(`[data-cprog="${c.id}"]`).forEach(b=>{b.style.width=p;});}
 const c=A.screen==='char'?openChar():null,j=c&&jobOf(c);if(!j||!running(c))return;
 const p=Math.round((j.progress||0)*100);
 document.querySelectorAll('[data-prog]').forEach(b=>{b.style.width=`${p}%`;});
 document.querySelectorAll('[data-pct]').forEach(o=>{o.textContent=`${p}%`;});
 if(j.line)swapStatus(j.line);
 if(j.stage==='run')document.querySelectorAll('.k-steps li').forEach((li,n)=>{li.className=n<j.index?'ok':n===j.index?'now':'';});
}

/* ---------- keeping in step with the server ---------- */
// What changes the page, leaving out what live() moves on its own.
const signature=()=>JSON.stringify([A.chars.map(c=>({...c,job:c.job&&{...c.job,progress:0,line:'',index:0}})),Object.keys(A.details).map(k=>A.details[k].updatedAt),Object.keys(A.snapshots)]);
let lastSig='',warned=false,polling=null;
// One look at a time: a slow answer is not overtaken by the next poll.
const refresh=()=>polling??=look().finally(()=>{polling=null;});
async function look(){
 let list;
 try{list=shown(await api.listCharacters());warned=false;}catch(e){if(!warned){warned=true;oops(e);}return;}
 const prev=new Map(A.chars.map(c=>[c.id,c]));A.chars=list;
 for(const c of list){const p=prev.get(c.id);if(p)follow(p,c);}
 if(!charOf(A.pick))A.pick=A.chars[0]?.id||null;
 await syncDetails();
 const sig=signature();if(sig!==lastSig){lastSig=sig;render();}
 live();
}
// What the agent did since the last look: took the request, moved the step, finished or failed.
function follow(p,c){
 const pj=p.job,j=c.job,open=A.screen==='char'&&A.open===c.id;
 if(j&&A.pending[c.id])delete A.pending[c.id];
 if(j?.stage!=='failed')delete A.dismissed[c.id];
 if(A.modal?.kind==='req'&&A.modal.id===c.id&&j&&j.stage!=='copied')A.modal=null;
 if(A.modal?.kind==='stop'&&A.modal.id===c.id&&!running(c))A.modal=null;
 // The agent moves the screen to the step it works on, and back when the work fails or is stopped (the user does not
 // move steps; a look back during the paste wait ends here too, like the mock).
 if(open&&p.step!==c.step)A.view=c.step;
 if(open&&c.finished&&!p.finished)A.mode='preview';
 if(pj&&['lock','run'].includes(pj.stage)&&!j)toast('check',open?t('done.title'):t('done.other',{name:c.name}),t('fin.'+pj.kind));
 if(j?.stage==='failed'&&pj?.stage!=='failed')toast('alert',open?t('fail.title'):t('fail.other',{name:c.name}),j.error?.message||t('fail.noReason'),true);
}
// The full record (with file URLs) of the characters on the screen: the open one, or the one on the display stand.
async function syncDetails(){
 for(const id of new Set([A.open,A.pick].filter(Boolean))){
  const c=charOf(id),d=A.details[id];if(!c)continue;
  if(d&&d.updatedAt===c.updatedAt&&d.level===c.level&&d.step===c.step)continue;
  try{A.details[id]=await api.getCharacter(id);}catch(e){console.warn('character',id,e);}
 }
 for(const id of Object.keys(A.details))if(!charOf(id))delete A.details[id];
}

/* ---------- the 3D stage ---------- */
let rigKey='',rigToken=0;const badRigs=new Set();
// Put the character of this screen on the stage: from level 2 its model, from level 4 with its faces.
function wantRig(){
 if(!stage)return;
 const home=A.screen==='home',c=home?pickChar():openChar(),d=c&&A.details[c.id],f=d?.files||{},level=c?.level||0,url=f.vrm||f.model;
 homeStage.setArt(home?f.source||'':'');
 const want=level>=2&&url?{vrm:url,expressions:level>=4?f.expressions:undefined}:null,key=want?`${want.vrm}|${want.expressions||''}`:'';
 if(key===rigKey)return;rigKey=key;const token=++rigToken;
 if(!want||badRigs.has(key)){stage.useRig(null);return;}
 stage.loadRig(want).then(rig=>{
  if(c.thumb?.kind==='snapshot'&&!c.thumb.url&&!A.snapshots[c.id])try{A.snapshots[c.id]=stage.snapshot(rig.model);}catch{}
  if(token===rigToken){stage.useRig(rig);if(A.screen==='char')stage.focus('home',0);}
  render();
 }).catch(err=>{console.warn('model',key,err);badRigs.add(key);if(token===rigToken){stage.useRig(null);}});
}
function frame(dt){
 const main=views.sync($('#under')),ui=$('#stageUi');
 if(main){ui.hidden=false;Object.assign(ui.style,{left:`${main.x}px`,top:`${main.y}px`,width:`${main.w}px`,height:`${main.h}px`});}else ui.hidden=true;
 document.body.dataset.nomain=String(!main);
 if(A.screen==='home'){const c=pickChar();homeStage.update(dt,{key:c?.id||'',level:c?.level||0});}
 else homeStage.leave();
 LATE.frame(dt);   // ⑥ bones, test pose, motions, faces, camera of the late steps
 EARLY.frame(dt);   // ⑤ candidates' turntables, the proportion gizmo, ruler and guides
}

/* ---------- settings ---------- */
function applySettings(){
 const s=A.settings||{},dark=s.theme==='dark';
 setLang(s.language||'ja');document.title=t('app.title');
 document.documentElement.dataset.theme=dark?'dark':'light';try{localStorage.setItem('charakuru-theme',dark?'dark':'light');}catch{}
 stage?.setTheme(dark);homeStage?.tint(dark,getComputedStyle(document.documentElement).getPropertyValue('--acc').trim());
 const fit=$('#fitBtn');fit.setAttribute('aria-label',t('stage.fit'));fit.dataset.tip=`${t('stage.fit')}|${t('stage.fitDesc')}`;
}
async function setSettings(patch){
 Object.assign(A.settings,patch);applySettings();render(true);
 try{A.settings={...A.settings,...await api.patchSettings(patch)};}catch(e){oops(e);}
}

/* ---------- the request: confirm, copy, wait for the paste; the agent locks, works, finishes or fails ---------- */
async function copyText(text){
 try{await navigator.clipboard.writeText(text);return true;}catch{}
 const ta=document.createElement('textarea');ta.value=text;ta.style.cssText='position:fixed;opacity:0';document.body.appendChild(ta);ta.select();
 let ok=false;try{ok=document.execCommand('copy');}catch{}ta.remove();return ok;
}
// ④ The server writes the request text (a draft with the request's id); the step's own inputs come from requests.mjs.
async function openRequest(kind){
 const c=openChar();if(!c||busyOther(c)||(jobOf(c)&&!failed(c)))return;
 if(failed(c))dismissFailure(c);
 let input,draft;
 try{input=(await requestInput[kind]?.(c))||{};draft=await api.previewRequest(c,kind,input);}catch(e){oops(e);return;}
 A.modal={kind:'req',req:kind,id:c.id,text:draft.text,orig:draft.text,draft:draft.request.id,input};render(true);
}
async function copyRequest(){
 const m=A.modal;if(m?.kind!=='req')return;
 if(!await copyText(m.text)){toast('alert',t('req.copyFailed'),'',true);A.folds.prompt=true;render(true);return;}
 const c=charOf(m.id);let made;
 try{made=await api.requestJob(c,m.req,{id:m.draft,text:m.text,input:m.input});}catch(e){oops(e);return;}
 A.pending[m.id]={id:made?.request?.id,kind:m.req,stage:'copied',text:m.text};render(true);
 try{const pic=await requestAttach[m.req]?.(c);if(pic&&made?.request?.id)await api.attachRequest(made.request.id,pic);}catch(e){console.warn('attachment',e);}
 refresh();
}
async function cancelCopied(id){
 const j=jobOf(charOf(id));delete A.pending[id];if(A.modal?.kind==='req')A.modal=null;render(true);
 try{if(j?.id)await api.cancelJob(id,j);}catch(e){oops(e);}
 refresh();
}
function dismissFailure(c){const j=c.job;if(j?.stage!=='failed')return;A.dismissed[c.id]=j.id;api.dismissFailure(c.id,j).catch(()=>{});}
// The copied text for "copy again": the dialog's, this screen's, or (after a reload) the server's.
async function copiedText(c){
 if(A.modal?.kind==='req')return A.modal.text;
 if(A.pending[c?.id]?.text)return A.pending[c.id].text;
 try{return (await api.currentRequest())?.text||'';}catch{return '';}
}
/* ---------- remake (作り直す): the same character or a copy goes back to a step ---------- */
async function remake(){
 const id=A.modal?.id,{from,how}=A.rm;A.modal=null;render(true);
 let c;
 try{c=await api.remake(id,from,how==='copy');}catch(e){oops(e);return;}
 toast('refresh',t('remake.started'),t('remake.startedDesc',{step:t('step.'+from)}));
 await refresh();if(c?.id&&!charOf(c.id))await refresh();
 if(how==='copy'&&c?.id)openCharacter(c.id);else{A.view=from;A.mode='preview';}
 render(true);
}

/* ---------- actions ---------- */
function chooseFile(accept,fn){const i=document.createElement('input');i.type='file';i.accept=accept;i.onchange=()=>{const f=i.files?.[0];if(f)fn(f);};i.click();}
function download(url,name){const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();}
function openCharacter(id){
 const c=charOf(id);if(!c)return;
 Object.assign(A,{screen:'char',open:id,pick:id,menu:null,modal:A.modal?.kind==='onboard'?A.modal:null,view:c.step,mode:'preview'});
 syncDetails().then(()=>render());
}
function goHome(){Object.assign(A,{screen:'home',pick:A.open||A.pick,open:null,menu:null,modal:A.modal?.kind==='onboard'?A.modal:null});}
const later=p=>{p.then(()=>refresh()).catch(oops);return false;};
// data-c="name:arg" → ACT.name(arg). Returning false skips the redraw (the action draws when it is done).
const ACT={
 home:goHome,
 settings:()=>{A.modal={kind:'settings'};},
 theme:()=>{setSettings({theme:A.settings.theme==='dark'?'light':'dark'});return false;},
 themeSet:x=>{setSettings({theme:x});return false;},
 agentSet:x=>{setSettings(x==='claude'&&!A.settings.imageMode?{agent:x,imageMode:'tripo'}:{agent:x});return false;},
 imageSet:x=>{setSettings({imageMode:x});return false;},
 openFolder:()=>{api.openFolder().catch(oops);return false;},
 import:()=>{chooseFile('.charakit',f=>api.importKit(f).then(c=>{toast('upload',t('toast.imported'),c?.name||'');if(c?.id)A.pick=c.id;A.modal=null;return refresh();}).then(()=>render(true)).catch(oops));return false;},
 new:()=>{api.createCharacter().then(async c=>{await refresh();openCharacter(c.id);}).catch(oops);return false;},
 pick:x=>{A.pick=x;A.menu=null;syncDetails().then(()=>render());},
 open:x=>openCharacter(x),
 menu:x=>{A.menu=A.menu===x?null:x;},
 rename:x=>{A.menu=null;A.modal={kind:'rename',id:x};},
 renameOk:()=>{const name=$('#renameInp')?.value.trim(),id=A.modal.id;if(!name)return false;A.modal=null;render(true);return later(api.renameCharacter(id,name));},
 thumb:x=>{A.menu=null;chooseFile('image/*,video/mp4,video/webm',f=>api.setThumbnail(x,f).then(()=>{toast('image',t('toast.thumb'));return refresh();}).catch(oops));},
 dup:x=>{A.menu=null;render(true);api.duplicateCharacter(x).then(c=>{toast('dup',t('toast.duplicated'),c?.name||'');return refresh();}).catch(oops);return false;},
 exp:x=>{A.menu=null;const c=charOf(x);if(c)download(V.exportUrl(c),V.exportName(c));},
 exportVrm:()=>{const c=openChar();if(c)download(V.exportUrl(c),V.exportName(c));return false;},
 del:x=>{A.menu=null;A.modal={kind:'delete',id:x};},
 delOk:()=>{const id=A.modal.id;A.modal=null;if(A.pick===id)A.pick=null;render(true);api.deleteCharacter(id).then(()=>{toast('trash',t('toast.deleted'));return refresh();}).then(()=>render(true)).catch(oops);return false;},
 step:x=>{if(locked())return false;A.view=x;},
 mode:x=>{if(locked())return false;A.mode=x;},
 notYet:()=>{toast('info',t('toast.notYet'));return false;},
 req:x=>{openRequest(x);return false;},
 reqCopy:()=>{copyRequest();return false;},
 reqReset:()=>{A.modal.text=A.modal.orig;},
 recopy:()=>{copiedText(openChar()).then(text=>text&&copyText(text)).then(ok=>ok?toast('copy',t('req.copiedAgain'),t('req.copiedAgainDesc')):toast('alert',t('req.copyFailed'),'',true));return false;},
 reqCancel:()=>{const c=openChar();if(c)cancelCopied(c.id);return false;},
 closeModal:()=>{const m=A.modal;if(m?.kind==='onboard')return false;if(m?.kind==='req'&&jobOf(charOf(m.id))?.stage==='copied'){cancelCopied(m.id);return false;}A.modal=null;},
 stopAsk:()=>{A.modal={kind:'stop',id:A.open};},
 stopOk:()=>{const id=A.modal.id,j=jobOf(charOf(id));A.modal=null;render(true);if(!j?.id)return false;api.cancelJob(id,j).then(()=>{delete A.pending[id];toast('stop',t('cancel.done'),t('cancel.doneDesc'));return refresh();}).catch(oops);return false;},
 failOk:()=>{const c=openChar();if(c)dismissFailure(c);},
 remake:x=>{if(locked())return false;A.rm={from:x||'images',how:x?'same':'copy'};A.modal={kind:'remake',id:A.open};},
 rmFrom:x=>{A.rm.from=x;},
 rmHow:x=>{A.rm.how=x;},
 rmGo:()=>{remake();return false;},
 finish:()=>{A.modal={kind:'finish',id:A.open};},
 finishOk:()=>{const id=A.modal.id;A.modal=null;render(true);return later(api.finishCharacter(id).then(()=>{A.mode='preview';toast('check',t('late.finished'),t('late.finishedDesc'));}));},   // ⑥
 onbAgent:x=>{A.onb.agent=x;},
 onbImage:x=>{A.onb.image=x;},
 onbGo:()=>{const o=A.onb;if(!o.agent)return false;A.modal=null;setSettings({agent:o.agent,imageMode:o.agent==='claude'?o.image:null,onboardedVersion:APP_VERSION});return false;}
};

function bind(){
 Object.assign(ACT,EARLY.ACT);   // ⑤
 Object.assign(ACT,LATE.acts({stage:()=>stage,render,refresh,download}));LATE.bind({stage:()=>stage,render,refresh,download});   // ⑥
 document.addEventListener('click',e=>{
  const b=e.target.closest('[data-c]');
  if(A.menu&&!e.target.closest('.k-menu,.k-more')){A.menu=null;if(!b){render(true);return;}}
  if(!b)return;
  if(b.classList.contains('k-modal')&&e.target!==b)return;
  if(b.disabled||b.getAttribute('aria-disabled')==='true')return;
  hideTip();
  const [name,...rest]=b.dataset.c.split(':'),fn=ACT[name];if(!fn)return;
  if(fn(rest.join(':'),b,e)!==false)render(true);
 });
 $('#fitBtn').addEventListener('click',()=>stage?.focus(A.screen==='home'?'stage':'home'));
 document.addEventListener('change',e=>{if(['langSel','langSel2','langSel3'].includes(e.target.id))setSettings({language:e.target.value});});
 document.addEventListener('input',e=>{if(e.target.dataset?.reqtext!==undefined&&A.modal?.kind==='req')A.modal.text=e.target.value;});
 document.addEventListener('toggle',e=>{const f=e.target.dataset?.fold;if(f)A.folds[f]=e.target.open;},true);
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){
   if(A.modal&&A.modal.kind!=='onboard'){ACT.closeModal()!==false&&render(true);return;}
   if(A.menu){A.menu=null;render(true);}
  }
  if(e.key==='Enter'&&e.target.id==='renameInp'){e.preventDefault();ACT.renameOk()!==false&&render(true);}
 });
 // A double-click on a card at home opens it.
 document.addEventListener('dblclick',e=>{const b=e.target.closest?.('[data-c^="pick:"]');if(b){openCharacter(b.dataset.c.slice(5));render(true);}});
 // Card videos play while pointed at or chosen.
 document.addEventListener('mouseover',e=>{const v=e.target.closest?.('.k-card')?.querySelector('video');if(v?.paused)v.play().catch(()=>{});});
 document.addEventListener('mouseout',e=>{const cd=e.target.closest?.('.k-card');if(!cd||cd.contains(e.relatedTarget)||cd.classList.contains('on'))return;const v=cd.querySelector('video');if(v){v.pause();v.currentTime=0;}});
 addEventListener('resize',()=>render());
}

/* ---------- start ---------- */
async function boot(){
 setLang('ja');$('#loadMsg').textContent=t('app.loading');$('#fitBtn').innerHTML=I('fit',18);
 bindTips();bind();
 for(;;){
  try{A.settings=await api.getSettings();break;}
  catch(e){$('#loadMsg').textContent=e.message||t('app.noServer');await new Promise(r=>setTimeout(r,3000));}
 }
 applySettings();$('#loadMsg').textContent=t('app.loading');
 try{A.chars=shown(await api.listCharacters());}catch(e){oops(e);}
 A.pick=A.chars[0]?.id||null;
 try{
  stage=new Stage($('#view'),$('#gizmo'),{tip:(k,r)=>k?showTip(t('axis.'+k),'',r,'left'):hideTip()});
  views=createViews(stage);homeStage=new HomeStage(stage);stage.onFrame=frame;applySettings();
 }catch(e){console.warn('3D view',e);stage=null;}
 EARLY.attach({stage,views,render,refresh,request:k=>ACT.req(k)});   // ⑤
 if(A.settings.onboardedVersion==null)A.modal={kind:'onboard'};
 await syncDetails();lastSig=signature();render(true);
 $('#loading').classList.add('off');
 setInterval(refresh,POLL);
}
boot();
