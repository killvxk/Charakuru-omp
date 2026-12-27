// The HTML of every place on the screen, written from the state. Layout, classes and nesting follow the mock
// (redesign/charakuru.mjs) so app.css applies as it is. Nothing here changes the state.
import {t,LANGS,getLang} from './i18n.mjs';
import {I,esc,tipAttr,panel,viewport,sec,tb,rph,dlg} from './ui.mjs';
import {A,STEPS,KINDS,MODES,REMAKE_STEPS,stepOf,pos,charOf,openChar,pickChar,nameOf,jobOf,running,failed,busyOther,lookingBack,locked} from './state.mjs';
import {api} from './api.mjs';
import * as LATE from './steps/late.mjs';   // ⑥ rigging, expressions, test drive, finished
import * as EARLY from './steps/early.mjs';   // ⑤ source, images, model candidates, proportions

const TRIPO='https://tripo.pxf.io/ZVeGLR?p.invite_code=IVLLEH';
const pct=j=>Math.round((j?.progress||0)*100);
const dark=()=>A.settings?.theme==='dark';

/* ---------- top bar ---------- */
function dot(s,i,st,c){
 if(st==='ai')return '<span class="spin"></span>';
 if(st!=='done')return i+1;
 const d=A.details[c.id],pic=s.id==='source'?d?.files?.source:pos(s.id)>=3?A.snapshots[c.id]:'';
 return pic?`<img src="${esc(pic)}" alt=""><b>${I('check',9)}</b>`:I('check',13);
}
function stepBar(c){
 const j=jobOf(c),busy=running(c),at=pos(c.step);
 return `<nav class="k-bar" aria-label="${esc(t('top.steps'))}">${STEPS.map((s,i)=>{
  const st=i<at?'done':i===at?(busy?'ai':'now'):'future',open=A.view===s.id;
  return `${i?`<i class="k-link ${st==='future'?'':'on'}"></i>`:''}<button class="k-tab ${st} ${open?'open':''}" data-c="step:${s.id}" ${st==='future'||busy?'disabled':''} aria-current="${open?'page':'false'}" ${tipAttr(t('step.'+s.id),t('tab.'+st))}><span class="k-dot">${dot(s,i,st,c)}</span><span class="k-nm">${esc(t('step.'+s.id))}</span>${st==='ai'&&j.stage==='run'?`<span class="k-mini"><i data-prog style="width:${pct(j)}%"></i></span>`:''}</button>`;
 }).join('')}</nav>`;
}
const modeBar=()=>`<nav class="k-modes" aria-label="${esc(t('top.modes'))}">${MODES.map(([m,ic],k)=>`${k===1?'<span class="k-msep"></span>':''}<button class="k-mode ${A.mode===m?'on':''}" data-c="mode:${m}" ${locked()?'disabled':''}>${I(ic,17)}${esc(t('mode.'+m))}</button>`).join('')}</nav>`;
export function top(){
 const inChar=A.screen==='char',c=openChar();
 const brand=`<div class="k-brand"><button class="k-logo" data-c="home" ${tipAttr(t('top.home'),t('top.homeTip'))}><img src="../brand/logo.svg" alt="${esc(t('app.title'))}"></button><a class="k-spon" href="${TRIPO}" target="_blank" rel="noopener" aria-label="Sponsored by Tripo"><small>Sponsored by</small><span><img class="k-tlg l" src="../brand/tripo-light.png" alt=""><img class="k-tlg d" src="../brand/tripo-dark.png" alt="">Tripo</span></a></div>`;
 const crumb=inChar&&c?`<div class="k-crumb"><button class="ib" data-c="home" aria-label="${esc(t('top.home'))}" ${tipAttr(t('top.home'),t('top.homeTip'))}>${I('home',20)}</button><b>${esc(nameOf(c))}</b></div>`:'';
 const mid=`<div class="k-mid">${inChar&&c?(c.finished?modeBar():stepBar(c)):''}</div>`;
 const themeLabel=dark()?t('top.toLight'):t('top.toDark');
 const pref=`<div class="k-pref"><label class="k-lang" ${tipAttr(t('top.language'))}>${I('globe',17)}<select id="langSel" aria-label="${esc(t('top.language'))}">${LANGS.map(([v,n])=>`<option value="${v}" ${getLang()===v?'selected':''}>${n}</option>`).join('')}</select>${I('caret',14)}</label><button class="ib" data-c="theme" aria-label="${esc(themeLabel)}" ${tipAttr(themeLabel)}>${I(dark()?'sun':'moon',18)}</button>${inChar?'':`<button class="ib" data-c="settings" aria-label="${esc(t('top.settings'))}" ${tipAttr(t('top.settings'))}>${I('gear',18)}</button>`}</div>`;
 return `<header class="k-top">${brand}${crumb}${mid}${pref}</header>`;
}

