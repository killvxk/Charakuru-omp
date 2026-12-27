// The shared 3D stage: one renderer under the whole window that draws only into the rounded viewport slots of the page.
// Lifted from the mock (redesign/patterns-scene.mjs and stage-plus.mjs) and reorganised for one character at a time:
// - a 100mm lens on every view; Blender's axis gizmo at the top right, an axis turns the view orthographic until you orbit,
//   the axis already looked along turns the view to the other side;
// - several viewports (the main one with orbit controls, fixed extra views) clipped to their slots;
// - characters are loaded per URL into a "rig" and kept in a small cache; evicted rigs are disposed.
// Proportion, rigging and expression tools (octahedral bones, ruler, three views) come with the steps in the next stage.
import * as THREE from 'three';
import {OrbitControls} from '../../vendor/OrbitControls.js';
import {GLTFLoader} from '../../vendor/GLTFLoader.js';
import {VRMLoaderPlugin,VRMUtils} from '../../vendor/three-vrm.module.js';
import {VRMAnimationLoaderPlugin,createVRMAnimationClip} from '../../vendor/three-vrm-animation.module.js';

export const FOCAL=100;
export const lens=cam=>{cam.filmGauge=36;cam.setFocalLength(FOCAL);};
const BASE=Math.tan(THREE.MathUtils.degToRad(13));   // distances below are written for a 26° view; the 100mm lens stands back by the ratio
const emotion=e=>[`EA_${e}_eye`,`EA_${e}_mouth`,`EA_brow_${e}`];
const FACE={happy:emotion('happy'),angry:emotion('angry'),sad:emotion('sad'),relaxed:emotion('relaxed'),surprised:emotion('surprised'),blink:['EA_blink'],aa:['EA_aa'],ih:['EA_ih'],ou:['EA_ou'],ee:['EA_ee'],oh:['EA_oh']};
const RIG=['vrm','model','headBase','headToParent','height','mixer','action','face','faceMeshes','bodyFace'];
const WALK='/elyth_base_walk_v1.vrma';
const CACHE=3;
const EMPTY_H=1.7;   // the height framed while no model stands there (a usual character's)

