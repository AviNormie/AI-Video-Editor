// Look of the combined reel. draw(g, M, f, img) paints reel frame f on a 1080x1920 context; it depends only on its arguments,
// so the timeline preview and the export show the same picture.
import {W,H,FPS,clipAt,textsAt,beat,total} from './montage-lib.mjs';
export const C={ink:'#0a090c',white:'#fbf6f1',pink:'#ff3d86',soft:'#ffb3cf',gold:'#ffcf6b',dim:'#8d8791',red:'#ff3b3b',green:'#7dffb0'};
export const FX=['punch','push','pull','shake','rgb','glitch','flash','whip','whipup','spin','frame','tri','mirror','echo','bw','dead','warm','night','log'];
export const STYLES=['slam','type','tag','glitch','rows','soft','count'];
export const SCENES=['@black','@offline','@boot','@wall','@end'];
const F={cap:'"Barlow Condensed","Kohinoor Devanagari"',mono:'"JetBrains Mono"',body:'Figtree,"Kohinoor Devanagari"'};
const cl=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),lerp=(a,b,k)=>a+(b-a)*k,out=x=>1-Math.pow(1-cl(x),4),io=x=>{x=cl(x);return x<.5?8*x**4:1-Math.pow(-2*x+2,4)/2};
const rnd=s=>{let h=2166136261;for(const c of String(s))h=Math.imul(h^c.charCodeAt(0),16777619);return()=>{h=Math.imul(h^(h>>>15),2246822507);h=Math.imul(h^(h>>>13),3266489909);return((h^=h>>>16)>>>0)/4294967296}};
const cv=(w,h)=>new OffscreenCanvas(w,h),A=cv(W,H),a=A.getContext('2d'),B=cv(W,H),b=B.getContext('2d'),S=cv(68,120),s=S.getContext('2d');
let LIB=[],NO={},wall=[],noise;
export async function load(lib=[],base=''){LIB=lib;const o=[...lib].sort((x,y)=>String(x.date).localeCompare(String(y.date)));NO=Object.fromEntries(o.map((x,i)=>[x.id,{i:i+1,n:o.length,d:x.date}]));
 await Promise.all(['800 90px "Barlow Condensed"','700 40px "JetBrains Mono"','800 40px Figtree','700 40px Figtree'].map(f=>document.fonts.load(f)));
 if(!noise){noise=cv(512,512);const g=noise.getContext('2d'),d=g.createImageData(512,512),r=rnd('grain');for(let i=0;i<d.data.length;i+=4){const v=r()*255;d.data[i]=d.data[i+1]=d.data[i+2]=v;d.data[i+3]=255}g.putImageData(d,0,0)}
 const v=new URLSearchParams(globalThis.location?.search||'').get('v')||globalThis.__video;if(!wall.length&&v)wall=(await Promise.all(Array.from({length:16},(_,i)=>new Promise(ok=>{const m=new Image();m.onload=()=>ok(m);m.onerror=()=>ok(null);m.src=`${base}/v/${v}/work/wall/${String(i+1).padStart(2,'0')}.jpg`})))).filter(Boolean)}
const size=i=>[i.videoWidth||i.naturalWidth||i.width,i.videoHeight||i.naturalHeight||i.height];
// fill a rectangle with the picture, cropped, with zoom z and pan px,py (-1..1)
function fill(g,i,x,y,w,h,z=1,px=0,py=0){const[iw,ih]=size(i);if(!iw)return;const k=Math.max(w/iw,h/ih)*z,sw=w/k,sh=h/k;g.drawImage(i,(iw-sw)/2*(1+px),(ih-sh)/2*(1+py),sw,sh,x,y,w,h)}
const font=(g,z,k='cap',w=800)=>{g.font=`${w} ${z}px ${F[k]}`};
const parts=l=>String(l).split('*').map((x,i)=>({x,c:i%2})).filter(p=>p.x);
function line(g,l,x,y,z,{k='cap',w=800,c=C.white,ac=C.pink,al='center',ls=0,max=W-110,stroke=0}={}){const P=parts(l);font(g,z,k,w);g.letterSpacing=ls+'px';let t=P.reduce((q,p)=>q+g.measureText(p.x).width,0);if(t>max){z*=max/t;font(g,z,k,w);t=P.reduce((q,p)=>q+g.measureText(p.x).width,0)}
 let u=al==='center'?x-t/2:x;g.textAlign='left';g.textBaseline='middle';for(const p of P){if(stroke){g.lineWidth=stroke;g.strokeStyle=p.c?ac:c;g.strokeText(p.x,u,y)}else{g.fillStyle=p.c?ac:c;g.fillText(p.x,u,y)}u+=g.measureText(p.x).width}g.letterSpacing='0px';return{w:t,z}}
