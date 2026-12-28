// Timing shared by the player, the export and the tests. Everything is anchored to spoken words in the RAW recording,
// so trimming the cut never moves a graphic off its word.
export const FPS=30, W=1080, H=1920, SPLIT=1003;
export const norm=s=>String(s).toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{M}\p{N}]+/gu,'');
const toks=s=>String(s).split(/\s+/).map(norm).filter(Boolean);
const fr=t=>Math.round(t*FPS);

// segments -> whole frames, with their place in the finished cut
export function layout(segs){let at=0;return segs.map(s=>{const a=fr(s.in),b=Math.max(a+1,fr(s.out)),o={...s,a,b,at,n:b-a};at+=b-a;return o})}
export const total=L=>L.length?L.at(-1).at+L.at(-1).n:0;

// words that survive the cut, with their time in the cut (seconds)
export function kept(segs,words,text={}){const out=[];for(const s of layout(segs))for(const w of words){if(w.src!==s.src)continue;const m=(w.t0+w.t1)/2*FPS;if(m<s.a||m>=s.b)continue;
  const c=x=>(s.at+Math.min(s.n,Math.max(0,x*FPS-s.a)))/FPS;out.push({...w,w:text[w.i]??w.w,s:c(w.t0),e:c(w.t1)})}
 return out.filter(w=>w.w!=='').sort((a,b)=>a.s-b.s)}

// index in list where the phrase starts, or -1
export function find(phrase,list,from=0,to=list.length){const p=toks(phrase);if(!p.length)return -1;const n=list.map(w=>norm(w.w));
 for(let i=from;i+p.length<=to;i++)if(p.every((x,k)=>n[i+k]===x))return i;return -1}

// beats -> start and end frame. A beat starts on its opening words ("say").
export function beats(story,segs,words,text){const K=kept(segs,words,text),N=total(layout(segs)),out=[];let from=0;
 for(const b of story.beats||[]){let i=find(b.say,K,from),warn='';
  if(i<0){const j=find(b.say,words);const k=j<0?-1:K.findIndex((w,x)=>x>=from&&w.src===words[j].src&&w.i>=words[j].i);
   warn=j<0?`"${b.say}" is never said`:k<0?`"${b.say}" was cut out`:`opening words were trimmed, starts on "${K[k].w}"`;i=j<0?-1:k}
  if(i<0){out.push({...b,warn,f0:-1,f1:-1,on:[]});continue}
  out.push({...b,warn,k0:i,f0:out.some(o=>o.f0>=0)?Math.max(0,fr(K[i].s-.05)):0});from=i+1}
 const live=out.filter(b=>b.f0>=0);
 live.forEach((b,i)=>{const nx=live[i+1];b.f1=nx?nx.f0:N;b.k1=nx?nx.k0:K.length;const d=(b.f1-b.f0)/FPS,it=b.items||[],n=it.length,miss=[];
  // each item switches on when its own words are spoken; without words they are spread over the beat
  let last=b.k0;b.on=it.map((x,q)=>{const p=x.on??x.label;const j=p?find(p,K,last,b.k1):-1;if(j>=0){last=j;return Math.max(0,K[j].s-b.f0/FPS-.03)}if(x.on)miss.push(x.on);return null});
  b.on=b.on.map((t,q)=>t??Math.min(d*.85,.25+(d*.75)*q/Math.max(1,n)));for(let q=1;q<n;q++)b.on[q]=Math.max(b.on[q],b.on[q-1]+.12);
  if(b.at){const j=find(b.at,K,b.k0,b.k1);b.hit=j>=0?K[j].s-b.f0/FPS:d*.4;if(j<0)miss.push(b.at)}else b.hit=d*.4;
  b.said=K.slice(b.k0,b.k1).map(w=>w.w).join(' ');if(miss.length)b.warn=[b.warn,`not said in this beat: ${miss.map(x=>`"${x}"`).join(', ')}`].filter(Boolean).join('; ')});
 return out}

// captions: one to three short words, never across a sentence end or a pause
export function captions(K,max=15){const out=[];let c=null;for(let i=0;i<K.length;i++){const w=K[i],t=w.w.replace(/[.,!?;:"“”…।]+$/g,'').replace(/^["“”(]+/,'').trim();if(!t)continue;
  if(c&&!c.end&&c.n<3&&(c.text+' '+t).length<=max&&w.s-c.e<.35){c.text+=' '+t;c.n++;c.e=w.e}else{c={text:t,n:1,s:w.s,e:w.e};out.push(c)}
  c.end=/[.!?,;:।]["”]?$/.test(w.w)}
 // no lone last word: "copy | it" becomes "copy it"
 for(let i=out.length-1;i>0;i--){const a=out[i-1],b=out[i];if(b.n===1&&b.text.length<=5&&!a.end&&b.s-a.e<.35&&(a.text+' '+b.text).length<=max+5&&(b.end||!out[i+1])){a.text+=' '+b.text;a.e=b.e;a.end=b.end;out.splice(i,1)}}
 out.forEach((c,i)=>{const nx=out[i+1];c.f0=fr(c.s);c.f1=nx&&nx.s-c.e<.9?fr(nx.s):fr(c.e+.35)});return out.map(({text,f0,f1})=>({text,f0,f1}))}

// edits: take a stretch of raw time out of the cut, or put it back
const id=s=>({...s,in:Math.round(s.in*1000)/1000,out:Math.round(s.out*1000)/1000,id:`${s.src}-${Math.round(s.in*1000)}`});
export const without=(segs,src,a,b)=>segs.flatMap(s=>s.src!==src||s.out<=a||s.in>=b?[s]:[...(a-s.in>.05?[id({...s,out:a})]:[]),...(s.out-b>.05?[id({...s,in:b})]:[])]);
export function withRange(segs,src,a,b){const hit=segs.filter(s=>s.src===src&&s.out>=a-.02&&s.in<=b+.02),n=id({src,in:Math.min(a,...hit.map(s=>s.in)),out:Math.max(b,...hit.map(s=>s.out))});
 if(hit.length){const o=segs.filter(s=>!hit.includes(s));o.splice(segs.indexOf(hit[0]),0,n);return o}
 let k=segs.findIndex(s=>s.src===src&&s.in>a);if(k<0){k=segs.findLastIndex(s=>s.src===src)+1;if(!k)k=segs.length}return[...segs.slice(0,k),n,...segs.slice(k)]}
