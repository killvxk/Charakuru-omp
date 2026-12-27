// ⑤ The 3D of the early steps, on the shared stage:
// - メッシュ確認 (step id candidates): one head and one body (the mock's eight turntables cut to two), shown as a plain
//   grey solid to find mesh faults (an older candidate's texture is not shown), both sides of the faces, slow turn and
//   face front, the right-column view with the wireframe over the solid and the enlarged view, the model's numbers;
// - 頭身: the assembled head, hair and body placed by project.json placements (as 1.1.x and the rig export read them),
//   in MToon like the VRM, the part gizmo (the head on its seat, the body from its feet, no upper limits), the height
//   ruler, front and side orthographic views, and the three-view guides kept behind the model, shown in the free view
//   only while it is orthographic (an axis of the view gizmo was pressed).
// From the mock (redesign/charakuru.mjs wsPick/wsFit, stage-plus.mjs rulers, part-gizmo.mjs); models are read with the
// app's own FBX reader (public/models.mjs), the same normalization and placement maths as 1.1.x and Blender.
import * as THREE from 'three';
import {t} from '../i18n.mjs';
import {I,esc,tipAttr,panel as box,viewport,sec,tb,showTip,hideTip} from '../ui.mjs';
import {A,openChar,busyOther,nameOf} from '../state.mjs';
import {reqBtn} from '../screens.mjs';
import {lens} from '../three/stage.mjs';
import {PartGizmo} from '../three/part-gizmo.mjs';
import {parseModel,orient,applyPlacement,disposeModel} from '../../models.mjs';
import {mtoonMaterial} from '../../mtoon-materials.mjs';
import {characterRows} from '../../image-background.mjs';
import {toPlacements,clampPart,defaultThreeView} from './early-data.mjs';

let H=null,stage=null,views=null,gizmo=null;
const LAYER={front:5,side:6};
// Everything loaded for the open character.
const M={cand:{head:null,body:null},fit:null,tv:{},loading:new Set(),bad:new Set()};
const P=()=>H.E.local?.proportion;
const ro=()=>H.ro();
const L=(a,b)=>H.L(a,b);

