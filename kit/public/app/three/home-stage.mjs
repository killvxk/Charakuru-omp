// The display stand at home. What stands on it grows with the character (level 0-4): an empty stand, the source picture as an
// acrylic stand, the model turning, the rigged model standing in an A pose and breathing, and blinks once the expressions exist.
// From the mock (redesign/charakuru.mjs, "the display stage at home").
import * as THREE from 'three';
import {Blink} from './late-stage.mjs';

export class HomeStage{
 constructor(stage){
  this.st=stage;this.on=false;this.level=-1;this.key='';this.art='';
  this.blink=new Blink();this.t=0;this.lastBlink=0;
  const g=this.root=new THREE.Group();
  const ped=this.ped=new THREE.Mesh(new THREE.CylinderGeometry(.5,.53,.07,72),new THREE.MeshStandardMaterial({color:0xd8dade,roughness:.55,metalness:.05}));ped.position.y=-.035;
  const ring=this.ring=new THREE.Mesh(new THREE.TorusGeometry(.5,.004,6,120),new THREE.MeshBasicMaterial({color:0x5288e8}));ring.rotation.x=Math.PI/2;ring.position.y=.001;
  const cv=document.createElement('canvas');cv.width=cv.height=128;const cx=cv.getContext('2d'),gr=cx.createRadialGradient(64,64,0,64,64,64);gr.addColorStop(0,'rgba(0,0,0,.38)');gr.addColorStop(1,'rgba(0,0,0,0)');cx.fillStyle=gr;cx.fillRect(0,0,128,128);
  const shadow=this.shadow=new THREE.Mesh(new THREE.PlaneGeometry(.75,.75),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(cv),transparent:true,depthWrite:false}));shadow.rotation.x=-Math.PI/2;shadow.position.y=.002;
  // The source picture as an acrylic stand: printed on both faces like a real one, in a clear slab on a clear foot.
  const clear=new THREE.MeshStandardMaterial({color:0xffffff,transparent:true,opacity:.16,roughness:.08,metalness:0,depthWrite:false});
  this.pic=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({side:THREE.DoubleSide,transparent:true}));
  this.slab=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),clear);this.foot=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),clear.clone());this.foot.material.opacity=.3;
  const stand=this.stand=new THREE.Group();stand.add(this.pic,this.slab,this.foot);stand.visible=false;
  g.add(ped,ring,shadow,stand);g.visible=false;stage.scene.add(g);
 }
 setArt(url){
  if(this.art===url)return;this.art=url||'';const {pic,slab,foot}=this;
  pic.material.map?.dispose();pic.material.map=null;pic.material.needsUpdate=true;pic.visible=false;
  if(!url)return;
  new THREE.TextureLoader().load(url,tx=>{
   if(this.art!==url){tx.dispose();return;}
   tx.colorSpace=THREE.SRGBColorSpace;pic.material.map=tx;pic.material.needsUpdate=true;pic.visible=true;
   const a=tx.image.width/tx.image.height,h=1.45;pic.scale.set(h*a,h,1);pic.position.y=.06+h/2;slab.scale.set(h*a+.04,h+.04,.012);slab.position.y=pic.position.y;foot.scale.set(Math.min(.5,h*a*.7),.04,.16);foot.position.y=.02;
  },undefined,()=>{});
 }
 tint(dark,accent){this.ped.material.color.set(dark?0x2b2d31:0xd8dade);if(accent)this.ring.material.color.set(accent);}
 obj(){return this.level===1?this.stand:this.st.model;}
 canMove(){return !!this.st.vrm?.humanoid;}
 // The level the stand can show with what is loaded: no model means no more than the picture, no humanoid no more than turning.
 shown(level){if(level>=2&&!this.st.model)return Math.min(level,1);if(level>=3&&!this.canMove())return 2;return level;}
 // The rigged model at rest: an A pose (arms about 40 degrees down) with a slow breath in the chest and a little in the shoulders.
 breathe(dt){
  const h=this.st.vrm.humanoid,set=(n,x,y,z)=>h.getNormalizedBoneNode(n)?.rotation.set(x,y,z);
  this.t+=dt;const s=Math.sin(this.t*Math.PI*2/4.2);   // one breath in about 4 seconds
  set('leftUpperArm',0,0,-.7-s*.015);set('rightUpperArm',0,0,.7+s*.015);set('leftLowerArm',0,0,0);set('rightLowerArm',0,0,0);
  set('spine',0,0,0);set('chest',-s*.012,0,0);set('upperChest',-s*.01,0,0);set('neck',s*.008,0,0);set('head',s*.008,0,0);
 }
 leave(){
  if(!this.on)return;this.on=false;this.root.visible=false;this.level=-1;this.key='';
  if(this.st.model){this.st.model.rotation.y=0;this.st.model.position.y=0;this.st.model.visible=true;}
  this.st.ground.visible=true;this.st.restPose();this.st.applyExpression('',0);
 }
 // Every frame at home. key names the character; level is what it has reached.
 update(dt,{key,level}){
  const st=this.st,now=performance.now()/1000;
  // Framed for the height of what stands there: again when a model of another height arrives.
  if(!this.on||this.h!==st.height){this.on=true;this.h=st.height;st.focus('stage',0);}
  const l=this.shown(level);
  if(l!==this.level||key!==this.key){
   this.level=l;this.key=key;this.stand.rotation.y=0;this.stand.position.y=0;this.t=0;this.lastBlink=0;
   if(st.model){st.model.rotation.y=0;st.model.position.y=0;}
   st.restPose();st.applyExpression('',0);
  }
  st.ground.visible=false;this.root.visible=true;this.stand.visible=l===1;this.shadow.visible=l>=1;if(st.model)st.model.visible=l>=2;
  if(l===2&&st.model)st.model.rotation.y+=dt*.45;
  if(l===1)this.stand.rotation.y=Math.sin(now*.7)*.14;
  if(l>=3&&this.canMove())this.breathe(dt);
  if(l>=4){const b=this.blink.weight(now);if(b!==this.lastBlink){this.lastBlink=b;st.applyExpression(b?'blink':'',b);}}
 }
}