/* ---------- home: the display stand and the shelf ---------- */
export function statusChip(c){
 const j=jobOf(c);
 if(j?.stage==='failed')return `<span class="k-st fail">${I('alert',12)}${esc(t('status.failed'))}</span>`;
 if(running(c))return `<span class="k-st ai"><span class="spin"></span>${esc(t('status.working'))}</span>`;
 if(j)return `<span class="k-st make">${I('copy',12)}${esc(t('status.paste'))}</span>`;
 if(c.finished)return `<span class="k-st done">${I('check',12)}${esc(t('status.finished'))}</span>`;
 return `<span class="k-st make">${esc(t('step.'+c.step))}</span>`;
}
// The user's picture or video first; otherwise what the server chose: the source picture, or a snapshot of the model.
function thumb(c){
 const th=c.thumb||{kind:'none'},url=th.url||(th.kind==='snapshot'?A.snapshots[c.id]:'');
 if(th.kind==='video'&&url)return `<video src="${esc(url)}" muted loop playsinline preload="metadata"></video>`;
 if(th.kind==='image'&&url)return `<img class="src" src="${esc(url)}" alt="">`;
 if(th.kind==='snapshot'&&url)return `<img src="${esc(url)}" alt="">`;
 return `<span class="ph">${I('image',34)}</span>`;
}
function card(c,on){
 const j=jobOf(c);
 const menu=A.menu===c.id?`<div class="k-menu"><button data-c="open:${c.id}">${I('chev',16)}${esc(t('home.open'))}</button><button data-c="rename:${c.id}">${I('pencil',16)}${esc(t('home.rename'))}</button><button data-c="thumb:${c.id}">${I('image',16)}${esc(t('home.thumb'))}</button><button data-c="dup:${c.id}">${I('dup',16)}${esc(t('home.duplicate'))}</button>${c.finished?`<button data-c="exp:${c.id}">${I('download',16)}${esc(t('home.exportVrm'))}</button>`:''}<hr><button class="danger" data-c="del:${c.id}">${I('trash',16)}${esc(t('home.delete'))}</button></div>`:'';
 return `<div class="k-cw"><button class="k-card ${on?'on':''}" data-c="pick:${c.id}" aria-pressed="${on}"><div class="k-thumb">${thumb(c)}${running(c)?`<div class="k-cprog"><i data-cprog="${c.id}" style="width:${pct(j)}%"></i></div>`:''}</div><div class="k-ci"><b>${esc(nameOf(c))}</b><span class="k-cm">${statusChip(c)}</span></div></button><button class="k-more ${A.menu===c.id?'on':''}" data-c="menu:${c.id}" aria-label="${esc(t('common.menu'))}">${I('more',16)}</button>${menu}</div>`;
}
export function home(){
 const c=pickChar();
 const foot=c?(()=>{const [ic,label]=running(c)?['eye',t('home.seeWork')]:c.finished?['play',t('home.open')]:['chev',t('home.continue')];return `<button class="ask" data-c="open:${c.id}">${I(ic)}<span>${esc(label)}</span></button>`;})()
  :`<button class="ask" data-c="new">${I('plus')}<span>${esc(t('home.new'))}</span></button>`;
 const cards=A.chars.length?`<div class="k-cards">${A.chars.map(x=>card(x,x.id===c?.id)).join('')}</div>`:`<div class="k-empty"><span class="k-eico">${I('image',30)}</span><b>${esc(t('home.empty'))}</b><span>${esc(t('home.emptyHint'))}</span></div>`;
 return `<div class="k-ws k-stagews"><section class="k-vpc k-stage3"><div class="k-vp" data-vp="main"></div></section></div>
 <div class="k-rcol"><aside class="k-rp k-shelf"><header class="k-rph"><b>${esc(t('home.characters'))}</b><em class="k-n">${A.chars.length}</em><span class="k-tools">${tb('import','upload',t('home.import'))}<button class="btn sm" data-c="new">${I('plus',15)}${esc(t('home.new'))}</button></span></header><div class="k-rpb">${cards}</div></aside><footer class="k-act">${foot}</footer></div>`;
}
export function overHome(){
 const c=pickChar();
 const credit=`<div class="k-credit"><span>Made by <b>Nano（ナノ）</b></span><img src="../brand/nano-avatar.jpg" alt=""></div>`;
 if(!c)return credit;
 const at=pos(c.step),steps=STEPS.map((s,k)=>`<i class="${k<at?'on':k===at?'now':''}"></i>`).join('');
 return `<div class="k-hinfo"><b>${esc(nameOf(c))}</b><div class="k-hrow">${statusChip(c)}${c.finished?'':`<span class="k-hsteps" aria-label="${esc(t('top.steps'))}">${steps}</span>`}</div></div>`
  +(!c.level?`<div class="k-hint">${I('image',30)}<span>${esc(t('home.hint'))}</span></div>`:'')
  +credit;
}