/* ---------- loading ---------- */
const fetchBytes=async url=>{const r=await fetch(url);if(!r.ok)throw Error(`HTTP ${r.status}`);return new Uint8Array(await r.arrayBuffer());};
// One model file as 1.1.x shows it: normalization, then the recorded source orientation.
async function loadModel(d){
 const files=new Map();await Promise.all((d.resources||[]).map(async r=>files.set(r.path,await fetchBytes(r.url))));
 const root=await parseModel(await fetchBytes(d.url),{path:d.path,resources:d.resources||[],files});
 const n=d.normalization||{scale:1,offset:[0,0,0]},normal=new THREE.Group();normal.scale.setScalar(n.scale);normal.position.fromArray(n.offset);normal.add(orient(root,d.orientation));
 return normal;
}
// The materials and textures a model no longer uses (all, or those not kept by the new materials).
function freeMaterials(old,keep=[]){
 const used=new Set(keep.flatMap(m=>Object.values(m).filter(v=>v?.isTexture))),tex=new Set();
 for(const m of old){for(const v of Object.values(m))if(v?.isTexture&&!used.has(v))tex.add(v);m.dispose();}
 for(const t of tex){t.source?.data?.close?.();t.dispose();}
}
const matsOf=m=>(Array.isArray(m.material)?m.material:[m.material]).filter(Boolean);
// メッシュ確認: the shape alone, in one neutral grey for the whole candidate. Pushed back a little in depth so the
// wireframe drawn over it stays visible.
function makeSolid(o){
 const solid=new THREE.MeshStandardMaterial({color:0xc4c7cd,roughness:.78,metalness:0,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1});
 const old=new Set();o.traverse(m=>{if(!m.isMesh||m.userData.wire)return;matsOf(m).forEach(x=>old.add(x));m.material=solid;});
 freeMaterials(old);
}
// Every other step shows the model in MToon, as the VRM will look (base colour map, alpha mode and sides kept).
function makeToon(o){
 const made=new Map();
 o.traverse(m=>{if(!m.isMesh)return;const conv=x=>{if(!x||x.isMToonMaterial)return x;if(!made.has(x))made.set(x,mtoonMaterial(x));return made.get(x);};m.material=Array.isArray(m.material)?m.material.map(conv):conv(m.material);});
 freeMaterials([...made.keys()],[...made.values()]);
}
const stats=o=>{let v=0,tr=0;const mats=new Set();o.traverse(m=>{if(!m.isMesh||m.userData.wire)return;const g=m.geometry;v+=g.attributes.position.count;tr+=(g.index?g.index.count:g.attributes.position.count)/3;(Array.isArray(m.material)?m.material:[m.material]).forEach(x=>mats.add(x));});return {v,t:Math.round(tr),m:mats.size};};
function drop(o){if(!o)return;stage?.scene.remove(o);try{disposeModel(o);}catch{}}
export function reset(){
 for(const k of ['head','body']){drop(M.cand[k]?.obj);M.cand[k]=null;}
 drop(M.fit?.root);M.fit=null;
 for(const v of Object.values(M.tv)){if(v.mesh){stage?.scene.remove(v.mesh);v.mesh.geometry.dispose();v.mesh.material.map?.dispose();v.mesh.material.dispose();}}
 M.tv={};M.loading.clear();focusKey='';
}
async function track(key,fn){
 if(M.loading.has(key)||M.bad.has(key))return;M.loading.add(key);
 try{await fn();}catch(e){console.warn('model',key,e);M.bad.add(key);}finally{M.loading.delete(key);H.render(true);}
}
// New data from the server: load what changed.
export function data(d){
 if(!stage)return;const id=H.E.id;
 for(const k of ['head','body']){
  const c=d.candidates?.[k],key=c?.path||'';
  if((M.cand[k]?.key||'')===key)continue;
  if(!key){drop(M.cand[k]?.obj);M.cand[k]=null;continue;}
  track('cand:'+key,async()=>{
   const normal=await loadModel(c);if(H.E.id!==id){disposeModel(normal);return;}
   const obj=new THREE.Group();obj.add(normal);obj.updateMatrixWorld(true);
   // Standing on the floor at the middle, as the turntables frame it.
   const b=new THREE.Box3().setFromObject(obj),s=b.getSize(new THREE.Vector3()),ct=b.getCenter(new THREE.Vector3());
   normal.position.sub(new THREE.Vector3(ct.x,b.min.y,ct.z));obj.visible=false;obj.userData.size=s;
   const st=stats(obj);makeSolid(obj);   // the numbers are the file's (its own materials), the look is the solid
   drop(M.cand[k]?.obj);M.cand[k]={key,obj,stats:st,size:s};stage.scene.add(obj);focusKey='';
  });
 }
 const parts=d.assembled||[],pkey=parts.map(p=>p.path).join('|');
 if((M.fit?.key||'')!==pkey){
  if(!pkey){drop(M.fit?.root);M.fit=null;}
  else track('fit:'+pkey,async()=>{
   const root=new THREE.Group(),groups={};
   for(const p of parts){const g=new THREE.Group();g.name=p.role;g.userData.role=p.role;g.add(await loadModel(p));groups[p.role]=g;root.add(g);}
   if(H.E.id!==id){disposeModel(root);return;}
   makeToon(root);
   root.visible=false;drop(M.fit?.root);M.fit={key:pkey,root,groups,rest:null};stage.scene.add(root);place();M.fit.rest=measureRest();focusKey='';
  });
 }
 for(const [view,v] of Object.entries(d.threeViews||{})){
  if(M.tv[view]?.url===v.url)continue;
  const entry=M.tv[view]={url:v.url,mesh:null,frame:{top:0,bottom:1},aspect:1};
  new THREE.TextureLoader().load(v.url,tex=>{
   if(M.tv[view]!==entry){tex.dispose();return;}
   tex.colorSpace=THREE.SRGBColorSpace;const img=tex.image;entry.aspect=img.width/img.height;
   try{const cv=document.createElement('canvas'),k=Math.min(1,512/Math.max(img.width,img.height));cv.width=Math.max(1,Math.round(img.width*k));cv.height=Math.max(1,Math.round(img.height*k));const g=cv.getContext('2d',{willReadFrequently:true});g.drawImage(img,0,0,cv.width,cv.height);const rows=characterRows(g.getImageData(0,0,cv.width,cv.height).data,cv.width,cv.height);if(rows)entry.frame={top:rows.top/cv.height,bottom:rows.bottom/cv.height};}catch(e){console.warn('three view frame',e);}
   const mesh=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({map:tex,transparent:true,opacity:.4,depthWrite:false,side:THREE.DoubleSide,toneMapped:false}));
   mesh.renderOrder=-1;mesh.visible=false;entry.mesh=mesh;stage.scene.add(mesh);
  });
 }
}

