// Loads a video folder and prepares its B-roll as numbered frames, so graphics can show footage frame by frame.
import fs from 'fs';import path from 'path';import {execFile} from 'child_process';import {promisify} from 'util';import {fileURLToPath} from 'url';import {createHash} from 'crypto';
const run=promisify(execFile);export const ROOT=path.dirname(fileURLToPath(import.meta.url));
export const PY=process.env.REEL_PYTHON||path.join(ROOT,'.venv/bin/python');
export const J=(f,d)=>fs.existsSync(f)?JSON.parse(fs.readFileSync(f,'utf8')):d;
export function save(f,o){fs.writeFileSync(f+'.tmp',JSON.stringify(o,null,1));fs.renameSync(f+'.tmp',f)}
export const dir=name=>{if(!/^[\w][\w .-]*$/.test(name||''))throw new Error('bad video name');const d=path.join(ROOT,'videos',name);if(!fs.existsSync(d))throw new Error(`no video called ${name}`);return d};
async function media(V,name,m,from=0){const f=path.resolve(V,m);if(!f.startsWith(V+path.sep))throw new Error('media must be inside the video folder: '+m);if(!fs.existsSync(f))return null;
 const key=createHash('sha1').update(m+fs.statSync(f).mtimeMs+from).digest('hex').slice(0,10),d=path.join(V,'work/media',key);
 if(!fs.existsSync(d+'/ok')){fs.rmSync(d,{recursive:true,force:true});fs.mkdirSync(d,{recursive:true});const still=/\.(png|jpe?g|webp)$/i.test(f);
  await run('ffmpeg',['-v','error','-y',...(from?['-ss',String(from)]:[]),'-i',f,...(still?['-frames:v','1']:['-t','40']),'-vf',(still?'':'fps=30,')+"scale='min(1620,iw)':-2",'-q:v','3',d+'/%05d.jpg']);fs.writeFileSync(d+'/ok','')}
 return{dir:`v/${name}/work/media/${key}`,n:fs.readdirSync(d).filter(x=>x.endsWith('.jpg')).length}}
export async function project(name){const V=dir(name),p=J(V+'/project.json'),words=J(V+'/words.json',[]),cut=J(V+'/cut.json',{segs:[],text:{}}),story=J(V+'/story.json',{beats:[]}),notes=J(V+'/notes.json',[]);
 if(!p)throw new Error(`run "./reel cut ${name}" first`);
 const s=p.sources[0],th=Array.from({length:4},(_,i)=>`v/${name}/work/strip-${s.id}/${String(1+Math.floor((i+.5)/4*Math.max(1,s.thumbs-1))).padStart(4,'0')}.jpg`);
 for(const b of story.beats){b._thumbs=th;if(b.media){b._media=await media(V,name,b.media,b.from||0);if(!b._media)b._missing=b.media}}
 return{name,V,project:p,words,cut,story,notes}}
