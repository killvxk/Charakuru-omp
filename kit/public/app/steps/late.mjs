// ⑥ The rigging, expression and test-drive steps and the finished character (プレビュー, 自由依頼):
// their workspaces, right panels and buttons, as in the mock (redesign/charakuru.mjs wsRig/rpRig,
// wsExpr/rpExpr, wsCheck/rpCheck, wsDone/DONE). The shell (screens.mjs, main.mjs) calls in through
// workspace(), panel(), doneFoot(), acts(), bind() and frame(); the free request fills requests.mjs.
import {t,getLang,L} from '../i18n.mjs';
import {I,esc,tipAttr,panel as box,viewport,sec,toast} from '../ui.mjs';
import {A,openChar,running} from '../state.mjs';
import {api} from '../api.mjs';
import {requestInput,requestAttach} from '../requests.mjs';
import {TESTS,VOWELS,MOTS,SEL,SKILLS,RULES,exprLabel} from './late-data.mjs';
import {boneCounts,showBones,testPose,shake,expressionsOf,applyFace,expressionShots,motionClip,readVRMA,viewPicture,Blink} from '../three/late-stage.mjs';

/* ---------- icons the shared set does not have (the mock's) ---------- */
const XI={pause:'<path d="M7 5h3v14H7zM14 5h3v14h-3z"/>',tpose:'<circle cx="12" cy="4.5" r="2"/><path d="M3 9h18M12 9v6M12 15l-3 6M12 15l3 6"/>',
 walk:'<circle cx="13" cy="4" r="2"/><path d="M12 7l-2 6 3 2 1 6M10 13l-3 7M12 8l4 3M12 8l-4 2"/>',idle:'<circle cx="12" cy="4" r="2"/><path d="M12 7v8M12 15l-2 6M12 15l2 6M12 8l-3 6M12 8l3 6"/>'};
const ic=(n,s=18)=>XI[n]?`<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${XI[n]}</svg>`:I(n,s);
const tgl=(c,label,on,dis=false)=>`<div class="tg ${on?'on':''}" data-c="${c}" role="switch" aria-checked="${on}" tabindex="0" ${dis?'aria-disabled="true"':''}><span>${label}</span><i></i></div>`;
const ckb=(c,label,on,color)=>`<div class="ck ${on?'on':''}" data-c="${c}" role="checkbox" aria-checked="${on}" tabindex="0"><i>${I('check',12)}</i><span>${label}</span>${color?`<b style="background:${color}"></b>`:''}</div>`;
const fold=(key,title,body)=>`<details class="k-fold" data-fold="${key}" ${A.folds[key]?'open':''}><summary><span>${title}</span>${I('chev',15)}</summary><div class="k-fbody">${body}</div></details>`;
const ghosts=(n,cls='')=>Array.from({length:n},()=>`<i class="ghost ${cls}"></i>`).join('');

/* ---------- what the screen keeps per character (not saved, except the model information) ---------- */
const W={};
const w=(c=openChar())=>W[c?.id]??={bones:true,springs:true,test:{arm:0,elbow:0,knee:0,twist:0,tilt:0},expr:'',exprW:1,blink:false,gaze:'camera',gazeScale:null,cam:'home',turn:false,
 motion:'walk',playing:true,posing:false,pexpr:'',skill:'color',req:'',attach:true,info:null,shake:0,note:''};
let motions=[],ctx=null;
const detail=c=>A.details[c?.id]||{};
const rigOf=()=>ctx?.stage()?.rig||null;
const ready=c=>!!detail(c).files?.vrm&&(c.level||0)>=3;
const locked=c=>running(c);

/* ---------- 3D view state: what the main viewport shows, read each frame ---------- */
function live(c){
 if(!c)return null;
 if(c.finished)return A.mode==='preview'||A.mode==='edit'?'play':null;
 const v=A.view||c.step;
 if(v==='rig')return ready(c)?'test':'rest';
 if(v==='expressions')return 'face';
 if(v==='review')return 'play';
 return null;
}