/* ---------- 頭身: placements, measurements, ruler ---------- */
const ROLE_KEY={body:'body',head_neutral:'head',hair:'hair'};
function place(){
 if(!M.fit||!P())return;
 const pl=toPlacements(P(),H.E.data?.placements||{});
 for(const [role,g] of Object.entries(M.fit.groups))applyPlacement(g,pl[ROLE_KEY[role]]||pl.head);
 M.fit.root.updateMatrixWorld(true);M.fit.box=null;rulerKey='';
}
const fitBox=()=>{if(!M.fit)return null;if(!M.fit.box){const v=M.fit.root.visible;M.fit.root.visible=true;M.fit.box=new THREE.Box3().setFromObject(M.fit.root);M.fit.root.visible=v;}return M.fit.box;};
const headGroups=()=>['head_neutral','hair'].map(r=>M.fit?.groups[r]).filter(Boolean);
function headBox(){const b=new THREE.Box3();for(const g of headGroups())b.expandByObject(g);return b;}
// Shoulder width and inseam of the body, read once from its vertices in the body's own (unplaced) space.
function measureRest(){
 const g=M.fit?.groups.body;if(!g)return null;g.updateMatrixWorld(true);
 const inv=g.matrixWorld.clone().invert(),pts=[],v=new THREE.Vector3(),scale=1/(P()?.bodyScale||1);
 g.traverse(m=>{if(!m.isMesh)return;const pos=m.geometry.attributes.position,step=Math.max(1,Math.floor(pos.count/40000)),mw=new THREE.Matrix4().multiplyMatrices(inv,m.matrixWorld);for(let i=0;i<pos.count;i+=step){v.fromBufferAttribute(pos,i).applyMatrix4(mw);pts.push(v.x,v.y);}});
 if(!pts.length)return null;
 let lo=Infinity,hi=-Infinity;for(let i=1;i<pts.length;i+=2){lo=Math.min(lo,pts[i]);hi=Math.max(hi,pts[i]);}
 const h=hi-lo,N=100,minX=new Array(N).fill(Infinity),maxX=new Array(N).fill(-Infinity),mid=new Array(N).fill(0);
 for(let i=0;i<pts.length;i+=2){const s=Math.min(N-1,Math.floor((pts[i+1]-lo)/h*N));minX[s]=Math.min(minX[s],pts[i]);maxX[s]=Math.max(maxX[s],pts[i]);if(Math.abs(pts[i])<h*.012)mid[s]++;}
 const w=s=>maxX[s]>minX[s]?maxX[s]-minX[s]:0;
 // The crotch: going up from the feet, the first slice with geometry at the middle (or the hem of a skirt).
 let leg=0;for(let s=3;s<60;s++)if(mid[s]>0){leg=s/N*h;break;}
 // The shoulders: just under the arms of the T-pose (the lowest wide slice in the upper body).
 let wide=0;for(let s=50;s<N;s++)wide=Math.max(wide,w(s));
 let arms=-1;for(let s=50;s<N;s++)if(w(s)>wide*.6){arms=s;break;}
 const sh=arms>3?w(arms-3):wide*.25;
 return {sh:sh*(1/scale)*scale,leg,lo};
}
function dims(){
 const p=P(),b=fitBox();if(!p||!b||b.isEmpty())return null;
 const hb=headBox();
 return {h:b.max.y-p.bodyOff.y,head:hb.isEmpty()?0:hb.max.y-hb.min.y,sh:(M.fit.rest?.sh||0)*p.bodyScale,leg:(M.fit.rest?.leg||0)*p.bodyScale};
}
const cm=v=>`${(v*100).toFixed(1)} cm`;
// The height ruler (stage-plus.mjs): one beside the character facing the front, one facing the side.
let rulers=null,rulerKey='';
function setRuler(on,height){
 if(!rulers){rulers=[{g:new THREE.Group(),layer:LAYER.front,key:''},{g:new THREE.Group(),layer:LAYER.side,key:''}];rulers.forEach(r=>{r.g.visible=false;stage.scene.add(r.g);});}
 for(const r of rulers){r.g.visible=on;if(!on)continue;const key=`${height.toFixed(4)}:${stage.dark}`;if(key===r.key)continue;r.key=key;buildRuler(r,height);}
}
let rod=null;
function buildRuler(r,height){
 const g=r.g;g.children.slice().forEach(c=>{c.material.map?.dispose();c.material.dispose();g.remove(c);});
 const rad=height*.0016,tick=height*.025,mat=new THREE.MeshBasicMaterial({color:0x70d1d4,toneMapped:false});rod??=new THREE.CylinderGeometry(1,1,1,8);
 const bar=(x,y,len,flat)=>{const m=new THREE.Mesh(rod,mat);m.scale.set(rad,len,rad);m.position.set(x,y,0);if(flat)m.rotation.z=Math.PI/2;m.layers.set(r.layer);g.add(m);};
 bar(0,height/2,height);bar(0,0,tick*1.5,true);bar(0,height,tick*1.5,true);
 const step=height>1.2?.1:.05;
 for(let i=0;i*step<=height+1e-6;i++){
  const v=i*step,major=i%5===0;bar(-tick*(major?.5:.25),v,tick*(major?1:.5),true);
  if(!major)continue;
  const cv=document.createElement('canvas');cv.width=256;cv.height=96;const c=cv.getContext('2d');
  c.font='600 64px Inter,sans-serif';c.textAlign='right';c.textBaseline='middle';c.lineJoin='round';c.lineWidth=10;
  c.strokeStyle=stage.dark?'#141725':'#ffffff';c.fillStyle=stage.dark?'#bff0f1':'#1d7f86';const txt=(v*100).toFixed(0);c.strokeText(txt,248,48);c.fillText(txt,248,48);
  const tex=new THREE.CanvasTexture(cv);tex.colorSpace=THREE.SRGBColorSpace;
  const lab=new THREE.Mesh(new THREE.PlaneGeometry(height*.075,height*.028),new THREE.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,toneMapped:false,side:THREE.DoubleSide}));
  lab.position.set(-tick*1.2-height*.0375,v,0);lab.layers.set(r.layer);g.add(lab);
 }
}
// The front ruler on the character's right-hand side of the front view; the side one in front of it, read from the
// character's right (the side view looks at the character's right side, like the side guide).
function placeRulers(b,foot){
 if(!rulers)return;const gap=Math.max(.06,(b.max.y-foot)*.06);
 const [f,s]=rulers;f.g.position.set(b.min.x-gap,foot,(b.min.z+b.max.z)/2);f.g.rotation.y=0;
 s.g.position.set((b.min.x+b.max.x)/2,foot,b.max.z+gap);s.g.rotation.y=-Math.PI/2;
}
// The three-view guide for a camera: the picture of the side the camera looks at, always beyond the model.
const TV=()=>({...defaultThreeView(),...(H.E.local?.threeView||{})});
const hideGuides=()=>{for(const v of Object.values(M.tv))if(v.mesh)v.mesh.visible=false;};
// The free view shows the guides only while it is orthographic (after an axis of the view gizmo); orbiting hides them.
// The front and side views are always orthographic and always have theirs.
const mainGuides=()=>{if(stage.isOrtho)placeGuides(stage.camera);else hideGuides();};
function placeGuides(cam){
 hideGuides();
 const tv=TV(),b=fitBox();if(!tv.visible||!b||b.isEmpty()||!M.fit?.root.visible)return;
 const d=cam.getWorldDirection(new THREE.Vector3()),gap=Math.max(.05,(b.max.y-b.min.y)*.05);
 let view,pos,rot,mirror=false;
 if(Math.abs(d.z)>=Math.abs(d.x)){
  if(d.z<0){view='front';pos=new THREE.Vector3(tv.x.front,0,b.min.z-gap);rot=0;}
  else{view='back';pos=new THREE.Vector3(tv.x.front,0,b.max.z+gap);rot=Math.PI;}
 }else if(d.x>0){view='side';pos=new THREE.Vector3(b.max.x+gap,0,tv.x.side);rot=-Math.PI/2;}
 else{view='side';pos=new THREE.Vector3(b.min.x-gap,0,tv.x.side);rot=Math.PI/2;mirror=true;}
 const e=M.tv[view]||(view==='back'?null:M.tv.front);if(!e?.mesh)return;
 const base=tv.base||(b.max.y-(P()?.bodyOff.y||0)),f=e.frame,PH=base*tv.scale/Math.max(.05,f.bottom-f.top),PW=PH*e.aspect;
 const yb=(P()?.bodyOff.y||0)+tv.y-PH*(1-f.bottom);
 e.mesh.position.set(pos.x,yb+PH/2,pos.z);e.mesh.rotation.set(0,rot,0);e.mesh.scale.set(mirror?-PW:PW,PH,1);
 e.mesh.material.opacity=tv.opacity/100;e.mesh.visible=true;
}

