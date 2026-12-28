// Draws every graphic of the reel on a 1080x1920 canvas. draw(g, beat, t, caption) depends only on its arguments,
// so the live player and the export show the same picture. The speaker shows through wherever nothing is drawn.
import {W,H,SPLIT} from './lib.mjs';
export const C={navy:'#141c44',ink:'#17204d',white:'#f5f6ff',shade:'#a9bcf0',red:'#cc3a1f',yellow:'#ffd873',mint:'#76ecd2',lilac:'#c6b5ff',sky:'#9ad4ff',peach:'#ffa98c',green:'#6fdc6b',panel:'#111938',dim:'#c9d2f3'};
const TINT=[C.lilac,C.mint,C.yellow,C.sky,C.peach];
const FT={title:'"Chakra Petch"',cap:'"Barlow Condensed","Kohinoor Devanagari"',body:'Figtree,"Kohinoor Devanagari"',mono:'"JetBrains Mono"'};
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),out=x=>1-Math.pow(1-clamp(x),3),lerp=(a,b,k)=>a+(b-a)*k;
const pop=x=>{x=clamp(x);return x<=0?0:1+2.2*Math.pow(x-1,3)+1.2*Math.pow(x-1,2)}; // small overshoot
const rnd=s=>{let h=2166136261;for(const c of String(s))h=Math.imul(h^c.charCodeAt(0),16777619);return()=>{h=Math.imul(h^(h>>>15),2246822507);h=Math.imul(h^(h>>>13),3266489909);return((h^=h>>>16)>>>0)/4294967296}};

// ---------- assets
const icons=new Map(),pics=new Map();let base='';
export const iconNames=b=>[b.icon,...(b.items||[]).flatMap(i=>[i.icon,...(i.icons||[])]),'check','x','circle','pause','file-text','scissors','play','clock'].filter(Boolean);
const img=u=>new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=()=>no(new Error('missing '+u));i.src=u});
async function icon(n){if(icons.has(n))return;let s;const r=await fetch(`${base}/icons/${n}.svg`);if(!r.ok)throw new Error(`no icon called "${n}"`);s=await r.text();
 const o={};for(const[k,c]of[['ink',C.ink],['white',C.white],['mint',C.mint],['yellow',C.yellow]])o[k]=await img('data:image/svg+xml,'+encodeURIComponent(s.replace(/currentColor/g,c).replace(/width="24"/,'width="192"').replace(/height="24"/,'height="192"').replace(/stroke-width="2"/,'stroke-width="2.3"')));icons.set(n,o)}
export async function load(list,b=''){base=b;await Promise.all(['700 50px "Chakra Petch"','800 50px "Barlow Condensed"','700 40px Figtree','800 40px Figtree','700 30px "JetBrains Mono"'].map(f=>document.fonts.load(f)));
 await Promise.all([...new Set(list.flatMap(iconNames))].map(icon))}
const pic=u=>{let p=pics.get(u);if(!p){p={img:null};p.wait=img(u).then(i=>{p.img=i;if(pics.size>400)pics.delete(pics.keys().next().value)}).catch(e=>{p.err=e});pics.set(u,p)}return p};
// pictures a frame needs: media frames and speaker thumbnails
const mediaURL=(m,t)=>m&&m.dir?`${base}/${m.dir}/${String(1+Math.min(m.n-1,Math.max(0,Math.floor(t*30)))).padStart(5,'0')}.jpg`:null;
const needs=(b,t)=>[...(b._media?[mediaURL(b._media,t)]:[]),...(['timeline','hook'].includes(b.scene)?(b._thumbs||[]).map(u=>base+'/'+u):[])].filter(Boolean);
export async function ready(b,t){for(const u of needs(b,t)){const p=pic(u);await p.wait;if(p.err)throw p.err}}

// ---------- primitives (8 px corners give the pixel look)
const U=8;
function box(g,x,y,w,h,fill,{line=C.navy,drop=C.shade,u=U,edge=true}={}){x=Math.round(x);y=Math.round(y);w=Math.round(w);h=Math.round(h);
 const shape=(x,y,w,h)=>{g.fillRect(x+2*u,y,w-4*u,h);g.fillRect(x+u,y+u,w-2*u,h-2*u);g.fillRect(x,y+2*u,w,h-4*u)};
 if(edge){g.fillStyle=line;shape(x-5,y-5,w+10,h+(drop?20:10))}if(drop){g.fillStyle=drop;shape(x,y+10,w,h)}g.fillStyle=fill;shape(x,y,w,h)}
