#!/usr/bin/env node
// The assistant's hand on the timeline. Every command changes videos/<name>/montage.json by one edit and is shown live in the open timeline.
//   node edit.mjs <name> <<'X' ... one command per line, "# why" at the end is shown to the user, --pace ms waits between edits
//   reset <bpm> | add <src> <in> <beats> [speed=] [zoom=] [x=] [y=] [fx=a,b] [label="..."] [freeze] [at=<index>] [id=]
//   text <atBeat> <beats> <style> "<text>" [y=] [size=] [id=] | set <id> key=value ... | move <id> <index> | del <id> | music <file>
import fs from 'fs';import {fileURLToPath} from 'url';import {J,save,dir} from './prep.mjs';import * as m from './montage-lib.mjs';
const [name,...o]=process.argv.slice(2),V=dir(name),F=V+'/montage.json',LOG=V+'/work/activity.log',pace=+(o[o.indexOf('--pace')+1]||0)*(o.includes('--pace')?1:0);fs.mkdirSync(V+'/work',{recursive:true});
const lib=Object.fromEntries(J(V+'/library.json',[]).map(x=>[x.id,x]));
export const parse=l=>{let q=null,on=false;for(let i=0;i<l.length;i++){if(l[i]==='"'&&l[i-1]!=='\\')on=!on;else if(!on&&l[i]==='#'&&/^#\s/.test(l.slice(i))&&(i===0||/\s/.test(l[i-1]))){q={index:i};break}}const say=q?l.slice(q.index).replace(/^\s*#\s/,''):'',c=(q?l.slice(0,q.index):l).trim();return{cmd:c,say,w:[...c.matchAll(/([a-z]+=)?"((?:[^"\\]|\\.)*)"|\S+/gi)].map(x=>x[2]!==undefined?(x[1]||'')+x[2]:x[0])}};
const val=v=>/^-?[\d.]+$/.test(v)?+v:v==='true'?true:v==='false'?false:v,opts=(w,M)=>{const r={};for(const x of w){const k=x.indexOf('=');if(k<0){if(x==='freeze')r.freeze=true;else throw new Error('what is "'+x+'"?');continue}const a=x.slice(0,k),v=x.slice(k+1);r[a]=a==='fx'?v.split(',').filter(Boolean):['label','text','note','id','src'].includes(a)?v:val(v)}if(r.beats!==undefined){r.n=Math.round(r.beats*m.beat(M));delete r.beats}return r};
export function apply(M,w){const[c,...a]=w,fr=b=>Math.round(+b*m.beat(M));
 if(c==='reset')return[{bpm:+a[0]||150,seed:name,music:M?.music||{file:'music.wav',gain:1},approved:false,clips:[],texts:[]},null];
 if(c==='add'){const[src,at,b,...r]=a,p=opts(r,M),i=p.at??M.clips.length;delete p.at;if(src[0]!=='@'){const l=lib[src];if(!l)throw new Error('no footage '+src);const need=+at+(p.freeze?0:fr(b)*(p.speed||1)/m.FPS);if(need>l.dur+.02)throw new Error(`${src} is only ${l.dur}s long, this needs ${need.toFixed(2)}s`)}const id=p.id||m.newId('c');return[m.insert(M,{fx:[],...p,id,src,in:+at,n:fr(b)},i),id]}
 if(c==='text'){const[at,b,style,text,...r]=a,p=opts(r,M),id=p.id||m.newId('t');return[m.addText(M,{...p,id,at:fr(at),n:fr(b),style,text}),id]}
 if(c==='music')return[{...M,music:{...M.music,file:a[0]}},null];
 const id=a[0],isC=M.clips.some(x=>x.id===id),isT=M.texts.some(x=>x.id===id);if(!isC&&!isT)throw new Error('nothing called '+id);
 if(c==='set'){const p=opts(a.slice(1),M);if(isT&&p.atbeat!==undefined){p.at=fr(p.atbeat);delete p.atbeat}return[isC?m.setClip(M,id,p,lib):m.setText(M,id,p),id]}
 if(c==='move')return[m.move(M,id,+a[1]),id];if(c==='del')return[m.remove(M,id),null];throw new Error('no command '+c)}
if(process.argv[1]===fileURLToPath(import.meta.url)){const L=fs.readFileSync(0,'utf8').split('\n').filter(l=>l.trim()&&!/^\s*\/\//.test(l));for(const l of L){const p=parse(l),before=J(F);let r;try{r=apply(before,p.w)}catch(e){console.error(`\x1b[31m✗ ${l}\n  ${e.message}\x1b[0m`);process.exit(1)}save(F,{...r[0],approved:false});fs.appendFileSync(LOG,JSON.stringify({t:Date.now(),cmd:p.cmd,say:p.say,id:r[1]})+'\n');
  console.log(`\x1b[35m$\x1b[0m ${p.cmd}${p.say?`\n  \x1b[2m# ${p.say}\x1b[0m`:''}`);if(pace)await new Promise(ok=>setTimeout(ok,pace))}
 const M=J(F);console.log(`\x1b[32m${M.clips.length} clips, ${M.texts.length} texts, ${(m.total(M)/m.FPS).toFixed(2)} s\x1b[0m`)}
