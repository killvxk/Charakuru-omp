// ⑤ The early steps' screens: 元絵 (source), 画像 (images), メッシュ確認 (candidates) and 頭身 (proportion).
// Look and behaviour are the mock's (redesign/charakuru.mjs: wsSource, wsImg, wsPick, wsFit and their right panels and
// footers). This module holds the data of the open character (GET /api/characters/:id/early), the user's inputs and
// their autosave, the 2D steps and the events; the 3D of the candidates and the proportions is in early-3d.mjs.
//
// The shell (main.mjs, screens.mjs) calls: attach(), has(view), ws(view), panel(view), over(), modal(m), ACT, after(), frame().
import {t,L} from '../i18n.mjs';
import {I,esc,tipAttr,panel as box,sec,tb,toast} from '../ui.mjs';
import {api} from '../api.mjs';
import {A,openChar,jobOf,running,locked,lookingBack} from '../state.mjs';
import {requestInput} from '../requests.mjs';
import {reqBtn} from '../screens.mjs';
import {IMAGE_KEYS,defaultThreeView} from './early-data.mjs';
import * as D3 from './early-3d.mjs';

export const STEPS3=['candidates','proportion'];
export const has=view=>['source','images','candidates','proportion'].includes(view);

/* ---------- the open character's data and inputs ---------- */
// E.id: whose data is loaded. data: the server's view. local: the inputs as the user has them (autosaved).
export const E={id:null,data:null,stamp:null,loading:null,error:null,local:null,pend:{},ver:{},timers:{}};
// The screen-only state of the open character (reset when another character opens).
export const W={sel:'',tool:'pen',color:'#ff5a5f',colOpen:false,cmp:false,hot:'',focus:'',zoom:1,
 cand:'head',zoom3d:false,spin:true,wire:false,part:'head',inset:false,tvView:'front',tvAdj:false,regen:'head'};
let hooks={render(){},refresh(){},request(){}};
const ro=()=>lookingBack()||locked();
const job=()=>jobOf(openChar());
const working=kinds=>{const c=openChar();return running(c)&&kinds.includes(job()?.kind);};

function adopt(d,{force=false}={}){
 E.data=d;E.stamp=d.updatedAt;
 const l=E.local||{};
 E.local={
  features:E.pend.features&&!force?l.features:d.features,
  marks:E.pend.marks&&!force?l.marks:structuredClone(d.marks),
  threeView:E.pend.threeView&&!force?l.threeView:{...defaultThreeView(),...d.threeView},
  proportion:E.pend.proportion&&!force?l.proportion:structuredClone(d.proportion)
 };
}
// Fetch when the character changed on the server (its updatedAt moved) or another character opened.
export function need(c){
 if(!c||!has(A.view||c.step))return;
 if(E.id!==c.id){
  Object.assign(E,{id:c.id,data:null,stamp:null,local:null,pend:{},ver:{},error:null});Object.assign(W,{sel:'',hot:'',focus:'',zoom:1,cand:'head',zoom3d:false,part:'head',tvAdj:false,colOpen:false,cmp:false});
  D3.reset();
 }
 if(E.loading||E.stamp&&E.stamp===c.updatedAt&&E.data)return;
 if(Object.values(E.pend).some(Boolean))return;   // our own save is on its way; its answer brings the new state
 const id=c.id;
 E.loading=api.getEarly(id).then(d=>{if(E.id!==id)return;E.error=null;adopt(d);D3.data(d);hooks.render(true);})
  .catch(e=>{if(E.id===id){E.error=e;console.warn('early',e);}}).finally(()=>{E.loading=null;});
}
// Autosave: one field at a time, a short wait after the last change. A newer edit wins over an older answer.
const WAIT={features:600,marks:400,threeView:400,proportion:300};
export function save(field){
 const id=E.id;if(!id||!E.local)return;
 E.pend[field]=true;const v=E.ver[field]=(E.ver[field]||0)+1;
 clearTimeout(E.timers[field]);
 E.timers[field]=setTimeout(()=>send(id,field,v),WAIT[field]);
}
async function send(id,field,v){
 try{
  const d=await api.patchEarly(id,{[field]:E.local[field]});
  if(E.id!==id)return;
  if(E.ver[field]===v){E.pend[field]=false;}
  E.data=d;E.stamp=d.updatedAt;if(field!=='proportion')D3.data(d);
 }catch(e){if(E.id===id&&E.ver[field]===v)E.pend[field]=false;toast('alert',t('toast.error'),e?.message||'',true);hooks.refresh();}
}
// Before a request is made, the inputs it reads must be on the server.
export async function flush(){
 for(const [field,timer] of Object.entries(E.timers))if(E.pend[field]){clearTimeout(timer);await send(E.id,field,E.ver[field]);}
}