/* ---------- a character: the workspace of the step on the left, the panel and the button on the right ---------- */
// Wave 1 draws the frame of each workspace; its contents come with the steps.
const WS={
 source:()=>`<div class="k-ws k-source">${panel('k-canvas',esc(t('step.source')))}</div>`,
 images:()=>`<div class="k-ws k-img">${panel('k-sheetp',esc(t('step.images')))}</div>`,
 candidates:()=>`<div class="k-ws k-pick">${panel('k-cands',esc(t('step.candidates')))}</div>`,
 proportion:()=>`<div class="k-ws k-fit">${viewport('main',esc(t('ws.free')))}<div class="k-col">${viewport('front',esc(t('ws.front')))}${viewport('side',esc(t('ws.side')))}</div></div>`,
 rig:()=>`<div class="k-ws k-rig">${viewport('main',esc(t('ws.current')))}</div>`,
 expressions:()=>`<div class="k-ws k-expr">${panel('k-exl',esc(t('step.expressions')))}${viewport('main',esc(t('ws.current')))}</div>`,
 review:()=>`<div class="k-ws k-check"><div class="k-col">${panel('k-mot',esc(t('ws.motions')))}</div>${viewport('main',esc(t('ws.viewer')))}</div>`
};
const DONE={
 preview:()=>`<div class="k-ws k-done"><div class="k-col">${panel('k-mot',esc(t('ws.motions')))}${panel('k-pex',esc(t('step.expressions')))}</div>${viewport('main',esc(t('ws.viewer')))}</div>`,
 edit:()=>`<div class="k-ws k-done wide">${viewport('main',esc(t('ws.nowChar')))}</div>`
};
export function workspace(){
 const c=openChar();if(!c)return '';
 const v=A.view||c.step;if(!c.finished&&EARLY.has(v))return EARLY.ws(v);   // ⑤
 return LATE.workspace(c)??(c.finished?DONE[A.mode]():WS[A.view||c.step]());   // ⑥
}

