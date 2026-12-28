// Timeline editor of a combined reel. Every edit goes through montage-lib.mjs; the picture comes from montage.js.
import {FPS,place,total,beat,snap,clipAt,srcTime,newId,trimOut,trimIn,slip,split,remove,move,insert,swap,setClip,addText,setText} from '/montage-lib.mjs';import * as stage from '/montage.js';
const $=q=>document.querySelector(q),name=new URLSearchParams(location.search).get('v'),url=p=>`/api/${p}${p.includes('?')?'&':'?'}name=${encodeURIComponent(name)}`;
const api=(p,o)=>fetch(url(p),o&&{method:'POST',body:JSON.stringify(o)}).then(async r=>{const d=await r.json();if(!r.ok)throw Object.assign(new Error(d.error),{status:r.status});return d});
const say=(s,bad)=>{$('#msg').textContent=s;$('#msg').title=s;$('#msg').style.color=bad?'var(--r)':''};
const el=(tag,props={},...kids)=>{const e=document.createElement(tag);for(const[k,v]of Object.entries(props))k in e&&k!=='list'?e[k]=v:e.setAttribute(k,v);e.append(...kids.filter(x=>x!=null&&x!==false));return e};
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x)),mmss=f=>`${Math.floor(f/FPS/60)}:${(f/FPS%60).toFixed(2).padStart(5,'0')}`;
let M,N=1,lib=[],LIB={},notes=[],peaks=[],rev,sel=null,T=0,playing=false,past=[],future=[],gesture=null,snapping=true,dirty=true,stale=false,theirs=null;
const pops=new Map(),calm=matchMedia('(prefers-reduced-motion:reduce)'),EMPTY=FPS*32;
const P=()=>place(M),selClip=()=>M.clips.find(c=>c.id===sel),selText=()=>M.texts.find(t=>t.id===sel),drawnSrc=c=>c.src[0]==='@';
// ---- thumbnails
const imgs=new Map(),turl=(id,k)=>`/v/${encodeURIComponent(name)}/work/lib/${encodeURIComponent(id)}/${String(k).padStart(4,'0')}.jpg`;
const tindex=(id,t)=>clamp(Math.floor(t*2)+1,1,LIB[id]?.thumbs||1);
function thumb(id,t){const u=turl(id,tindex(id,t));let i=imgs.get(u);if(!i){i=new Image();i.onload=()=>dirty=true;i.src=u;imgs.set(u,i)}return i.complete&&i.naturalWidth?i:null}
// ---- preview: music is the clock, a small pool of videos gets the next clips ready ahead of the playhead
const POOL=6,LEAD=4,V=Array.from({length:POOL},()=>{const v=el('video',{muted:true,preload:'auto',playsInline:true});v.onseeked=v.onloadeddata=()=>dirty=true;document.body.append(v);return v});
let audio=null,t0=0,drawn={},log=null;
const rate=c=>clamp(c.speed||1,.25,4),preroll=c=>c.freeze?0:Math.min(LEAD,Math.floor((c.in||0)*FPS/rate(c)));
const aim=(v,t)=>{if(!v.seeking&&Math.abs(v.currentTime-t)>.012)v.currentTime=t};
const playTime=(c,at)=>(c.in||0)+(c.freeze?0:(T-at)*(c.speed||1)/FPS); // second of the source the playhead is on, between frames too
function pool(all,i){const want=all.slice(i,i+POOL).filter(c=>!drawnSrc(c)),ids=new Set(want.map(c=>c.id));
 for(const v of V)if(!ids.has(v.cid)){v.cid=null;if(!v.paused)v.pause()}
 for(const c of want){let v=V.find(v=>v.cid===c.id);const u=`/v/${encodeURIComponent(name)}/work/lib/${encodeURIComponent(c.src)}.mp4`,pre=preroll(c),start=Math.max(0,(c.in||0)-pre*rate(c)/FPS)+.5/FPS;
  if(!v){const free=V.filter(v=>!v.cid);v=free.find(v=>v.u===u)||free[0];v.cid=c.id;v.pause()}if(v.u!==u){v.u=u;v.src=u;v.currentTime=start}
  const current=c===all[i],soon=playing&&!c.freeze&&(current||c.at-T<=pre);
  if(soon){if(v.playbackRate!==rate(c))v.playbackRate=rate(c);
   const t=playTime(c,c.at);
   if(current&&v.readyState&&!v.seeking&&Math.abs(v.currentTime-t)>.06*rate(c))v.currentTime=Math.max(0,t+.04*rate(c));
   if(v.paused&&v.readyState>1&&!v.seeking)v.play().catch(()=>{})}
  else{if(!v.paused)v.pause();if(v.readyState)aim(v,current?srcTime(c,Math.floor(T)-c.at)+.5/FPS:start)}}}
const pg=$('#pv').getContext('2d'),index=all=>Math.max(0,all.findLastIndex(c=>c.at<=T));
function waiting(){pg.fillStyle='#0a090c';pg.fillRect(0,0,1080,1920);pg.textAlign='center';pg.textBaseline='middle';pg.fillStyle='#ff3d86';pg.font='700 60px "JetBrains Mono"';pg.fillText('▌',540,850);pg.fillStyle='#929cc6';pg.font='700 46px "JetBrains Mono"';pg.fillText('waiting for the first cut',540,960)}
function preview(){const all=P(),f=Math.floor(T),i=index(all),c=all[i];pool(all,i);if(!c){drawn={};return waiting()}
 let img=null,used='scene';
 if(!drawnSrc(c)){const v=V.find(v=>v.cid===c.id),k=f-c.at,t=playing?playTime(c,c.at):srcTime(c,k)+.5/FPS;
  if(v&&v.readyState>1&&!v.seeking&&Math.abs(v.currentTime-t)<(playing&&!c.freeze?.14*rate(c)+.02:.03)){img=v;used='video'}
  else if(drawn.cid===c.id&&drawn.used==='video')used='hold';
  else{img=thumb(c.src,srcTime(c,k));used=img?'thumb':'hold'}}
 if(used!=='hold'){try{stage.draw(pg,M,f,img)}catch(e){say('Preview: '+e.message,1)}drawn={cid:c.id,used}}
 log?.push({f,used,audio:audio&&!audio.paused?audio.currentTime*FPS:null,cid:c.id,vt:used==='video'?img.currentTime:null,want:used==='video'?playTime(c,c.at):null})}