/* ---------- rigging ---------- */
function wsRig(c){return `<div class="k-ws k-rig">${viewport('main',esc(ready(c)?t('late.rigged'):t('late.current')))}</div>`;}
function testsHTML(c){
 const s=w(c).test;
 return `${TESTS.map(([k,ja,en,a,b])=>`<label class="sl"><span>${L(ja,en)}</span><input type="range" data-ltest="${k}" min="${a}" max="${b}" value="${s[k]}"><output>${s[k]}°</output></label>`).join('')}<div class="row" style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn sm" data-c="lateTestReset">${I('undo',15)}${esc(t('late.reset'))}</button><button class="btn sm" data-c="lateSway">${I('wave',15)}${esc(t('late.sway'))}</button></div>`;
}
function rpRig(c){
 if(!ready(c))return '';
 const s=w(c),n=boneCounts(rigOf());
 return sec(esc(t('late.show')),ckb('lateBones',`${esc(t('late.std'))}<em class="k-n">${n.bones}</em>`,s.bones,'#dfe3f2')+ckb('lateSprings',`${esc(t('late.spr'))}<em class="k-n">${n.springs}</em>`,s.springs,'#ffb04a'))
  +sec(esc(t('late.move')),testsHTML(c));
}

/* ---------- expressions ---------- */
const faces=()=>expressionsOf(rigOf()).map(x=>x.name);
// 視線 (the user's decision of 2026-12-05): the eyes follow the camera, or look all the way one
// way. Left and right are as seen on the screen (the character's right is the screen's left).
// [yaw, pitch] in degrees for three-vrm (yaw + = the character's left); the VRM clamps them.
const GAZE={front:[0,0],up:[0,90],down:[0,-90],left:[-90,0],right:[90,0]};
const hasGaze=()=>rigOf()?.vrm?.lookAt?.applier?.constructor?.type==='bone';
// How far the eyes turn: a share of what the expression request made (saved as gazeScale,
// applied to the exported VRM). The slider shows the outward angle.
const gazeScale=c=>w(c).gazeScale??detail(c).gazeScale??1;
const gazeDegrees=(c,scale=gazeScale(c))=>`${Math.round((rigOf()?.gazeBase?.outer??12)*scale)}°`;
let gazeTimer=0;
function saveGaze(c){clearTimeout(gazeTimer);const id=c.id,scale=w(c).gazeScale;gazeTimer=setTimeout(()=>{api.patchGaze(id,scale).then(r=>{if(A.details[id])A.details[id].gazeScale=r.gazeScale;}).catch(e=>toast('alert',t('toast.error'),e?.message||'',true));},600);}
const pickExpr=c=>{const s=w(c),names=faces();if(!names.includes(s.expr))s.expr=names.find(n=>!VOWELS.includes(n))||names[0]||'';return s.expr;};
function wsExpr(c){
 const on=(c.level||0)>=4&&faces().length,s=w(c),shots=rigOf()?.shots||{},cur=on?pickExpr(c):'';
 const names=faces().filter(n=>!VOWELS.includes(n));
 const list=box('k-exl',esc(t('step.expressions')),on?`<div class="k-exg">${names.map(n=>`<button class="k-ex ${cur===n?'on':''}" data-c="lateExpr:${n}">${shots[n]?`<img src="${shots[n]}" alt="">`:''}<span>${esc(exprLabel(n,getLang()))}</span></button>`).join('')}</div>`:`<div class="k-exg">${ghosts(6,locked(c)?'shim':'')}</div>`);
 return `<div class="k-ws k-expr">${list}${viewport('main',on?`${esc(t('late.expr'))} · ${esc(exprLabel(cur,getLang()))}`:esc(t('late.current')),on?`<button class="ib sm" data-c="lateFace" aria-label="${esc(t('late.faceFocus'))}" ${tipAttr(t('late.faceFocus'))}>${I('face',16)}</button>`:'')}</div>`;
}
function rpExpr(c){
 if(!((c.level||0)>=4&&faces().length))return '';
 const s=w(c),cur=pickExpr(c),vow=VOWELS.filter(v=>faces().includes(v));
 return sec(esc(t('late.strength')),`<label class="sl"><span>${esc(exprLabel(cur,getLang()))}</span><input type="range" data-lexprw min="0" max="100" value="${Math.round(s.exprW*100)}"><output>${Math.round(s.exprW*100)}%</output></label>`)
  +(vow.length?sec(esc(t('late.mouth')),`<div class="k-vow">${vow.map(v=>`<button class="${cur===v?'on':''}" data-c="lateExpr:${v}">${esc(exprLabel(v,getLang()))}</button>`).join('')}</div><button class="btn sm wide" data-c="lateSay">${I('play',14)}${esc(t('late.say'))}</button>`):'')
  +sec(esc(t('late.blinkHead')),tgl('lateBlink',esc(t('late.blink')),s.blink))
  +(hasGaze()?sec(esc(t('late.gazeHead')),tgl('lateGazeCam',esc(t('late.gazeCam')),s.gaze==='camera')+`<div class="k-vow">${Object.keys(GAZE).map(k=>`<button class="${s.gaze===k?'on':''}" data-c="lateGaze:${k}">${esc(t('late.gaze.'+k))}</button>`).join('')}</div><label class="sl"><span>${esc(t('late.gazeRange'))}</span><input type="range" data-lgaze min="50" max="250" step="5" value="${Math.round(gazeScale(c)*100)}" ${locked(c)?'disabled':''}><output>${gazeDegrees(c)}</output></label>`):'')
  +sec(esc(t('late.redoNote')),`<textarea class="ta" data-lnote rows="3" ${locked(c)?'readonly':''} placeholder="${esc(t('late.redoPh'))}" ${tipAttr(t('late.redoNote'),t('late.redoNoteTip'))}>${esc(s.note)}</textarea>`);
}

