// ⑥ What the rigging, expression, test-drive and finished screens add to the shared stage
// (three/stage.mjs), lifted from the mock (redesign/stage-plus.mjs, patterns-scene.mjs):
// - octahedral bones in Blender's shape, the humanoid bones and the swaying ones apart;
// - the joint test pose and the "sway" shake;
// - expressions on the body: the VRM's own expressions once the VRM step put them there,
//   before that the authored expression head's shape keys (EA_<key>) moved onto the body;
// - expression thumbnails framed on the face, registered VRMA motions, a picture of the view.
// Everything is kept on the rig object, so switching characters keeps each one's parts.
import * as THREE from 'three';
import {GLTFLoader} from '../../vendor/GLTFLoader.js';
import {VRMAnimationLoaderPlugin,createVRMAnimationClip} from '../../vendor/three-vrm-animation.module.js';
import {vrmExpressionMapping} from '../../vrm-expression-map.mjs';
import {VOWELS} from '../steps/late-data.mjs';

/* ---------- octahedral bones ---------- */
// One bone of unit length along +Y, widest at a tenth of its length.
function octahedron(){
 const w=.1,p=[[0,0,0],[w,w,w],[-w,w,w],[-w,w,-w],[w,w,-w],[0,1,0]].map(([x,y,z])=>new THREE.Vector3(x,y,z));
 const f=[[0,2,1],[0,3,2],[0,4,3],[0,1,4],[5,1,2],[5,2,3],[5,3,4],[5,4,1]];
 const g=new THREE.BufferGeometry().setFromPoints(f.flat().map(i=>p[i]));g.computeVertexNormals();return g;
}
function buildBones(rig){
 const vrm=rig.vrm,h=vrm.humanoid,geo=octahedron(),edges=new THREE.EdgesGeometry(geo);
 const mat=(c,l)=>({solid:new THREE.MeshBasicMaterial({color:c,transparent:true,opacity:.5,depthTest:false,depthWrite:false}),line:new THREE.LineBasicMaterial({color:l,transparent:true,opacity:.95,depthTest:false})});
 const M={std:mat(0xdfe3f2,0x2c3150),spr:mat(0xffb04a,0x9a4d00)};
 const octa={std:[],spr:[],byName:{},M};vrm.scene.updateMatrixWorld(true);
 const W=n=>n.getWorldPosition(new THREE.Vector3());
 const add=(bone,tail,kind,name)=>{
  const local=bone.worldToLocal(tail.clone()),len=local.length();if(len<1e-4)return;
  const g=new THREE.Group();g.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),local.normalize());g.scale.setScalar(len);
  const s=new THREE.Mesh(geo,M[kind].solid),l=new THREE.LineSegments(edges,M[kind].line);s.renderOrder=l.renderOrder=31;
  g.add(s,l);g.visible=false;bone.add(g);octa[kind].push(g);if(name)octa.byName[name]=g;
 };
 const leaf=(b,scale=.5)=>{const p=W(b),d=p.clone().sub(W(b.parent)),len=THREE.MathUtils.clamp(d.length()*scale,.02,.14);return p.add(d.normalize().multiplyScalar(len));};
 const names=Object.keys(h.humanBones).filter(n=>!/Eye|jaw/.test(n)),node=n=>h.getRawBoneNode(n),hum=new Set(names.map(node));
 // The tail goes to the child that continues the limb: the spine before the legs, the neck before the shoulders, the middle finger in the hand.
 const rank=n=>/UpperLeg|Shoulder/.test(n)?2:/Thumb|Index|Ring|Little/.test(n)?1:0;
 for(const n of names){
  const b=node(n);if(!b)continue;
  const kids=names.filter(m=>node(m)?.parent===b).sort((a,c)=>rank(a)-rank(c));
  add(b,kids.length?W(node(kids[0])):leaf(b),'std',n);
 }
 for(const j of vrm.springBoneManager?.joints??[]){if(hum.has(j.bone))continue;add(j.bone,j.child?W(j.child):leaf(j.bone,.6),'spr');}
 return octa;
}
export function boneCounts(rig){
 const vrm=rig?.vrm;if(!vrm)return {bones:0,springs:0};
 const hum=new Set(Object.keys(vrm.humanoid.humanBones).map(n=>vrm.humanoid.getRawBoneNode(n)));
 let springs=0;for(const j of vrm.springBoneManager?.joints??[])if(!hum.has(j.bone))springs++;
 return {bones:Object.keys(vrm.humanoid.humanBones).length,springs};
}
export function showBones(rig,std,spr){
 if(!rig?.vrm)return;
 if((std||spr)&&!rig.octa)rig.octa=buildBones(rig);
 if(!rig.octa)return;
 rig.octa.std.forEach(g=>{g.visible=!!std;});rig.octa.spr.forEach(g=>{g.visible=!!spr;});
}

