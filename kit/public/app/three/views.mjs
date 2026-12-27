// Several 3D views on one canvas: every element with data-vp is a slot. The canvas is clipped to the slots' rounded shapes;
// the "main" slot gets the orbiting camera and its controls, the other slots get fixed cameras (front and side for now;
// the steps add theirs with addView). From the mock's syncViews in redesign/charakuru.mjs.
import * as THREE from 'three';

const rr=({x,y,w,h},k)=>`M${x+k},${y}H${x+w-k}A${k},${k} 0 0 1 ${x+w},${y+k}V${y+h-k}A${k},${k} 0 0 1 ${x+w-k},${y+h}H${x+k}A${k},${k} 0 0 1 ${x},${y+h-k}V${y+k}A${k},${k} 0 0 1 ${x+k},${y}Z`;

export function createViews(stage){
 const makers={},made={};let key='';
 // A fixed orthographic view straight from the front or the side, framing the whole character.
 const flat=name=>{
  const cam=new THREE.OrthographicCamera(-1,1,1,-1,.1,50);
  return {cam,update(r){
   const h=stage.height||1.6,vh=h*1.12,a=r.w/r.h,y=h*.5;
   Object.assign(cam,{left:-vh*a/2,right:vh*a/2,top:vh/2,bottom:-vh/2});
   if(name==='front')cam.position.set(0,y,10);else cam.position.set(10,y,0);cam.lookAt(0,y,0);cam.updateProjectionMatrix();
  }};
 };
 makers.front=()=>flat('front');makers.side=()=>flat('side');
 const view=name=>made[name]??=(makers[name.split(':')[0]]?.(name)||null);

 // Measure the slots under root and point the stage at them. Returns the main slot's rectangle, or null.
 function sync(root=document){
  const els=[...root.querySelectorAll('[data-vp]')];
  const rs=els.map(el=>{const b=el.getBoundingClientRect();return {el,name:el.dataset.vp,x:Math.round(b.left),y:Math.round(b.top),w:Math.round(b.width),h:Math.round(b.height),k:parseFloat(getComputedStyle(el).borderTopLeftRadius)||0};}).filter(r=>r.w>1&&r.h>1);
  const main=rs.find(r=>r.name==='main')||null;
  stage.setOff(!rs.length);
  stage.setRect(main?{x:main.x,y:main.y,w:main.w,h:main.h}:null);
  stage.setControlElement(main?.el||null);
  const k=rs.map(r=>`${r.name}:${r.x},${r.y},${r.w},${r.h}`).join('|');
  // A new slot shape is framed again from the same kind of view.
  if(k!==key){key=k;stage.canvas.style.clipPath=rs.length?`path('${rs.map(r=>rr(r,r.k)).join('')}')`:'';if(main&&stage.focusMode&&!stage.isOrtho)stage.focus(stage.focusMode,0);}
  stage.views=rs.filter(r=>r.name!=='main').map(r=>{const v=view(r.name);if(!v)return null;v.update(r);return {rect:r,camera:v.cam,before:v.before,after:v.after};}).filter(Boolean);
  return main;
 }
 // The steps register their own fixed views: addView('cand', name => ({cam, update(rect), before(), after()})).
 const addView=(kind,maker)=>{makers[kind]=maker;};
 return {sync,addView};
}
