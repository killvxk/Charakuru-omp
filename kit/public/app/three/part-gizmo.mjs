// Balance gizmo for one part at a time (the head on its bone, the body on its floor origin), lifted unchanged in behaviour from
// the mock (redesign/part-gizmo.mjs) for the proportion step: X/Y/Z arrows in the Blender colours (Z up), a white ball that moves
// freely in the view plane and a white ring that scales uniformly. It keeps its size on screen with any lens or in an
// orthographic view. Drags report a world offset and a scale. Not wired yet: the proportion step uses it in the next stage.
import * as THREE from 'three';
import {t} from '../i18n.mjs';

const AXES=[['x','gizmo.x',new THREE.Vector3(1,0,0),0xef5b6b],['y','gizmo.y',new THREE.Vector3(0,0,-1),0x3fbf74],['z','gizmo.z',new THREE.Vector3(0,1,0),0x4f8cf7]];
const mat=(c,o=1)=>new THREE.MeshBasicMaterial({color:c,transparent:true,opacity:o,depthTest:false,depthWrite:false});
const hitMat=()=>new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthTest:false,depthWrite:false});

export class PartGizmo{
 // part: {get, set, anchor}; swap it with use() to move the gizmo to another part. The part's set() decides what it
 // accepts (the proportion step sets no upper limit), the gizmo only keeps the size above zero.
 constructor(stage,{hover}){
  this.stage=stage;this.onHover=hover||(()=>{});this.on=false;this.drag=null;this.hot=null;this.parts=[];this.part=null;
  const g=this.group=new THREE.Group();g.visible=false;stage.scene.add(g);
  for(const [key,name,dir,color] of AXES){
   const a=new THREE.Group();
   const shaft=new THREE.Mesh(new THREE.CylinderGeometry(.008,.008,.17,12),mat(color));shaft.position.y=.125;
   const tip=new THREE.Mesh(new THREE.ConeGeometry(.024,.06,20),mat(color));tip.position.y=.24;
   const hit=new THREE.Mesh(new THREE.CylinderGeometry(.04,.04,.25,8),hitMat());hit.position.y=.15;
   a.add(shaft,tip,hit);a.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),dir);g.add(a);
   this.parts.push({key,name,dir,hit,vis:[shaft,tip]});
  }
  this.ring=new THREE.Group();
  const ring=new THREE.Mesh(new THREE.TorusGeometry(.32,.007,8,72),mat(0xffffff,.9)),ringHit=new THREE.Mesh(new THREE.TorusGeometry(.32,.035,8,48),hitMat());
  this.ring.add(ring,ringHit);g.add(this.ring);this.parts.push({key:'s',name:'gizmo.scale',hit:ringHit,vis:[ring]});
  const ball=new THREE.Mesh(new THREE.SphereGeometry(.032,20,14),mat(0xffffff,.95)),ballHit=new THREE.Mesh(new THREE.SphereGeometry(.07,12,8),hitMat());
  g.add(ball,ballHit);this.parts.push({key:'free',name:'gizmo.free',hit:ballHit,vis:[ball]});
  g.traverse(o=>{o.renderOrder=40;});
  this.ray=new THREE.Raycaster();this.bind();
 }
 use(part){if(this.drag)this.end();this.part=part;}
 setOn(on){this.on=on;if(!on&&this.drag)this.end();}
 update(){
  const g=this.group,st=this.stage;
  g.visible=this.on&&!!this.part&&!!st.vrm&&st.vrm.scene.visible;if(!g.visible)return;
  g.position.copy(this.part.anchor());
  g.scale.setScalar(st.worldPerPixel(g.position)*260);    // the ring stays about 170px across
  this.ring.quaternion.copy(st.camera.quaternion);
  const hot=this.drag?.key??this.hot;
  for(const p of this.parts)for(const m of p.vis){m.material.opacity=!hot||hot===p.key?.95:.45;m.scale.setScalar(hot===p.key?1.15:1);}
 }
 ndc(e){const s=this.stage.rect,r=s?{left:s.x,top:s.y,width:s.w,height:s.h}:this.stage.canvas.getBoundingClientRect();return new THREE.Vector2((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);}
 get el(){return this.stage.controls.domElement;}
 pick(e){
  if(!this.group.visible)return null;this.group.updateMatrixWorld(true);
  this.ray.setFromCamera(this.ndc(e),this.stage.camera);
  const h=this.ray.intersectObjects(this.parts.map(p=>p.hit),false)[0];return h?this.parts.find(p=>p.hit===h.object):null;
 }
 planeHit(e,plane){this.ray.setFromCamera(this.ndc(e),this.stage.camera);return this.ray.ray.intersectPlane(plane,new THREE.Vector3());}
 bind(){
  // Window capture runs before the orbit controls on the slot, so grabbing a handle never turns the camera.
  addEventListener('pointerdown',e=>{
   if(e.target!==this.el||e.button!==0)return;const p=this.pick(e);if(!p)return;
   e.stopPropagation();e.preventDefault();this.start(p,e);
  },{capture:true});
  addEventListener('pointermove',e=>{
   if(this.drag){this.move(e);return;}
   if(e.target!==this.el)return;const p=this.pick(e),k=p?.key??null;
   if(k!==this.hot){this.hot=k;this.el.style.cursor=k?'grab':'';this.onHover(p?{name:t(p.name),x:e.clientX,y:e.clientY}:null);}
  });
  addEventListener('pointerup',()=>{if(this.drag)this.end();});
 }
 start(p,e){
  const o=this.group.position.clone(),{scale,off}=this.part.get(),d={key:p.key,dir:p.dir,x:e.clientX,y:e.clientY,scale,off:new THREE.Vector3(off.x,off.y,off.z)};
  if(p.dir){const s0=this.stage.toScreen(o),s1=this.stage.toScreen(o.clone().addScaledVector(p.dir,.1));d.ax={x:(s1.x-s0.x)/.1,y:(s1.y-s0.y)/.1};}
  if(p.key==='s'){d.c=this.stage.toScreen(o);d.r0=Math.max(10,Math.hypot(e.clientX-d.c.x,e.clientY-d.c.y));}
  if(p.key==='free'){d.plane=new THREE.Plane().setFromNormalAndCoplanarPoint(this.stage.camera.getWorldDirection(new THREE.Vector3()),o);d.p0=this.planeHit(e,d.plane);}
  this.drag=d;this.el.style.cursor='grabbing';this.onHover(null);
 }
 move(e){
  const d=this.drag;let scale=d.scale;const off=d.off.clone();
  if(d.ax){const len2=d.ax.x**2+d.ax.y**2;if(len2>1e-6)off.addScaledVector(d.dir,((e.clientX-d.x)*d.ax.x+(e.clientY-d.y)*d.ax.y)/len2);}
  if(d.key==='s')scale=Math.max(.01,d.scale*Math.hypot(e.clientX-d.c.x,e.clientY-d.c.y)/d.r0);
  if(d.key==='free'){const p=this.planeHit(e,d.plane);if(p&&d.p0)off.add(p.sub(d.p0));}
  this.part.set({scale,off:{x:off.x,y:off.y,z:off.z}});
 }
 end(){this.drag=null;this.el.style.cursor=this.hot?'grab':'';}
}
