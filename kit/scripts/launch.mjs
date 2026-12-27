// Started by start-windows.cmd / start-mac.command (double-click). Opens the app
// (/app/) in the default browser and keeps the server in this window.
// - This kit already running on a port: open it, do not start a second server.
// - A port used by something else: try the next one (up to 10 ports from PORT, default 8766).
// Agents keep using `npm start` (node server.mjs) directly.
import path from 'node:path';
import {spawn} from 'node:child_process';
const major=Number(process.versions.node.split('.')[0]);
if(major<22){
 console.error(`Node.js 22 以上が必要です（今は ${process.versions.node}）。https://nodejs.org/ から LTS 版を入れてから、もう一度開いてください。`);
 console.error(`Node.js 22 or later is required (found ${process.versions.node}). Install the LTS version from https://nodejs.org/ and open this file again.`);
 process.exit(1);
}
// The terminal window's name.
process.title='Charakuru きゃらくる';
if(process.stdout.isTTY&&process.platform!=='win32')process.stdout.write(String.fromCharCode(27)+']0;Charakuru きゃらくる'+String.fromCharCode(7));
const root=path.resolve(import.meta.dirname,'..');
const first=Number(process.env.PORT||8766);
if(!Number.isInteger(first)||first<1||first>65535){console.error('PORT の値が不正です。 / PORT is not a valid port number.');process.exit(1);}
// "kit": this kit answers; "other": something else listens; "free": nothing listens.
async function probe(port){
 try{
  const response=await fetch(`http://127.0.0.1:${port}/api/app`,{signal:AbortSignal.timeout(2000)});
  const state=await response.json().catch(()=>null);
  const same=state?.name==='charakuru'&&typeof state.appRoot==='string'&&path.resolve(state.appRoot).toLowerCase()===root.toLowerCase();
  return same?'kit':'other';
 }catch(e){
  return e?.cause?.code==='ECONNREFUSED'?'free':'other';
 }
}
function openBrowser(url){
 const [command,args]=process.platform==='win32'?['cmd',['/c','start','""',url]]:process.platform==='darwin'?['open',[url]]:['xdg-open',[url]];
 try{spawn(command,args,{stdio:'ignore',detached:true,windowsVerbatimArguments:process.platform==='win32'}).unref();}
 catch{console.log(`ブラウザで ${url} を開いてください。 / Open ${url} in your browser.`);}
}
for(let port=first;port<first+10&&port<=65535;port++){
 const found=await probe(port);
 if(found==='other')continue;
 const url=`http://127.0.0.1:${port}/app/`;
 if(found==='kit'){
  console.log(`きゃらくるは起動済みです。ブラウザで開きます：${url}`);
  console.log(`Charakuru is already running. Opening ${url}`);
  openBrowser(url);process.exit(0);
 }
 process.env.PORT=String(port);
 await import('../server.mjs');
 for(let i=0;i<50&&await probe(port)!=='kit';i++)await new Promise(r=>setTimeout(r,100));
 console.log('');
 console.log(`ブラウザで ${url} を開きます。このウィンドウを閉じると、アプリが終了します。`);
 console.log(`Opening ${url} in your browser. Closing this window stops the app.`);
 openBrowser(url);
 // The server keeps this process (and the window) alive.
 await new Promise(()=>{});
}
console.error(`ポート ${first}〜${first+9} がほかのアプリで使われています。PORT に別の番号を指定して起動してください（例：PORT=8800）。`);
console.error(`Ports ${first}-${first+9} are used by other applications. Set PORT to another number and start again (for example PORT=8800).`);
process.exit(1);