/* ---------- 元絵: the source picture ---------- */
const TIPLIST=[['body','全身','Whole body','頭から足先まで入っている','From head to toe'],['face','1人','One character','1人だけが描かれている','Only one character'],['split','重なりが少ない','Little overlap','手足や髪が体に重なりすぎていない','Limbs and hair do not cover the body much'],['image','背景はシンプル','Plain background','背景が単色か、シンプル','A plain or simple background']];
const src=()=>E.data?.source?.url||'';
function wsSource(){
 if(!E.data)return `<div class="k-ws k-source">${box('k-canvas',esc(t('step.source')))}</div>`;
 if(!E.data.source)return `<div class="k-ws k-source"><button class="k-drop" data-c="eSrcPick" ${ro()?'disabled':''}>${I('upload',44)}<b>${esc(L('元絵をここに置く','Drop the picture here'))}</b><span>${esc(L('またはクリックして選ぶ','or click to choose'))}</span></button></div>`;
 const acts=`${tb('eZoom:-','minus',L('縮小','Zoom out'))}<span class="k-zv">${Math.round(W.zoom*100)}%</span>${tb('eZoom:+','plus',L('拡大','Zoom in'))}${tb('eZoom:fit','fit',t('stage.fit'))}${ro()?'':`<i class="k-sep"></i><button class="btn sm" data-c="eSrcPick">${I('upload',15)}${esc(L('差し替える','Replace'))}</button>`}`;
 return `<div class="k-ws k-source">${box('k-canvas',esc(t('step.source')),`<div class="k-checker" data-zoombox><img src="${esc(src())}" alt=""></div>`,acts)}</div>`;
}
function rpSource(){
 if(!E.data?.source)return sec(esc(L('うまくいく元絵','Works well')),`<div class="k-chips">${TIPLIST.map(([i,a,b,d,e])=>`<span class="k-chip" ${tipAttr(L(a,b),L(d,e))}>${I(i,16)}${esc(L(a,b))}</span>`).join('')}</div>`);
 return sec(esc(L('残したい特徴','Features to keep')),`<textarea class="ta" data-efeat rows="4" ${ro()?'readonly':''} placeholder="${esc(L('例：左右で目の色が違う','e.g. the eyes have different colours'))}" ${tipAttr(L('残したい特徴','Features to keep'),L('画像制作の依頼文に入ります','Goes into the image request'))}>${esc(E.local?.features||'')}</textarea>`);
}
const ftSource=()=>E.data?.source?reqBtn('images'):`<button class="ask" data-c="eSrcPick">${I('upload')}<span>${esc(t('source.choose'))}</span></button>`;
function chooseImage(fn){const i=document.createElement('input');i.type='file';i.accept='image/png,image/jpeg,image/webp';i.onchange=()=>{const f=i.files?.[0];if(f)fn(f);};i.click();}
async function uploadSource(file){
 const c=openChar();if(!c||ro())return;
 if(!/^image\/(png|jpeg|webp)$/.test(file.type)){toast('alert',L('PNG・JPEG・WebP の画像を選んでください','Choose a PNG, JPEG or WebP picture'),'',true);return;}
 try{await flush();const d=await api.putSource(c.id,file);adopt(d);W.zoom=1;toast('image',L('元絵を読み込みました','Picture loaded'),L('画像制作を依頼すると、エージェントが8枚の画像を描きます','Request the images to have the agent draw 8 views'));hooks.render(true);hooks.refresh();}
 catch(e){toast('alert',t('toast.error'),e?.message||'',true);}
}

