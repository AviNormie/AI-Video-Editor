// Edits of a combined reel ("montage"). Pure functions: take a montage, return a new one. Shared by the timeline, the export and the tests.
// Clips play back to back on one track; texts float above them; everything is counted in whole frames of the reel.
export const FPS=30,W=1080,H=1920;
export const place=M=>{let at=0;return M.clips.map(c=>{const o={...c,at};at+=c.n;return o})};
export const total=M=>M.clips.reduce((a,c)=>a+c.n,0);
export const beat=M=>FPS*60/M.bpm;                                   // frames per beat
export const snap=(M,f,step=.5)=>Math.round(Math.round(f/(beat(M)*step))*beat(M)*step);
export const clipAt=(M,f)=>place(M).findLast(c=>c.at<=f)??null;
export const srcTime=(c,k)=>(c.in||0)+(c.freeze?0:k*(c.speed||1)/FPS); // second of the source shown at the clip's k-th frame
export const textsAt=(M,f)=>M.texts.filter(t=>f>=t.at&&f<t.at+t.n);
let q=0;export const newId=p=>`${p}${Date.now().toString(36)}${(q++).toString(36)}`;
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x)),srcLen=(c,L)=>L?.[c.src]?.dur??1e9;
const longest=(c,L)=>c.freeze||c.src?.[0]==='@'?1e6:Math.max(1,Math.floor((srcLen(c,L)-(c.in||0))*FPS/(c.speed||1)));
const map=(M,id,f)=>({...M,clips:M.clips.map(c=>c.id===id?f(c):c)});
// trim. "out" changes the length; "in" moves the first frame and keeps the end where it was in the source
export const trimOut=(M,id,n,L)=>map(M,id,c=>({...c,n:clamp(Math.round(n),2,longest(c,L))}));
export const trimIn=(M,id,d)=>map(M,id,c=>{const s=c.speed||1,k=clamp(Math.round(d),c.freeze||c.src?.[0]==='@'?-1e6:-Math.floor((c.in||0)*FPS/s),c.n-2);return{...c,in:c.freeze?c.in||0:Math.max(0,(c.in||0)+k*s/FPS),n:c.n-k}});
// slip: same place and length, another moment of the source
export const slip=(M,id,sec,L)=>map(M,id,c=>({...c,in:clamp((c.in||0)+sec,0,Math.max(0,srcLen(c,L)-c.n*(c.speed||1)/FPS))}));
export const split=(M,f)=>{const c=clipAt(M,f),k=c?f-c.at:0;if(!c||k<2||c.n-k<2)return M;const i=M.clips.findIndex(x=>x.id===c.id),o=M.clips[i],r=[...M.clips];r.splice(i,1,{...o,n:k},{...o,id:newId('c'),in:srcTime(o,k),n:o.n-k});return{...M,clips:r}};
export const remove=(M,id)=>({...M,clips:M.clips.length>1?M.clips.filter(c=>c.id!==id):M.clips,texts:M.texts.filter(t=>t.id!==id)});
export const move=(M,id,to)=>{const r=M.clips.filter(c=>c.id!==id),c=M.clips.find(c=>c.id===id);if(!c)return M;r.splice(clamp(to,0,r.length),0,c);return{...M,clips:r}};
export const insert=(M,c,to)=>{const r=[...M.clips];r.splice(clamp(to,0,r.length),0,{id:newId('c'),in:0,n:24,speed:1,fx:[],...c});return{...M,clips:r}};
export const swap=(M,id,src,at,L)=>map(M,id,c=>{const o={...c,src,in:at,freeze:false};return{...o,n:Math.min(o.n,longest(o,L))}}); // other footage, same slot
export const setClip=(M,id,p,L)=>map(M,id,c=>{const o={...c,...p};return{...o,n:Math.min(o.n,longest(o,L))}});
export const addText=(M,t)=>({...M,texts:[...M.texts,{id:newId('t'),n:36,style:'slam',text:'NEW TEXT',...t}].sort((a,b)=>a.at-b.at)});
export const setText=(M,id,p)=>({...M,texts:M.texts.map(t=>t.id===id?{...t,...p,at:Math.max(0,Math.round(p.at??t.at)),n:Math.max(3,Math.round(p.n??t.n))}:t)});