const font=(g,s,k='body',w=800)=>{g.font=`${w} ${s}px ${FT[k]}`};
function text(g,s,x,y,size,{k='body',w=800,c=C.ink,a='center',max=0,ls=0}={}){font(g,size,k,w);g.letterSpacing=ls+'px';if(max){const m=g.measureText(s).width;if(m>max){size*=max/m;font(g,size,k,w)}}g.textAlign=a;g.textBaseline='middle';g.fillStyle=c;g.fillText(s,x,y);const r=g.measureText(s).width;g.letterSpacing='0px';return r}
const ico=(g,n,x,y,s,c='ink')=>{const i=icons.get(n);if(i)g.drawImage(i[c],x-s/2,y-s/2,s,s)};
const at=(g,x,y,k,f,al=1)=>{g.save();g.globalAlpha*=al;g.translate(x,y);g.scale(k,k);f();g.restore()};
function tick(g,x,y,t){if(t<=0)return;at(g,x,y,pop(t/.22),()=>{g.fillStyle=C.navy;g.fillRect(-28,-20,56,40);g.fillRect(-20,-28,40,56);g.fillStyle=C.green;g.fillRect(-22,-14,44,28);g.fillRect(-14,-22,28,44);g.strokeStyle=C.navy;g.lineWidth=8;g.beginPath();g.moveTo(-12,1);g.lineTo(-3,10);g.lineTo(13,-9);g.stroke()})}
function sparks(g,x,y,t,seed){if(t<0||t>.7)return;const r=rnd(seed);for(let i=0;i<9;i++){const a=r()*6.28,d=(40+90*r())*out(t/.6),s=t>.5?4:8,px=Math.round((x+Math.cos(a)*d)/4)*4,py=Math.round((y+Math.sin(a)*d*.8+60*t*t)/4)*4;g.fillStyle=i%3?'#ffdc3c':C.white;g.fillRect(px-s*1.5,py-s/2,s*3,s);g.fillRect(px-s/2,py-s*1.5,s,s*3)}}
// "a *b* c" -> accent words in red
const rich=s=>String(s).split('*').map((x,i)=>({x,c:i%2?C.red:C.ink})).filter(p=>p.x);
function line(g,parts,cx,y,size,k,ls=0){font(g,size,k,700);g.letterSpacing=ls+'px';const w=parts.map(p=>g.measureText(p.x).width),tot=w.reduce((a,b)=>a+b,0);let x=cx-tot/2;g.textAlign='left';g.textBaseline='middle';parts.forEach((p,i)=>{g.fillStyle=p.c;g.fillText(p.x,x,y);x+=w[i]});g.letterSpacing='0px';return tot}

// ---------- the night city
const cache=new Map();
function city(key,h,f){let c=cache.get(key);if(!c){c=new OffscreenCanvas(W+400,h);f(c.getContext('2d'));cache.set(key,c)}return c}
function skyline(g,base,seed,col,hmin,hmax,wmin,wmax,win,dens){const r=rnd(seed);for(let x=0;x<W+400;){const w=(wmin+Math.floor(r()*(wmax-wmin)/6)*6),h=hmin+Math.floor(r()*r()*(hmax-hmin)/6)*6;g.fillStyle=col;g.fillRect(x,base-h,w,h);if(r()>.6){g.fillRect(x+w/2-12,base-h-18,24,18);if(r()>.5)g.fillRect(x+w/2-2,base-h-48,4,32)}
 for(let yy=base-h+14;yy<base-8;yy+=20)for(let xx=x+10;xx<x+w-12;xx+=18)if(r()<dens){g.fillStyle=win[Math.floor(r()*win.length)];g.fillRect(xx,yy,6,9)}x+=w+(r()>.7?6:0)}}