function seek(f){T=clamp(f,0,Math.max(0,N-1));if(playing){if(audio)audio.currentTime=T/FPS;t0=performance.now()-T/FPS*1000;V.forEach(v=>v.pause());drawn={}}dirty=true}
function play(on){if(on===playing||(on&&!N))return;playing=on;$('#play').textContent=on?'Pause':'Play';
 if(on){if(T>=N-2)T=0;t0=performance.now()-T/FPS*1000;if(audio){audio.currentTime=T/FPS;audio.play().catch(e=>say('No sound: '+e.message,1))}}else{audio?.pause();V.forEach(v=>v.pause());T=Math.floor(T)}lastF=-1;dirty=true}
let lastF=-1;
function tick(){requestAnimationFrame(tick);if(playing){const now=performance.now();
  if(audio&&!audio.paused&&!audio.ended){T=audio.currentTime*FPS;t0=now-audio.currentTime*1000}else T=(now-t0)*FPS/1000;
  if(T>=N){play(false);T=Math.max(0,N-1)}else{if(Math.floor(T)!==lastF||pops.size){lastF=Math.floor(T);preview();follow();timeline();clock()}else{const all=P();pool(all,index(all))}return}}
 if(dirty||pops.size){dirty=false;preview();timeline();clock()}}
const clock=()=>$('#time').textContent=`${mmss(Math.floor(T))} / ${mmss(N)}`;
let hidden=false;document.addEventListener('visibilitychange',()=>{if(document.hidden){if(playing){hidden=true;play(false)}}else if(hidden){hidden=false;play(true)}});
// ---- state, saving
let timer=null,chain=Promise.resolve(),pending=0;
// The assistant changed the reel and the user has something unsaved: the user picks, and the other version stays one undo away
async function conflict(){stale=true;clearTimeout(timer);timer=null;say('Not saved: the reel changed on disk',1);try{const d=await api('montage');theirs={montage:d.montage,hash:d.rev};$('#stale').hidden=false}catch(e){say(e.message,1)}}
const calmNow=()=>{stale=false;theirs=null;$('#stale').hidden=true};
function adopt(t){const music=JSON.stringify(M.music),first=!M.clips.length&&!past.length;closeEdit(false);past.push(M);future=[];gesture=null;M={...t.montage,texts:t.montage.texts||[]};rev=t.hash;calmNow();after();libReplace();if(first)scroll=0;if(JSON.stringify(M.music)!==music)refresh();say('Updated by your assistant')}
function keepMine(){past.push({...theirs.montage,texts:theirs.montage.texts||[]});rev=theirs.hash;calmNow();M={...M,approved:false};after();store()}
let incoming=null;
function settle(){if(!incoming)return;if(incoming.hash===rev){incoming=null;return}
 if(drag&&drag.kind!=='scrub'||!$('#edit').hidden)return; // wait until the gesture ends
 if(stale){theirs=incoming;incoming=null;return}
 if(timer){incoming=null;return conflict()}if(pending){chain.then(settle);return}
 const t=incoming;incoming=null;adopt(t)}
function flush(){if(!timer)return chain;clearTimeout(timer);timer=null;pending++;
 return chain=chain.then(async()=>{if(stale)return;try{rev=(await api(`save?what=montage&rev=${rev}`,M)).rev;say('Saved')}catch(e){if(e.status===409)await conflict();else say('Not saved: '+e.message,1)}}).finally(()=>pending--)}
function store(){if(stale)return say('Not saved: choose a version first',1);clearTimeout(timer);timer=setTimeout(flush,120);say('Saving…')}
addEventListener('beforeunload',e=>{if(!stale&&(timer||pending))e.preventDefault()});
function after(){N=total(M);T=clamp(T,0,Math.max(0,N-1));if(sel&&!selClip()&&!selText())sel=null;drawn={};inspector();buttons();dirty=true}
function edit(fn,g=null){const n=fn(M);if(n===M)return false;const same=g&&g===gesture;if(!same){past.push(M);future=[]}gesture=g;const was=same?past.at(-1):M;M={...n,approved:false};mineLine(describe(was,M),g);after();store();return true}
function back(a,b){const p=a.pop();if(!p)return;gesture=null;b.push(M);M={...p,approved:false};mineLine(a===past?'undo':'redo');after();store()}
function select(id,show=true){if(sel!==id){sel=id;gesture=null;inspector();buttons();libReplace()}if(id){if(show)tab('t1');const c=selClip();say(c?`Selected clip ${M.clips.indexOf(c)+1} of ${M.clips.length}`:'Selected text')}dirty=true}
function buttons(){const a=$('#approve');a.textContent=M.approved?'Approved ✓':'Approve';a.className=M.approved?'ok':'';$('#final').disabled=!M.approved||!M.clips.length;$('#draft').disabled=$('#approve').disabled=!M.clips.length;$('#final').title=M.approved?'':'Approve the reel first';
 $('#undo').disabled=!past.length;$('#redo').disabled=!future.length;$('#del').disabled=$('#dup').disabled=!sel;$('#stats').textContent=`${M.clips.length} clips, ${mmss(N)}`}
// ---- commands
const doSplit=()=>{const f=Math.floor(T);if(!edit(m=>split(m,f),'split'))return say('Move the playhead inside a clip to split it');mineLine(`split at ${mmss(f)}`,'split');gesture=lastMine=null;select(clipAt(M,f).id,false)};
const doDelete=()=>{if(!sel)return say('Click a clip or text on the timeline first');if(selClip()&&M.clips.length<2)return say('The last clip stays');edit(m=>remove(m,sel))};
const doDup=()=>{const c=selClip(),t=selText();if(!c&&!t)return say('Click a clip or text first');const id=newId(c?'c':'t');if(c)edit(m=>insert(m,{...c,id,fx:[...c.fx||[]]},m.clips.indexOf(c)+1));else edit(m=>addText(m,{...t,id,at:t.at+t.n}));select(id)};
const doText=()=>{const id=newId('t'),f=snapping?snap(M,Math.floor(T)):Math.floor(T);edit(m=>addText(m,{id,at:clamp(f,0,Math.max(0,N-1)),n:Math.round(beat(m)*3),y:960}));select(id)};
const bestMoment=L=>[...L.moments||[]].sort((a,b)=>b.energy-a.energy)[0]||{in:0,out:L.dur};
function insertSrc(src,m,to){const id=newId('c'),half=beat(M)/2,scene=src[0]==='@',n=scene?Math.round(beat(M)*2):Math.round(Math.max(1,Math.round(clamp((m.out-m.in)*FPS,6,beat(M)*3)/half))*half);
 edit(x=>setClip(insert(x,{id,src,in:m?.in||0,n,speed:1,zoom:1,x:0,y:0,fx:[],...(scene?{label:'NEW *CARD*'}:{})},to),id,{},LIB));select(id,false);seek(P().find(c=>c.id===id).at);say('Added '+(scene?src:'clip'))}