const shade=(g,al,y0=0,y1=H)=>{g.fillStyle=`rgba(6,4,8,${al})`;g.fillRect(0,y0,W,y1-y0)};

// ---------- the clip and its effects. k = frame inside the clip
function picture(g,c,k,img){const has=x=>c.fx?.includes(x),n=c.n,p=k/Math.max(1,n-1);let z=c.zoom||1,px=c.x||0,py=c.y||0,dx=0,dy=0,rot=0;const r=rnd(c.id+k);
 if(has('punch'))z*=1+.26*(1-out(k/7));if(has('push'))z*=1+.12*p;if(has('pull'))z*=1.14-.12*p;
 if(has('shake')){const q=Math.max(0,1-k/9)*30;dx+=(r()-.5)*2*q;dy+=(r()-.5)*2*q;z*=1.05}
 if(has('spin')){const q=1-out(k/8);rot=-.32*q;z*=1+.5*q}
 a.save();a.setTransform(1,0,0,1,0,0);a.filter=has('dead')?'grayscale(1) contrast(1.2) brightness(1.05)':has('bw')?'grayscale(1) contrast(1.3)':has('warm')?'saturate(1.18) contrast(1.06) sepia(.2)':has('night')?'brightness(1.45) contrast(1.12) saturate(1.15)':'contrast(1.1) saturate(1.16)';
 const put=(ox,oy,al)=>{a.save();a.globalAlpha=al;a.translate(W/2+ox,H/2+oy);a.rotate(rot);a.translate(-W/2,-H/2);fill(a,img,0,0,W,H,z,px,py);a.restore()};
 a.fillStyle='#000';a.fillRect(0,0,W,H);
 const wh=has('whip')||has('whipup')?1-out(k/6):0;
 if(wh>.01){const d=wh*W*1.1,m=9;for(let i=0;i<m;i++){const o=d*(1-i/m*.45);has('whip')?put(o,0,1/(i+1)):put(0,o*1.4,1/(i+1))}}
 else if(has('frame')){ // smaller, framed picture over its own blur: kind to soft footage
  const f=a.filter;s.filter='brightness(.55) saturate(1.3)';fill(s,img,0,0,68,120,1.25);a.filter='blur(26px)';a.drawImage(S,-60,-60,W+120,H+120);a.filter=f;const q=out(k/6),w=800*lerp(.86,1,q),h=1290*lerp(.86,1,q),x=W/2-w/2+dx,y=880-h/2+dy;a.save();a.translate(W/2,880);a.rotate((rnd(c.id)()-.5)*.05);a.translate(-W/2,-880);a.filter='none';a.fillStyle=C.white;a.fillRect(x-16,y-16,w+32,h+32);a.filter=f;fill(a,img,x,y,w,h,z,px,py);a.restore()}
 else if(has('tri')){for(let i=0;i<3;i++){const q=out((k-i*2)/7),y=i*H/3;a.save();a.beginPath();a.rect(0,y+4,W,H/3-8);a.clip();a.translate((i%2?-1:1)*(1-q)*W,0);fill(a,img,0,y,W,H/3,z*(1+i*.35),px,[-.4,.1,.5][i]);a.restore()}}
 else if(has('mirror')){a.save();a.beginPath();a.rect(0,0,W/2,H);a.clip();fill(a,img,0,0,W,H,z*1.05,px,py);a.restore();a.save();a.translate(W,0);a.scale(-1,1);a.beginPath();a.rect(0,0,W/2,H);a.clip();fill(a,img,0,0,W,H,z*1.05,px,py);a.restore()}
 else put(dx,dy,1);
 a.restore();
 g.drawImage(A,0,0);
 if(has('echo')){g.save();g.globalAlpha=.32*(1-p);for(let i=1;i<4;i++){const q=1+i*.09*(1-out(k/n));g.drawImage(A,W/2-W*q/2,H/2-H*q/2,W*q,H*q)}g.restore()}
 const sp=has('rgb')?Math.max(0,1-k/10)*26:0,gl=has('glitch')&&(k<7||k%17<2);
 if(sp>1||gl){const q=sp>1?sp:12;g.globalCompositeOperation='source-over';g.fillStyle='#000';g.fillRect(0,0,W,H);g.globalCompositeOperation='lighter';for(const[col,o]of[['#ff0000',-q],['#00ff00',0],['#0000ff',q]]){b.globalCompositeOperation='copy';b.drawImage(A,0,0);b.globalCompositeOperation='multiply';b.fillStyle=col;b.fillRect(0,0,W,H);g.drawImage(B,o,0)}g.globalCompositeOperation='source-over'}
 if(gl)for(let i=0;i<9;i++){const y=r()*H,h=14+r()*110,o=(r()-.5)*320;b.globalCompositeOperation='copy';b.drawImage(A,0,0);g.drawImage(B,0,y,W,h,o,y,W,h);if(i%4===0){g.fillStyle=i%8?C.pink:'#4df3ff';g.globalAlpha=.55;g.fillRect(r()*W,y,80+r()*300,8+r()*18);g.globalAlpha=1}}
 if(has('dead'))scan(g,c.id+k,.5);
 if(has('flash')){const q=Math.max(0,1-k/7)**2*.62;if(q>.01){g.fillStyle=`rgba(255,240,232,${q})`;g.fillRect(0,0,W,H)}}
 if(has('log'))log(g,c,k)}