function bg(g,b,t,bot){const seed=b.id||'x',drift=t*9;
 [['#0c1033',0],['#0f1540',.18],['#111b50',.33],['#152361',.6],['#1a2c74',.78]].forEach(([c,y])=>{g.fillStyle=c;g.fillRect(0,Math.round(y*bot),W,bot)});
 const r=rnd('stars');for(let i=0;i<90;i++){const x=Math.floor(r()*W/4)*4,y=Math.floor(r()*bot*.72/4)*4,p=r(),tw=.35+.65*Math.abs(Math.sin(t*(.6+p*1.6)+p*20));g.globalAlpha=tw*(.4+.6*p);g.fillStyle=p>.8?'#9fd8ff':'#ffffff';g.fillRect(x,y,4,4);if(p>.93){g.fillRect(x-4,y,12,4);g.fillRect(x,y-4,4,12)}}g.globalAlpha=1;
 // clouds
 const q=rnd('cloud'+seed);for(let i=0;i<5;i++){const y=70+Math.floor(q()*bot*.42/8)*8,s=.7+q()*.8,x=((q()*1500+drift*(.5+s))%1500)-260;g.fillStyle=i%2?'#26356f':'#2f4186';for(const[a,b2,w,h]of[[0,16,176,16],[24,0,64,16],[72,-16,56,32],[16,32,120,8]])g.fillRect(Math.round((x+a*s)/4)*4,y+Math.round(b2*s/4)*4,Math.round(w*s/8)*8,Math.round(h*s/8)*8)}
 // moon
 g.save();g.translate(908,88);for(let y=0;y<14;y++)for(let x=0;x<14;x++){const d=Math.hypot(x-6.5,y-6.5),e=Math.hypot(x-9.6,y-4.2);if(d<7&&e>5.6){g.fillStyle=(x+y*3)%7==0?'#e8bf55':'#fbdf8b';g.fillRect(x*8,y*8,8,8)}}g.restore();
 const far=city('far',420,c=>skyline(c,420,'far','#22397f',110,330,54,120,['#3f5dae','#4b6cc0'],.16)),mid=city('mid',360,c=>skyline(c,360,'mid','#192b69',70,240,48,114,['#ffd873','#5fd6d0','#33508f'],.24)),near=city('near',260,c=>skyline(c,260,'near','#0c1238',90,200,60,132,['#ffd873','#62dcd4','#8fc2ff'],.38));
 const k=bot>1200?1.25:1;for(const[c,h,v]of[[far,420,.25],[mid,360,.55],[near,260,1]])g.drawImage(c,-Math.round((40+drift*v)%380),bot-44-h*k,(W+400)*k,h*k);
 // the ledge between picture and speaker
 g.fillStyle='#6fe6e0';g.fillRect(0,bot-44,W,8);g.fillStyle='#b9fff4';g.fillRect(0,bot-48,W,4);g.fillStyle='#24408e';g.fillRect(0,bot-36,W,36);g.fillStyle='#3a62b8';for(let x=0;x<W;x+=44)g.fillRect(x+4,bot-30,34,10);g.fillStyle='#16265f';g.fillRect(0,bot-10,W,10)}
function road(g,y,done){g.fillStyle='#0c1238';g.fillRect(0,y-3,W,16);g.fillStyle=done?'#6fe6c8':'#ffcf4a';g.fillRect(0,y,W,8);g.fillStyle=done?'#2a9c8a':'#b9812a';for(let x=0;x<W;x+=36)g.fillRect(x,y+2,16,4)}