/* ---------- the gizmo: the head on its seat, the whole body from its feet (no upper limits) ---------- */
class FitGizmo extends PartGizmo{
 update(){
  const g=this.group,st=this.stage;
  g.visible=this.on&&!!this.part&&!!M.fit?.root.visible;if(!g.visible)return;
  g.position.copy(this.part.anchor());g.scale.setScalar(st.worldPerPixel(g.position)*260);this.ring.quaternion.copy(st.camera.quaternion);
  const hot=this.drag?.key??this.hot;
  for(const p of this.parts)for(const m of p.vis){m.material.opacity=!hot||hot===p.key?.95:.45;m.scale.setScalar(hot===p.key?1.15:1);}
 }
}
function setPart(part,v){
 const p=P();if(!p||ro())return;
 const c=clampPart(part,v,p);if(!c)return;
 if(part==='head'){p.headScale=c.scale;p.headOff=c.off;}else{p.bodyScale=c.scale;p.bodyOff=c.off;}
 place();syncNums();H.save('proportion');
}
const PARTS={
 head:{get:()=>({scale:P().headScale,off:P().headOff}),set:v=>setPart('head',v),anchor:()=>headBox().getCenter(new THREE.Vector3())},
 body:{get:()=>({scale:P().bodyScale,off:P().bodyOff}),set:v=>setPart('body',v),anchor:()=>{const o=P().bodyOff;return new THREE.Vector3(o.x,o.y,o.z);}}};
function syncNums(){
 const p=P();if(!p)return;const body=H.W.part==='body',sc=body?p.bodyScale:p.headScale,off=body?p.bodyOff:p.headOff,d=dims();
 document.querySelectorAll('#under [data-enum]').forEach(inp=>{if(document.activeElement===inp)return;const k=inp.dataset.enum;inp.value=k==='s'?Math.round(sc*100):k==='h'?(d?(d.h*100).toFixed(1):''):(off[k]*100).toFixed(1);});
 if(d)document.querySelectorAll('#under [data-edim]').forEach(el=>{el.textContent=cm(d[el.dataset.edim]);});
}