function replaceSel(src,m){const c=selClip();if(!c)return say('Select a clip on the timeline first');const L=LIB[src],at=L?clamp(m.in,0,Math.max(0,L.dur-c.n*(c.speed||1)/FPS)):0;edit(x=>swap(x,c.id,src,at,LIB));seek(P().find(x=>x.id===c.id).at);say('Replaced the selected clip')}
const boundary=f=>P().filter(c=>c.at+c.n/2<f).length;
// ---- footage
let open=null;
const nice=v=>typeof v==='number'?Intl.NumberFormat('en',{notation:'compact'}).format(v):v||'';
const day=d=>/^\d{8}$/.test(d)?new Date(`${d.slice(0,4)}-${d.slice(4,6)}-${d.slice(6)}T12:00`).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}):d;
const meta=L=>[!!+L.views&&`${nice(L.views)} views`,day(String(L.date||''))].filter(Boolean).join(' · ');
const draggable=(e,src,m)=>{e.draggable=true;e.addEventListener('dragstart',ev=>{ev.dataTransfer.setData('text/reel-clip',JSON.stringify({src,m}));ev.dataTransfer.effectAllowed='copy'});return e};
const scrub=(img,L)=>{img.onmousemove=e=>{const u=turl(L.id,clamp(1+Math.floor(e.offsetX/img.clientWidth*(L.thumbs||1)),1,L.thumbs||1));if(img.getAttribute('src')!==u)img.src=u};img.onmouseleave=()=>img.src=turl(L.id,tindex(L.id,bestMoment(L).in))};
const picture=(L,t=bestMoment(L).in)=>el('img',{src:turl(L.id,tindex(L.id,t)),alt:'',loading:'lazy',draggable:false});
const repBtn=(src,m,cls)=>el('button',{className:cls,textContent:'Replace selected',hidden:!selClip(),onclick:()=>replaceSel(src,m)});
const libReplace=()=>document.querySelectorAll('.rep,.rep2').forEach(b=>b.hidden=!selClip());
function footage(){const box=$('#lib'),q=$('#q').value.trim().toLowerCase();box.replaceChildren();$('#q').hidden=!!open;
 if(open){const L=LIB[open],big=picture(L);big.style.cssText='width:90px;height:150px;object-fit:cover;border-radius:8px;flex:none';scrub(big,L);
  box.append(el('div',{className:'row'},el('button',{textContent:'← All footage',onclick:()=>{const id=open;open=null;footage();const b=document.querySelector(`[data-id="${CSS.escape(id)}"] .open`);b?.focus()}}),el('strong',{textContent:meta(L)}),repBtn(L.id,bestMoment(L),'rep2 go')),
   el('div',{className:'row',style:'flex-wrap:nowrap;align-items:start'},draggable(big,L.id,bestMoment(L)),el('p',{className:'hint',textContent:L.about||L.caption||L.id})));
  for(const m of L.moments?.length?L.moments:[{in:0,out:L.dur,what:'Whole clip'}])box.append(draggable(el('div',{className:'mom'},picture(L,m.in),el('p',{},m.what||'Moment',el('small',{textContent:`${m.in.toFixed(1)}–${m.out.toFixed(1)} s${m.energy?' · energy '+m.energy+'/5':''}`})),
    el('button',{textContent:'Add at playhead',onclick:()=>insertSrc(L.id,m,boundary(T))}),repBtn(L.id,m,'rep2')),L.id,m));return}
 if(stage.SCENES?.length)box.append(el('div',{className:'row'},el('span',{className:'hint',style:'margin:0',textContent:'Add a card:'}),...stage.SCENES.map(s=>draggable(el('button',{className:'chip',textContent:s.slice(1),title:'Drag onto the timeline, or click to add at the playhead',onclick:()=>insertSrc(s,null,boundary(T))}),s,null))));
 const hits=lib.filter(L=>!q||[L.id,L.about,L.caption,L.date,...(L.moments||[]).map(m=>m.what)].join(' ').toLowerCase().includes(q)),grid=el('div',{className:'grid'});
 for(const L of hits){const img=picture(L);scrub(img,L);const b=el('button',{className:'open',title:L.about||L.caption||'',onclick:()=>{open=L.id;footage();$('#t0').scrollTop=0;$('#lib button').focus()}},img,el('span',{},meta(L),el('small',{textContent:L.about||L.caption||L.id})));
  const card=draggable(el('div',{className:'card'},b,repBtn(L.id,bestMoment(L),'rep')),L.id,bestMoment(L));card.dataset.id=L.id;grid.append(card)}
 box.append(hits.length?grid:el('p',{className:'hint',textContent:lib.length?'Nothing matches that search.':'No footage yet. Ask your assistant to add clips to the library.'}))}
// ---- inspector: built once per selection, then only its values are refreshed, so sliders keep working while dragged
let form=null,sync=[];
function field(label,input,get,set,num){const key=`${sel}:${label}`,numeric=input.tagName==='INPUT'&&input.type!=='text';
 const put=v=>{if(numeric&&(v===''||!Number.isFinite(+v)))return;set(numeric?+v:v,key)};
 input.setAttribute('aria-label',label);input.oninput=()=>put(input.value);input.onchange=()=>gesture=null;
 if(num){num=el('input',{type:'number',step:input.step,min:input.min,max:input.max,'aria-label':label+' value'});num.onchange=()=>{put(clamp(+num.value,+input.min,+input.max));gesture=null;inspector()}}
 sync.push(()=>{const v=get();if(document.activeElement!==input)input.value=v;if(num&&document.activeElement!==num)num.value=+(+v).toFixed(2)});return el('label',{},el('span',{textContent:label}),input,num)}