/* ---------- 画像: the sheet, one image large to mark, numbered notes on the right ---------- */
const NAME={'head-front':['頭・正面','Head front'],'head-left':['頭・左','Head left'],'head-right':['頭・右','Head right'],'head-back':['頭・背面','Head back'],'body-front':['体・正面','Body front'],'body-left':['体・左','Body left'],'body-right':['体・右','Body right'],'body-back':['体・背面','Body back'],source:['元絵','Source']};
const SHORT={front:['正面','Front'],left:['左','Left'],right:['右','Right'],back:['背面','Back']};
const imgName=k=>L(...NAME[k]),NAV=['source',...IMAGE_KEYS];
const TOOLS=[['select','pointer','選ぶ','Select'],['pen','pencil','ペンで描く','Pen'],['ring','ring','丸で囲む','Circle'],['arrow','arrow','矢印','Arrow'],['pin','pin','コメントを置く','Comment'],['erase','eraser','印を消す','Erase']];
const COLORS=['#ff5a5f','#ff9f1c','#3d8bfd'];
const TYPE={pen:['ペン','Pen'],ring:['囲み','Circle'],arrow:['矢印','Arrow'],pin:['コメント','Comment'],whole:['丸ごと作り直す','Redo the whole image']};
const imgSrc=k=>k==='source'?src():E.data?.images?.[k]?.url||'';
const nat={};
const aspect=k=>{const d=k==='source'?E.data?.source:E.data?.images?.[k];return d?.width&&d?.height?d.width/d.height:nat[k]||.8;};
const notes=()=>E.local?.marks?.items||[];
const numOf=id=>notes().findIndex(n=>n.id===id)+1;
export function markSVG(m,num,hot){
 const [a,b=a]=m.points.length?m.points:[[0,0]],c=m.color,sw=9;let s='';
 if(m.type==='pen')s=`<polyline points="${m.points.map(q=>q.join(',')).join(' ')}" fill="none" stroke="${c}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`;
 if(m.type==='ring')s=`<ellipse cx="${(a[0]+b[0])/2}" cy="${(a[1]+b[1])/2}" rx="${Math.abs(b[0]-a[0])/2}" ry="${Math.abs(b[1]-a[1])/2}" fill="none" stroke="${c}" stroke-width="${sw}"/>`;
 if(m.type==='arrow'){const g=Math.atan2(b[1]-a[1],b[0]-a[0]),h=d=>[b[0]-34*Math.cos(g+d),b[1]-34*Math.sin(g+d)];s=`<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${c}" stroke-width="${sw}" stroke-linecap="round"/><polygon points="${b.join(',')} ${h(.45).join(',')} ${h(-.45).join(',')}" fill="${c}"/>`;}
 const at=m.type==='ring'?[Math.min(a[0],b[0]),Math.min(a[1],b[1])]:a,r=m.type==='pin'?28:22;
 const badge=num<1?'':`<circle cx="${at[0]}" cy="${at[1]}" r="${r}" fill="${c}" stroke="#fff" stroke-width="4"/><text x="${at[0]}" y="${at[1]}" dy=".36em" text-anchor="middle" font-size="${Math.round(r*1.1)}" font-weight="800" font-family="system-ui,sans-serif" fill="#fff">${num}</text>`;
 return `<g class="k-mk ${hot?'hot':''}" data-mark="${m.id||''}">${s}${badge}</g>`;
}
const marksOn=k=>notes().filter(n=>n.key===k&&n.type!=='whole');
const viewH=k=>Math.round(1000/aspect(k));
function overlay(k){const ms=marksOn(k);if(!ms.length)return '';return `<svg viewBox="0 0 1000 ${viewH(k)}" preserveAspectRatio="xMidYMid meet">${ms.map(m=>markSVG(m,numOf(m.id),false)).join('')}</svg>`;}
function addNote(m){const l=E.local.marks,n={id:`n${++l.seq}`,key:W.sel,note:'',...m};l.items.push(n);W.focus=n.id;marksChanged();}
function toggleWhole(k){const l=E.local.marks,i=l.items.findIndex(n=>n.key===k&&n.type==='whole');if(i>=0)l.items.splice(i,1);else{const n={id:`n${++l.seq}`,key:k,type:'whole',color:'#ff8a4c',points:[],note:''};l.items.push(n);W.focus=n.id;}marksChanged();}
function marksChanged(){save('marks');overlays();}
function bigImg(){
 const k=W.sel,isSrc=k==='source',r=ro(),ar=aspect(k),H=viewH(k),whole=notes().some(n=>n.key===k&&n.type==='whole');
 const tools=isSrc||r?'':`${TOOLS.map(([id,i,a,b])=>tb(`eTool:${id}`,i,L(a,b),W.tool===id)).join('')}<span class="k-colw"><button class="k-sw on" data-c="eColOpen" style="--c:${W.color}" aria-label="${esc(L('印の色','Mark colour'))}" ${tipAttr(L('印の色','Mark colour'))}></button>${W.colOpen?`<span class="k-colpop">${COLORS.map(c=>`<button class="k-sw ${W.color===c?'on':''}" data-c="eColor:${c}" style="--c:${c}" aria-label="${c}"></button>`).join('')}</span>`:''}</span><i class="k-sep"></i>`;
 const acts=isSrc?'':`${tools}${tb('eCmp','split',L('元絵と並べる','Side by side with the source'),W.cmp)}${r?'':tb(`eWhole:${k}`,'refresh',L('丸ごと作り直す','Redo the whole image'),whole)}`;
 const i=NAV.indexOf(k);
 return box('k-canvas',esc(imgName(k)),`<div class="k-stage"><button class="k-ret" data-c="eBack" ${tipAttr(L('一覧に戻る','Back to all images'))}>${I('ret',17)}${esc(L('戻る','Back'))}</button>
  ${W.cmp&&!isSrc?`<figure class="k-ref"><img src="${esc(src())}" alt=""><span class="k-cap">${esc(imgName('source'))}</span></figure>`:''}
  <div class="k-artbox"><div class="k-art" data-ar="${ar}"><img src="${esc(imgSrc(k))}" alt="" draggable="false"><svg class="k-svg tool-${isSrc||r?'none':W.tool}" viewBox="0 0 1000 ${H}">${marksOn(k).map(m=>markSVG(m,numOf(m.id),W.hot===m.id)).join('')}<g class="k-draft"></g></svg></div></div>
  <button class="k-navb l" data-c="eNav:-1" aria-label="${esc(L('前の画像','Previous image'))}">${I('back',18)}</button><button class="k-navb r" data-c="eNav:1" aria-label="${esc(L('次の画像','Next image'))}">${I('chev',18)}</button><span class="k-icap">${esc(imgName(k))}<em>${i+1} / ${NAV.length}</em></span></div>`,acts);
}
function wsImages(){
 const d=E.data,any=d&&IMAGE_KEYS.some(k=>d.images[k]);
 if(W.sel&&any&&(W.sel==='source'||d.images[W.sel]))return `<div class="k-ws k-img">${bigImg()}</div>`;
 const shim=working(['images','image-fix'])?'shim':'';
 const fig=k=>{
  if(!d?.images[k])return `<i class="k-gf ghost ${shim}"></i>`;
  const n=marksOn(k).length,whole=notes().some(x=>x.key===k&&x.type==='whole');
  return `<button class="k-gf" data-c="eBig:${k}" ${tipAttr(imgName(k),L('押すと大きくして、印を付けられます','Click to enlarge and mark it'))}><img src="${esc(imgSrc(k))}" alt="">${overlay(k)}<span class="k-cap">${esc(L(...SHORT[k.split('-')[1]]))}</span>${n?`<b class="k-cnt">${n}</b>`:''}${whole?`<i class="k-whole">${I('refresh',10)}${esc(L('丸ごと','Whole'))}</i>`:''}</button>`;
 };
 const source=d?.source?`<button class="k-srcfig" data-c="eBig:source" ${tipAttr(imgName('source'),L('大きく表示します','Shows it large'))}><img src="${esc(src())}" alt=""><span class="k-cap">${esc(imgName('source'))}</span></button>`:`<i class="k-srcfig ghost"></i>`;
 return `<div class="k-ws k-img">${box('k-sheetp',esc(t('step.images')),`<div class="k-sheet">${source}<div class="k-g8"><span>${esc(L('頭','Head'))}</span>${IMAGE_KEYS.slice(0,4).map(fig).join('')}<span>${esc(L('体','Body'))}</span>${IMAGE_KEYS.slice(4).map(fig).join('')}</div></div>`)}</div>`;
}
function rpImages(){
 const r=ro(),ns=notes();
 const list=ns.length?`<div class="k-notes">${ns.map((m,i)=>`<div class="k-note ${W.hot===m.id?'hot':''}" data-ehov="${m.id}"><div class="k-nh"><span class="k-num" style="background:${m.color}">${i+1}</span><button class="k-nimg" data-c="eBig:${m.key}"><img src="${esc(imgSrc(m.key))}" alt=""><span><b>${esc(imgName(m.key))}</b> <span>${esc(L(...TYPE[m.type]))}</span></span></button>${r?'':`<button class="ib sm" data-c="eDelNote:${m.id}" aria-label="${esc(L('この印を消す','Remove this mark'))}">${I('x',14)}</button>`}</div><textarea class="ta" data-enote="${m.id}" rows="2" ${r?'readonly':''} placeholder="${esc(L('修正内容を入力してください','Describe the fix'))}">${esc(m.note)}</textarea></div>`).join('')}</div>`
  :`<div class="k-empty" ${tipAttr(L('画像に印を付ける','Mark an image'),L('画像を押して大きくし、印を付けると、番号つきの入力欄がここに増えます','Open an image and mark it; each mark adds a numbered field here'))}><span class="k-eico">${I('markup',34)}</span><span>${esc(L('直したいところがあれば、画像に印を付けます','Mark the images where you want fixes'))}</span></div>`;
 return sec(`${esc(L('修正内容','Fixes'))}${ns.length?`<em>${ns.length}</em>`:''}`,list);
}
function ftImages(){
 const n=notes().length,all=IMAGE_KEYS.every(k=>E.data?.images[k]);
 if(n)return reqBtn('image-fix',{label:`${t('kind.image-fix')}（${n}${L('件','')}）`})+`<button class="btn sm wide" data-c="eClearNotes">${I('eraser',15)}${esc(L('印をすべて消す','Clear all marks'))}</button>`;
 return reqBtn('models',{off:!all,tip:all?'':L('8枚の画像がそろうと押せます','Available once all 8 images exist')});
}
// The marked pictures for the agent (work/marks/<key>.png): the image with its marks and numbers, drawn here.
const sent={};let overlayTimer=0;
function overlays(){clearTimeout(overlayTimer);const id=E.id;overlayTimer=setTimeout(()=>drawOverlays(id),900);}
async function drawOverlays(id){
 for(const k of IMAGE_KEYS){
  if(E.id!==id)return;
  const ms=marksOn(k),sig=JSON.stringify([imgSrc(k),ms.map(m=>[m.id,m.points,m.color,numOf(m.id)])]);
  if(sent[id+k]===sig)continue;
  try{
   if(!ms.length){if(sent[id+k]!==undefined)await api.putOverlay(id,k,new Blob([]));sent[id+k]=sig;continue;}
   const img=await loadImage(imgSrc(k)),w=img.naturalWidth,h=img.naturalHeight,cv=document.createElement('canvas');cv.width=w;cv.height=h;
   const g=cv.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,w,h);g.drawImage(img,0,0);   // transparent pictures on white, as the agent sees them
   const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 1000 ${viewH(k)}" preserveAspectRatio="none">${ms.map(m=>markSVG(m,numOf(m.id),false)).join('')}</svg>`;
   const url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));
   try{g.drawImage(await loadImage(url),0,0,w,h);}finally{URL.revokeObjectURL(url);}
   const png=await new Promise(r=>cv.toBlob(r,'image/png'));await api.putOverlay(id,k,png);sent[id+k]=sig;
  }catch(e){console.warn('overlay',k,e);}
 }
}
const loadImage=url=>new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=url;});