/* ---------- views ---------- */
let candA=0,candSync=false,focusKey='',hidModel=false;
function soloHooks(show){
 let saved=null;
 return {before(){
  saved={cand:['head','body'].map(k=>M.cand[k]?.obj?.visible),fit:M.fit?.root.visible,ground:stage.ground.visible,gizmo:gizmo?.group.visible};
  for(const k of ['head','body'])if(M.cand[k])M.cand[k].obj.visible=false;
  if(gizmo)gizmo.group.visible=false;show(saved);
 },after(){
  ['head','body'].forEach((k,i)=>{if(M.cand[k])M.cand[k].obj.visible=saved.cand[i];});
  if(M.fit)M.fit.root.visible=saved.fit;stage.ground.visible=saved.ground;if(gizmo)gizmo.group.visible=saved.gizmo;
  if(M.fit&&!stage.views.length)return;mainGuides();
 }};
}
function makeViews(){
 // A candidate on its turntable: framed by its height and widest side; the turntables start a little apart.
 views.addView('ecand',name=>{
  const k=name.split(':')[1],cam=new THREE.PerspectiveCamera(22,1,.01,80);
  return {cam,...soloHooks(()=>{const c=M.cand[k];if(c){c.obj.visible=true;setWire(c.obj,false);}stage.ground.visible=false;if(M.fit)M.fit.root.visible=false;}),
   update(r){
    const c=M.cand[k],s=c?.size||new THREE.Vector3(.5,1,.5),a=r.w/r.h;cam.aspect=a;lens(cam);
    const tv=Math.tan(THREE.MathUtils.degToRad(cam.fov/2)),th=candA+(candSync?0:(k==='body'?.35:0)),d=Math.max(s.y/2/tv,Math.max(s.x,s.z)/2/(tv*a))*1.12,y=s.y/2;
    cam.position.set(Math.sin(th)*d,y+d*.06,Math.cos(th)*d);cam.lookAt(0,y,0);cam.updateProjectionMatrix();
   }};
 });
 // Front and side, orthographic, with their own ruler and guide. The side view looks at the character's right side.
 const flat=side=>name=>{
  const cam=new THREE.OrthographicCamera(-1,1,1,-1,.1,50);cam.layers.enable(side?LAYER.side:LAYER.front);
  const solo=soloHooks(()=>{if(M.fit)M.fit.root.visible=true;placeGuides(cam);});
  return {cam,before:solo.before,after:solo.after,update(r){
   const d=dims(),h=Math.max(.3,d?.h||stage.height||1.6),vh=h*1.12,a=r.w/r.h,foot=P()?.bodyOff.y||0,y=foot+h*.5;
   Object.assign(cam,{left:-vh*a/2,right:vh*a/2,top:vh/2,bottom:-vh/2});
   if(side)cam.position.set(-10,y,0);else cam.position.set(0,y,10);cam.lookAt(0,y,0);cam.updateProjectionMatrix();
  }};
 };
 views.addView('efront',flat(false));views.addView('eside',flat(true));
}
const wireMat=new THREE.LineBasicMaterial({color:0x4b62d6,transparent:true,opacity:.38});
function setWire(o,on){
 if(!o)return;
 if(on&&!o.userData.kWire){o.userData.kWire=true;const ms=[];o.traverse(m=>{if(m.isMesh)ms.push(m);});ms.forEach(m=>{const l=new THREE.LineSegments(new THREE.WireframeGeometry(m.geometry),wireMat);l.userData.wire=true;m.add(l);});}
 if(o.userData.kWire)o.traverse(x=>{if(x.userData.wire)x.visible=on;});
}

/* ---------- the frame ---------- */
export function frame(dt){
 if(!stage)return;
 const c=A.screen==='char'?openChar():null,view=c&&!c.finished?A.view||c.step:null,W=H.W;
 const cand=view==='candidates',fit=view==='proportion';
 if(stage.model){if(cand||fit){if(stage.model.visible){stage.model.visible=false;hidModel=true;}}else if(hidModel){stage.model.visible=true;hidModel=false;}}
 for(const k of ['head','body']){const o=M.cand[k]?.obj;if(!o)continue;o.visible=cand&&W.cand===k;if(o.visible)setWire(o,W.wire);}
 if(M.fit)M.fit.root.visible=fit;
 if(W.spin)candA+=dt*.45;
 if(gizmo){if(gizmo.part!==PARTS[W.part])gizmo.use(PARTS[W.part]);gizmo.setOn(fit&&!!P()&&!!M.fit&&!ro());gizmo.update();}
 const d=fit&&M.fit?dims():null;
 if(rulers||d)setRuler(!!d,d?.h||0);
 if(d){const k=JSON.stringify(P())+stage.dark;if(k!==rulerKey){rulerKey=k;placeRulers(fitBox(),P().bodyOff.y);}
  const tv=TV();if(tv.base==null&&H.E.local&&!ro()){H.E.local.threeView={...tv,base:Math.round(d.h*1e4)/1e4};H.save('threeView');}}
 if(fit)mainGuides();else hideGuides();
 // The main view frames what it shows, once per subject.
 const subject=cand?M.cand[W.cand]:fit?M.fit:null,key=subject?`${view}:${cand?W.cand:''}:${subject.key}:${W.zoom3d}`:'';
 if(cand&&subject)stage.height=Math.max(.05,subject.size.y);
 if(fit&&d)stage.height=Math.max(.3,d.h+(P()?.bodyOff.y||0));
 if(key&&key!==focusKey){focusKey=key;stage.focus('home',0);}
}
export function after(){}