const range=(min,max,step)=>el('input',{type:'range',min,max,step});
const number=(props)=>el('input',{type:'number',style:'width:100px',...props});
function inspector(){const box=$('#t1'),c=selClip(),t=selText(),key=c?c.id+c.src:t?t.id:'';
 if(key!==form){form=key;sync=[];box.replaceChildren();
  if(c){const id=c.id,scene=drawnSrc(c),cur=()=>M.clips.find(x=>x.id===id)||c,set=p=>(v,g)=>edit(m=>setClip(m,id,{[p]:v},LIB),g),info=el('p',{className:'hint'});
   sync.push(()=>{const x=cur();info.textContent=`${scene?'Card '+x.src.slice(1):LIB[x.src]?.about||x.src} · ${x.n} frames (${(x.n/FPS).toFixed(2)} s)${x.note?' · '+x.note:''}`});
   const freeze=el('input',{type:'checkbox',onchange:e=>edit(m=>setClip(m,id,{freeze:e.target.checked},LIB))});sync.push(()=>freeze.checked=!!cur().freeze);
   const fx=(stage.FX||[]).map(n=>{const b=el('input',{type:'checkbox',onchange:e=>edit(m=>setClip(m,id,{fx:e.target.checked?[...cur().fx||[],n]:(cur().fx||[]).filter(x=>x!==n)},LIB))});sync.push(()=>b.checked=!!cur().fx?.includes(n));return el('label',{},b,n)});
   const length=field('Length (frames)',number({min:2,step:1}),()=>cur().n,(v,g)=>v>=2&&edit(m=>trimOut(m,id,v,LIB),g));
   box.append(info,...(scene?[field('Card text',el('textarea',{rows:3}),()=>cur().label||'',set('label')),el('p',{className:'hint',textContent:'*word* is highlighted, | starts a new line.'}),length]:
    [field('Speed',range(.25,4,.05),()=>cur().speed??1,set('speed'),true),field('Zoom',range(1,4,.05),()=>cur().zoom??1,set('zoom'),true),field('Pan left/right',range(-1,1,.05),()=>cur().x??0,set('x'),true),field('Pan up/down',range(-1,1,.05),()=>cur().y??0,set('y'),true),length,
    field('Source start (s)',number({min:0,step:.1}),()=>+(cur().in||0).toFixed(2),(v,g)=>edit(m=>slip(m,id,v-(cur().in||0),LIB),g)),el('label',{},el('span',{textContent:'Freeze frame'}),freeze)]),el('div',{className:'fx',role:'group','aria-label':'Effects'},...fx))}
  else if(t){const id=t.id,cur=()=>M.texts.find(x=>x.id===id)||t,set=p=>(v,g)=>edit(m=>setText(m,id,{[p]:v}),g);
   box.append(el('p',{className:'hint',textContent:'*word* is highlighted, | starts a new line. Double-click the block on the timeline to type there.'}),
    field('Text',el('textarea',{rows:2}),()=>cur().text,set('text')),field('Style',el('select',{},...(stage.STYLES||[]).map(s=>el('option',{value:s,textContent:s}))),()=>cur().style,set('style')),
    field('Height',range(0,1920,10),()=>cur().y??960,set('y'),true))}
  else box.append(el('p',{className:'hint',textContent:'Click a clip or a text block on the timeline to change it.'}))}
 sync.forEach(f=>f())}