// ---------- the helper: a small robot of our own
function bot(g,x,y,t,pose='stand',s=8){const hop=pose==='up'?Math.abs(Math.sin(t*9))*18:pose==='walk'?Math.abs(Math.sin(t*14))*8:0;x=Math.round(x);y=Math.round(y-hop);const R=(c,a,b,w,h)=>{g.fillStyle=c;g.fillRect(x+a*s,y+b*s,w*s,h*s)};
 const leg=pose==='walk'?Math.sin(t*14)>0:null;
 // outline, legs, body, screen
 R(C.navy,-4,-3,3,4);R(C.navy,1,-3,3,4);R('#ff8a5c',-3,-2,1,leg===true?1:2);R('#ff8a5c',2,-2,1,leg===false?1:2);
 R(C.navy,-6,-12,12,10);R(C.navy,-5,-13,10,12);R('#ffb454',-5,-12,10,9);R('#ffd873',-5,-12,10,1);R('#e08a3c',-5,-4,10,1);
 R(C.navy,-4,-11,8,5);const bl=(t%3.1)>2.96;const up=pose==='up';
 if(up){for(const e of[-3,1]){R('#8ff6ff',e,-9,1,1);R('#8ff6ff',e+1,-10,.5,1);R('#8ff6ff',e-.5,-10,.5,1)}}else{R('#8ff6ff',-3,bl?-8.5:-10,1.5,bl?.5:2.5);R('#8ff6ff',1.5,bl?-8.5:-10,1.5,bl?.5:2.5)}
 // antenna
 R(C.navy,-1,-16,2,4);R('#ffb454',-.5,-15,1,2);R(C.navy,-1.5,-18,3,3);R(Math.sin(t*5)>0?'#ff6a4d':'#ffd0a8',-1,-17.5,2,2);
 const arm=(sx,y0,x0,w,h)=>{R(C.navy,x0-.5,y0-.5,w+1,h+1);R('#ff8a5c',x0,y0,w,h)};
 if(up){arm(-1,-14,-8,1.5,5);arm(1,-14,6.5,1.5,5)}else if(pose==='point'){arm(-1,-8,-8,2,1.5);arm(1,-9,6,4,1.5)}else if(pose==='type'){const k=Math.sin(t*26)>0?.6:0;arm(-1,-5+k,-7,2,1.5);arm(1,-5+.6-k,5,2,1.5);R(C.navy,-8,-2.5,16,3.5);R(C.white,-7.5,-2,15,2.5);for(let i=0;i<9;i++)R(C.shade,-6.7+i*1.5,-1.5,.9,.7)}else{arm(-1,-7,-7.5,1.5,3.5);arm(1,-7,6,1.5,3.5)}}
// walks to each item as it switches on, cheers at the end
function helper(g,xs,on,t,y,rest='stand'){let i=-1;on.forEach((o,k)=>{if(t>=o-.35)i=k});const x0=xs[0]??W/2,a=i<=0?x0-(i<0?70:70*(1-out((t-on[0]+.35)/.35))):xs[i-1],b=i<0?x0-70:xs[i],k=i<0?1:clamp((t-on[i]+.35)/.35),x=lerp(a,b,k);
 const last=i===on.length-1&&i>=0&&t>on[i]+.45;bot(g,x,y,t,i>=0&&k<1?'walk':last?'up':i>=0?'point':rest)}

const title=(g,b,y=228)=>{const s=(b.title||'').toUpperCase();if(!s)return;font(g,58,'title',700);g.letterSpacing='1px';const n=b.n?String(b.n).padStart(2,'0'):'';let sz=58;const wd=()=>{font(g,sz,'title',700);return g.measureText((n?n+'  ':'')+s).width};while(wd()>860)sz-=2;const w=wd()+88;g.letterSpacing='0px';box(g,W/2-w/2,y-58,w,112,C.white);line(g,[...(n?[{x:n+'  ',c:C.ink}]:[]),{x:s,c:C.red}],W/2,y+1,sz,'title',1)};
const cover=(g,im,x,y,w,h,z=1)=>{const k=Math.max(w/im.width,h/im.height)*z,sw=w/k,sh=h/k;g.drawImage(im,(im.width-sw)/2,(im.height-sh)/2,sw,sh,x,y,w,h)};
function media(g,b,t,x,y,w,h){g.save();g.beginPath();g.rect(x,y,w,h);g.clip();g.fillStyle='#0a0f28';g.fillRect(x,y,w,h);const p=b._media&&pic(mediaURL(b._media,t));if(p?.img){if(b.fit==='contain'){const i=p.img,k=Math.min(w/i.width,h/i.height);g.drawImage(i,x+(w-i.width*k)/2,y+(h-i.height*k)/2,i.width*k,i.height*k)}else cover(g,p.img,x,y,w,h,1+.012*Math.min(t,8))}else if(!b._media)strip(g,b,x,y+h*.2,w,h*.6,t);g.restore()}
const thumb=(b,i)=>{const T=b._thumbs||[];return T.length?pic(base+'/'+T[i%T.length]).img:null};
function wave(g,x,y,w,h,col,seed,c2=C.ink){g.fillStyle=col;g.fillRect(x,y,w,h);const r=rnd(seed);g.fillStyle=c2;for(let i=8;i<w-8;i+=8){const e=Math.abs(Math.sin(i*.021+r())*Math.sin(i*.007+2))*.8+.12;const a=Math.max(4,h*.8*e*(.45+.55*r()));g.fillRect(x+i,y+h/2-a/2,4,a)}}
function strip(g,b,x,y,w,h){const n=4,c=w/n;g.fillStyle='#0a0f28';g.fillRect(x,y,w,h);for(let i=0;i<n;i++){const m=thumb(b,i);g.save();g.beginPath();g.rect(x+i*c+4,y+20,c-8,h-40);g.clip();if(m)cover(g,m,x+i*c+4,y+20,c-8,h-40);else{g.fillStyle='#31437f';g.fillRect(x+i*c+4,y+20,c-8,h-40)}g.restore()}g.fillStyle=C.white;for(let i=6;i<w-10;i+=22){g.fillRect(x+i,y+6,10,7);g.fillRect(x+i,y+h-13,10,7)}}