/* ---------- the shell's hooks ---------- */
export function ws(view){
 const c=openChar();need(c);
 if(view==='source')return wsSource();
 if(view==='images')return wsImages();
 return D3.ws(view);
}
// The right panel of a step: {before (the column above the panel), body, foot}.
export function panel(view){
 if(view==='source')return {body:rpSource(),foot:ftSource()};
 if(view==='images')return {body:rpImages(),foot:ftImages()};
 return D3.panel(view);
}
export const over=()=>D3.over(A.view||openChar()?.step);
export const modal=m=>D3.modal(m);

export const ACT={
 eSrcPick:()=>{if(ro())return false;chooseImage(uploadSource);return false;},
 eZoom:x=>{W.zoom=x==='fit'?1:Math.max(.5,Math.min(4,W.zoom*(x==='+'?1.25:.8)));},
 eBig:x=>{W.sel=x;W.colOpen=false;},
 eBack:()=>{W.sel='';},
 eNav:x=>{const avail=NAV.filter(k=>k==='source'?E.data?.source:E.data?.images[k]);W.sel=avail[(avail.indexOf(W.sel)+ +x+avail.length)%avail.length]||'';},
 eTool:x=>{W.tool=x;},
 eColor:x=>{W.color=x;W.colOpen=false;},
 eColOpen:()=>{W.colOpen=!W.colOpen;},
 eCmp:()=>{W.cmp=!W.cmp;},
 eWhole:x=>{if(ro())return false;toggleWhole(x);},
 eDelNote:x=>{if(ro())return false;E.local.marks.items=notes().filter(n=>n.id!==x);marksChanged();},
 eClearNotes:()=>{if(ro())return false;E.local.marks.items=[];marksChanged();},
 ...D3.ACT
};