// ---- notes
function noteList(){$('#notes').replaceChildren(...notes.map((n,i)=>el('div',{className:'n'},el('button',{textContent:mmss(n.t*FPS),onclick:()=>seek(Math.round(n.t*FPS))}),el('span',{textContent:(n.done?'Done: ':'')+n.text}),el('button',{textContent:'Remove',onclick:()=>{notes.splice(i,1);noteList();saveNotes()}}))));dirty=true}
const saveNotes=()=>api('save?what=notes',notes).then(()=>say('Saved'),e=>say(e.message,1));
// ---- timeline
const tl=$('#tl'),G=52,RULER=22,TY=26,LANE=21,VY=72,VH=68,MY=146,MH=40;
let ppf=6,scroll=0,drag=null,drop=null,mouse=null;
const X=f=>G+f*ppf-scroll,F=x=>(x-G+scroll)/ppf,width=()=>tl.clientWidth;
const maxScroll=()=>Math.max(0,N*ppf-(width()-G)+60),fitted=()=>(width()-G-16)/(N||EMPTY);
function zoom(k,x=G+(width()-G)/2){const f=F(x);ppf=clamp(ppf*k,Math.min(1,fitted()),60);scroll=clamp(f*ppf-(x-G),0,maxScroll());dirty=true}
const fit=()=>{ppf=fitted();scroll=0;dirty=true};
function follow(){const x=X(T);if(x>width()-60||x<G)scroll=clamp(T*ppf-(width()-G)*.2,0,maxScroll())}
function lanes(){const end=[0,0];return[...M.texts].sort((a,b)=>a.at-b.at).map(t=>{const l=t.at>=end[0]?0:1;end[l]=Math.max(end[l],t.at+t.n);return{t,l,y:TY+l*LANE}})}
function box(g,x,y,w,h,fill,r=5){g.fillStyle=fill;g.beginPath();g.roundRect(x,y,Math.max(1,w),h,r);g.fill()}
function label(g,s,x,y,w,color){if(w<14)return;g.save();g.beginPath();g.rect(x,y-9,w,18);g.clip();g.fillStyle=color;g.fillText(s,x,y);g.restore()}
const marker=(g,x)=>{g.fillStyle='#ffd873';g.fillRect(x-2,VY-6,4,VH+12);g.beginPath();g.arc(x,VY-6,5,0,7);g.fill()};
function timeline(){const W=width(),H=tl.clientHeight,k=devicePixelRatio;if(tl.width!==Math.round(W*k)||tl.height!==Math.round(H*k)){tl.width=Math.round(W*k);tl.height=Math.round(H*k)}
 const g=tl.getContext('2d');g.setTransform(k,0,0,k,0,0);g.fillStyle='#10152a';g.fillRect(0,0,W,H);g.font='700 11px Figtree';g.textBaseline='middle';
 const b=beat(M),step=b*ppf<9?4:1;
 for(let i=Math.max(0,Math.floor(F(G)/b/step)*step);i*b<=F(W);i+=step){const x=Math.round(X(i*b)),bar=i%4===0;g.fillStyle=bar?'#3a4675':'#222a4a';g.fillRect(x,bar?0:13,1,H);if(bar&&(b*4*ppf>62||i%16===0)){g.fillStyle='#929cc6';g.fillText(`${i/4+1} · ${(i*b/FPS).toFixed(1)}s`,x+4,8)}}
 for(const{t,y}of lanes()){const x=X(t.at),w=t.n*ppf,on=t.id===sel;if(x>W||x+w<G)continue;g.save();pop(g,t.id,x,y,w,LANE-2,performance.now());if(pops.has(t.id)){g.shadowColor='#ff3d86';g.shadowBlur=18}box(g,x,y,w-1,LANE-2,on?'#ffd873':'#6654b4');g.shadowBlur=0;label(g,t.text,x+8,y+10,w-14,on?'#17204d':'#fff');g.fillStyle=on?'#17204d':'#fff8';g.fillRect(x+2,y+5,2,9);g.fillRect(x+w-5,y+5,2,9);g.restore()}
 const all=P(),tw=VH*9/16;
 const now=performance.now();for(const[id,t]of pops)if(now-t>400){pops.delete(id);dirty=true}
 for(const c of[...all.filter(c=>!pops.has(c.id)),...all.filter(c=>pops.has(c.id))]){const x=X(c.at),w=c.n*ppf;if(x>W||x+w<G)continue;const on=c.id===sel,scene=drawnSrc(c);g.save();pop(g,c.id,x,VY,w,VH,now);g.beginPath();g.roundRect(x+.5,VY,Math.max(1,w-1),VH,5);g.clip();g.fillStyle=scene?'#3a2a63':'#1c4f55';g.fillRect(x,VY,w,VH);
  if(!scene)for(let q=Math.max(0,Math.floor((G-x)/tw))*tw;q<w&&x+q<W;q+=tw){const i=thumb(c.src,srcTime(c,Math.min(c.n-1,(q+Math.min(tw,w-q)/2)/ppf)));if(i)g.drawImage(i,x+q,VY,tw,VH)}
  else label(g,(c.label||'').replace(/[*]/g,'').replace(/\|/g,' '),x+5,VY+VH/2,w-7,'#fff');
  g.fillStyle='#000a';g.fillRect(x,VY,w,15);label(g,`${M.clips.findIndex(k=>k.id===c.id)+1} ${c.src}`,x+5,VY+8,w-7,'#fff');
  const tags=[c.freeze&&'freeze',(c.speed||1)!==1&&`${+(+c.speed).toFixed(2)}x`,(c.zoom||1)>1&&'zoom',...c.fx||[]].filter(Boolean).join(' · ');if(tags){g.fillStyle='#000b';g.fillRect(x,VY+VH-15,w,15);label(g,tags,x+5,VY+VH-7,w-7,'#ffd873')}
  if(drag?.kind==='move'&&drag.moved&&c.id===drag.id){g.fillStyle='#000b';g.fillRect(x,VY,w,VH)}g.restore();g.save();pop(g,c.id,x,VY,w,VH,now);
  g.strokeStyle=on?'#ffd873':'#0c0f1c';g.lineWidth=on?2.5:1;g.beginPath();g.roundRect(x+1,VY+(on?1:0),Math.max(1,w-2),VH-(on?2:0),5);g.stroke();
  if(on&&w>18){g.fillStyle='#ffd873';for(const ex of[x+2,x+w-7])g.fillRect(ex,VY+20,5,VH-40)}
  if(pops.has(c.id)){g.strokeStyle='#ff6fa6';g.lineWidth=3;g.shadowColor='#ff3d86';g.shadowBlur=18;g.beginPath();g.roundRect(x+1,VY,Math.max(1,w-2),VH,5);g.stroke()}g.restore()}
 if(!all.length){g.strokeStyle='#3a4675';g.setLineDash([6,5]);g.strokeRect(G+4,VY+.5,W-G-9,VH-1);g.setLineDash([]);g.textAlign='center';label2(g,'waiting for the first cut',(W+G)/2,VY+VH/2);g.textAlign='left'}
 box(g,G,MY,W-G,MH,'#151b33',0);if(peaks.length){g.fillStyle='#76ecd2';for(let x=G;x<W;x+=2){const s=F(x)/FPS;if(s<0||s*FPS>N)continue;const a=Math.floor(s*50),z=Math.max(a+1,Math.floor((s+2/ppf/FPS)*50));let p=0;for(let j=a;j<z;j++)p=Math.max(p,peaks[j]||0);const h=Math.max(1,p/99*(MH-6));g.fillRect(x,MY+MH/2-h/2,1.4,h)}}else label(g,'No music file',G+10,MY+MH/2,200,'#929cc6');
 for(const n of notes)if(!n.done){g.fillStyle='#ff8d73';g.fillRect(X(n.t*FPS)-3,15,7,7)}
 const end=X(N);g.fillStyle='#0c0f1ccc';if(N&&end<W)g.fillRect(end,RULER,W-end,H-RULER);
 if(drag?.kind==='move'&&drag.moved){const c=all.find(c=>c.id===drag.id),rest=all.filter(c=>c.id!==drag.id);
  g.globalAlpha=.6;box(g,drag.x-drag.off,VY-4,c.n*ppf,VH,'#76ecd2');g.globalAlpha=1;
  const nx=rest[drag.to];marker(g,X(nx?nx.at:rest.length?rest.at(-1).at+rest.at(-1).n:0))} // insertion point, on the clips as drawn now
 if(drop!==null){const nx=all[drop];marker(g,X(nx?nx.at:N))}
 const px=X(T);g.fillStyle='#fff';g.fillRect(px-1,0,2,H);g.beginPath();g.moveTo(px-7,0);g.lineTo(px+7,0);g.lineTo(px+7,8);g.lineTo(px,15);g.lineTo(px-7,8);g.fill();
 g.fillStyle='#151a2e';g.fillRect(0,0,G-3,H);for(const[s,y]of[['TEXT',TY+20],['VIDEO',VY+VH/2],['MUSIC',MY+MH/2]])label(g,s,6,y,G-8,'#929cc6');
 if(drag?.tip&&drag.moved){const w=g.measureText(drag.tip).width+14,x=clamp(drag.x+10,G,W-w),text=drag.kind[0]==='t',y=text?VY+4:TY+12;box(g,x,y,w,20,'#fff');label(g,drag.tip,x+7,y+10,w,'#17204d')}
 if(!$('#edit').hidden)placeEdit()}