/* ---------- the screens ---------- */
const itg=(c,icon,label,on)=>`<button class="k-itg ${on?'on':''}" data-c="${c}" aria-pressed="${on}" aria-label="${esc(label)}" ${tipAttr(label)}>${I(icon,17)}</button>`;
const fold=(key,title,value,body)=>`<details class="k-fold" data-fold="${key}" ${A.folds[key]?'open':''}><summary><span>${esc(title)}</span>${value?`<b>${value}</b>`:''}${I('chev',15)}</summary><div class="k-fbody">${body}</div></details>`;
const tgl=(c,label,on)=>`<div class="tg ${on?'on':''}" data-c="${c}" role="switch" aria-checked="${on}" tabindex="0"><span>${esc(label)}</span><i></i></div>`;
const partName=k=>k==='head'?L('頭','Head'):L('体','Body');

function wsCandidates(){
 const d=H.E.data,W=H.W,shim=H.working(['models','regenerate'])?'shim':'';
 const cell=k=>{
  const has=!!d?.candidates?.[k],loading=has&&!M.cand[k]&&!M.bad.has('cand:'+d.candidates[k].path);
  if(!has||H.working(['regenerate'])&&H.W.regen===k)return `<i class="k-cell ghost ${shim}"></i>`;
  return `<div class="k-cell ${W.cand===k?'hov on':''}" data-c="eLook:${k}" role="button" tabindex="0"><div class="k-vp" ${W.zoom3d?'':`data-vp="ecand:${k}"`}>${loading?'<span class="spin" style="margin:auto"></span>':''}</div><div class="k-cl">${esc(partName(k))}</div></div>`;
 };
 const name=partName(W.cand),wire=itg('eWire','wire',L('ワイヤーフレーム','Wireframe'),W.wire);
 const z=W.zoom3d?`<div class="k-zoomm"><section class="k-zbox"><header class="k-ph"><span class="k-pt">${esc(name)}</span><span class="k-tools">${wire}<button class="ib sm" data-c="eClose3d" aria-label="${esc(t('common.close'))}">${I('shrink',16)}</button></span></header><div class="k-vp" data-vp="main"></div></section></div>`:'';
 const acts=`${itg('eSpin','rotate',L('ゆっくり回す','Turn slowly'),W.spin)}<button class="k-itg" data-c="eFront" aria-label="${esc(L('正面に戻す','Face front'))}" ${tipAttr(L('正面に戻す','Face front'),L('すべての候補を正面向きに揃えます','Turns every candidate to face front'))}>${I('front',17)}</button>`;
 return `<div class="k-ws k-pick">${box('k-cands',esc(t('title.candidates')),`<div class="k-row4" style="grid-template-columns:repeat(2,minmax(0,1fr))">${['head','body'].map(cell).join('')}</div>`,acts)}${z}</div>`;
}
function candView(){
 const d=H.E.data,W=H.W;if(!d?.candidates?.[W.cand])return '';
 const v=viewport('main',esc(partName(W.cand)),`${itg('eWire','wire',L('ワイヤーフレーム','Wireframe'),W.wire)}${tb('eZ3d','expand',L('大きく見る','Enlarge'))}`,'k-rvp');
 return W.zoom3d?v.replace(' data-vp="main"',''):v;
}
function rpCandidates(){
 const c=M.cand[H.W.cand],s=c?.stats,n=x=>x.toLocaleString(L('ja','en'));
 if(!H.E.data?.candidates)return '';
 return sec(esc(L('モデル情報','Model')),`<div class="kv"><span>${esc(L('頂点','Vertices'))}</span><b>${s?n(s.v):'—'}</b></div><div class="kv"><span>${esc(L('ポリゴン','Triangles'))}</span><b>${s?n(s.t):'—'}</b></div><div class="kv"><span>${esc(L('マテリアル','Materials'))}</span><b>${s?s.m:'—'}</b></div>`);
}
function ftCandidates(){
 const both=!!(H.E.data?.candidates?.head&&H.E.data?.candidates?.body),other=busyOther(openChar());
 const off=!both||!!other,why=other?t('req.busyOther',{name:nameOf(other)}):'';
 const regen=k=>`<button class="btn sm" data-c="eRegen:${k}" ${off?'aria-disabled="true"':''} ${tipAttr(k==='head'?L('頭を作り直す','Remake the head'):L('体を作り直す','Remake the body'),why||L('この部位だけを Tripo で生成し直します','Generates only this part again with Tripo'))}>${I('refresh',15)}${esc(k==='head'?L('頭を作り直す','Remake the head'):L('体を作り直す','Remake the body'))}</button>`;
 return reqBtn('materials',{off:!both,tip:both?L('テクスチャと組み立てをエージェントに依頼します','Asks the agent to texture and assemble it'):L('頭と体がそろうと押せます','Available once the head and the body exist')})+`<div class="row2">${regen('head')}${regen('body')}</div>`;
}