function scan(g,seed,al){g.save();g.globalAlpha=al*.35;g.fillStyle='#000';for(let y=0;y<H;y+=6)g.fillRect(0,y,W,3);const r=rnd(seed);g.globalAlpha=al*.5;for(let i=0;i<3;i++){const y=r()*H;g.fillStyle='rgba(255,255,255,.35)';g.fillRect(0,y,W,2+r()*5)}g.restore()}
const MON='JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC'.split(' '),day=d=>{d=String(d||'').replace(/-/g,'');return d.length===8?`${d.slice(6)} ${MON[+d.slice(4,6)-1]} ${d.slice(0,4)}`:''};
function log(g,c,k){const q=NO[c.src];if(!q)return;const x=70,y=250,s1=`LOG ${String(q.i).padStart(2,'0')}/${q.n}`,s2=day(q.d);g.save();font(g,32,'mono',700);const w=Math.max(g.measureText(s1).width,g.measureText(s2).width)+76;g.fillStyle='rgba(8,6,10,.62)';g.fillRect(x-20,y-34,w,112);g.fillStyle=C.pink;g.fillRect(x-20,y-34,7,112);line(g,s1,x+12,y,34,{k:'mono',w:700,al:'left'});line(g,s2,x+12,y+44,27,{k:'mono',w:700,al:'left',c:C.soft});g.restore()}