export class Stage{
 constructor(canvas,gizmo,{tip}={}){
  this.canvas=canvas;this.gizmo=gizmo;this.onTip=tip||(()=>{});
  const r=this.renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true});
  r.setPixelRatio(Math.min(2,devicePixelRatio));r.outputColorSpace=THREE.SRGBColorSpace;
  this.scene=new THREE.Scene();
  this.persp=this.camera=new THREE.PerspectiveCamera(26,1,.02,100);this.camera.position.set(0,1,5);this.ortho=null;this.orthoH=1;this.toOrthoAfter=false;
  this.scene.add(new THREE.HemisphereLight(0xffffff,0xe3e6f3,2.2));
  const sun=new THREE.DirectionalLight(0xffffff,2.2);sun.position.set(1.5,3,2.5);this.scene.add(sun);
  this.lights=[new THREE.HemisphereLight(0xffffff,0xe3e6f3,2.2),sun.clone()];
  // Floor grid, axis lines and a soft shadow; hidden together where a view shows the object alone.
  const ground=this.ground=new THREE.Group();this.scene.add(ground);
  const axis=(a,b,c)=>{const l=new THREE.Line(new THREE.BufferGeometry().setFromPoints([a,b]),new THREE.LineBasicMaterial({color:c,transparent:true,opacity:.6}));l.position.y=.002;ground.add(l);};
  axis(new THREE.Vector3(-2,0,0),new THREE.Vector3(2,0,0),0xef8a95);axis(new THREE.Vector3(0,0,-2),new THREE.Vector3(0,0,2),0x8fd0a0);
  const cv=document.createElement('canvas');cv.width=cv.height=128;const c=cv.getContext('2d'),g=c.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,'rgba(90,100,170,.22)');g.addColorStop(1,'rgba(90,100,170,0)');c.fillStyle=g;c.fillRect(0,0,128,128);
  const shadow=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(cv),transparent:true,depthWrite:false}));shadow.rotation.x=-Math.PI/2;shadow.position.y=.003;ground.add(shadow);
  this.vrm=null;this.model=null;this.height=EMPTY_H;this.motion='';this.playing=false;this.idleT=0;
  this.rect=null;this.off=true;this.tween=null;this.focusMode='';this.views=[];this.expr={name:'',weight:1};
  this.rigs=new Map();this.walkData=null;
  this.clock=new THREE.Clock();this.onFrame=null;this.gHover=-1;this.gPos=[];
  this.controls=this.makeControls(canvas);
  this.resize();addEventListener('resize',()=>this.resize());
  this.bindGizmo();this.setTheme(false);
  r.setAnimationLoop(()=>this.frame());
 }

 /* ---------- size, slot and controls ---------- */
 resize(){
  const W=innerWidth,H=innerHeight;
  if(this.W!==W||this.H!==H){this.renderer.setSize(W,H,false);this.W=W;this.H=H;}
  const a=this.rect?this.rect.w/this.rect.h:W/H,c=this.camera;
  if(c.isOrthographicCamera){const h=this.orthoH;Object.assign(c,{left:-h*a,right:h*a,top:h,bottom:-h});}
  else{c.aspect=a;lens(c);}
  if(c!==this.persp){this.persp.aspect=a;lens(this.persp);this.persp.updateProjectionMatrix();}
  c.updateProjectionMatrix();
 }
 // The main camera draws into one screen rectangle: the main viewport slot.
 setRect(rect){
  const r=this.rect;if(!rect&&!r)return;
  if(rect&&r&&rect.x===r.x&&rect.y===r.y&&rect.w===r.w&&rect.h===r.h)return;
  this.rect=rect&&rect.w>0&&rect.h>0?{...rect}:null;this.resize();
 }
 setOff(off){this.off=off;}
 makeControls(el){
  const c=new OrbitControls(this.camera,el);c.enableDamping=true;c.minDistance=.3;c.maxDistance=40;
  // Orbiting (not panning or zooming) leaves an axis view, as in Blender.
  c.addEventListener('start',()=>{if(this.camera.isOrthographicCamera&&(c.state===0||c.state===3))this.toPersp();});
  return c;
 }
 // Orbit with the slot element: the canvas itself never takes the pointer.
 // The page redraws its slots now and then (an autosave's answer redraws the panel beside the view), so the same controls
 // move to the new element and a drag in progress goes on there. Making new controls instead cut every orbit or pan that
 // was under way at that moment: the view stopped following the mouse until the button was pressed again.
 setControlElement(el){
  el=el||this.canvas;const c=this.controls;if(c.domElement===el)return;
  const held=[...(c._pointers||[])];
  c.disconnect();c.domElement=el;c.connect();
  if(!held.length)return;
  el.addEventListener('pointermove',c._onPointerMove);el.addEventListener('pointerup',c._onPointerUp);
  // A button let go while the slot was being redrawn ends the drag here, so no pointer is left half-pressed.
  for(const id of held){
   try{el.setPointerCapture(id);}catch{}
   if(el.hasPointerCapture?.(id))continue;
   try{c._onPointerUp({pointerId:id});}
   catch{if(!c._pointers.length){el.removeEventListener('pointermove',c._onPointerMove);el.removeEventListener('pointerup',c._onPointerUp);c.state=-1;}}
  }
 }
 toScreen(v){
  const p=v.clone().project(this.camera),r=this.rect;
  return r?{x:r.x+(p.x+1)/2*r.w,y:r.y+(1-p.y)/2*r.h}:{x:(p.x+1)/2*this.W,y:(1-p.y)/2*this.H};
 }
 // World size of one screen pixel at a point, for handles that keep their size on screen.
 worldPerPixel(at){
  const r=this.rect||{h:this.H},c=this.camera;
  if(c.isOrthographicCamera)return (c.top-c.bottom)/c.zoom/r.h;
  return 2*c.position.distanceTo(at)*Math.tan(THREE.MathUtils.degToRad(c.fov/2))/r.h;
 }

 /* ---------- theme ---------- */
 setTheme(dark){
  if(this.dark===dark)return;this.dark=dark;
  const old=this.ground.children.find(o=>o.type==='GridHelper');if(old){this.ground.remove(old);old.dispose();}
  const grid=new THREE.GridHelper(4,16,dark?0x3d4046:0xbfc3c9,dark?0x2c2e32:0xd5d8dc);grid.material.transparent=true;grid.material.opacity=.85;this.ground.add(grid);
 }

 /* ---------- characters: load once per URL, swap on the stage, dispose what falls out of the cache ---------- */
 // urls: {vrm, expressions}. vrm may be a plain glTF model (no humanoid); then it only stands and turns.
 async loadRig(urls){
  const key=`${urls.vrm}|${urls.expressions||''}`;
  if(this.rigs.has(key)){const r=this.rigs.get(key);this.rigs.delete(key);this.rigs.set(key,r);return r;}
  const loader=new GLTFLoader();loader.register(p=>new VRMLoaderPlugin(p));
  const gltf=await loader.loadAsync(urls.vrm),vrm=gltf.userData.vrm||null,model=vrm?vrm.scene:gltf.scene;
  if(vrm)VRMUtils.rotateVRM0(vrm);
  model.traverse(o=>{o.frustumCulled=false;});
  const rig={key,vrm,model,height:1.6,mixer:null,action:null,face:null,faceMeshes:null,bodyFace:null};
  model.updateMatrixWorld(true);
  const box=new THREE.Box3().setFromObject(model);rig.height=Math.max(.2,box.max.y-box.min.y);
  if(vrm){
   const head=vrm.humanoid.getRawBoneNode('head');
   if(head){rig.headBase={scale:head.scale.clone(),pos:head.position.clone()};rig.headToParent=new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().copy(head.parent.matrixWorld).invert());}
   vrm.update(0);
   try{const clip=await this.walkClip(vrm);if(clip){rig.mixer=new THREE.AnimationMixer(model);rig.action=rig.mixer.clipAction(clip);}}catch(err){console.warn('walk motion',err);}
   if(urls.expressions){try{await this.loadFace(rig,urls.expressions);}catch(err){console.warn('expression model',err);}}
   this.attachFace(rig);
  }
  this.rigs.set(key,rig);
  while(this.rigs.size>CACHE){const [k,old]=this.rigs.entries().next().value;this.rigs.delete(k);if(old!==this.rig)this.dispose(old);}
  return rig;
 }
 async walkClip(vrm){
  if(!this.walkData){const l=new GLTFLoader();l.register(p=>new VRMAnimationLoaderPlugin(p));this.walkData=(await l.loadAsync(WALK)).userData.vrmAnimations?.[0]||null;}
  return this.walkData?createVRMAnimationClip(this.walkData,vrm):null;
 }
 // Put a loaded rig on the stage (or none). Only one character is on the stage at a time.
 useRig(rig){
  if(this.rig===rig)return;
  if(this.model)this.scene.remove(this.model);
  this.rig=rig||null;
  for(const k of RIG)this[k]=rig?rig[k]:null;
  this.height=rig?.height||EMPTY_H;this.motion='';this.playing=false;
  if(this.model){this.scene.add(this.model);this.model.rotation.set(0,0,0);this.model.position.set(0,0,0);}
  if(this.vrm?.lookAt){this.vrm.lookAt.target=this.camera;this.vrm.lookAt.autoUpdate=true;}
  if(this.vrm)this.restPose();
 }
 dispose(rig){
  if(!rig)return;
  try{VRMUtils.deepDispose(rig.model);}catch{}
  if(rig.face){try{VRMUtils.deepDispose(rig.face);}catch{}}
  rig.mixer?.stopAllAction();
 }
 // The authored expression head (morph targets), for kits whose VRM has no expression shape keys of its own.
 async loadFace(rig,url){
  const gltf=await new GLTFLoader().loadAsync(url);rig.faceMeshes=[];
  gltf.scene.traverse(o=>{if(o.isMesh&&o.morphTargetDictionary)rig.faceMeshes.push(o);});
  rig.face=gltf.scene;
 }
 // The expression head shares the VRM's rest space and mesh names: where the vertices match, its shape keys move onto the
 // body's own head; otherwise its mesh replaces that part on the head bone.
 attachFace(rig){
  const vrm=rig.vrm;if(!vrm)return;
  const own=[];vrm.scene.traverse(m=>{if(m.isMesh&&Object.keys(m.morphTargetDictionary||{}).some(k=>k.startsWith('EA_')))own.push(m);});
  if(own.length||!rig.face){rig.bodyFace=own;return;}
  const byName={};rig.face.traverse(o=>{if(o.isMesh&&o.morphTargetDictionary)byName[o.name]=o;});
  const head=vrm.humanoid.getRawBoneNode('head');vrm.scene.updateMatrixWorld(true);rig.face.updateMatrixWorld(true);
  const meshes=[];vrm.scene.traverse(m=>{if(m.isMesh&&byName[m.name])meshes.push(m);});rig.bodyFace=[];
  for(const m of meshes){
   const f=byName[m.name];
   if(f.geometry.attributes.position.count===m.geometry.attributes.position.count){
    const g=m.geometry;g.morphAttributes.position=f.geometry.morphAttributes.position;if(f.geometry.morphAttributes.normal)g.morphAttributes.normal=f.geometry.morphAttributes.normal;
    g.morphTargetsRelative=f.geometry.morphTargetsRelative;m.morphTargetDictionary={...f.morphTargetDictionary};m.morphTargetInfluences=new Array(g.morphAttributes.position.length).fill(0);
    (Array.isArray(m.material)?m.material:[m.material]).forEach(x=>{x.needsUpdate=true;});rig.bodyFace.push(m);
   }else if(head){
    const c=new THREE.Mesh(f.geometry,f.material);c.morphTargetDictionary={...f.morphTargetDictionary};c.morphTargetInfluences=new Array(f.morphTargetInfluences.length).fill(0);
    head.matrixWorld.clone().invert().multiply(f.matrixWorld).decompose(c.position,c.quaternion,c.scale);
    c.frustumCulled=false;head.add(c);m.visible=false;rig.bodyFace.push(c);
   }
  }
 }
 hasFaces(){return !!(this.bodyFace?.length||this.vrm?.expressionManager?.expressions.length);}

 /* ---------- motion and faces ---------- */
 stopMotion(){this.action?.stop();this.playing=false;this.motion='';}
 restPose(){this.stopMotion();this.vrm?.humanoid.resetNormalizedPose();}
 setMotion(kind){
  this.stopMotion();if(!this.vrm)return;this.vrm.humanoid.resetNormalizedPose();this.motion=kind;
  if(kind==='walk')this.action?.reset().play();this.playing=true;
 }
 applyExpression(name,weight=1){
  this.expr={name,weight};
  for(const m of this.bodyFace??[]){m.morphTargetInfluences.fill(0);for(const key of FACE[name]??[]){const i=m.morphTargetDictionary[key];if(i!==undefined)m.morphTargetInfluences[i]=weight;}}
  const em=this.vrm?.expressionManager;if(!em)return;
  for(const e of em.expressions)em.setValue(e.expressionName,0);
  if(name&&em.getExpression(name))em.setValue(name,weight);
 }

 /* ---------- snapshots: one object rendered into a small picture through the main renderer ---------- */
 snapshot(obj,{w=200,h=260,front=true}={}){
  const r=this.renderer,pr=r.getPixelRatio(),tmp=new THREE.Scene();this.lights.forEach(l=>tmp.add(l));
  const parent=obj.parent,visible=obj.visible;tmp.add(obj);obj.visible=true;obj.updateMatrixWorld(true);
  const cam=new THREE.PerspectiveCamera(24,w/h,.01,50),box=new THREE.Box3().setFromObject(obj),c=box.getCenter(new THREE.Vector3()),s=box.getSize(new THREE.Vector3());
  const d=Math.max(s.y,s.x*h/w)*.62/Math.tan(THREE.MathUtils.degToRad(12))*.98;cam.position.set(c.x+(front?0:d*.22),c.y+d*.06,c.z+d);cam.lookAt(c);
  const vp=r.getViewport(new THREE.Vector4()),sc=r.getScissor(new THREE.Vector4()),st=r.getScissorTest(),cc=r.getClearColor(new THREE.Color()),ca=r.getClearAlpha();
  r.setViewport(0,0,w,h);r.setScissor(0,0,w,h);r.setScissorTest(true);r.setClearColor(0xffffff,0);r.clear();r.render(tmp,cam);
  const out=document.createElement('canvas');out.width=w*pr;out.height=h*pr;
  out.getContext('2d').drawImage(r.domElement,0,r.domElement.height-h*pr,w*pr,h*pr,0,0,w*pr,h*pr);
  r.setViewport(vp);r.setScissor(sc);r.setScissorTest(st);r.setClearColor(cc,ca);
  if(parent)parent.add(obj);else tmp.remove(obj);obj.visible=visible;
  return out.toDataURL('image/png');
 }

 /* ---------- camera: 100mm lens, axis views orthographic until you orbit ---------- */
 k(){return BASE/Math.tan(THREE.MathUtils.degToRad(this.persp.fov/2));}
 get isOrtho(){return !!this.camera.isOrthographicCamera;}
 useCamera(c){this.camera=c;this.controls.object=c;this.resize();if(this.vrm?.lookAt)this.vrm.lookAt.target=c;}
 toOrtho(){
  if(this.camera.isOrthographicCamera)return;
  const p=this.persp;this.orthoH=p.position.distanceTo(this.controls.target)*Math.tan(THREE.MathUtils.degToRad(p.fov/2));
  const o=this.ortho??=new THREE.OrthographicCamera(-1,1,1,-1,-50,100);o.layers.mask=p.layers.mask;
  o.position.copy(p.position);o.quaternion.copy(p.quaternion);o.up.copy(p.up);o.zoom=1;
  this.useCamera(o);
 }
 toPersp(){
  if(!this.camera.isOrthographicCamera)return;
  const o=this.camera,p=this.persp,t=this.controls.target,d=this.orthoH/o.zoom/Math.tan(THREE.MathUtils.degToRad(p.fov/2));
  p.position.copy(t).addScaledVector(o.position.clone().sub(t).normalize(),d);p.up.copy(o.up);p.lookAt(t);
  this.useCamera(p);
 }
 // An instant move is set at once (a zero-length tween would leave the camera at NaN).
 flyTo(target,pos,ms=650){
  if(![target.x,target.y,target.z,pos.x,pos.y,pos.z].every(Number.isFinite))return;
  if(ms>0){this.tween={t0:performance.now(),ms,fT:this.controls.target.clone(),tT:target.clone(),fO:this.camera.position.clone().sub(this.controls.target),tO:pos.clone().sub(target)};return;}
  this.tween=null;this.controls.target.copy(target);this.camera.position.copy(pos);this.camera.lookAt(target);
 }
 stepTween(){
  const tw=this.tween;if(!tw)return;
  const k=Math.min(1,(performance.now()-tw.t0)/tw.ms),e=1-Math.pow(1-k,3);
  const r=THREE.MathUtils.lerp(tw.fO.length(),tw.tO.length(),e),a=tw.fO.clone().normalize(),q=new THREE.Quaternion().setFromUnitVectors(a,tw.tO.clone().normalize());
  this.controls.target.lerpVectors(tw.fT,tw.tT,e);this.camera.position.copy(this.controls.target).addScaledVector(a.applyQuaternion(new THREE.Quaternion().slerp(q,e)),r);
  if(k>=1){this.tween=null;if(this.toOrthoAfter){this.toOrthoAfter=false;this.toOrtho();}}
 }
 viewAxis(v){
  if(this.camera.isOrthographicCamera)this.toPersp();
  const d=v.clone();if(Math.abs(d.y)>.9)d.z=.0001;d.normalize();const dist=this.camera.position.distanceTo(this.controls.target);
  this.flyTo(this.controls.target.clone(),this.controls.target.clone().addScaledVector(d,dist));this.toOrthoAfter=true;
 }
 faceCenter(){
  const h=this.vrm.humanoid,l=h.getRawBoneNode('leftEye'),r=h.getRawBoneNode('rightEye'),v=new THREE.Vector3();
  if(l&&r){const a=l.getWorldPosition(new THREE.Vector3());return r.getWorldPosition(v).add(a).multiplyScalar(.5);}
  return h.getRawBoneNode('head').getWorldPosition(v).add(new THREE.Vector3(0,.07,.02));
 }
 // home: the whole character; stage: the display stand at home; face: the middle of the face.
 focus(mode='home',ms=700){
  this.toOrthoAfter=false;if(this.camera.isOrthographicCamera)this.toPersp();
  if(![...this.camera.position.toArray(),...this.controls.target.toArray()].every(Number.isFinite)){this.camera.position.set(0,1,5);this.controls.target.set(0,.8,0);}
  this.focusMode=mode;const tv=Math.tan(THREE.MathUtils.degToRad(this.persp.fov/2)),h=this.height||1.6;
  if(mode==='face'&&this.vrm){const t=this.faceCenter(),dir=new THREE.Vector3(.08,.03,1).normalize();this.flyTo(t,t.clone().addScaledVector(dir,.31/tv),ms);return;}
  // The display at home: the whole figure with its pedestal, seen a little from above.
  if(mode==='stage'){const t=new THREE.Vector3(0,h*.44,0);this.flyTo(t,t.clone().addScaledVector(new THREE.Vector3(0,.12,1).normalize(),(h*.5+.22)/tv),ms);return;}
  const t=new THREE.Vector3(0,h*.5,0),dir=this.camera.position.clone().sub(this.controls.target).normalize();
  if(!Number.isFinite(dir.x)||dir.y>.6||dir.y<-.6)dir.set(.15,.12,1).normalize();
  this.flyTo(t,t.clone().addScaledVector(dir,h*2.75*this.k()),ms);
 }

 /* ---------- the axis gizmo: Blender colours, Z up ---------- */
 bindGizmo(){
  const g=this.gizmo;if(!g)return;
  this.axes=[
   {k:'X',v:new THREE.Vector3(1,0,0),c:'#ef5b6b'},{k:'-X',v:new THREE.Vector3(-1,0,0),c:'#ef5b6b'},
   {k:'Y',v:new THREE.Vector3(0,0,-1),c:'#3fbf74'},{k:'-Y',v:new THREE.Vector3(0,0,1),c:'#3fbf74'},
   {k:'Z',v:new THREE.Vector3(0,1,0),c:'#4f8cf7'},{k:'-Z',v:new THREE.Vector3(0,-1,0),c:'#4f8cf7'}];
  const hit=e=>{const r=g.getBoundingClientRect(),x=(e.clientX-r.left)*g.width/r.width,y=(e.clientY-r.top)*g.height/r.height;for(let k=this.gPos.length-1;k>=0;k--){const p=this.gPos[k];if(Math.hypot(p.x-x,p.y-y)<g.width*.1)return p.i;}return -1;};
  // The axis the view already looks along turns the view around (180°), as in Blender: its tooltip names the other side.
  const tip=h=>{if(h<0)return null;const k=this.axes[h].k;return this.lookingFrom(this.axes[h].v)?(k.startsWith('-')?k.slice(1):'-'+k):k;};
  g.addEventListener('pointermove',e=>{const h=hit(e);if(h!==this.gHover){this.gHover=h;this.onTip(tip(h),g.getBoundingClientRect());}});
  g.addEventListener('pointerleave',()=>{this.gHover=-1;this.onTip(null);});
  g.addEventListener('click',e=>{
   const h=hit(e);if(h<0)return;const v=this.axes[h].v;
   this.viewAxis(this.lookingFrom(v)?v.clone().negate():v);this.onTip(tip(h),g.getBoundingClientRect());
  });
 }
 // Whether the view looks along this axis from its side (or is on its way there).
 lookingFrom(v){
  const d=this.tween?this.tween.tO.clone():this.camera.position.clone().sub(this.controls.target);
  return d.lengthSq()>1e-12&&d.normalize().dot(v)>.999;
 }
 drawGizmo(){
  const g=this.gizmo;if(!g||!g.isConnected||!g.offsetParent)return;const c=g.getContext('2d'),W=g.width,R=W*.34,cx=W/2,cy=W/2;c.clearRect(0,0,W,W);
  c.fillStyle=this.dark?(this.gHover>=0?'rgba(52,54,58,.95)':'rgba(34,36,39,.8)'):(this.gHover>=0?'rgba(255,255,255,.9)':'rgba(255,255,255,.55)');c.beginPath();c.arc(cx,cy,W*.48,0,Math.PI*2);c.fill();
  if(this.camera.isOrthographicCamera){c.strokeStyle=this.dark?'rgba(255,255,255,.35)':'rgba(40,44,50,.3)';c.lineWidth=W*.012;c.setLineDash([W*.03,W*.025]);c.beginPath();c.arc(cx,cy,W*.46,0,Math.PI*2);c.stroke();c.setLineDash([]);}
  const inv=this.camera.quaternion.clone().invert();
  this.gPos=this.axes.map((a,i)=>{const v=a.v.clone().applyQuaternion(inv);return {i,x:cx+v.x*R,y:cy-v.y*R,z:v.z,a};}).sort((p,q)=>p.z-q.z);
  for(const p of this.gPos){const pos=!p.a.k.startsWith('-'),rad=W*(pos?.085:.065)*(this.gHover===p.i?1.2:1);
   if(pos){c.strokeStyle=p.a.c;c.lineWidth=W*.022;c.beginPath();c.moveTo(cx,cy);c.lineTo(p.x,p.y);c.stroke();}
   c.globalAlpha=pos?1:.4;c.fillStyle=p.a.c;c.beginPath();c.arc(p.x,p.y,rad,0,Math.PI*2);c.fill();c.globalAlpha=1;
   if(pos){c.fillStyle='#fff';c.font=`700 ${W*.085}px 'Segoe UI',system-ui,sans-serif`;c.textAlign='center';c.textBaseline='middle';c.fillText(p.a.k,p.x,p.y+1);}}
 }

 /* ---------- loop ---------- */
 frame(){
  const dt=Math.min(.05,this.clock.getDelta());
  this.onFrame?.(dt);
  this.stepTween();this.controls.update();
  if(this.vrm){
   if(this.playing&&this.motion==='walk')this.mixer?.update(dt);
   if(this.playing&&this.motion==='idle'){this.idleT+=dt;const h=this.vrm.humanoid,s=Math.sin(this.idleT*1.6);h.getNormalizedBoneNode('leftUpperArm')?.rotation.set(0,0,-1.15);h.getNormalizedBoneNode('rightUpperArm')?.rotation.set(0,0,1.15);h.getNormalizedBoneNode('chest')?.rotation.set(s*.03,0,0);h.getNormalizedBoneNode('head')?.rotation.set(-s*.02,Math.sin(this.idleT*.7)*.08,0);}
   this.vrm.update(dt);
  }
  this.drawGizmo();
  const r=this.renderer;
  r.setScissorTest(false);r.setViewport(0,0,this.W,this.H);r.clear();
  if(this.off)return;
  if(this.rect){const {x,y,w,h}=this.rect,by=this.H-y-h;r.setViewport(x,by,w,h);r.setScissor(x,by,w,h);r.setScissorTest(true);r.render(this.scene,this.camera);}
  // Extra fixed views (front and side, turntables), each in its own screen rectangle.
  for(const v of this.views){
   const {x,y,w,h}=v.rect,by=this.H-y-h;r.setViewport(x,by,w,h);r.setScissor(x,by,w,h);r.setScissorTest(true);
   v.before?.();r.render(this.scene,v.camera);v.after?.();
  }
 }
}