/* ---------- the joint test and the sway ---------- */
// The rest (T) pose plus the slider angles, written each frame before vrm.update.
export function testPose(rig,t){
 const h=rig.vrm.humanoid,R=Math.PI/180;h.resetNormalizedPose();
 const add=(b,x,y,z)=>{const n=h.getNormalizedBoneNode(b);if(n){n.rotation.x+=x*R;n.rotation.y+=y*R;n.rotation.z+=z*R;}};
 add('leftUpperArm',0,0,t.arm);add('rightUpperArm',0,0,-t.arm);
 add('leftLowerArm',0,-t.elbow,0);add('rightLowerArm',0,t.elbow,0);
 add('leftUpperLeg',-t.knee*.6,0,0);add('rightUpperLeg',-t.knee*.6,0,0);add('leftLowerLeg',t.knee,0,0);add('rightLowerLeg',t.knee,0,0);
 add('spine',0,t.twist,0);add('neck',0,0,t.tilt);
}
// The hips twist quickly and settle (the mock's "揺れものを確かめる").
export function shake(rig,amount){const h=rig.vrm.humanoid.getNormalizedBoneNode('hips');if(h)h.rotation.y=Math.sin(amount*24)*.35*amount;}

/* ---------- expressions on the body ---------- */
const EMOTIONS=['happy','angry','sad','relaxed','surprised','blink','blinkLeft','blinkRight'];
// The expressions this rig can show: [{name, keys:{EA key: weight}}], emotions first, then the parts.
export function expressionsOf(rig){
 if(!rig?.vrm)return [];
 if(rig.faceList)return rig.faceList;
 const em=rig.vrm.expressionManager,own=(em?.expressions||[]).filter(e=>e.binds?.length||e._binds?.length);
 let list;
 if(own.length)list=own.map(e=>({name:e.expressionName,vrm:true}));
 else{
  const keys={};for(const m of rig.bodyFace??[])for(const k of Object.keys(m.morphTargetDictionary||{}))if(k.startsWith('EA_'))keys[k.slice(3)]=[];
  list=vrmExpressionMapping(keys).map(x=>({name:x.name,overrideBlink:x.overrideBlink,keys:Object.fromEntries(Object.entries(x.keys).map(([k,w])=>['EA_'+k,w]))}));
 }
 const rank=n=>{const i=EMOTIONS.indexOf(n);return i<0?(VOWELS.includes(n)?50:20):i;};
 return rig.faceList=list.sort((a,b)=>rank(a.name)-rank(b.name));
}
// blink (0-1) is the automatic blink laid over the chosen face. The VRM's own rules decide what it
// may do: a face that closes or moves the eyes (overrideBlink "block") holds the blink back, as in
// any VRM app; the authored keys before the VRM step follow the same rule from the expression map.
const BLINKS=['blink','blinkLeft','blinkRight'];
export function applyFace(stage,name,weight=1,blink=0){
 const rig=stage.rig;if(!rig?.vrm)return;
 stage.expr={name,weight,blink};
 for(const m of rig.bodyFace??[])m.morphTargetInfluences?.fill(0);
 const em=rig.vrm.expressionManager;if(em)for(const e of em.expressions)em.setValue(e.expressionName,0);
 const list=expressionsOf(rig),x=name?list.find(e=>e.name===name):null,b=BLINKS.includes(name)?0:blink;
 const keys=(e,w)=>{for(const m of rig.bodyFace??[])for(const [k,v] of Object.entries(e.keys)){const i=m.morphTargetDictionary[k];if(i!==undefined)m.morphTargetInfluences[i]=Math.min(1,m.morphTargetInfluences[i]+v*w);}};
 if(x){if(x.vrm)em.setValue(name,weight);else keys(x,weight);}
 if(b<=0)return;
 const bx=list.find(e=>e.name==='blink');if(!bx)return;
 if(bx.vrm){em.setValue('blink',b);return;}
 if(!(x&&weight>0&&x.overrideBlink==='block'))keys(bx,b);
}
// The automatic blink (表情 and the display stand at home): now and then the eyes close quickly,
// stay shut for a moment and open a little slower; sometimes twice in a row.
// weight(seconds) gives the blink's weight for this frame.
const CLOSE=.06,HOLD=.04,OPEN=.1,ease=x=>x*x*(3-2*x);
export class Blink{
 constructor(){this.t0=-1;this.next=-1;this.again=0;}
 weight(now){
  if(this.next<0)this.next=now+1+Math.random()*2;
  if(this.t0<0){if(now<this.next)return 0;this.t0=now;}
  const t=now-this.t0;
  if(t<CLOSE)return ease(t/CLOSE);
  if(t<CLOSE+HOLD)return 1;
  if(t<CLOSE+HOLD+OPEN)return 1-ease((t-CLOSE-HOLD)/OPEN);
  this.t0=-1;
  if(this.again){this.again=0;this.next=now+.08+Math.random()*.08;}
  else{this.next=now+2+Math.random()*4;this.again=Math.random()<.2?1:0;}
  return 0;
 }
 reset(){this.t0=-1;this.next=-1;this.again=0;}
}
// Thumbnails: the character with its body, straight from the front without perspective, framed on the face.
export function expressionShots(stage,px=160){
 const rig=stage.rig;if(!rig?.vrm)return {};
 if(rig.shots)return rig.shots;
 const vrm=rig.vrm,r=stage.renderer,pr=r.getPixelRatio(),c=stage.faceCenter(),h=.12,y=c.y-.025,shots={};
 const cam=new THREE.OrthographicCamera(-h,h,h,-h,.1,50),tmp=new THREE.Scene();stage.lights.forEach(l=>tmp.add(l));
 cam.position.set(c.x,y,c.z+5);cam.lookAt(c.x,y,c.z);cam.updateProjectionMatrix();
 const parent=vrm.scene.parent,keep=stage.expr;tmp.add(vrm.scene);
 const vp=r.getViewport(new THREE.Vector4()),sc=r.getScissor(new THREE.Vector4()),st=r.getScissorTest(),cc=r.getClearColor(new THREE.Color()),ca=r.getClearAlpha();
 r.setViewport(0,0,px,px);r.setScissor(0,0,px,px);r.setScissorTest(true);r.setClearColor(0xffffff,0);
 // The eyes look straight ahead in the thumbnails (視線), not at the main view's camera.
 const look=vrm.lookAt,auto=look?.autoUpdate;if(look){look.autoUpdate=false;look.yaw=0;look.pitch=0;}
 for(const {name} of expressionsOf(rig)){
  applyFace(stage,name,1);vrm.update(0);r.clear();r.render(tmp,cam);
  const out=document.createElement('canvas');out.width=out.height=px*pr;
  out.getContext('2d').drawImage(r.domElement,0,r.domElement.height-px*pr,px*pr,px*pr,0,0,px*pr,px*pr);shots[name]=out.toDataURL('image/png');
 }
 r.setViewport(vp);r.setScissor(sc);r.setScissorTest(st);r.setClearColor(cc,ca);
 if(look)look.autoUpdate=auto;
 if(parent)parent.add(vrm.scene);applyFace(stage,keep?.name||'',keep?.weight??1,keep?.blink||0);vrm.update(0);
 return rig.shots=shots;
}