const label2=(g,s,x,y)=>{g.fillStyle='#929cc6';g.fillText(s,x,y)};
// a clip or text the assistant just touched grows for a moment
function pop(g,id,x,y,w,h,now){const t=pops.get(id);if(t===undefined||calm.matches)return;const k=1+.14*Math.sin(Math.PI*clamp((now-t)/400,0,1));g.translate(x+w/2,y+h/2);g.scale(1+(k-1)*Math.min(1,60/Math.max(w,1)),k);g.translate(-x-w/2,-y-h/2)}
function hit(x,y){if(x<G)return null;if(y<RULER)return{kind:'scrub'};
 if(y>=TY&&y<VY){for(const{t,y:ly}of lanes().reverse()){const a=X(t.at),z=X(t.at+t.n);if(y>=ly&&y<ly+LANE&&x>=a&&x<=z){const e=Math.min(7,(z-a)/4);return{kind:x<a+e?'tin':x>z-e?'tout':'tmove',id:t.id}}}return{kind:'empty'}}
 if(y>=VY&&y<VY+VH){const all=P(),f=F(x),c=all.find(c=>f>=c.at&&f<c.at+c.n);if(c){const a=X(c.at),z=X(c.at+c.n),e=Math.min(8,(z-a)/4);return{kind:x<a+e?'in':x>z-e?'out':'body',id:c.id}}
  return all.length&&x>=X(N)&&x<X(N)+8?{kind:'out',id:all.at(-1).id}:{kind:'empty'}}
 return{kind:'scrub'}}
const cursor=(h,alt)=>!h?'default':h.kind==='body'?alt?'col-resize':'grab':/in$|out$/.test(h.kind)?'ew-resize':h.kind==='tmove'?'grab':'pointer';
const magnet=(f,e)=>{f=Math.round(f);if(!snapping||e.shiftKey)return f;const s=snap(M,f);return Math.abs(s-f)*ppf<=9?s:f};
const signed=d=>(d>=0?'+':'')+(d/FPS).toFixed(2)+' s';
tl.onpointerdown=e=>{if(e.button)return;const x=e.offsetX,y=e.offsetY,h=hit(x,y);if(!h)return;e.preventDefault();closeEdit(true);tl.focus({preventScroll:true});tl.setPointerCapture(e.pointerId);gesture=null;
 if(h.kind==='scrub'||h.kind==='empty'){if(h.kind==='empty')select(null);drag={kind:'scrub'};play(false);seek(Math.floor(F(x)));return}
 const c=P().find(c=>c.id===h.id),t=M.texts.find(t=>t.id===h.id);if(h.kind==='body'&&e.altKey&&!drawnSrc(c))h.kind='slip';
 select(h.id);play(false);drag={...h,x0:x,x,base:M,c,t,scroll0:scroll,off:c?x-X(c.at):0,to:c?M.clips.findIndex(k=>k.id===c.id):0,moved:false}};
tl.onpointermove=e=>{const x=e.offsetX;mouse=e;if(!drag){tl.style.cursor=cursor(hit(x,e.offsetY),e.altKey);return}drag.x=x;
 if(drag.kind==='scrub'){seek(Math.floor(F(x)));return}
 if(!drag.moved&&Math.abs(x-drag.x0)<4)return;drag.moved=true;const{kind,id,base,c,t}=drag,d=(x-drag.x0)/ppf;M=base;
 if(kind==='out'){M=trimOut(base,id,magnet(c.at+c.n+d,e)-c.at,LIB);const n=M.clips.find(k=>k.id===id).n;drag.tip=`${signed(n-c.n)} → ${(n/FPS).toFixed(2)} s`;N=total(M);T=c.at+n-1}
 else if(kind==='in'){M=trimIn(base,id,c.n-(magnet(c.at+c.n-d,e)-c.at));const n=M.clips.find(k=>k.id===id).n;drag.tip=`${signed(n-c.n)} → ${(n/FPS).toFixed(2)} s`;scroll=drag.scroll0-(c.n-n)*ppf;N=total(M);T=c.at}
 else if(kind==='slip'){M=slip(base,id,-d*(c.speed||1)/FPS,LIB);const s=M.clips.find(k=>k.id===id).in;drag.tip=`source from ${s.toFixed(2)} s`;T=c.at;drawn={}}
 else if(kind==='move'||kind==='body'){drag.kind='move';tl.style.cursor='grabbing';const f=F(x),rest=place({...base,clips:base.clips.filter(k=>k.id!==id)});
  // midpoints as they are on screen (the dragged clip still takes its space)
  drag.to=rest.filter(k=>(k.at>=c.at?k.at+c.n:k.at)+k.n/2<f).length;drag.tip=`to position ${drag.to+1}`}
 else{if(kind==='tmove'){const raw=Math.round(t.at+d);let at=magnet(raw,e);if(at===raw){const end=magnet(raw+t.n,e);at=end-t.n}M=setText(base,id,{at:clamp(at,0,N-3)})}
  else if(kind==='tin'){const at=clamp(magnet(t.at+d,e),0,t.at+t.n-3);M=setText(base,id,{at,n:t.at+t.n-at})}
  else M=setText(base,id,{n:magnet(t.at+t.n+d,e)-t.at});
  const k=M.texts.find(k=>k.id===id);drag.tip=`${(k.at/FPS).toFixed(2)} s · ${(k.n/FPS).toFixed(2)} s long`;T=clamp(kind==='tout'?k.at+k.n-1:k.at+Math.min(8,k.n-1),0,N-1)}
 dirty=true};