/* ---------- test drive and the finished character's preview ---------- */
const motionsPanel=c=>{const s=w(c);return box('k-mot',esc(t('late.motions')),`<div class="k-mlist">${MOTS.map(([k,ja,en,i])=>`<button class="k-mi ${s.motion===k&&!s.posing?'on':''}" data-c="lateMotion:${k}">${ic(i,18)}<span>${esc(L(ja,en))}</span></button>`).join('')}${motions.map(m=>`<button class="k-mi ${s.motion===m.id&&!s.posing?'on':''}" data-c="lateMotion:${m.id}">${ic('walk',18)}<span>${esc(m.name)}</span></button>`).join('')}<button class="k-mi ${s.posing?'on':''}" data-c="lateRest">${ic('tpose',18)}<span>${esc(t('late.rest'))}</span></button><button class="k-mi add" data-c="lateAddMotion" ${tipAttr(t('late.addMotion'),t('late.addMotionTip'))}>${I('plus',18)}<span>${esc(t('late.addMotion'))}</span></button></div>`);};
const moving=c=>{const s=w(c);return !s.posing&&s.playing;};
const motionName=c=>{const s=w(c);if(s.posing)return t('late.standing');const m=MOTS.find(x=>x[0]===s.motion);return m?L(m[1],m[2]):motions.find(x=>x.id===s.motion)?.name||'';};
function viewer(c,title=esc(t('ws.viewer'))){
 const s=w(c),mv=moving(c);
 const cams=`<span class="seg">${[['home','late.body'],['face','late.face']].map(([k,n])=>`<button class="${s.cam===k?'on':''}" data-c="lateCam:${k}">${esc(t(n))}</button>`).join('')}</span><button class="btn sm ${s.turn?'on':''}" data-c="lateTurn">${I('rotate',15)}${esc(t('late.turn'))}</button>`;
 const foot=`<footer class="k-trans"><button class="round go" data-c="latePlay" aria-label="${esc(t(mv?'late.pause':'late.play'))}">${ic(mv?'pause':'play',18)}</button><div class="k-tl ${mv?'run':''}"><i></i></div><span class="k-tt">${esc(motionName(c))}</span></footer>`;
 return viewport('main',title,cams,'',foot);
}
function infoFields(c){
 const s=w(c),f=s.info||=({...(detail(c).info||{name:c.name,author:'',version:'1.0',contact:'',avatar:'everyone',commercial:'personalNonProfit',modify:'prohibited',credit:'required'})}),r=locked(c);
 const txt=(k,n,ph='')=>`<label class="fld"><span>${esc(t(n))}</span><input class="inp" data-linfo="${k}" value="${esc(f[k])}" placeholder="${ph}" ${r?'readonly':''}></label>`;
 const sel=(k,n)=>`<label class="fld"><span>${esc(t(n))}</span><select class="inp" data-linfo="${k}" ${r?'disabled':''}>${SEL[k].map(([v,ja,en])=>`<option value="${v}" ${f[k]===v?'selected':''}>${esc(L(ja,en))}</option>`).join('')}</select></label>`;
 return txt('name','late.name')+fold('linfo',esc(t('late.more')),txt('author','late.author')+`<div class="k-two">${txt('version','late.version')}${txt('contact','late.contact','URL')}</div>`+sel('avatar','late.avatar')+sel('commercial','late.commercial')+sel('modify','late.modify')+sel('credit','late.credit'));
}
const wsCheck=c=>`<div class="k-ws k-check"><div class="k-col">${motionsPanel(c)}</div>${viewer(c)}</div>`;
// The finished character's motions and expressions: the same in プレビュー and 自由依頼 (where they
// set up the state the request's picture shows).
function doneCol(c){
 const s=w(c),shots=rigOf()?.shots||{},names=faces().filter(n=>!VOWELS.includes(n));
 return `<div class="k-col">${motionsPanel(c)}${box('k-pex',esc(t('step.expressions')),`<div class="k-exg k-ex3"><button class="k-ex none ${s.pexpr?'':'on'}" data-c="latePexpr:" aria-label="${esc(t('late.none'))}">${I('x',18)}</button>${names.map(n=>`<button class="k-ex ${s.pexpr===n?'on':''}" data-c="latePexpr:${n}" ${tipAttr(exprLabel(n,getLang()))}>${shots[n]?`<img src="${shots[n]}" alt="">`:''}</button>`).join('')}</div>`)}</div>`;
}
const wsPreview=c=>`<div class="k-ws k-done">${doneCol(c)}${viewer(c)}</div>`;
const wsEdit=c=>`<div class="k-ws k-done">${doneCol(c)}${viewer(c,esc(t('ws.nowChar')))}</div>`;
function rpEdit(c){
 const s=w(c),r=locked(c);
 return sec(esc(t('late.what')),`<div class="k-skills">${SKILLS.map(([k,icon,...x])=>`<button class="k-skill ${s.skill===k?'on':''}" data-c="lateSkill:${k}" ${tipAttr(L(x[0],x[1]),L(x[2],x[3]))}>${I(icon,18)}<b>${esc(L(x[0],x[1]))}</b></button>`).join('')}</div>`)
  +sec(esc(t('late.request')),`<textarea class="ta" data-lreq rows="5" ${r?'readonly':''} placeholder="${esc(t('late.requestPh'))}">${esc(s.req)}</textarea>`)
  +sec(esc(t('late.attached')),tgl('lateAttach',esc(t('late.attach')),s.attach)+`<details class="k-det"><summary>${I('chev',14)}${esc(t('late.rules'))}</summary><div class="k-tmpl">${esc(RULES[getLang()]??RULES.en)}</div></details>`);
}

