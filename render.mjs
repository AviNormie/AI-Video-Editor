// node render.mjs <name> stills|draft|final     one clip per beat, cached by content, then joined
import fs from 'fs';import {fileURLToPath} from 'url';import path from 'path';import {spawn,execFile} from 'child_process';import {promisify} from 'util';import {createHash} from 'crypto';import {createRequire} from 'module';
import {ROOT,PY,project} from './prep.mjs';import {serve,sinks,setRender} from './serve.mjs';import {layout,total,kept,beats,captions,FPS,W,H,SPLIT} from './lib.mjs';
const run=promisify(execFile),{chromium}=createRequire(import.meta.url)('playwright-core');
const code=()=>createHash('sha1').update(['stage.js','lib.mjs','render.mjs'].map(f=>fs.readFileSync(path.join(ROOT,f))).join()).digest('hex');
const isFull=b=>b.scene==='prompt',isFace=b=>b.scene==='face';
async function browser(port,n,list){const B=await chromium.launch({channel:undefined,headless:true,args:process.platform==='darwin'?['--use-angle=metal']:[]}),P=[];
 for(let i=0;i<n;i++){const p=await B.newPage();p.on('pageerror',e=>console.error('page:',e.message));await p.goto(`http://127.0.0.1:${port}/blank`);
  await p.evaluate(async list=>{const s=await import('/stage.js');await s.load(list);const c=new OffscreenCanvas(1080,1920),g=c.getContext('2d',{willReadFrequently:true});
   window.frame=async(b,t,cap)=>{await s.ready(b,t);s.draw(g,b,t,cap);return s.bottom(b)};
   window.go=async(id,b,n,caps)=>{let h=0,send=null;for(let f=0;f<n;f++){const k=caps.find(c=>f>=c.f0&&f<c.f1);h=await frame(b,f/30,k?.text);const d=new Blob([g.getImageData(0,0,1080,h).data]);await send;send=fetch('/push/'+id,{method:'POST',body:d}).then(r=>{if(!r.ok)throw new Error('push '+r.status)})}await send;return h};
   window.png=async()=>{const b=new Uint8Array(await(await c.convertToBlob()).arrayBuffer());let s='';for(let i=0;i<b.length;i+=32768)s+=String.fromCharCode(...b.subarray(i,i+32768));return btoa(s)};
  },list);P.push(p)}return{B,P}}
// the raw pieces that play during [f0,f1)
const pieces=(L,f0,f1)=>L.flatMap(s=>{const a=Math.max(f0,s.at),b=Math.min(f1,s.at+s.n);return b>a?[{src:s.src,a:s.a+a-s.at,n:b-a}]:[]});
export async function plan(name){const p=await project(name),K=kept(p.cut.segs,p.words,p.cut.text),L=layout(p.cut.segs),all=beats(p.story,p.cut.segs,p.words,p.cut.text),B=all.filter(b=>b.f0>=0&&b.f1>b.f0),C=captions(K);
 for(const b of B){b.caps=b.nocaps?[]:C.filter(c=>c.f1>b.f0&&c.f0<b.f1).map(c=>({text:c.text,f0:c.f0-b.f0,f1:c.f1-b.f0}));b.pieces=pieces(L,b.f0,b.f1)}
 return{...p,L,K,B,all,N:total(L)}}
const args=(q,b,h,out,still)=>{const S=Object.fromEntries(q.project.sources.map(s=>[s.id,s])),a=['-v','error','-y','-f','rawvideo','-pix_fmt','rgba','-s',`${W}x${h}`,'-r',String(FPS),'-i','-'];let f='[0:v]scale=out_color_matrix=bt709:out_range=tv,format=yuva444p[g];';
 if(!isFull(b)){b.pieces.forEach(p=>a.push('-ss',Math.max(0,(p.a-.5)/FPS).toFixed(5),'-t',((p.n+(p.a?0:-.5))/FPS).toFixed(5),'-i',`${q.V}/work/${p.src}.mp4`));
  b.pieces.forEach((p,i)=>{const s=S[p.src],[x,y,w,hh]=isFace(b)?s.cropFull:s.crop;f+=`[${i+1}:v]crop=${w}:${hh}:${x}:${y},scale=${W}:${isFace(b)?H:H-SPLIT}:flags=lanczos,setsar=1,setpts=N/${FPS}/TB[p${i}];`});
  f+=b.pieces.map((_,i)=>`[p${i}]`).join('')+`concat=n=${b.pieces.length}:v=1:a=0,pad=${W}:${H}:0:${isFace(b)?0:SPLIT},format=yuv444p[v];[v][g]overlay=0:0:format=yuv444:eof_action=endall,format=yuv420p[o]`}
 else f+='[g]format=yuv420p[o]';
 return[...a,'-filter_complex',f,'-map','[o]','-an','-r',String(FPS),'-c:v','libx264','-preset',still?'ultrafast':'medium','-crf','15','-g','60','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-video_track_timescale','30000',out]};