function endDrag(cancel){const d=drag;drag=null;dirty=true;if(!d||d.kind==='scrub')return;const next=M;M=d.base;N=total(M);
 if(!d.moved||cancel){scroll=clamp(scroll,0,maxScroll());after();if(!cancel)seek(d.c?Math.floor(clamp(F(d.x),d.c.at,d.c.at+d.c.n-1)):d.t.at+Math.min(8,d.t.n-1));return settle()}
 const changed=d.kind==='move'?edit(m=>m.clips.findIndex(k=>k.id===d.id)===d.to?m:move(m,d.id,d.to)):JSON.stringify(next)!==JSON.stringify(d.base)&&edit(()=>next);
 scroll=clamp(scroll,0,maxScroll());if(!changed)after();else if(d.kind==='move')seek(P().find(c=>c.id===d.id).at);settle()}
tl.onpointerup=()=>endDrag();tl.onpointercancel=()=>endDrag(true);tl.onpointerleave=()=>mouse=null;
// drags near the side edges scroll the timeline
setInterval(()=>{if(!drag||!mouse||drag.kind==='in')return;const d=mouse.offsetX>width()-30?14:mouse.offsetX<G+20?-14:0,s=clamp(scroll+d,0,maxScroll());if(d&&s!==scroll){drag.x0-=s-scroll;scroll=s;tl.onpointermove(mouse)}},40);
tl.ondblclick=e=>{const h=hit(e.offsetX,e.offsetY);if(h?.kind[0]!=='t')return;select(h.id);const i=$('#edit');i.value=selText().text;i.dataset.id=h.id;i.hidden=false;placeEdit();i.focus();i.select()};
function placeEdit(){const i=$('#edit'),row=lanes().find(r=>r.t.id===i.dataset.id);if(!row){i.hidden=true;return}i.style.width=clamp(row.t.n*ppf,160,360)+'px';i.style.left=clamp(X(row.t.at),G,Math.max(G,width()-i.offsetWidth))+'px';i.style.top=row.y-1+'px'}
function closeEdit(keep){const i=$('#edit');if(i.hidden)return;i.hidden=true;const id=i.dataset.id,v=i.value.trim();if(keep&&v&&v!==M.texts.find(t=>t.id===id)?.text)edit(m=>setText(m,id,{text:v}));settle()}
$('#edit').onblur=()=>closeEdit(true);$('#edit').onkeydown=e=>{e.stopPropagation();if(e.key==='Enter'||e.key==='Escape'){e.preventDefault();closeEdit(e.key==='Enter');tl.focus()}};
tl.onwheel=e=>{e.preventDefault();if(e.metaKey||e.ctrlKey)zoom(Math.exp(-e.deltaY*.01),e.offsetX);else scroll=clamp(scroll+e.deltaX+e.deltaY,0,maxScroll());dirty=true};
const mine=e=>e.dataTransfer.types.includes('text/reel-clip');
tl.ondragover=e=>{if(!mine(e))return;e.preventDefault();e.dataTransfer.dropEffect='copy';drop=boundary(F(e.offsetX));if(e.offsetX>width()-30)scroll=clamp(scroll+12,0,maxScroll());else if(e.offsetX<G+20)scroll=clamp(scroll-12,0,maxScroll());dirty=true};
tl.ondragleave=()=>{drop=null;dirty=true};
tl.ondrop=e=>{if(!mine(e))return;e.preventDefault();const{src,m}=JSON.parse(e.dataTransfer.getData('text/reel-clip')),to=boundary(F(e.offsetX));drop=null;insertSrc(src,m,to)};
// ---- terminal: the assistant's commands as they arrive, and the user's own edits
const logBox=$('#log'),seen=new Set();let lastMine=null,busyTimer;
function print(nodes){const stick=logBox.scrollTop+logBox.clientHeight>=logBox.scrollHeight-24;logBox.append(...nodes);while(logBox.childElementCount>800)logBox.firstChild.remove();if(stick)logBox.scrollTop=logBox.scrollHeight}
function mineLine(text,g=null){if(g&&lastMine?.g===g&&lastMine.e===logBox.lastChild){lastMine.e.textContent=text;return}const e=el('div',{className:'u new',textContent:text});print([e]);lastMine={g,e}}
function describe(a,b){const out=[],sec=f=>(f>=0?'+':'')+(f/FPS).toFixed(2)+' s';
 for(const[key,word]of[['clips','clip'],['texts','text']]){const was=new Map(a[key].map((x,i)=>[x.id,[x,i]])),now=new Set(b[key].map(x=>x.id)),nm=(x,i)=>x.id.length<=8?x.id:`${word} ${i+1}`;
  for(const[id,[x,i]]of was)if(!now.has(id))out.push(`delete ${nm(x,i)}`);
  const order=a[key].filter(x=>now.has(x.id)).map(x=>x.id),after=b[key].filter(x=>was.has(x.id)).map(x=>x.id),moved=key==='clips'&&order.join()!==after.join();
  if(moved){const id=after.find((id,i)=>order.filter(k=>k!==id).join()===after.filter(k=>k!==id).join())||after[0],i=b.clips.findIndex(x=>x.id===id);out.push(`move ${nm(b.clips[i],was.get(id)[1])} to ${i+1}`)}
  b[key].forEach((x,i)=>{const o=was.get(x.id)?.[0];if(!o){out.push(`add ${word==='clip'?x.src:'"'+x.text+'"'}`);return}
   const diff=[...new Set([...Object.keys(o),...Object.keys(x)])].filter(k=>JSON.stringify(o[k])!==JSON.stringify(x[k]));if(!diff.length)return;
   if(diff.includes('n')&&key==='clips')out.push(`trim ${nm(x,i)} ${sec(x.n-o.n)}`);else if(diff.includes('in')&&!diff.includes('src'))out.push(`slip ${nm(x,i)} to ${x.in.toFixed(2)} s`);
   else out.push(`set ${nm(x,i)} ${diff.map(k=>k+'='+(typeof x[k]==='number'?+x[k].toFixed(2):Array.isArray(x[k])?x[k].join(',')||'none':JSON.stringify(x[k]))).join(' ')}`)})}
 return out.slice(0,3).join(', ')||'edit'}
$('#tmin').onclick=()=>{const min=$('#term').classList.toggle('min'),b=$('#tmin');b.textContent=min?'«':'»';b.setAttribute('aria-expanded',!min);b.setAttribute('aria-label',min?'Show terminal':'Collapse terminal');logBox.scrollTop=logBox.scrollHeight};
function touched(ids){const all=P(),now=performance.now();let last=null;for(const id of ids){const c=all.find(c=>c.id===id)||M.texts.find(t=>t.id===id);if(c){pops.set(id,now);last=c}}
 if(!last||playing||drag)return;if(X(last.at)<G||X(last.at+last.n)>width())scroll=clamp(last.at*ppf-(width()-G)*.6,0,maxScroll());seek(last.at+Math.min(8,last.n-1))}