// The request button: one per place. Off while another character works with the agent, with the reason in its tooltip.
export function reqBtn(kind,{label=t('kind.'+kind),off=false,tip=''}={}){
 const other=busyOther(openChar());
 const no=off||!!other,why=other?t('req.busyOther',{name:nameOf(other)}):tip||t('req.tip');
 return `<button class="ask ${no?'':'pulse'}" data-c="req:${kind}" ${no?'aria-disabled="true"':''} ${tipAttr(label,why)}>${I('sparkle')}<span>${esc(label)}</span></button>`;
}
function stepFoot(c,s){
 if(s.id==='source'&&!c.level)return `<button class="ask" data-c="notYet">${I('upload')}<span>${esc(t('source.choose'))}</span></button>`;
 if(s.id==='expressions')return LATE.exprFoot(c,reqBtn);   // ⑥ 動作確認に進む / 表情を作り直す
 if(s.id==='review')return `<button class="ask" data-c="finish" ${tipAttr(t('finish.button'),t('finish.lead'))}>${I('check')}<span>${esc(t('finish.button'))}</span></button>`;
 return reqBtn(s.exit);
}
const lookFoot=c=>`<button class="ask" data-c="step:${c.step}">${I('chev')}<span>${esc(t('look.back'))}</span></button><button class="btn wide" data-c="remake:${A.view}">${I('refresh',16)}${esc(t('remake.fromHere'))}</button>`;
// While the request is copied but not yet pasted, the button island shows where it went.
const handFoot=()=>`<div class="k-hand" ${tipAttr(t('req.copiedTitle'),t('req.copiedTip'))}><span class="on">${I('copy',18)}<b>${esc(t('req.copied'))}</b></span><i>${I('chev',16)}</i><span class="next">${I('chat',18)}<b>${esc(t('req.pasteShort'))}</b></span></div><div class="row2"><button class="btn sm" data-c="recopy">${I('copy',15)}${esc(t('req.copyAgain'))}</button><button class="btn sm" data-c="reqCancel">${I('x',15)}${esc(t('req.undo'))}</button></div>`;
// A failed request: the lock is off, the step stays, and the reason stays here until it is closed.
const failNote=(c,j)=>`<div class="k-fail" role="alert">${I('alert',18)}<span><b>${esc(t('fail.title'))}</b><em>${esc(j.error?.message||t('fail.noReason'))}</em></span><button class="ib sm" data-c="failOk" aria-label="${esc(t('common.close'))}" ${tipAttr(t('common.close'))}>${I('x',14)}</button></div>`;

export function rightPanel(){
 const c=openChar();if(!c)return '';
 const j=jobOf(c);
 if(running(c)){
  const steps=j.steps||[],i=j.index??-1,run=j.stage==='run';
  const list=steps.length?sec(esc(t('run.steps')),`<ol class="k-steps">${steps.map((s,k)=>`<li class="${run?(k<i?'ok':k===i?'now':''):''}">${I('check',12)}<span>${esc(s)}</span></li>`).join('')}</ol>`):'';
  return `<div class="k-rcol"><aside class="k-rp busy">${rph(KINDS[j.kind]?.icon||'sparkle',esc(t('work.'+j.kind)),t('run.tip'))}<div class="k-rpb">${list}</div></aside><footer class="k-act"><div class="k-run"><span class="spin"></span><div class="prog"><i data-prog style="width:${pct(j)}%"></i></div><output data-pct>${pct(j)}%</output></div><button class="btn sm wide" data-c="stopAsk">${I('stop',15)}${esc(t('cancel.button'))}</button></footer></div>`;
 }
 let head,foot,mine=null;
 if(c.finished){
  const ic=MODES.find(m=>m[0]===A.mode)[1];head=rph(ic,esc(t('mode.'+A.mode)),t('modeDesc.'+A.mode));
  foot=LATE.doneFoot(c,reqBtn);   // ⑥
 }else{
  const s=stepOf(A.view||c.step),ro=lookingBack();
  head=rph(s.icon,`${esc(t('title.'+s.id))}${ro?`<em class="k-ro">${esc(t('look.badge'))}</em>`:''}`,t('desc.'+s.id));
  mine=EARLY.has(s.id)?EARLY.panel(s.id):null;   // ⑤
  foot=ro?lookFoot(c):mine?.foot??stepFoot(c,s);
 }
 if(j?.stage==='copied')foot=handFoot();
 if(j?.stage==='failed')foot=failNote(c,j)+foot;
 return `<div class="k-rcol">${mine?.before||''}<aside class="k-rp">${head}<div class="k-rpb">${mine?mine.body:LATE.panel(c)}</div></aside><footer class="k-act">${foot}</footer></div>`;   // ⑥ panel, ⑤ early steps
}