/* ---------- what the shell asks for ---------- */
export function workspace(c){
 if(!c)return null;
 if(c.finished)return A.mode==='preview'?wsPreview(c):A.mode==='edit'?wsEdit(c):null;
 const v=A.view||c.step;
 return v==='rig'?wsRig(c):v==='expressions'?wsExpr(c):v==='review'?wsCheck(c):null;
}
export function panel(c){
 if(!c)return '';
 if(c.finished)return A.mode==='preview'?sec(esc(t('late.info')),infoFields(c)):A.mode==='edit'?rpEdit(c):'';
 const v=A.view||c.step;
 return v==='rig'?rpRig(c):v==='expressions'?rpExpr(c):v==='review'?sec(esc(t('late.info')),infoFields(c)):'';
}
// The button island of the finished character (preview: export and remake; free request: copy the request).
export function doneFoot(c,reqBtn){
 if(A.mode==='edit')return reqBtn('free',{label:t('late.copyReq'),off:!w(c).req.trim()});
 const mb=detail(c).vrmSize?Math.max(1,Math.round(detail(c).vrmSize/1048576)):0;
 return `<button class="ask" data-c="lateExport" ${tipAttr(t('home.exportVrm'),`${t('late.exportTip')}${mb?'・'+t('late.size',{mb}):''}`)}>${I('download')}<span>${esc(t('home.exportVrm'))}</span></button><button class="btn wide" data-c="remake">${I('refresh',16)}${esc(t('remake.button'))}</button>`;
}
// The 表情 step's buttons (requirements 3.5): move on to the test drive without the agent, or ask
// the agent to redo the expressions with the note written in the right panel.
export function exprFoot(c,reqBtn){
 const ready=!!detail(c).integrated,note=!!w(c).note.trim();
 const go=`<button class="ask" data-c="lateToReview" ${ready?'':'aria-disabled="true"'} ${tipAttr(t('late.toReview'),ready?t('late.toReviewTip'):t('late.toReviewNotYet'))}>${I('chev')}<span>${esc(t('late.toReview'))}</span></button>`;
 const redo=reqBtn('expressions-redo',{off:!note,tip:note?t('req.tip'):t('late.redoNeedsNote')}).replace('class="ask pulse"','class="btn wide"').replace('class="ask "','class="btn wide"').replace(I('sparkle'),I('refresh',16));
 return go+redo;
}
requestInput['expressions-redo']=c=>({note:w(c).note.trim()});