const AX=[['x','左右','Left/right','#ef5b6b'],['z','前後','Front/back','#3fbf74'],['y','上下','Up/down','#4f8cf7']];
function wsProportion(){
 return `<div class="k-ws k-fit">${viewport('main',esc(t('ws.free')),`<span class="k-pt"><em>${esc(L('頭か体を押して選びます','Click the head or body'))}</em></span>`)}<div class="k-col">${viewport('efront',esc(t('ws.front')))}${viewport('eside',esc(t('ws.side')))}</div></div>`;
}
function rpProportion(){
 const p=P(),W=H.W;if(!p||!H.E.data?.assembled?.length)return '';
 const body=W.part==='body',sc=body?p.bodyScale:p.headScale,off=body?p.bodyOff:p.headOff,r=ro(),d=dims(),tv=TV();
 const num=(k,label,v,unit,color,step)=>`<div class="num"><span>${esc(label)}</span><label><i style="background:${color}"></i><input type="number" data-enum="${k}" step="${step}" value="${v}" ${r?'readonly':''}><em>${unit}</em></label></div>`;
 return sec(esc(L('調整するパーツ','Part')),`<div class="seg full">${['head','body'].map(k=>`<button class="${W.part===k?'on':''}" data-c="eSel:${k}">${esc(partName(k))}</button>`).join('')}</div>`)
  +fold('dims',L('身長','Height'),`<span data-edim="h">${d?cm(d.h):'—'}</span>`,[['head','頭の高さ','Head height'],['sh','肩幅','Shoulder width'],['leg','股下','Inseam']].map(([k,a,b])=>`<div class="kv"><span>${esc(L(a,b))}</span><b data-edim="${k}">${d?cm(d[k]):'—'}</b></div>`).join(''))
  +fold('nums',L('数値で調整','Numbers'),'',num('h',L('身長','Height'),d?(d.h*100).toFixed(1):'','cm','#70d1d4',.5)+num('s',L('大きさ','Size'),Math.round(sc*100),'%','#9a6bf5',1)+AX.map(([k,a,b,c])=>num(k,L(a,b),(off[k]*100).toFixed(1),'cm',c,.1)).join('')+(r?'':`<button class="btn sm" data-c="eReset">${I('undo',15)}${esc(L('元に戻す','Reset'))}</button>`))
  +(Object.keys(H.E.data.threeViews||{}).length?fold('tv',L('三面図','Three views'),tv.visible?esc(L('表示中','On')):'',tvBody(tv)):'');
}
// 三面図 in the right panel: the overlay and its opacity, and the fitting (the mock's floating "tv" dialog) opened in place.
function tvBody(tv){
 const v=H.W.tvView,sl=(k,n,min,max,step,val,out)=>`<label class="sl"><span>${esc(n)}</span><input type="range" data-etvs="${k}" min="${min}" max="${max}" step="${step}" value="${val}"><output>${out}</output></label>`;
 const on=tgl('eTv',L('重ねる','Overlay'),tv.visible);
 const op=`<label class="sl"><span>${esc(L('透明度','Opacity'))}</span><input type="range" data-etvop min="0" max="100" value="${tv.opacity}"><output>${tv.opacity}%</output></label>`;
 if(!H.W.tvAdj){
  const note=`<p class="k-tvnote">${I('info',14)}<span>${esc(L('自由な視点では、視点のギズモで軸を押したときに表示されます','In the free view they show after you click an axis of the view gizmo'))}</span></p>`;
  return on+op+note+`<button class="btn sm wide" data-c="eTvAdj">${I('layers',15)}${esc(L('位置と大きさを合わせる','Fit position and size'))}</button>`;
 }
 return on+`<div class="k-tvadj"><header><b>${I('layers',15)}${esc(L('位置と大きさを合わせる','Fit position and size'))}</b><button class="ib sm" data-c="eTvDone" aria-label="${esc(t('common.close'))}">${I('x',14)}</button></header>
  <div class="seg full">${[['front','正面','Front'],['side','横','Side']].map(([k,a,b])=>`<button class="${v===k?'on':''}" data-c="eTvView:${k}">${esc(L(a,b))}</button>`).join('')}</div>
  <div>${sl('scale',L('大きさ','Size'),80,120,1,Math.round(tv.scale*100),`${Math.round(tv.scale*100)}%`)}${sl('y',L('足元','Feet'),-10,10,.5,(tv.y*100).toFixed(1),`${(tv.y*100).toFixed(1)}cm`)}${sl('x',L('左右','Left/right'),-10,10,.5,(tv.x[v]*100).toFixed(1),`${(tv.x[v]*100).toFixed(1)}cm`)}${op}</div>
  <div class="row2"><button class="btn sm" data-c="eTvReset">${I('undo',15)}${esc(L('元に戻す','Reset'))}</button><button class="btn sm on" data-c="eTvDone">${I('check',15)}${esc(L('完了','Done'))}</button></div></div>`;
}
const ftProportion=()=>reqBtn('rig',{off:!H.E.data?.assembled?.length});

export function ws(view){return view==='candidates'?wsCandidates():view==='proportion'?wsProportion():'';}
export function panel(view){
 if(view==='candidates')return {before:candView(),body:rpCandidates(),foot:ftCandidates()};
 if(view==='proportion')return {body:rpProportion(),foot:ftProportion()};
 return null;
}
export function over(view){
 if(view!=='proportion'||!H.E.data?.source)return '';
 return `<figure class="k-inset ${H.W.inset?'big':''}"><img src="${esc(H.E.data.source.url)}" alt=""><span class="k-cap">${esc(L('元絵','Source'))}</span><button data-c="eInset" aria-label="${esc(L('大きさを切り替える','Change the size'))}">${I(H.W.inset?'shrink':'expand',14)}</button></figure>`;
}
// The three-view fitting opens in the right panel (tvBody), not in a dialog of its own.
export function modal(){return '';}