// ---------- drawn scenes
const D={
 '@black'(g){g.fillStyle=C.ink;g.fillRect(0,0,W,H)},
 // heartbeat line that has gone flat, and a day counter
 '@offline'(g,c,k,M){g.fillStyle=C.ink;g.fillRect(0,0,W,H);const[t='offline',num='0',u='days']=String(c.label||'').split('|'),p=k/c.n,y=1330,w=k*30;g.save();g.shadowColor=C.red;g.shadowBlur=26;g.strokeStyle=C.red;g.lineWidth=6;g.beginPath();for(let x=0;x<=Math.min(W,w);x+=6){const q=x/W,b0=q<.34?[.08,.22].reduce((s,m)=>{const e=(q-m)*90;return s+(Math.abs(e)<3?-Math.sin(e*2.1)*Math.exp(-e*e*.5)*190:0)},0):0;x?g.lineTo(x,y+b0):g.moveTo(x,y+b0)}g.stroke();if(w<W){g.fillStyle='#fff';g.fillRect(w-6,y-7,14,14)}g.restore();
  const v=Math.round(+num*out((k-6)/(c.n*.62)));line(g,String(v),W/2,800,430,{c:C.white});line(g,u,W/2,1035,58,{k:'mono',w:700,c:C.dim,ls:2});line(g,t,W/2,520,52,{k:'mono',w:700,c:k%24<15?C.red:'#7a2020',ls:2});scan(g,c.id+k,.6)},
 // terminal: each line of the label is typed, the last one becomes a progress bar when it starts with %
 '@boot'(g,c,k){g.fillStyle='#07060a';g.fillRect(0,0,W,H);const L=String(c.label||'').split('|'),ch=L.reduce((s2,l)=>s2+l.length+6,0),done=k/(c.n*.8)*ch;let u=0,y=600;for(const l of L){if(done<u)break;if(l[0]==='%'){const q=cl((done-u)/(l.length+6)),n=Math.floor(q*18);line(g,'['+'█'.repeat(n)+'░'.repeat(18-n)+']',80,y,50,{k:'mono',w:700,al:'left',c:C.pink});line(g,Math.round(q*100)+'%  '+l.slice(1),80,y+84,46,{k:'mono',w:700,al:'left',c:C.white})}else{const m=l.slice(0,Math.max(0,Math.floor(done-u)));line(g,m.replace(/^!/,'')+(done<u+l.length+4&&k%10<6?'▌':''),80,y,54,{k:'mono',w:700,al:'left',c:l[0]==='$'?C.white:l[0]==='!'?C.red:C.green})}u+=l.length+6;y+=96}scan(g,c.id+k,.7);
  if(k>c.n*.8){b.globalCompositeOperation='copy';b.drawImage(g.canvas,0,0);const r=rnd(c.id+k),m=(k/c.n-.8)*5;for(let i=0;i<14;i++){const yy=r()*H,h=10+r()*160;g.drawImage(B,0,yy,W,h,(r()-.5)*700*m,yy,W,h)}}},
 // all reels at once: starts inside one tile and pulls out to the 7x7 wall. label = text over the full wall
 '@wall'(g,c,k,M,f){g.fillStyle=C.ink;g.fillRect(0,0,W,H);const p=io(k/(c.n*.72)),rev=c.fx?.includes('pull'),q=rev?1-p:p,z=lerp(7,1.02,q),m=wall[Math.floor(k/2)%Math.max(1,wall.length)];g.save();g.translate(W/2,H/2);g.rotate((1-q)*-.16+Math.sin(k*.05)*.008);g.scale(z,z);g.translate(-W/2,-H/2);if(m)g.drawImage(m,0,0,W,H);
  const r=rnd('w'+Math.floor(f/beat(M)));for(let i=0;i<5;i++){const n=Math.floor(r()*49);g.fillStyle=i%2?'rgba(255,61,134,.55)':'rgba(255,207,107,.4)';g.globalAlpha=Math.max(0,1-(f%beat(M))/8);g.fillRect(n%7*W/7,Math.floor(n/7)*H/7,W/7,H/7)}g.restore()},
 '@end'(g,c,k,M,f,img){const L=String(c.label||'').split('|');g.fillStyle=C.ink;g.fillRect(0,0,W,H);const m=wall[Math.floor(k/3)%Math.max(1,wall.length)];if(m){g.save();g.globalAlpha=.34*cl(1.2-k/c.n*.5);g.filter='grayscale(.5) blur(3px)';const z=1.1+k*.0009;g.drawImage(m,W/2-W*z/2,H/2-H*z/2,W*z,H*z);g.restore()}const v=g.createRadialGradient(W/2,900,100,W/2,900,1100);v.addColorStop(0,'rgba(255,61,134,.34)');v.addColorStop(1,'rgba(10,9,12,.82)');g.fillStyle=v;g.fillRect(0,0,W,H);
  const e=out(k/9),z=lerp(1.7,1,e),r=rnd(c.id+k),sh=Math.max(0,1-k/12)*26;g.save();g.translate(W/2+(r()-.5)*sh,820+(r()-.5)*sh);g.scale(z,z);g.globalAlpha=cl(k/3);line(g,L[0]||'',0,-120,330,{max:930});line(g,L[1]||'',0,150,330,{max:930,c:C.pink});g.restore();
  const t=k-26;if(t>0&&L[2]){const w=out(t/9);font(g,54,'body',800);const bw=g.measureText(L[2]).width+150;g.save();g.translate(W/2,1190);g.scale(w,w);g.fillStyle=C.white;g.beginPath();g.roundRect(-bw/2,-58,bw,116,58);g.fill();g.fillStyle=k%30<20?C.pink:C.soft;g.beginPath();g.arc(-bw/2+52,0,13,0,7);g.fill();line(g,L[2],22,3,54,{k:'body',c:'#17121a'});g.restore()}
  if(t>14&&L[3]){g.globalAlpha=cl((t-14)/10);line(g,L[3],W/2,1330,38,{k:'mono',w:700,c:C.soft});g.globalAlpha=1}
  if(c.shutter!==undefined){const u=Math.abs(k-c.shutter);if(u<4){g.fillStyle='#000';const h=H/2*(1-u/4);g.fillRect(0,0,W,h);g.fillRect(0,H-h,W,h)}}}
};