// ---------- scenes. on[] = seconds at which each item is spoken
const S={
 hook(g,b,t){const L=String(b.title).toUpperCase().split('|').map(rich);const w=Math.max(...L.map((p,i)=>{font(g,i?60:70,'title',700);return g.measureText(p.map(q=>q.x).join('')).width}))+90,k=Math.min(1,980/w),h=L.length*78+46;
  at(g,W/2,96,k,()=>{box(g,-w/2,0,w,h,C.white);L.forEach((p,i)=>line(g,p,0,h/2+(i-(L.length-1)/2)*76+2,i?60:70,'title'))});
  const n=b.items?.length||b.steps||0,y=96+h*k+34,mh=SPLIT-60-y-(n?116:30);box(g,96,y,W-192,mh,C.white,{drop:null});media(g,b,t,108,y+12,W-216,mh-24);
  if(n){const yy=y+mh+58,x0=230,dx=(W-2*x0)/Math.max(1,n-1),on=b.on.length?b.on:Array.from({length:n},(_,i)=>.4+i*.35);g.strokeStyle=C.white;g.lineWidth=5;g.setLineDash([14,8]);g.beginPath();g.moveTo(x0,yy);g.lineTo(x0+dx*(n-1),yy);g.stroke();g.setLineDash([]);
   let last=-1;for(let i=0;i<n;i++){const d=t-on[i];if(d>=0)last=i;at(g,x0+dx*i,yy,d>=0?pop(.4+d/.25):1,()=>{box(g,-42,-30,84,60,d>=0?C.mint:C.white,{drop:null,u:6});text(g,String(i+1),0,2,40)});sparks(g,x0+dx*i,yy,d,'h'+i)}
   bot(g,110+(last<0?0:Math.min(1,(t-on[last])/.3)*4),SPLIT-46,t,last===n-1?'up':'point',5)}},
 cards(g,b,t){title(g,b);const I=b.items,n=I.length,gap=n>3?26:40,w=Math.min(400,(W-120-gap*(n-1))/n),h=n>3?270:300,x0=(W-(w*n+gap*(n-1)))/2,y=352;road(g,834,t>(b.on.at(-1)??9)+.4);
  I.forEach((it,i)=>{const d=t-b.on[i],x=x0+i*(w+gap),a=d>=0,lift=a?-10*out(d/.2)*(1-clamp((d-.5)/.3)):0,ic=it.icons||[it.icon||'file-text'],s=ic.length>1?Math.min(84,(w-50)/ic.length-8):120;
   box(g,x,y+lift,w,h,a?C.white:'#dfe4f8');g.save();g.globalAlpha=a?1:.55;ic.forEach((q,j)=>{const cx=x+w/2+(j-(ic.length-1)/2)*(s+10),cy=y+lift+h*.40;box(g,cx-s/2,cy-s/2,s,s,TINT[(ic.length>1?j:i)%5],{drop:null,u:6});ico(g,q,cx,cy,s*.62)});g.restore();
   text(g,it.label||'',x+w/2,y+lift+h-(it.detail?82:52),44,{max:w-40});if(it.detail)text(g,it.detail,x+w/2,y+lift+h-38,29,{w:700,c:'#4a5790',max:w-36});tick(g,x+w-14,y+lift+8,d-.18);sparks(g,x+w-14,y+8,d-.18,b.id+i)});
  helper(g,I.map((_,i)=>x0+i*(w+gap)+w/2),b.on,t,834)},
 list(g,b,t){title(g,b);const I=b.items,n=I.length,h=Math.min(112,520/n-22),y0=330+(540-n*(h+24))/2;I.forEach((it,i)=>{const d=t-b.on[i],y=y0+i*(h+24),a=d>=0,x=150+(a?10*out(d/.2)*(1-clamp((d-.4)/.3)):0),w=W-240;box(g,x,y,w,h,a?TINT[i%5]:C.white);ico(g,it.icon||'circle',x+62,y+h/2,58);
   text(g,it.label,x+114,y+h/2+2,44,{a:'left',max:it.detail?w*.46:w-170});if(it.detail){g.fillStyle='#8b98c9';g.fillRect(x+w*.62-26,y+22,3,h-44);text(g,it.detail,x+w*.62,y+h/2+2,31,{a:'left',w:700,max:w*.33})}tick(g,x+w-6,y+6,d-.2);sparks(g,x+w-6,y+6,d-.2,b.id+i)});
  let i=-1;b.on.forEach((o,k)=>{if(t>=o-.2)i=k});const yy=k=>y0+k*(h+24)+h/2+44,y=i<1?yy(Math.max(0,i)):lerp(yy(i-1),yy(i),out((t-b.on[i]+.2)/.25));bot(g,78,y,t,i===n-1&&t>b.on[i]+.4?'up':'point',5.5)},
 folders(g,b,t){title(g,b);if(b.root){font(g,46);const w=g.measureText(b.root).width+150;box(g,W/2-w/2,322,w,86,C.white,{u:6});ico(g,'file-text',W/2-w/2+54,365,48);text(g,b.root,W/2+30,367,46)}
  const I=b.items,n=I.length,w=Math.min(300,(W-140)/n-34),gap=(W-w*n)/(n+1),h=w*.56,y=560;road(g,858,t>(b.on.at(-1)??9)+.4);
  I.forEach((it,i)=>{const x=gap+i*(w+gap),d=t-b.on[i],c=[C.yellow,C.mint,C.lilac,C.sky][i%4],k=clamp((d+.1)/.3);
   g.fillStyle=C.navy;g.fillRect(x-5,y-61,w*.46+10,66);g.fillStyle=c;g.fillRect(x,y-56,w*.44,60);g.fillStyle='rgba(20,28,68,.18)';g.fillRect(x,y-24,w,28);
   if(d>-.1){const fy=lerp(y-260,y-66,out(k));g.save();g.globalAlpha=clamp(k*3);g.translate(x+w/2,fy);g.rotate(-.05*(1-k)-.03);box(g,-w*.36,0,w*.72,130,C.white,{drop:null,u:6});ico(g,it.icon||'file-text',0,38,56);g.restore()}
   box(g,x,y,w,h,c);text(g,it.label,x+w/2,y+h/2+4,42,{max:w-30});tick(g,x+w-4,y-24,d-.3);sparks(g,x+w-4,y-24,d-.3,b.id+i)});
  helper(g,I.map((_,i)=>gap+i*(w+gap)+w/2),b.on,t,858)},
 code(g,b,t){title(g,b);road(g,850,t>b.hit+.4);const L=String(b.code||'').split('\n');box(g,70,330,460,330,C.panel,{drop:null});const chars=Math.floor(t*38);let c=0;L.forEach((s,i)=>{const q=s.slice(0,Math.max(0,chars-c));c+=s.length;text(g,q,106,376+i*(Math.min(52,280/L.length)),Math.min(34,250/L.length),{k:'mono',w:700,a:'left',c:i%3===1?C.mint:i%3===2?C.yellow:C.dim})});
  const d=t-b.hit;box(g,570,330,440,330,C.white,{drop:null});g.fillStyle='#9ad8ff';g.fillRect(582,342,416,306);g.fillStyle='#fff';for(const[x,y]of[[610,370],[880,440]]){g.fillRect(x,y,72,16);g.fillRect(x+16,y-14,36,16)}g.fillStyle='#58d8c4';g.fillRect(582,626,416,22);
  if(b._media)media(g,b,Math.max(0,d),582,342,416,306);else if(d>0)at(g,790,lerp(700,494,pop(d/.35)),1,()=>{box(g,-160,-46,320,92,C.yellow);text(g,b.result||'DONE',0,3,44,{k:'title',w:700,max:280})});if(d>0)sparks(g,790,494,d-.2,b.id);
  bot(g,d>0?lerp(300,790,out(d/.5)):300,850,t,d<=0?'type':d<.5?'walk':'up')},
 prompt(g,b,t){title(g,b,212);const x=54,w=W-108,y=330;const P=b.paras||[];let sz=41;const wrap=s=>{font(g,sz,'body',700);const L=[];let l=[];let wd=0;const sp=g.measureText(' ').width;for(const tok of String(s).split(/\s+/)){const m=g.measureText(tok.replace(/[[\]]/g,q=>q)).width;if(wd+m>w-110&&l.length){L.push(l);l=[];wd=0}l.push([tok,m]);wd+=m+sp}L.push(l);return L};
  let ls;for(;;){ls=P.map(wrap);const lines=ls.reduce((a,l)=>a+l.length,0);if(lines*sz*1.5+P.length*sz*.65<=860||sz<24)break;sz-=1}
  const lh=sz*1.5,hh=ls.reduce((a,l)=>a+l.length*lh+sz*.65,0)+170+(b.example?66:0);box(g,x,y,w,hh,C.panel,{drop:null,line:'#0a1030'});ico(g,'pause',x+58,y+50,38,'mint');text(g,(b.tag||'PAUSE TO COPY').toUpperCase(),x+92,y+52,28,{k:'mono',w:700,a:'left',c:C.mint});g.fillStyle='#3d4c86';g.fillRect(x+44,y+92,w-88,3);
  let yy=y+92+lh*.85,open=false;ls.forEach(L=>{for(const l of L){let xx=x+54;font(g,sz,'body',700);const sp=g.measureText(' ').width;for(const[tok,m]of l){if(tok.includes('['))open=true;text(g,tok,xx,yy,sz,{w:700,a:'left',c:open?C.yellow:C.white});if(tok.includes(']'))open=false;xx+=m+sp}yy+=lh}yy+=sz*.65});
  if(b.example){const q=y+hh-66;g.fillStyle='#3d4c86';g.fillRect(x+44,q-8,w-88,3);ico(g,'file-text',x+62,q+26,34,'mint');text(g,'EXAMPLE',x+94,q+28,24,{k:'mono',w:700,a:'left',c:C.mint});text(g,b.example,x+250,q+28,29,{w:700,a:'left',c:C.white,max:w-300})}
  bot(g,W/2+Math.sin(t*.7)*160,H-46,t,(t%4)>2.6?'up':Math.abs(Math.cos(t*.7))>.5?'walk':'stand',9)},
 broll(g,b,t){media(g,b,t,0,0,W,SPLIT);g.fillStyle='#6fe6e0';g.fillRect(0,SPLIT-8,W,8);title(g,b,120)},
 timeline(g,b,t){title(g,b);road(g,840,t>b.hit+.5);const x=78,w=W-156,y=350,d=t-b.hit,m=b.mode||'cut';box(g,x-14,y-14,w+28,320,C.panel,{drop:null,line:'#0a1030'});strip(g,b,x,y,w,176);wave(g,x,y+184,w/2,84,C.mint,'w1');wave(g,x+w/2,y+184,w/2,84,C.sky,'w2');
  if(m==='cut'){const a=clamp(d/.3),z=clamp((d-.75)/.3),cw=lerp(4,220,pop(a))*(1-out(z)),cx=x+w/2;if(d>0&&cw>6){g.fillStyle='#ffc2ad';g.fillRect(cx-cw/2,y,cw,268);g.save();g.beginPath();g.rect(cx-cw/2,y,cw,268);g.clip();g.strokeStyle='#ff8d6d';g.lineWidth=8;for(let i=-300;i<520;i+=34){g.beginPath();g.moveTo(cx-cw/2+i,y+268);g.lineTo(cx-cw/2+i+268,y);g.stroke()}g.restore();if(cw>120)at(g,cx,y+134,1,()=>{box(g,-60,-60,120,120,C.white,{drop:null,u:6});ico(g,b.icon||'scissors',0,0,78)})}if(z>=1){g.fillStyle=C.yellow;g.fillRect(cx-7,y-22,14,312);sparks(g,cx,y+100,d-1.05,b.id)}}
  const ph=m==='cut'&&d>0?x+w/2-(d<.75?120:0):x+w*clamp((t*.12)%1);if(!(m==='cut'&&d>1)){g.fillStyle=C.yellow;g.fillRect(ph-4,y-26,8,316);g.fillRect(ph-14,y-34,28,22)}
  bot(g,W/2+(d>0?0:-190*(1-clamp(t/Math.max(.4,b.hit)))),840,t,d>1.05?'up':d>0?'point':'walk')},
 flow(g,b,t){title(g,b);const I=b.items||[],n=I.length,x0=170,dx=(W-2*x0)/Math.max(1,n-1),y=420;road(g,846,t>b.hit);g.strokeStyle=C.white;g.lineWidth=5;g.setLineDash([12,8]);g.beginPath();g.moveTo(x0,y);g.lineTo(x0+dx*(n-1),y);g.stroke();g.setLineDash([]);
  I.forEach((it,i)=>{const d=t-b.on[i];at(g,x0+dx*i,y,d>=0?pop(.5+d/.3):.92,()=>{box(g,-62,-62,124,124,d>=0?[C.yellow,C.mint,C.lilac,C.sky,C.peach][i%5]:'#dfe4f8');ico(g,it.icon||'file-text',0,0,72);if(it.label)text(g,it.label,0,98,30,{c:C.white,max:dx-14})});tick(g,x0+dx*i+56,y-54,d-.15)});
  const d=t-b.hit,on=d>=0;if(b.cta){font(g,56);const w=Math.min(900,g.measureText(b.cta).width+150),yy=606;at(g,W/2,yy,on?pop(.6+d/.3):1,()=>{box(g,-w/2,-60,w,120,on?C.mint:C.white);text(g,b.cta,0,3,56,{max:w-80})});if(on)sparks(g,W/2+w/2-20,yy-40,d,b.id)}bot(g,W/2,846,t,on?'up':'stand')},
 stat(g,b,t){title(g,b);road(g,846,t>b.hit+.6);const d=clamp((t-b.hit+.35)/.6),m=String(b.value).match(/^(\D*)([\d.,]+)(.*)$/);let s=String(b.value);if(m){const dec=(m[2].split('.')[1]||'').length,v=parseFloat(m[2].replace(/,/g,''));s=m[1]+(v*out(d)).toLocaleString('en-US',{minimumFractionDigits:dec,maximumFractionDigits:dec})+m[3]}
  box(g,150,340,W-300,330,C.white);text(g,s,W/2,478,190,{k:'title',w:700,c:C.red,max:W-400});if(b.label)text(g,b.label,W/2,610,46,{max:W-380});if(d>=1)sparks(g,W-190,370,t-b.hit-.25,b.id);bot(g,W/2,846,t,d>=1?'up':'stand')},
 compare(g,b,t){title(g,b);road(g,846,t>(b.on[1]??9)+.4);(b.items||[]).slice(0,2).forEach((it,i)=>{const x=70+i*490,d=t-b.on[i],a=d>=0;at(g,x+225,510,a?1:.97,()=>{box(g,-225,-180,450,360,a?(i?C.mint:'#ffc2ad'):'#dfe4f8');ico(g,it.icon||(i?'check':'x'),0,-96,104);text(g,it.label,0,8,48,{max:400});String(it.detail||'').split('|').forEach((s,j)=>text(g,s,0,72+j*46,33,{w:700,c:'#33407a',max:400}))});if(i)tick(g,x+438,338,d-.2)});helper(g,[295,785],b.on.slice(0,2),t,846)},
 face(g,b,t){title(g,b,250)}
};
export const SCENES=Object.keys(S);
export const full=b=>b.scene==='prompt',faceOnly=b=>b.scene==='face';
export const capY=b=>full(b)?H-430:faceOnly(b)?H-520:SPLIT;
export const bottom=b=>full(b)||faceOnly(b)?H:SPLIT+56; // lowest drawn row
export function draw(g,b,t,cap){g.clearRect(0,0,W,H);g.imageSmoothingEnabled=true;g.lineJoin='miter';
 if(!faceOnly(b)&&b.scene!=='broll'){const h=full(b)?H:SPLIT;g.save();g.beginPath();g.rect(0,0,W,h);g.clip();bg(g,b,t,h);g.restore()}
 (S[b.scene]||S.face)(g,b,t);
 if(cap){const y=capY(b),s=String(cap).toUpperCase();let z=66;font(g,z,'cap',800);g.letterSpacing='1.5px';let w=g.measureText(s).width;if(w>900){z*=900/w;font(g,z,'cap',800);w=900}g.fillStyle=C.white;g.fillRect(Math.round(W/2-w/2-32),y-48,Math.round(w+64),96);g.letterSpacing='0px';text(g,s,W/2,y+3,z,{k:'cap',ls:1.5})}}