async function clip(q,b,page,out){const id=createHash('sha1').update(out).digest('hex').slice(0,12),n=b.f1-b.f0,h=isFull(b)||isFace(b)?H:SPLIT+56,ff=spawn('ffmpeg',args(q,b,h,out+'.tmp.mp4'),{stdio:['pipe','inherit','pipe']});let err='';ff.stderr.on('data',d=>err+=d);ff.stdin.on('error',()=>{});
 const done=new Promise((ok,no)=>ff.on('close',c=>c?no(new Error(`${b.id}: ${err.slice(-600)}`)):ok()));done.catch(()=>{});
 sinks.set(id,d=>new Promise((ok,no)=>{if(ff.exitCode!==null)return no(new Error('ffmpeg stopped'));ff.stdin.write(d,e=>e?no(e):ok())}));
 try{const{caps,pieces,...bb}=b;await page.evaluate(([id,b,n,c])=>window.go(id,b,n,c),[id,bb,n,caps]);ff.stdin.end();await done}catch(e){ff.kill();await done.catch(x=>{throw x});throw e}finally{sinks.delete(id)}
 const got=+(await run('ffprobe',['-v','error','-count_packets','-select_streams','v','-show_entries','stream=nb_read_packets','-of','csv=p=0',out+'.tmp.mp4'])).stdout.trim().replace(',','');if(got!==n)throw new Error(`${b.id}: ${got} frames instead of ${n}`);fs.renameSync(out+'.tmp.mp4',out)}
export async function render(name,{draft=false,log=console.log,port}={}){const q=await plan(name);
 if(!draft&&!(q.cut.approved&&q.story.approved))throw new Error('approve the cut and the storyboard in the player first, or export a draft');
 if(!q.B.length)throw new Error('the storyboard has no beats yet');const miss=q.story.beats.filter(b=>b._missing).map(b=>b._missing);if(miss.length&&!draft)throw new Error('missing footage: '+miss.join(', '));
 const V=q.V,cd=V+'/work/clips',od=V+'/out';fs.mkdirSync(cd,{recursive:true});fs.mkdirSync(od,{recursive:true});const ver=code(),src=JSON.stringify(q.project.sources.map(s=>[s.id,s.crop,s.cropFull,fs.statSync(`${V}/work/${s.id}.mp4`).mtimeMs]));
 for(const b of q.B){const{f0,f1,k0,k1,said,warn,...r}=b;b.file=`${cd}/${b.id}-${createHash('sha1').update(ver+src+(f1-f0)+JSON.stringify(r)).digest('hex').slice(0,12)}.mp4`}
 const todo=q.B.filter(b=>!fs.existsSync(b.file));let own=null;if(!port){own=await serve(0);port=own.address().port}
 log(`${q.B.length} beats, ${todo.length} to render`);
 try{if(todo.length){const k=Math.min(4,todo.length),{B,P}=await browser(port,k,todo.map(({caps,pieces,...b})=>b));let i=0,d=0;todo.sort((a,b)=>(b.f1-b.f0)-(a.f1-a.f0));try{await Promise.all(P.map(async p=>{while(i<todo.length){const b=todo[i++];await clip(q,b,p,b.file);log(`rendered ${++d} of ${todo.length}: ${b.id}`)}}))}finally{await B.close()}}
 }finally{own?.close();own?.closeAllConnections()}
 const wav=V+'/work/mix.wav';await run(PY,[ROOT+'/mix.py',V,wav,JSON.stringify(q.L.map(s=>[s.src,s.a,s.n]))]);
 const list=V+'/work/join.txt',out=`${od}/${name}${draft?'-draft':''}.mp4`;fs.writeFileSync(list,q.B.map(b=>`file '${b.file.replace(/'/g,"'\\''")}'`).join('\n'));
 await run('ffmpeg',['-v','error','-y','-f','concat','-safe','0','-i',list,'-i',wav,'-map','0:v','-map','1:a','-c:v','copy','-c:a','aac','-b:a','256k','-movflags','+faststart',out]);
 // drop clips no longer used by this cut
 const use=new Set(q.B.map(b=>path.basename(b.file)));for(const f of fs.readdirSync(cd))if(!use.has(f)&&Date.now()-fs.statSync(cd+'/'+f).mtimeMs>864e5)fs.unlinkSync(cd+'/'+f);
 const pr=JSON.parse((await run('ffprobe',['-v','error','-count_packets','-show_entries','stream=codec_type,nb_read_packets,duration','-of','json',out])).stdout).streams,v=pr.find(s=>s.codec_type==='video'),au=pr.find(s=>s.codec_type==='audio');
 if(+v.nb_read_packets!==q.N)throw new Error(`joined film has ${v.nb_read_packets} frames instead of ${q.N}`);if(Math.abs(v.duration-au.duration)>.06)throw new Error('sound and picture lengths differ');log(`wrote ${out} (${(q.N/FPS).toFixed(1)} s)`);return path.relative(ROOT,out)}