// ---------- texts. k = frame inside the text
const T={
 slam(g,t,k){const L=t.text.split('|'),n=L.length,z0=t.size||(n>2?190:n>1?230:260),r=rnd(t.id+k),e=out(k/5),z=lerp(1.9,1,e)*(1+.0012*k),sh=Math.max(0,1-k/8)*22,o=t.n-k;g.save();g.translate(W/2+(r()-.5)*sh,(t.y??900)+(r()-.5)*sh);g.scale(z,z);g.globalAlpha=cl(k/2+.3)*cl(o/3);g.shadowColor='rgba(0,0,0,.65)';g.shadowBlur=34;g.shadowOffsetY=6;L.forEach((l,i)=>line(g,l.toUpperCase(),0,(i-(n-1)/2)*z0*.92,z0));g.restore()},
 glitch(g,t,k){const L=t.text.split('|'),n=L.length,z=t.size||210,r=rnd(t.id+Math.floor(k/2)),h=k<8||t.n-k<5||k%19<2;L.forEach((l,i)=>{const y=(t.y??900)+(i-(n-1)/2)*z*.95,u=l.toUpperCase();if(h){const o=10+r()*26;g.save();g.globalCompositeOperation='lighter';line(g,u,W/2-o,y+(r()-.5)*20,z,{c:'#ff1d5e',ac:'#ff1d5e'});line(g,u,W/2+o,y+(r()-.5)*20,z,{c:'#19e6ff',ac:'#19e6ff'});g.restore()}g.save();g.shadowColor='rgba(0,0,0,.6)';g.shadowBlur=26;line(g,u,W/2,y,z);g.restore()})},
 type(g,t,k){const L=t.text.split('|');let c=Math.floor(k*1.1);L.forEach((l,i)=>{const m=l.slice(0,Math.max(0,c)),y=(t.y??900)+(i-(L.length-1)/2)*78;font(g,t.size||50,'mono',700);if(m){const w=g.measureText(l.replace(/\*/g,'')).width;g.fillStyle='rgba(8,6,10,.55)';g.fillRect(W/2-w/2-26,y-38,w+52,76);line(g,m+(m.split('*').length%2?'':'*')+(c<l.length&&c>=0?'▌':''),W/2-w/2,y,t.size||50,{k:'mono',w:700,al:'left'})}c-=l.length+4})},
 tag(g,t,k){const e=out(k/6)*out((t.n-k)/5),z=t.size||62,y=t.y??1400;font(g,z,'cap',800);const w=Math.min(W-150,g.measureText(t.text.replace(/\*/g,'').toUpperCase()).width)+64;g.save();g.beginPath();g.rect(W/2-w/2,y-54,w*e,108);g.clip();g.fillStyle=C.white;g.fillRect(W/2-w/2,y-52,w,104);g.fillStyle=C.pink;g.fillRect(W/2-w/2,y-52,12,104);line(g,t.text.toUpperCase(),W/2+6,y+3,z,{c:'#17121a',max:W-190});g.restore()},
 // giant rows running left and right
 rows(g,t,k){const u=t.text.toUpperCase(),z=t.size||300;font(g,z);const w=g.measureText(u+'  ').width;g.save();g.translate(W/2,H/2);g.rotate(-.12);g.translate(-W/2,-H/2);for(let i=-1;i<8;i++){const y=i*z*.92,d=(i%2?1:-1)*k*16;for(let x=-w*2+((d%w)+w)%w;x<W+w;x+=w)line(g,u,x,y,z,{al:'left',max:1e9,stroke:i%2?5:0,c:i%2?C.white:i%4?C.white:C.pink})}g.restore()},
 soft(g,t,k){const L=t.text.split('|'),z=t.size||72;g.save();g.globalAlpha=cl(k/9)*cl((t.n-k)/9);g.shadowColor='rgba(0,0,0,.75)';g.shadowBlur=30;L.forEach((l,i)=>line(g,l,W/2,(t.y??960)+(i-(L.length-1)/2)*z*1.25+10*(1-out(k/14)),z,{k:'body',w:700,ac:C.soft}));g.restore()},
 count(g,t,k){const m=t.text.match(/^(\D*)([\d,.]+)(.*?)(?:\|(.*))?$/);if(!m)return T.slam(g,t,k);const v=+m[2].replace(/,/g,'')*out(k/(t.n*.55)),d=(m[2].split('.')[1]||'').length,s1=m[1]+v.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d})+m[3],y=t.y??880;g.save();g.shadowColor='rgba(0,0,0,.7)';g.shadowBlur=34;g.globalAlpha=cl((t.n-k)/3);line(g,s1,W/2,y,t.size||350);if(m[4])line(g,m[4].toUpperCase(),W/2,y+215,88,{c:C.soft});g.restore()}
};