function logged(lines,old){const fresh=lines.filter(l=>{const k=l.t+l.cmd;return!seen.has(k)&&seen.add(k)});if(!fresh.length)return;
 print(fresh.flatMap(l=>[el('div',{className:'c'+(old?'':' new'),textContent:l.cmd}),l.say&&el('div',{className:'s'+(old?'':' new'),textContent:l.say})].filter(Boolean)));
 if(old){logBox.scrollTop=logBox.scrollHeight;return}
 $('#busy').hidden=false;clearTimeout(busyTimer);busyTimer=setTimeout(()=>$('#busy').hidden=true,4000);touched(fresh.map(l=>l.id).filter(Boolean));dirty=true}
function follower(){const s=new EventSource(url(`live?rev=${rev}`));const on=(n,f)=>s.addEventListener(n,e=>{try{f(JSON.parse(e.data))}catch(x){say(x.message,1);console.error(x)}});
 on('montage',d=>{incoming=d;settle()});on('log',d=>logged(d.lines,d.past));on('library',()=>refresh());on('problem',d=>say(d.error,1))}
let loading=Promise.resolve();
function assets(d){lib=d.library;LIB=Object.fromEntries(lib.map(L=>[L.id,L]));notes=d.notes;peaks=d.musicPeaks;
 const u=peaks.length&&`/v/${encodeURIComponent(name)}/${M.music.file.split('/').map(encodeURIComponent).join('/')}?${peaks.length}`;
 if(u&&audio?.dataset.u!==u){const was=playing;play(false);audio=new Audio(u);audio.dataset.u=u;audio.preload='auto';play(was)}if(!u)audio=null;if(audio)audio.volume=clamp(M.music.gain??1,0,1)}
function refresh(){return loading=loading.then(async()=>{const d=await api('montage');assets(d);imgs.clear();V.forEach(v=>{v.u=null;v.cid=null});await stage.load(lib);if(open&&!LIB[open])open=null;footage();noteList();drawn={};form=null;inspector();dirty=true}).catch(e=>say(e.message,1))}
// ---- buttons and keys
const tab=id=>{document.querySelectorAll('nav button').forEach(x=>{x.setAttribute('aria-selected',x.dataset.t===id);x.setAttribute('aria-controls',x.dataset.t)});document.querySelectorAll('.tab').forEach(t=>t.hidden=t.id!==id)};
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>tab(b.dataset.t));tab('t0');
const cmd={play:()=>play(!playing),split:doSplit,del:doDelete,dup:doDup,addt:doText,undo:()=>back(past,future),redo:()=>back(future,past),zi:()=>zoom(1.4),zo:()=>zoom(1/1.4),fit,snap:()=>{snapping=!snapping;$('#snap').setAttribute('aria-pressed',snapping)}};
for(const[id,f]of Object.entries(cmd))$('#'+id).onclick=f;
$('#view').onclick=cmd.play;$('#q').oninput=footage;$('#theirs').onclick=()=>theirs&&adopt(theirs);$('#mine').onclick=()=>theirs&&keepMine();
addEventListener('keydown',e=>{if(!M||e.target.matches('input,textarea,select'))return;const k=e.key.toLowerCase(),meta=e.metaKey||e.ctrlKey;
 if(meta&&k==='z'){e.preventDefault();e.shiftKey?cmd.redo():cmd.undo();return}if(meta||e.altKey)return;
 const step=d=>{play(false);seek(Math.round(Math.floor(T)+d*(e.shiftKey?beat(M):1)));follow()},near=d=>{const all=P();if(!all.length)return;const i=selClip()?all.findIndex(c=>c.id===sel)+d:index(all),c=all[clamp(i,0,all.length-1)];play(false);select(c.id);seek(c.at);follow()};
 const keys={' ':cmd.play,s:doSplit,delete:doDelete,backspace:doDelete,d:doDup,t:doText,arrowleft:()=>step(-1),arrowright:()=>step(1),arrowup:()=>near(-1),arrowdown:()=>near(1),home:()=>{seek(0);follow()},end:()=>{seek(N-1);follow()},'+':cmd.zi,'=':cmd.zi,'-':cmd.zo,escape:()=>drag?endDrag(true):select(null)};
 if(!keys[k])return;e.preventDefault();keys[k]()});
$('#note').onkeydown=e=>{e.stopPropagation();if(e.key==='Enter'&&e.target.value.trim()){notes.push({t:+(Math.floor(T)/FPS).toFixed(2),beat:null,text:e.target.value.trim(),done:false});notes.sort((a,b)=>a.t-b.t);e.target.value='';noteList();saveNotes()}};
$('#approve').onclick=()=>{gesture=null;M={...M,approved:!M.approved};mineLine(M.approved?'approve':'unapprove');buttons();store()};
async function exp(draft){try{await flush();if(stale)return;if((await api('montage')).rev!==rev)return conflict();await api('render',{draft});say('Exporting…');const t=setInterval(async()=>{const j=await api('job');say(j.error||(j.file?'Saved to '+j.file:j.msg),!!j.error);if(!j.busy)clearInterval(t)},700)}catch(e){say(e.message,1)}}
$('#draft').onclick=()=>exp(true);$('#final').onclick=()=>exp(false);
new ResizeObserver(()=>dirty=true).observe(tl);
try{const d=await api('montage');M={...d.montage,texts:d.montage.texts||[]};rev=d.rev;assets(d);N=total(M);
 document.title=name+' | AI Video Editor';$('#name').textContent=name;$('#ttitle').textContent=`edit ${name}`;await stage.load(lib);
 for(const c of M.clips)if(!drawnSrc(c))thumb(c.src,c.in||0);footage();noteList();inspector();buttons();fit();tick();follower()}catch(e){say(e.message,1);document.body.dataset.error=e.message}
window.__ed={get s(){return{M,T,N,playing,sel,rev,stale,ppf,scroll,past:past.length,future:future.length,pending:!!timer||pending>0}},X,F,lanes:()=>lanes(),record:()=>log=[],get log(){return log},get audio(){return audio}};
