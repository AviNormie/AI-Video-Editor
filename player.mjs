import {spawn} from 'child_process';import {serve,setRender,isMontage} from './serve.mjs';import {render} from './render.mjs';import {dir,ROOT} from './prep.mjs';
const n=process.argv[2];dir(n);let port=+(process.env.PORT||4747),mine=false;
setRender(async(name,o)=>(isMontage(name)?(await import('./render-montage.mjs')).render:render)(name,{...o,port}));
// a busy port is either this editor, already open, or another program: then try the next one
for(let i=0;;i++,port++)try{await serve(port);mine=true;break}catch(e){if(e.code!=='EADDRINUSE'||i>20)throw e;const r=await fetch(`http://127.0.0.1:${port}/api/root`,{signal:AbortSignal.timeout(1500)}).then(r=>r.json()).catch(()=>null);if(r?.root===ROOT)break}
const url=`http://localhost:${port}/?v=${encodeURIComponent(n)}`;console.log(mine?`${url}\nKeep this running while you edit. Ctrl+C stops it.`:`already running: ${url}`);
if(!process.env.QUIET)spawn(process.platform==='darwin'?'open':'xdg-open',[url],{stdio:'ignore'}).on('error',()=>{});