export function draw(g,M,f,img){g.setTransform(1,0,0,1,0,0);g.globalAlpha=1;g.globalCompositeOperation='source-over';g.filter='none';const c=clipAt(M,f);if(!c){g.fillStyle='#000';g.fillRect(0,0,W,H);return}const k=f-c.at;
 g.save();if(c.src?.[0]==='@')(D[c.src]||D['@black'])(g,c,k,M,f,img);else if(img)picture(g,c,k,img);else{g.fillStyle='#000';g.fillRect(0,0,W,H)}g.restore();
 if(c.dim)shade(g,c.dim);
 for(const t of textsAt(M,f)){g.save();(T[t.style]||T.slam)(g,t,f-t.at);g.restore()}
 // lens edge and film grain hold footage of very different quality together
 const v=g.createRadialGradient(W/2,H/2,H*.33,W/2,H/2,H*.66);v.addColorStop(0,'rgba(0,0,0,0)');v.addColorStop(1,'rgba(0,0,0,.42)');g.fillStyle=v;g.fillRect(0,0,W,H);
 if(noise){const r=rnd('n'+f),ox=Math.floor(r()*512),oy=Math.floor(r()*512);g.save();g.globalCompositeOperation='overlay';g.globalAlpha=.13;g.fillStyle=g.createPattern(noise,'repeat');g.translate(-ox,-oy);g.fillRect(0,0,W+512,H+512);g.restore()}
 const left=total(M)-f;if(left<8){g.fillStyle=`rgba(0,0,0,${1-left/8})`;g.fillRect(0,0,W,H)}}