export function after(){
 const box=document.querySelector('#under .k-artbox'),art=box?.querySelector('.k-art');
 if(art){const ar=+art.dataset.ar,wd=Math.min(box.clientWidth,box.clientHeight*ar);art.style.width=`${wd}px`;art.style.height=`${wd/ar}px`;}
 const zb=document.querySelector('#under [data-zoombox]'),zi=zb?.querySelector('img');
 if(zi)zi.style.height=`${Math.round((zb.clientHeight-28)*W.zoom)}px`;
 if(W.focus){document.querySelector(`[data-enote="${W.focus}"]`)?.focus();W.focus='';}
 // Pictures without recorded sizes learn them once loaded.
 for(const img of document.querySelectorAll('#under .k-gf img,#under .k-art img'))if(!img.complete)img.addEventListener('load',()=>{const k=img.closest('[data-c^="eBig:"]')?.dataset.c.slice(5);if(k&&!nat[k]){nat[k]=img.naturalWidth/img.naturalHeight;hooks.render(true);}},{once:true});
 D3.after();
}
export const frame=dt=>D3.frame(dt);

/* ---------- events ---------- */
const mine=()=>A.screen==='char'&&openChar()&&!openChar().finished&&has(A.view||openChar().step);
function onInput(e){
 const el=e.target,d=el.dataset||{};if(!mine()||!E.local)return;
 if(d.efeat!==undefined){if(ro())return;E.local.features=el.value;save('features');return;}
 if(d.enote!==undefined){if(ro())return;const n=notes().find(q=>q.id===d.enote);if(n){n.note=el.value;save('marks');}return;}
 D3.input(el);
}
let draft=null;
const svgPt=(svg,e)=>{const r=svg.getBoundingClientRect(),vb=svg.viewBox.baseVal;return [Math.round((e.clientX-r.left)/r.width*vb.width),Math.round((e.clientY-r.top)/r.height*vb.height)];};
function onDown(e){
 const svg=e.target.closest?.('#under .k-svg');if(!svg||e.button!==0||!mine()||A.view!=='images'||ro()||!E.local)return;
 const k=W.sel;if(!k||k==='source')return;
 const g=e.target.closest('[data-mark]');
 if(W.tool==='erase'){if(g){E.local.marks.items=notes().filter(n=>n.id!==g.dataset.mark);marksChanged();hooks.render(true);}return;}
 if(W.tool==='select'){if(g){W.focus=g.dataset.mark;hooks.render(true);}return;}
 const p=svgPt(svg,e);
 if(W.tool==='pin'){addNote({type:'pin',color:W.color,points:[p]});hooks.render(true);return;}
 draft={type:W.tool,color:W.color,points:[p,p],svg};svg.setPointerCapture(e.pointerId);e.preventDefault();
}
function onMove(e){
 if(!draft)return;const p=svgPt(draft.svg,e);
 if(draft.type==='pen'){const q=draft.points[draft.points.length-1];if(Math.hypot(p[0]-q[0],p[1]-q[1])>5)draft.points.push(p);}else draft.points[1]=p;
 draft.svg.querySelector('.k-draft').innerHTML=markSVG(draft,0,false);
}
function onUp(){
 if(!draft)return;const m=draft;draft=null;const [a,b]=m.points;
 if(m.type==='pen'?m.points.length>2:Math.hypot(b[0]-a[0],b[1]-a[1])>18)addNote({type:m.type,color:m.color,points:m.type==='pen'?m.points:[a,b]});
 hooks.render(true);
}
// A note and its mark light up together.
function onOver(e){
 const el=e.target.closest?.('[data-ehov]');if(!el||!mine())return;const id=el.dataset.ehov;
 if(W.hot!==id){W.hot=id;document.querySelectorAll('#under .k-mk').forEach(g=>g.classList.toggle('hot',g.dataset.mark===id));document.querySelectorAll('#under .k-note').forEach(x=>x.classList.toggle('hot',x===el));}
}
function onOut(e){
 const el=e.target.closest?.('[data-ehov]');if(!el||el.contains(e.relatedTarget))return;
 W.hot='';document.querySelectorAll('#under .k-mk.hot,#under .k-note.hot').forEach(x=>x.classList.remove('hot'));
}
function onKey(e){
 if(e.key!=='Escape'||A.modal||A.menu||!mine())return;
 if(W.zoom3d){W.zoom3d=false;hooks.render(true);return;}
 if(W.tvAdj&&(A.view||openChar().step)==='proportion'){W.tvAdj=false;hooks.render(true);return;}
 if(W.sel){W.sel='';hooks.render(true);}
}
// A picture dropped on the drop zone (or anywhere on the source step without one).
function onDrop(e){
 if(!mine()||A.view!=='source'&&openChar().step!=='source')return;
 const f=[...e.dataTransfer?.files||[]][0];if(!f)return;e.preventDefault();
 if(E.data?.source&&!document.querySelector('#under .k-source'))return;
 uploadSource(f);
}

export function attach(h){
 hooks={...hooks,...h};D3.attach({...hooks,W,E,save,ro,working,L});
 document.addEventListener('input',onInput);
 document.addEventListener('pointerdown',onDown);document.addEventListener('pointermove',onMove);document.addEventListener('pointerup',onUp);
 document.addEventListener('pointerover',onOver);document.addEventListener('pointerout',onOut);
 document.addEventListener('keydown',onKey);
 document.addEventListener('dragover',e=>{if(mine()&&e.target.closest?.('.k-drop,.k-source'))e.preventDefault();});
 document.addEventListener('drop',onDrop);
 // The requests read what the steps saved: send pending edits first.
 for(const kind of ['images','image-fix','models','materials','rig']){const prev=requestInput[kind];requestInput[kind]=async c=>{await flush();return prev?await prev(c):{};};}
 requestInput.regenerate=async()=>({part:W.regen});
}