// What a free request carries ({skill, text, attach}; scripts/requests/kinds/free.mjs) and its picture of the view.
requestInput.free=c=>({skill:w(c).skill,text:w(c).req.trim(),attach:w(c).attach});
requestAttach.free=async c=>w(c).attach&&ctx?.stage()?viewPicture(ctx.stage()):null;

/* ---------- actions (data-c="late…") ---------- */
let saveTimer=0;
function saveInfo(c){
 clearTimeout(saveTimer);const id=c.id,info=w(c).info;
 saveTimer=setTimeout(()=>{api.patchInfo(id,info).then(r=>{if(r?.info)w(c).info={...r.info,...w(c).info};ctx.refresh();}).catch(e=>toast('alert',t('toast.error'),e?.message||'',true));},600);
}
function chooseMotion(){
 const i=document.createElement('input');i.type='file';i.accept='.vrma';
 i.onchange=async()=>{const f=i.files?.[0];if(!f)return;
  try{await readVRMA(f);const m=await api.addMotion(f);motions=await api.listMotions();const s=w();Object.assign(s,{motion:m.id,posing:false,playing:true});toast('upload',t('late.motionAdded'),m.name);ctx.render(true);}
  catch(e){toast('alert',t('late.motionBad'),e?.message||'',true);}};
 i.click();
}
let sayT=0;
export function acts(context){
 ctx=context;
 return {
  lateBones:()=>{const s=w();s.bones=!s.bones;},
  lateSprings:()=>{const s=w();s.springs=!s.springs;},
  lateTestReset:()=>{const s=w();for(const k in s.test)s.test[k]=0;},
  lateSway:()=>{w().shake=1;return false;},
  lateExpr:x=>{const s=w();s.expr=x;s.exprW=1;},
  lateFace:()=>{ctx.stage()?.focus('face');return false;},
  lateSay:()=>{clearInterval(sayT);let i=0;const vow=VOWELS.filter(v=>faces().includes(v)),st=ctx.stage(),s=w();
   sayT=setInterval(()=>{if(i<vow.length)applyFace(st,vow[i++],1);else{clearInterval(sayT);sayT=0;applyFace(st,s.expr,s.exprW);}},380);return false;},
  lateBlink:()=>{const s=w();s.blink=!s.blink;blink.reset();},
  lateGazeCam:()=>{const s=w();s.gaze=s.gaze==='camera'?'front':'camera';},
  lateGaze:x=>{if(GAZE[x])w().gaze=x;},
  lateCam:x=>{const s=w();s.cam=x;s.turn=false;},
  lateTurn:()=>{const s=w();s.turn=!s.turn;},
  lateMotion:x=>{Object.assign(w(),{motion:x,posing:false,playing:true});},
  lateRest:()=>{Object.assign(w(),{posing:true,playing:false});},
  latePlay:()=>{const s=w();if(s.posing){s.posing=false;s.playing=true;}else s.playing=!s.playing;},
  lateAddMotion:()=>{chooseMotion();return false;},
  latePexpr:x=>{w().pexpr=x||'';},
  lateSkill:x=>{w().skill=x;},
  lateAttach:()=>{const s=w();s.attach=!s.attach;},
  lateToReview:()=>{const c=openChar();if(!c||!detail(c).integrated||locked(c))return false;api.advanceToReview(c.id).then(()=>{A.view='review';toast('play',t('late.toReviewDone'),t('late.toReviewDoneDesc'));return ctx.refresh();}).then(()=>ctx.render(true)).catch(e=>toast('alert',t('toast.error'),e?.message||'',true));return false;},
  lateExport:()=>{const c=openChar();if(!c)return false;const info=w(c).info||detail(c).info;if(!info?.author?.trim()){toast('alert',t('late.needAuthor'),'',true);return false;}ctx.download(api.exportVrmUrl(c.id),`${c.name||'character'}.vrm`);return false;}
 };
}
export function bind(context){
 ctx=context;
 api.listMotions().then(list=>{motions=list;}).catch(()=>{});
 document.addEventListener('input',e=>{
  const el=e.target,d=el.dataset||{},c=openChar();if(!c)return;const s=w(c);
  if(d.ltest){s.test[d.ltest]=+el.value;el.nextElementSibling.textContent=`${el.value}°`;return;}
  if(d.lexprw!==undefined){s.exprW=el.value/100;el.nextElementSibling.textContent=`${el.value}%`;return;}
  if(d.lgaze!==undefined){s.gazeScale=el.value/100;el.nextElementSibling.textContent=gazeDegrees(c,s.gazeScale);saveGaze(c);return;}
  if(d.lreq!==undefined){s.req=el.value;const b=document.querySelector('[data-c="req:free"]');if(b){const ok=!!el.value.trim();if(ok)b.removeAttribute('aria-disabled');else b.setAttribute('aria-disabled','true');b.classList.toggle('pulse',ok);}return;}
  if(d.lnote!==undefined){s.note=el.value;const b=document.querySelector('[data-c="req:expressions-redo"]');if(b){if(el.value.trim())b.removeAttribute('aria-disabled');else b.setAttribute('aria-disabled','true');}return;}
  if(d.linfo){s.info={...s.info,[d.linfo]:el.value};saveInfo(c);}
 });
 document.addEventListener('change',e=>{const d=e.target.dataset||{},c=openChar();if(c&&d.linfo&&e.target.tagName==='SELECT'){w(c).info={...w(c).info,[d.linfo]:e.target.value};saveInfo(c);}});
}