/* ---------- actions and inputs ---------- */
const tvSet=patch=>{if(ro()||!H.E.local)return;H.E.local.threeView={...TV(),...patch};H.save('threeView');};
// Fitting a guide needs it on screen: the free view turns to that side and becomes orthographic, as an axis of the view
// gizmo does. The side guide is seen from the character's right, like the side view.
const snapTo=view=>{stage?.viewAxis(view==='side'?new THREE.Vector3(-1,0,0):new THREE.Vector3(0,0,1));};
export const ACT={
 eLook:x=>{H.W.cand=x;},
 eSpin:()=>{H.W.spin=!H.W.spin;},
 eFront:()=>{candA=0;candSync=true;return false;},
 eWire:()=>{H.W.wire=!H.W.wire;},
 eZ3d:()=>{H.W.zoom3d=true;},
 eClose3d:()=>{H.W.zoom3d=false;},
 eRegen:(x,b)=>{if(b?.getAttribute('aria-disabled')==='true')return false;H.W.regen=x==='body'?'body':'head';H.request('regenerate');return false;},
 eSel:x=>{H.W.part=x;},
 eReset:()=>{const p=P();if(!p||ro())return false;if(H.W.part==='body'){p.bodyScale=1;p.bodyOff={x:0,y:0,z:0};}else{p.headScale=1;p.headOff={x:0,y:0,z:0};}place();H.save('proportion');},
 eTv:()=>{tvSet({visible:!TV().visible});},
 eTvAdj:()=>{tvSet({visible:true});H.W.tvAdj=true;A.folds.tv=true;snapTo(H.W.tvView);},
 eTvDone:()=>{H.W.tvAdj=false;},
 eTvView:x=>{H.W.tvView=x==='side'?'side':'front';snapTo(H.W.tvView);},
 eTvReset:()=>{const tv=TV();tvSet({scale:1,y:0,x:{front:0,side:0},base:tv.base});},
 eInset:()=>{H.W.inset=!H.W.inset;}
};
export function input(el){
 const d=el.dataset,p=P();
 if(d.enum!==undefined){
  if(!p||ro())return;const v=parseFloat(el.value);if(!Number.isFinite(v))return;const body=H.W.part==='body';
  if(d.enum==='h'){const dd=dims();if(!dd||dd.h<=0)return;setPart('body',{scale:p.bodyScale*(v/100)/dd.h,off:p.bodyOff});return;}
  if(d.enum==='s')setPart(body?'body':'head',{scale:v/100,off:body?p.bodyOff:p.headOff});
  else setPart(body?'body':'head',{scale:body?p.bodyScale:p.headScale,off:{...(body?p.bodyOff:p.headOff),[d.enum]:v/100}});
  return;
 }
 if(d.etvop!==undefined){tvSet({opacity:+el.value});if(el.nextElementSibling)el.nextElementSibling.textContent=`${el.value}%`;return;}
 if(d.etvs){
  const v=+el.value,o=el.nextElementSibling,tv=TV();
  if(d.etvs==='scale'){tvSet({scale:v/100});o.textContent=`${v}%`;}
  else if(d.etvs==='op'){tvSet({opacity:v});o.textContent=`${v}%`;}
  else{if(d.etvs==='y')tvSet({y:v/100});else tvSet({x:{...tv.x,[H.W.tvView]:v/100}});o.textContent=`${v.toFixed(1)}cm`;}
 }
}

/* ---------- attach ---------- */
export function attach(h){
 H=h;stage=h.stage||null;views=h.views||null;if(!stage||!views)return;
 stage.persp.layers.enable(LAYER.front);stage.ortho?.layers.enable(LAYER.front);
 makeViews();
 gizmo=new FitGizmo(stage,{hover:x=>{if(x)showTip(x.name,'',{left:x.x,right:x.x,top:x.y-8,bottom:x.y+8,width:0,height:16});else hideTip();}});
 // A click (no drag) on the model in the free view picks the head or the body.
 let down=null;
 addEventListener('pointerdown',e=>{const c=openChar();if(A.screen!=='char'||!c||(A.view||c.step)!=='proportion'||!M.fit||ro()||e.button!==0)return;if(e.target!==stage.controls.domElement||gizmo.pick(e))return;down=[e.clientX,e.clientY];},{capture:true});
 addEventListener('pointerup',e=>{
  if(!down)return;const [x,y]=down;down=null;if(Math.hypot(e.clientX-x,e.clientY-y)>4)return;
  const ray=new THREE.Raycaster();ray.setFromCamera(gizmo.ndc(e),stage.camera);
  const hit=ray.intersectObject(M.fit.root,true).find(h=>h.object.isMesh&&!h.object.userData.wire);if(!hit)return;
  let o=hit.object;while(o&&!o.userData.role)o=o.parent;const part=o?.userData.role==='body'?'body':'head';
  if(part!==H.W.part){H.W.part=part;H.render(true);}
 });
}