// three stills per beat: start, middle, end
export async function stills(name){const q=await plan(name),S=await serve(0),d=q.V+'/work/stills';fs.rmSync(d,{recursive:true,force:true});fs.mkdirSync(d,{recursive:true});const{B,P:[p]}=await browser(S.address().port,1,q.B.map(({caps,pieces,...b})=>b));const files=[];
 try{for(const b of q.B)for(const k of[.12,.55,.95]){const n=b.f1-b.f0,f=Math.min(n-1,Math.floor(n*k)),{caps,pieces,...bb}=b;await p.evaluate(([b,t,c])=>window.frame(b,t,c),[bb,f/FPS,caps.find(c=>f>=c.f0&&f<c.f1)?.text]);const png=`${d}/g.png`;fs.writeFileSync(png,Buffer.from(await p.evaluate(()=>window.png()),'base64'));
   let at=f,pc=b.pieces[0];for(const x of b.pieces){pc=x;if(at<x.n)break;at-=x.n}const s=q.project.sources.find(s=>s.id===pc.src),[x,y,w,h]=isFace(b)?s.cropFull:s.crop,o=`${d}/${String(files.length).padStart(3,'0')}-${b.id}.jpg`;
   await run('ffmpeg',['-v','error','-y','-ss',String((pc.a+at)/FPS),'-i',`${q.V}/work/${pc.src}.mp4`,'-i',png,'-filter_complex',`[0:v]crop=${w}:${h}:${x}:${y},scale=${W}:${isFace(b)?H:H-SPLIT},pad=${W}:${H}:0:${isFace(b)?0:SPLIT}[a];[a][1:v]overlay`,'-frames:v','1','-q:v','3',o]);files.push(o)}}finally{await B.close();S.close();S.closeAllConnections()}
 await run('ffmpeg',['-v','error','-y','-pattern_type','glob','-i',d+'/*.jpg','-vf',`scale=270:-2,tile=9x${Math.ceil(files.length/9)}:padding=6`,'-frames:v','1',d+'/sheet.png']);console.log(d+'/sheet.png');for(const b of q.all)if(b.warn||b._missing)console.log(`! ${b.id}: ${[b.warn,b._missing&&'missing '+b._missing].filter(Boolean).join('; ')}`)}
if(process.argv[1]===fileURLToPath(import.meta.url)){const[n,m]=process.argv.slice(2);await(m==='stills'?stills(n):render(n,{draft:m!=='final'})).catch(e=>{console.error(e.message);process.exit(1)})}