/* ---------- every frame: bones, pose, motion, face, camera ---------- */
let shotKey='',lastRig=null;const blink=new Blink();
export function frame(dt){
 const st=ctx?.stage(),rig=st?.rig,c=A.screen==='char'?openChar():null,mode=live(c);
 if(!st)return;
 st.controls.autoRotate=false;
 if(rig!==lastRig){if(lastRig){lastRig.playing=null;lastRig.custom?.stop();lastRig.custom=null;}lastRig=rig;if(rig)rig.playing=null;}
 // The eyes: a direction from the 視線 buttons in 表情; everywhere else they look at the camera.
 const look=rig?.vrm?.lookAt;
 if(look?.applier?.constructor?.type==='bone'){
  // The VRM's own ranges, scaled by the 動く大きさ slider (the saved value until it moves).
  const ap=look.applier,maps=['rangeMapHorizontalOuter','rangeMapHorizontalInner','rangeMapVerticalUp','rangeMapVerticalDown'];
  rig.gazeBase??={outer:ap.rangeMapHorizontalOuter.outputScale,maps:maps.map(k=>ap[k].outputScale)};
  const k=c?gazeScale(c):1;maps.forEach((m,i)=>{ap[m].outputScale=rig.gazeBase.maps[i]*k;});
 }
 if(look){
  const g=c&&!c.finished&&(A.view||c.step)==='expressions'?w(c).gaze:'camera';
  if(g==='camera'){if(!look.autoUpdate){look.target=st.camera;look.autoUpdate=true;}}
  // Set every frame: the 表情 view puts the pose back to rest each frame, the eyes with it.
  else{const [y,p]=GAZE[g]||GAZE.front;look.autoUpdate=false;look.yaw=y;look.pitch=p;}
 }
 if(!rig?.vrm||!mode){if(rig?.octa)showBones(rig,false,false);if(rig?.playing){rig.playing=null;rig.custom?.stop();rig.custom=null;}return;}
 const s=w(c),v=c.finished?A.mode:A.view||c.step;
 showBones(rig,mode==='test'&&s.bones,mode==='test'&&s.springs);
 // Expression thumbnails once per model (they need the model on the stage).
 if((v==='expressions'||v==='preview'||v==='edit')&&(c.level||0)>=4&&!rig.shots&&faces().length){const key=rig.key;if(shotKey!==key){shotKey=key;expressionShots(st);ctx.render(true);}}
 if(mode==='test'){st.motion='';st.playing=false;testPose(rig,s.test);}
 if(mode==='rest'||mode==='face'){st.motion='';st.playing=false;rig.vrm.humanoid.resetNormalizedPose();}
 if(s.shake>0){s.shake=Math.max(0,s.shake-dt*1.4);shake(rig,s.shake);}
 if(mode==='play'){
  const want=s.posing?'pose':s.motion;
  if(rig.playing!==want){rig.playing=want;rig.custom?.stop();rig.custom=null;
   if(want==='pose'){st.stopMotion();rig.vrm.humanoid.resetNormalizedPose();}
   else if(want==='walk'||want==='idle')st.setMotion(want);
   else{st.stopMotion();rig.vrm.humanoid.resetNormalizedPose();const m=motions.find(x=>x.id===want);if(m)motionClip(rig,m.url).then(a=>{if(rig.playing===want){rig.custom=a;a.reset().play();}}).catch(()=>{});}
  }
  if(want==='pose')rig.vrm.humanoid.resetNormalizedPose();
  st.playing=s.playing&&!s.posing;if(st.action&&st.motion==='walk')st.action.paused=!st.playing;
  if(rig.custom&&st.playing)rig.mixer?.update(dt);
  st.controls.autoRotate=!!s.turn;st.controls.autoRotateSpeed=1.6;
 }else if(rig.playing){rig.playing=null;rig.custom?.stop();rig.custom=null;st.stopMotion();}
 // Faces: the chosen expression (表情) or the finished screens' pick; in 表情 a smooth blink now and
 // then over it when asked (the chosen face stays; one that shuts the eyes holds the blink back).
 if(!sayT){
  let name='',weight=1,b=0;
  if(v==='expressions'&&(c.level||0)>=4){name=pickExpr(c);weight=s.exprW;if(s.blink)b=blink.weight(performance.now()/1000);}
  if(v==='preview'||v==='edit')name=s.pexpr;
  const e=st.expr||{};
  if(e.name!==name||e.weight!==weight||(e.blink||0)!==b)applyFace(st,name,weight,b);
 }
 // The camera: the face in 表情, the chosen framing in the test drive and the finished screens.
 const want=mode==='face'&&(c.level||0)>=4?'face':mode==='play'?s.cam:'home';
 if(st.focusMode!==want&&!st.tween)st.focus(want);
}
