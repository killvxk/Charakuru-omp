// The local app: the UI in public/app/ (served at /app/) and the JSON API of the 2.0.0 flow.
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {sameOrigin} from './server-jobs.mjs';
import {createSettingsHandler} from './server-settings.mjs';
import {createCharactersHandler} from './server-characters.mjs';
import {createEarlyHandler} from './server-early.mjs';   // ⑤
import {createLateHandler} from './server-late.mjs';   // ⑥
import {createRequestsHandler} from './server-requests.mjs';
import {dataRoot,pathWarning} from './scripts/store/paths.mjs';
const root=path.dirname(fileURLToPath(import.meta.url)),pub=path.join(root,'public');
const port=Number(process.env.PORT||8766);
// 2.0.0: characters and settings live in the app data location (CHARAKURU_DATA_DIR overrides it).
const data=dataRoot(),handleSettings=createSettingsHandler({root:data}),handleCharacters=createCharactersHandler({root:data});
const handleEarly=createEarlyHandler({root:data});   // ⑤ the early steps' data and autosave (refused while a request runs)
const handleLate=createLateHandler({root:data});   // ⑥ info, finish, attachment, motions
// ④ the request flow (/api/requests, remake, /api/app).
const handleRequests=createRequestsHandler({root:data,kit:root,port,version:'2.0.0'});
const longPath=pathWarning(data);if(longPath)console.warn('[警告 / Warning] '+longPath);
const mime={'.html':'text/html; charset=utf-8','.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.json':'application/json','.txt':'text/plain','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.ttf':'font/ttf'};
http.createServer(async(req,res)=>{const send=(status,data,type='application/json')=>{res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(data);};try{
 if(!sameOrigin(req))return send(403,JSON.stringify({error:'Local access only'}));
  const route=new URL(req.url,'http://localhost');
 if(route.pathname==='/'&&req.method==='GET'){res.writeHead(302,{Location:'/app/','Cache-Control':'no-store'});return res.end();}
 if(await handleSettings(req,res,route.pathname))return;
 if(await handleEarly(req,res,route.pathname))return;   // ⑤ before /api/characters
 if(await handleLate(req,res,route.pathname))return;   // ⑥
 if(await handleRequests(req,res,route.pathname))return;
 if(await handleCharacters(req,res,route.pathname))return;
 if(route.pathname.startsWith('/api/'))return send(404,JSON.stringify({error:{code:'not_found',message:'Not found'}}));
 if(req.method!=='GET')return send(405,JSON.stringify({error:'Read only'}));
 if(!['127.0.0.1','localhost'].includes((req.headers.host||'').split(':')[0]))return send(403,JSON.stringify({error:'Local access only'}));
 const u=new URL(req.url,'http://localhost');
 const rel=decodeURIComponent(u.pathname.slice(1))+(u.pathname.endsWith('/')?'index.html':'');
 const file=path.resolve(pub,rel);if(!file.startsWith(pub+path.sep))return send(403,'{}');
 return send(200,await fs.readFile(file),mime[path.extname(file)]||'application/octet-stream');
 }catch(e){send(e.code==='ENOENT'?404:400,JSON.stringify({error:e.message}));}
}).listen(port,'127.0.0.1',()=>{process.title="Charakuru きゃらくる";console.log(`Charakuru（きゃらくる） http://127.0.0.1:${port}`);});
