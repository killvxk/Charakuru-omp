// The one place the screen talks to the server (docs/development/v2-rebuild/plan.md, section 2).
// Everything else imports these functions and never calls fetch itself.
import {t} from './i18n.mjs';

export class ApiError extends Error{
 constructor(code,message,status=0){super(message);this.code=code;this.status=status;}
}

const enc=encodeURIComponent;
async function call(method,path,{json,body,type}={}){
 let res;
 try{
  res=await fetch(path,{method,headers:json!==undefined?{'Content-Type':'application/json'}:type?{'Content-Type':type}:{},body:json!==undefined?JSON.stringify(json):body});
 }catch{throw new ApiError('network',t('app.noServer'));}
 const text=await res.text();let data=null;
 try{data=text?JSON.parse(text):null;}catch{data=null;}
 if(!res.ok){const e=data?.error;throw new ApiError(e?.code||String(res.status),typeof e==='object'&&e?.message?e.message:typeof e==='string'?e:t('toast.error'),res.status);}
 return data;
}

const real={
 getSettings:()=>call('GET','/api/settings'),
 patchSettings:patch=>call('PATCH','/api/settings',{json:patch}),
 openFolder:()=>call('POST','/api/settings/open-folder'),
 listCharacters:()=>call('GET','/api/characters'),
 getCharacter:id=>call('GET',`/api/characters/${enc(id)}`),
 createCharacter:name=>call('POST','/api/characters',{json:name?{name}:{}}),
 renameCharacter:(id,name)=>call('PATCH',`/api/characters/${enc(id)}`,{json:{name}}),
 duplicateCharacter:id=>call('POST',`/api/characters/${enc(id)}/duplicate`),
 deleteCharacter:id=>call('DELETE',`/api/characters/${enc(id)}`),
 setThumbnail:(id,file)=>call('PUT',`/api/characters/${enc(id)}/thumbnail`,{body:file,type:file.type||'application/octet-stream'}),
 importKit:file=>call('POST','/api/characters/import',{body:file,type:'application/octet-stream'}),
 exportVrmUrl:id=>`/api/characters/${enc(id)}/export.vrm`,
 exportKitUrl:id=>`/api/characters/${enc(id)}/export.charakit`,
 // ④ Requests to the agent (plan.md section 4). The dialog first asks for a draft (preview: the text with the request's
 // id, nothing kept); copying makes it the server's request (stage copied). The rest arrives as `job` in the list.
 previewRequest:(c,kind,input)=>call('POST','/api/requests',{json:{characterId:c.id,kind,input,preview:true}}),
 requestJob:(c,kind,{id,text,input}={})=>call('POST','/api/requests',{json:{characterId:c.id,kind,input,id,text}}),
 attachRequest:(requestId,blob)=>call('PUT',`/api/requests/${enc(requestId)}/attachment`,{body:blob,type:blob.type||'image/png'}),
 currentRequest:()=>call('GET','/api/requests/current'),
 cancelJob:(characterId,job)=>call('POST',`/api/requests/${enc(job.id)}/cancel`,{json:{}}),
 dismissFailure:(characterId,job)=>call('POST',`/api/requests/${enc(job.id)}/dismiss`,{json:{}}),
 remake:(id,from,copy)=>call('POST',`/api/characters/${enc(id)}/remake`,{json:{from,copy}}),
 finishCharacter:id=>call('POST',`/api/characters/${enc(id)}/finish`),   // ⑥
 // ⑥ model information and the motions (app-wide)
 patchInfo:(id,info)=>call('PATCH',`/api/characters/${enc(id)}/info`,{json:info}),
 patchGaze:(id,scale)=>call('PATCH',`/api/characters/${enc(id)}/gaze`,{json:{scale}}),   // ⑥ 視線の動く大きさ
 advanceToReview:id=>call('POST',`/api/characters/${enc(id)}/review`),   // ⑥ 動作確認に進む
 listMotions:()=>call('GET','/api/motions'),
 addMotion:file=>call('POST',`/api/motions?name=${enc(file.name||'')}`,{body:file,type:'application/octet-stream'}),
 // ⑤ the early steps' data and autosave (server-early.mjs)
 getEarly:id=>call('GET',`/api/characters/${enc(id)}/early`),
 patchEarly:(id,patch)=>call('PATCH',`/api/characters/${enc(id)}/early`,{json:patch}),
 putSource:(id,file)=>call('PUT',`/api/characters/${enc(id)}/early/source`,{body:file,type:file.type||'application/octet-stream'}),
 putOverlay:(id,key,blob)=>call('PUT',`/api/characters/${enc(id)}/early/overlay/${enc(key)}`,{body:blob,type:'image/png'})
};

export const api={};
for(const name of Object.keys(real))api[name]=async(...a)=>real[name](...a);
// URLs are needed synchronously when the screen is drawn.
api.exportVrmUrl=real.exportVrmUrl;
api.exportKitUrl=real.exportKitUrl;