/* ---------- the lock while the agent works ---------- */
export function lock(){
 const c=openChar();if(!locked())return '';
 const j=jobOf(c),run=j.stage==='run';
 return `<div class="k-lock ${run?'moved':''}"><div class="k-lockb"><div class="k-orb"><i></i></div><b>${esc(t('lock.waiting'))}</b><div class="sline" data-status><span>${esc(j.line||'')}</span></div>${run?`<div class="prog" style="width:100%"><i data-prog style="width:${pct(j)}%"></i></div>`:''}</div></div>`;
}

/* ---------- dialogs ---------- */
const flowStep=(ic,name,cls)=>`<span class="k-fs ${cls}"><i>${I(ic,22)}</i><b>${esc(name)}</b></span>`;
function requestDialog(m){
 const c=charOf(m.id);if(!c)return '';
 const copied=jobOf(c)?.stage==='copied',from=c.finished?null:stepOf(A.view||c.step),toId=KINDS[m.req].to,to=toId?stepOf(toId):null;
 if(copied)return dlg(esc(t('req.copiedTitle')),`<div class="k-paste"><span class="done">${I('copy',30)}<b>${esc(t('req.copied'))}</b></span><span class="arr">${I('chev',24)}</span><span class="next">${I('chat',30)}<b>${esc(t('req.pasteChat'))}</b></span></div><p class="k-wait2"><span class="spin"></span>${esc(t('req.waiting'))}</p>`,
  `<button class="btn" data-c="closeModal">${I('x',15)}${esc(t('req.undo'))}</button><button class="btn" data-c="recopy">${I('copy',15)}${esc(t('req.copyAgain'))}</button>`,'k-reqd');
 const flow=from&&to?`<div class="k-flow">${flowStep(from.icon,t('step.'+from.id),'from')}<span class="k-farrow">${I(to===from?'refresh':'chev',20)}</span>${flowStep(to.icon,t('step.'+to.id),'to')}</div>`:'';
 return dlg(esc(t('ask.'+m.req)),`${flow}<p class="k-lead">${esc(t('lead.'+m.req))}</p><details class="k-prm" data-fold="prompt" ${A.folds.prompt?'open':''}><summary>${I('chev',15)}${esc(t('req.viewEdit'))}</summary><textarea class="ta k-prmta" data-reqtext rows="10" spellcheck="false">${esc(m.text)}</textarea><button class="btn sm" data-c="reqReset">${I('undo',14)}${esc(t('req.reset'))}</button></details>`,
  `<button class="btn" data-c="closeModal">${esc(t('common.cancel'))}</button><button class="ask pulse" data-c="reqCopy">${I('copy')}<span>${esc(t('req.copy'))}</span></button>`,'k-reqd');
}
const opt=(c,on,title,desc='')=>`<button class="k-opt ${on?'on':''}" data-c="${c}" role="radio" aria-checked="${on}"><i></i><span><b>${esc(title)}</b>${desc?`<em>${esc(desc)}</em>`:''}</span></button>`;
const imageOpts=(cur,cmd)=>`<div class="k-opts" role="radiogroup" aria-label="${esc(t('settings.imageMode'))}">${opt(`${cmd}:tripo`,cur==='tripo',t('image.tripo'))}${opt(`${cmd}:custom`,cur==='custom',t('image.custom'))}</div>`;
const langSelect=(id,w)=>`<select class="inp" id="${id}" style="width:${w}px" aria-label="${esc(t('top.language'))}">${LANGS.map(([v,n])=>`<option value="${v}" ${getLang()===v?'selected':''}>${n}</option>`).join('')}</select>`;
function settingsDialog(){
 const s=A.settings||{},seg=(cmd,cur,items)=>`<div class="seg">${items.map(([v,label])=>`<button class="${cur===v?'on':''}" data-c="${cmd}:${v}" aria-pressed="${cur===v}">${esc(label)}</button>`).join('')}</div>`;
 return dlg(esc(t('settings.title')),`<div class="k-set">
  <h3>${esc(t('settings.display'))}</h3>
  <div class="k-row"><span>${esc(t('settings.language'))}</span>${langSelect('langSel2',170)}</div>
  <div class="k-row"><span>${esc(t('settings.theme'))}</span>${seg('themeSet',s.theme||'light',[['light',t('settings.light')],['dark',t('settings.dark')]])}</div>
  <h3>${esc(t('settings.agentHead'))}</h3>
  <div class="k-row"><span>${esc(t('settings.agent'))}</span>${seg('agentSet',s.agent,[['claude',t('agent.claude')],['codex',t('agent.codex')],['omp',t('agent.omp')]])}</div>
  <div class="k-row k-rowb"><span>${esc(t('settings.imageMode'))}${s.agent==='codex'?`<em>${esc(t('settings.imageModeCodex'))}</em>`:s.agent==='omp'?`<em>${esc(t('settings.imageModeOmp'))}</em>`:''}</span>${s.agent==='codex'||s.agent==='omp'?'':imageOpts(s.imageMode||'tripo','imageSet')}</div>
  <h3>${esc(t('settings.storage'))}</h3>
  <div class="k-row"><span>${esc(t('settings.where'))}<code>${esc(s.dataDir||'')}</code></span><button class="btn sm" data-c="openFolder">${I('folder',15)}${esc(t('settings.openFolder'))}</button></div>
  <div class="k-row"><span>${esc(t('settings.autosave'))}<em>${esc(t('settings.autosaveNote'))}</em></span></div>
  <div class="k-row"><span>${esc(t('settings.kit'))}<em>${esc(t('settings.kitNote'))}</em></span><button class="btn sm" data-c="import">${I('upload',15)}${esc(t('home.import'))}</button></div>
  <h3>${esc(t('settings.services'))}</h3>
  <div class="k-row"><span>Tripo<em>${esc(t('settings.tripoDesc'))}</em></span><a class="btn sm" href="${TRIPO}" target="_blank" rel="noopener noreferrer sponsored">${esc(t('settings.openTripo'))} ↗</a></div></div>`,
  `<button class="ask" data-c="closeModal"><span>${esc(t('common.close'))}</span></button>`);
}
// Asked once on the first launch (also the first launch after updating from 1.1.x): the agent, and for Claude how images are made.
function onboardDialog(){
 const o=A.onb,ready=!!o.agent;
 return dlg(esc(t('onboard.title')),`<p>${esc(t('onboard.lead'))}</p><div class="k-set">
  <h3>${esc(t('onboard.agent'))}</h3><div class="k-opts" role="radiogroup" aria-label="${esc(t('onboard.agent'))}">${opt('onbAgent:claude',o.agent==='claude',t('agent.claude'),t('onboard.claudeDesc'))}${opt('onbAgent:codex',o.agent==='codex',t('agent.codex'),t('onboard.codexDesc'))}${opt('onbAgent:omp',o.agent==='omp',t('agent.omp'),t('onboard.ompDesc'))}</div>
  ${o.agent==='claude'?`<h3>${esc(t('onboard.image'))}</h3>${imageOpts(o.image,'onbImage')}`:''}</div>`,
  `<button class="ask" data-c="onbGo" ${ready?'':'disabled'}>${I('chev')}<span>${esc(t('onboard.start'))}</span></button>`,'k-reqd k-onb',
  {closable:false,head:`<label class="k-lang" ${tipAttr(t('top.language'))}>${I('globe',17)}<select id="langSel3" aria-label="${esc(t('top.language'))}">${LANGS.map(([v,n])=>`<option value="${v}" ${getLang()===v?'selected':''}>${n}</option>`).join('')}</select>${I('caret',14)}</label>`});
}
// ④ 作り直す: from which step, and this character or a copy (the mock's dialog).
function remakeDialog(){
 const rm=A.rm,o=(k,title,desc)=>`<button class="k-opt ${rm.how===k?'on':''}" data-c="rmHow:${k}" role="radio" aria-checked="${rm.how===k}"><i></i><span><b>${esc(title)}</b><em>${esc(desc)}</em></span></button>`;
 return dlg(esc(t('remake.title')),`<p>${esc(t('remake.lead'))}</p><div class="k-set"><h3>${esc(t('remake.from'))}</h3><div class="k-steps2">${REMAKE_STEPS.map(id=>{const s=stepOf(id);return `<button class="${rm.from===id?'on':''}" data-c="rmFrom:${id}">${I(s.icon,15)}${esc(t('step.'+id))}</button>`;}).join('')}</div><h3>${esc(t('remake.this'))}</h3><div class="k-opts" role="radiogroup" aria-label="${esc(t('remake.this'))}">${o('copy',t('remake.copy'),t('remake.copyDesc'))}${o('same',t('remake.same'),t('remake.sameDesc'))}</div></div>`,
  `<button class="btn" data-c="closeModal">${esc(t('common.cancel'))}</button><button class="ask" data-c="rmGo">${I('refresh')}<span>${esc(t('remake.ok'))}</span></button>`);
}
export function modal(){
 const m=A.modal;if(!m)return '';
 switch(m.kind){
  case 'req':return requestDialog(m);
  case 'onboard':return onboardDialog();
  case 'settings':return settingsDialog();
  case 'rename':{const c=charOf(m.id);return dlg(esc(t('rename.title')),`<label class="fld"><span>${esc(t('rename.name'))}</span><input class="inp" id="renameInp" value="${esc(nameOf(c))}" maxlength="80"></label>`,`<button class="btn" data-c="closeModal">${esc(t('common.cancel'))}</button><button class="ask" data-c="renameOk"><span>${esc(t('rename.ok'))}</span></button>`);}
  case 'delete':{const c=charOf(m.id);return dlg(esc(t('delete.title')),`<p>${esc(t('delete.lead',{name:nameOf(c)}))}</p>`,`<button class="btn" data-c="closeModal">${esc(t('common.cancel'))}</button><button class="btn danger" data-c="delOk">${I('trash',15)}${esc(t('delete.ok'))}</button>`);}
  case 'remake':return remakeDialog();
  case 'etv':return EARLY.modal(m);   // ⑤ 三面図
  case 'stop':return dlg(esc(t('cancel.title')),`<p>${esc(t('cancel.lead'))}</p>`,`<button class="btn" data-c="closeModal">${esc(t('common.cancel'))}</button><button class="btn danger" data-c="stopOk">${I('stop',15)}${esc(t('cancel.ok'))}</button>`);
  case 'finish':{const from=stepOf('review');return dlg(esc(t('finish.title')),`<div class="k-flow">${flowStep(from.icon,t('step.review'),'from')}<span class="k-farrow">${I('chev',20)}</span>${flowStep('sparkle',t('finish.to'),'to')}</div><p class="k-lead">${esc(t('finish.lead'))}</p>`,
   `<button class="btn" data-c="closeModal">${esc(t('common.cancel'))}</button><button class="ask" data-c="finishOk">${I('check')}<span>${esc(t('finish.button'))}</span></button>`,'k-reqd');}
 }
 return '';
}
export const exportName=c=>`${nameOf(c)||'character'}.vrm`;
export const exportUrl=c=>api.exportVrmUrl(c.id);
