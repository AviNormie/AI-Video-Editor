import http from 'http';import fs from 'fs';import path from 'path';import {execFile} from 'child_process';import {promisify} from 'util';import {createHash} from 'crypto';import {ROOT,project,save,dir,J} from './prep.mjs';
const T={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.svg':'image/svg+xml','.jpg':'image/jpeg','.png':'image/png','.mp4':'video/mp4','.wav':'audio/wav','.woff2':'font/woff2','.css':'text/css'};
const FONTS=[['Barlow Condensed',800,'barlow-condensed'],['Chakra Petch',700,'chakra-petch'],['Figtree',700,'figtree'],['Figtree',800,'figtree'],['JetBrains Mono',700,'jetbrains-mono']];
const css=FONTS.map(([f,w,d])=>`@font-face{font-family:"${f}";font-weight:${w};src:url(/fonts/${d}/files/${d}-latin-${w}-normal.woff2)}`).join('\n');
export const sinks=new Map(),jobs=new Map();let onRender=null;export const setRender=f=>{onRender=f};
function file(req,res,f){let s;try{s=fs.statSync(f);if(!s.isFile())throw 0}catch{res.writeHead(404).end();return}
 const h={'content-type':T[path.extname(f).toLowerCase()]||'application/octet-stream','accept-ranges':'bytes','cache-control':'no-cache'},m=/bytes=(\d*)-(\d*)/.exec(req.headers.range||'');
 if(m){const a=m[1]?+m[1]:s.size-+m[2],b=m[1]&&m[2]?Math.min(+m[2],s.size-1):s.size-1;if(a>b){res.writeHead(416).end();return}res.writeHead(206,{...h,'content-range':`bytes ${a}-${b}/${s.size}`,'content-length':b-a+1});fs.createReadStream(f,{start:a,end:b}).pipe(res)}
 else{res.writeHead(200,{...h,'content-length':s.size});fs.createReadStream(f).pipe(res)}}
const under=(r,p)=>{const f=path.resolve(r,'.'+path.sep+p);if(!f.startsWith(r+path.sep))throw new Error('outside');return f};
const body=async(req,max)=>{const c=[];let n=0;for await(const x of req){n+=x.length;if(n>max)throw new Error('too big');c.push(x)}return Buffer.concat(c)};
// combined reels: the version of montage.json (so a save never overwrites someone else's change) and the music waveform
export const isMontage=n=>/^[\w][\w .-]*$/.test(n||'')&&fs.existsSync(`${ROOT}/videos/${n}/montage.json`);
const revOf=f=>createHash('sha1').update(fs.readFileSync(f)).digest('hex').slice(0,12),waves=new Map();
async function peaks(f){const key=f+fs.statSync(f).mtimeMs;if(!waves.has(key))waves.set(key,promisify(execFile)('ffmpeg',['-v','error','-i',f,'-ac','1','-ar','8000','-f','s16le','-'],{encoding:'buffer',maxBuffer:1e8}).then(({stdout:b})=>Array.from({length:Math.ceil(b.length/320)},(_,i)=>{let m=0;for(let j=i*320;j<Math.min(b.length-1,i*320+320);j+=2)m=Math.max(m,Math.abs(b.readInt16LE(j)));return Math.round(m/32768*99)})).catch(()=>[]));return waves.get(key)}
async function montage(n){const V=dir(n),f=V+'/montage.json',rev=revOf(f),m=J(f),mf=m.music?.file&&under(V,m.music.file);
 return{montage:m,rev,library:J(V+'/library.json',[]),notes:J(V+'/notes.json',[]),musicPeaks:mf&&fs.existsSync(mf)?await peaks(mf):[]}}
// live view: the page follows edits made from outside (edit.mjs) without a reload
const streams=new Set(),mtime=f=>{try{return fs.statSync(f).mtimeMs}catch{return 0}};
function live(req,res,n,rev){const V=dir(n),F=V+'/montage.json',LOG=V+'/work/activity.log',me={n,rev};let at=0,rest='',assets=null,first=true;
 res.writeHead(200,{'content-type':'text/event-stream','cache-control':'no-cache'});res.write('retry: 1000\n\n');
 const send=(e,d)=>res.write(`event: ${e}\ndata: ${JSON.stringify(d)}\n\n`);
 const tail=()=>{const size=fs.existsSync(LOG)?fs.statSync(LOG).size:0;if(size<at){at=0;rest=''}if(size===at)return[];const b=Buffer.alloc(size-at),fd=fs.openSync(LOG,'r');fs.readSync(fd,b,0,b.length,at);fs.closeSync(fd);
  // cut at the last full line, in bytes, so a half-written line or letter waits for the next look
  const end=b.lastIndexOf(10)+1;at+=end;return b.subarray(0,end).toString().split('\n').filter(Boolean).flatMap(l=>{try{return[JSON.parse(l)]}catch{return[]}})};
 const look=()=>{try{const lines=tail(); // the log first: a line is written after its edit, so the reel read next already has it
   let m=null,mf='';try{const raw=fs.readFileSync(F),h=createHash('sha1').update(raw).digest('hex').slice(0,12),j=JSON.parse(raw);mf=j.music?.file||'';if(h!==me.rev&&Array.isArray(j.clips)){me.rev=h;m={montage:j,hash:h}}}catch{}
   const a=[V+'/library.json',V+'/notes.json',mf&&path.join(V,mf)].map(f=>f?mtime(f):0).join();
   if(assets!==null&&a!==assets)send('library',{});assets=a;
   if(m)send('montage',m);if(lines.length||first)send('log',{lines:lines.slice(-200),past:first});first=false}catch(e){send('problem',{error:String(e.message||e)})}};
 look();const t=setInterval(look,250);streams.add(me);res.on('close',()=>{clearInterval(t);streams.delete(me)})}
export function serve(port=0){return new Promise((ok,no)=>{const S=http.createServer(async(req,res)=>{try{
  // this machine only: other websites must not be able to read or change projects
  const host=(req.headers.host||'').split(':')[0],o=req.headers.origin;if(!['localhost','127.0.0.1'].includes(host)||(o&&!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o))){res.writeHead(403).end();return}
  const u=new URL(req.url,'http://x'),p=decodeURIComponent(u.pathname),js=(x,c=200)=>res.writeHead(c,{'content-type':'application/json'}).end(JSON.stringify(x));
  if(req.method==='POST'){
   if(p.startsWith('/push/')){const k=sinks.get(p.slice(6));if(!k)return js({error:'no job'},404);await k(await body(req,2e7));return js({ok:1})}
   const n=u.searchParams.get('name'),V=dir(n),d=JSON.parse(await body(req,2e7));
   if(p==='/api/save'){const w=u.searchParams.get('what');if(!['cut','story','notes','montage'].includes(w))return js({error:'what?'},400);
    if(w==='montage'){const f=`${V}/montage.json`;if(!Array.isArray(d?.clips)||!d.clips.every(c=>c&&typeof c==='object'))return js({error:'a reel needs clips'},400);if(!fs.existsSync(f)||revOf(f)!==u.searchParams.get('rev'))return js({error:'changed on disk'},409);save(f,d);const r=revOf(f);for(const s of streams)if(s.n===n)s.rev=r;return js({ok:1,rev:r})}if(w==='story')for(const b of d.beats)for(const k of Object.keys(b))if(k[0]==='_')delete b[k];save(`${V}/${w}.json`,d);return js({ok:1})}
   if(p==='/api/render'){if(jobs.get(n)?.busy)return js({error:'already exporting'},409);const j={busy:true,msg:'starting'};jobs.set(n,j);onRender(n,{draft:!!d.draft,log:m=>j.msg=m}).then(f=>{j.busy=false;j.file=f;j.msg='done'},e=>{j.busy=false;j.error=String(e.message||e)});return js({ok:1})}
   return js({error:'?'},404)}
  if(p==='/favicon.ico')return res.writeHead(204).end();if(p==='/')return file(req,res,ROOT+(isMontage(u.searchParams.get('v'))?'/montage.html':'/player.html'));if(p==='/blank')return res.writeHead(200,{'content-type':T['.html']}).end('<link rel=stylesheet href=/fonts.css>');
  if(p==='/fonts.css')return res.writeHead(200,{'content-type':'text/css'}).end(css);
  if(p==='/api/root')return js({root:ROOT});
  if(p==='/api/list')return js(fs.readdirSync(ROOT+'/videos').filter(x=>fs.existsSync(`${ROOT}/videos/${x}/project.json`)));
  if(p==='/api/project'){const{V,...d}=await project(u.searchParams.get('name'));return js(d)}
  if(p==='/api/montage')return js(await montage(u.searchParams.get('name')));
  if(p==='/api/live')return live(req,res,u.searchParams.get('name'),u.searchParams.get('rev'));
  if(p==='/api/job')return js(jobs.get(u.searchParams.get('name'))||{});
  if(p.startsWith('/icons/'))return file(req,res,under(ROOT+'/node_modules/lucide-static/icons',p.slice(7)));
  if(p.startsWith('/fonts/'))return file(req,res,under(ROOT+'/node_modules/@fontsource',p.slice(7)));
  if(p.startsWith('/v/'))return file(req,res,under(ROOT+'/videos',p.slice(3)));
  if(['/lib.mjs','/stage.js','/player.js','/montage.js','/montage-lib.mjs','/montage-ui.js'].includes(p))return file(req,res,ROOT+p);res.writeHead(404).end()
 }catch(e){if(!res.headersSent)res.writeHead(500,{'content-type':'application/json'}).end(JSON.stringify({error:String(e.message||e)}));else res.end()}});
 S.on('error',no);S.listen(port,'127.0.0.1',()=>ok(S))})}