/* ---------- registered motions (VRMA) ---------- */
const vrmaCache=new Map();
export async function motionClip(rig,url){
 rig.clips??={};if(rig.clips[url])return rig.clips[url];
 if(!vrmaCache.has(url))vrmaCache.set(url,(async()=>{const l=new GLTFLoader();l.register(p=>new VRMAnimationLoaderPlugin(p));return (await l.loadAsync(url)).userData.vrmAnimations?.[0]||null;})());
 const anim=await vrmaCache.get(url);if(!anim)throw Error('VRMA');
 rig.mixer??=new THREE.AnimationMixer(rig.model);
 return rig.clips[url]=rig.mixer.clipAction(createVRMAnimationClip(anim,rig.vrm));
}
// A file the user chose, read before it is sent: it must be a VRM animation this character can play.
export async function readVRMA(file){
 const l=new GLTFLoader();l.register(p=>new VRMAnimationLoaderPlugin(p));
 const url=URL.createObjectURL(file);
 try{const anim=(await l.loadAsync(url)).userData.vrmAnimations?.[0];if(!anim)throw Error('no animation');return anim;}finally{URL.revokeObjectURL(url);}
}

/* ---------- a picture of the main view (free request attachment) ---------- */
export function viewPicture(stage){
 const r=stage.renderer,rect=stage.rect;if(!rect)return null;
 const pr=r.getPixelRatio(),{x,y,w,h}=rect,by=stage.H-y-h;
 r.setScissorTest(true);r.setViewport(x,by,w,h);r.setScissor(x,by,w,h);r.setClearColor(0xffffff,1);r.clear();r.render(stage.scene,stage.camera);
 const out=document.createElement('canvas');out.width=Math.round(w*pr);out.height=Math.round(h*pr);
 out.getContext('2d').drawImage(r.domElement,x*pr,y*pr,w*pr,h*pr,0,0,out.width,out.height);
 r.setClearColor(0xffffff,0);
 return new Promise(resolve=>out.toBlob(resolve,'image/png'));
}
