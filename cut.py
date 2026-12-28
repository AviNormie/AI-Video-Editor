#!/usr/bin/env python3
"""cut.py <video folder> [--fast] [--lang en|hi] [--again]
raw/ -> work/ (30 fps SDR copies, waveform), words.json (every spoken word), cut.json (what stays).
Never writes to raw/. An existing cut.json is kept unless --again, so hand edits are safe."""
import sys,os,json,re,subprocess as sp,difflib,glob,unicodedata
import numpy as np
# HDR phone clips: the graphics chip on a Mac, FFmpeg's zscale elsewhere (turns sideways clips by itself)
MAC=sys.platform=='darwin';HDR='zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,format=yuv420p,'
FPS=30;SR=16000;HERE=os.path.dirname(os.path.abspath(__file__))
FILL=set('um uh umm uhh erm er hmm mm mmm ah uhm'.split())
STUT=set('i the a an and to we so is it you that this in of for but my he she they or on'.split())
norm=lambda s:''.join(c for c in unicodedata.normalize('NFKC',s.lower()) if unicodedata.category(c)[0] in 'LMN')
def run(*a):return sp.run(a,check=True,capture_output=True,text=True).stdout

# ---------- what to keep
def phrases(ws,gap=.45):
    out=[];cur=[]
    for k,w in enumerate(ws):
        if cur and (w['t0']-ws[k-1]['t1']>gap or re.search(r'[.?!।]$',ws[k-1]['w'])):out.append(cur);cur=[]
        cur.append(k)
    return out+[cur] if cur else out

def judge(ws):
    """marks words to drop: w['why'] = filler | repeat | stutter; w['flag'] = a doubt for the user to check"""
    n=[norm(w['w']) for w in ws]
    for w in ws:w.pop('why',None);w.pop('flag',None)
    for k,w in enumerate(ws):
        if n[k] in FILL:w['why']='filler'
    P=[[k for k in p if 'why' not in ws[k]] for p in phrases(ws)];P=[p for p in P if p]
    dead=set()
    for i,a in enumerate(P):
        for j in range(i+1,min(i+7,len(P))):
            b=P[j]
            if ws[b[0]]['src']!=ws[a[0]]['src'] or ws[b[0]]['t0']-ws[a[-1]]['t1']>40:break
            A=[n[k] for k in a];B=[n[k] for k in b];m=min(len(A),len(B),6)
            if len(A)<2 or m<2:continue
            head=difflib.SequenceMatcher(None,A[:m],B[:m],False).ratio();full=difflib.SequenceMatcher(None,A,B[:len(A)+2],False).ratio()
            broken=not re.search(r'[.?!।]$',ws[a[-1]]['w']) or len(A)<len(B)*.6
            if full>=.8 or (head>=.8 and m>=3 and (full>=.6 or broken)) or (head==1 and m==2 and len(A)<=3 and broken and j==i+1):
                for k in a:ws[k]['why']='repeat'
                dead.add(i)
                # short asides between two takes ("sorry", "again") belong to the failed one
                for q in range(i+1,j):
                    if len(P[q])<=3 and q not in dead:
                        for k in P[q]:ws[k]['why']='repeat';ws[k]['flag']='said between two takes'
                        dead.add(q)
                if full<.8:ws[a[0]]['flag']='dropped as an earlier take, please check'
                break
            if full>=.6 and head>=.6 and len(A)>=4:ws[a[0]]['flag']='sounds like a line said again later'
    live=[k for k in range(len(ws)) if 'why' not in ws[k]]
    for L in (5,4,3,2,1):
        i=0
        while i+2*L<=len(live):
            x=live[i:i+L];y=live[i+L:i+2*L]
            if [n[k] for k in x]==[n[k] for k in y] and ws[y[0]]['t0']-ws[x[-1]]['t1']<2.5 and (L>1 or n[x[0]] in STUT):
                for k in x:ws[k]['why']='stutter'
                del live[i:i+L]
            else:i+=1
    for w in ws:
        if 'why' not in w and w['p']<.45 and 'flag' not in w:w['flag']='heard unclearly'
    return ws

def snap(ws,db,floor,quiet=.25):
    """Whisper often stretches a word across silence, onto the sound before it. Pull every word back to its own sound."""
    for k,w in enumerate(ws):
        a,b=int(w['t0']*100),min(len(db),int(round(w['t1']*100)));on=[i for i in range(a,b) if db[i]>floor]
        if not on:continue
        isl=[[on[0],on[0]+1]]
        for i in on[1:]:
            if i-isl[-1][1]>=quiet*100:isl.append([i,i+1])
            else:isl[-1][1]=i+1
        big=max(y-x for x,y in isl);j=max(q for q,(x,y) in enumerate(isl) if y-x>=.7*big);x,y=isl[j]
        if j and k and ws[k-1]['t1']>=w['t0']-.35:ws[k-1]['t1']=round(max(ws[k-1]['t1'],isl[j-1][1]/100),3) # sound left of the gap is the word before
        if j<len(isl)-1 and k+1<len(ws) and ws[k+1]['t0']<=w['t1']+.05:ws[k+1]['t0']=round(isl[j+1][0]/100,3)
        if x-a>=quiet*100:w['t0']=round(x/100-.04,3)
        if b-y>=quiet*100:w['t1']=round(y/100+.03,3)
    return ws

def segments(ws,db,floor,maxgap=.42):
    """kept words -> clips. Edges sit where the sound has died away, never inside a word."""
    voiced=lambda t:0<=int(t*100)<len(db) and db[int(t*100)]>floor
    segs=[];prev=None
    for k,w in enumerate(ws):
        if 'why' in w:continue
        gap=w['t0']-prev['t1'] if prev else 9
        noise=0
        if prev and gap>.3: # voice between two words that belongs to neither (a cough, a half word)
            x,y=prev['t1'],w['t0']
            while x<min(y,prev['t1']+.45) and voiced(x):x+=.01
            while y>max(x,w['t0']-.3) and voiced(y-.01):y-=.01
            noise=sum(voiced(t) for t in np.arange(x,y,.01))/100
        if prev is None or 'why' in ws[k-1] or gap>maxgap or noise>.18:
            if prev:segs[-1]['out']=tail(prev,ws,voiced)
            lo=max(ws[k-1]['t1'] if k else 0,w['t0']-.22,segs[-1]['out'] if segs else 0);t=w['t0']-.02
            while t-.01>lo and voiced(t-.01):t-=.01
            segs.append({'src':w['src'],'in':round(max(lo,t-.04),3),'out':0})
            if noise>.18:w.setdefault('flag','a sound without words was cut before this')
        prev=w
    if prev:segs[-1]['out']=tail(prev,ws,voiced)
    # a cut inside running speech (no pause to hide it in) goes to the quietest moment nearby, and is worth a listen
    calm=lambda t:min((x for x in np.arange(t-.08,t+.08,.01) if 0<=int(x*100)<len(db)),key=lambda x:db[int(x*100)],default=t)
    for a,b in zip(segs,segs[1:]):
        for s,e in((a,'out'),(b,'in')):
            if voiced(s[e]):
                s[e]=round(float(calm(s[e])),3);n=min((w for w in ws if 'why' not in w and w['t0']>=b['in']-.1),key=lambda w:w['t0'],default=None)
                if n:n.setdefault('flag','tight cut before this, have a listen')
        if b['in']<a['out']:b['in']=a['out']
    for q,s in enumerate(segs):s['id']=f"{s['src']}-{int(s['in']*1000)}"
    return [s for s in segs if s['out']-s['in']>.06]
def tail(w,ws,voiced):
    k=ws.index(w);hi=min(ws[k+1]['t0'] if k+1<len(ws) else 1e9,w['t1']+.40);t=w['t1']
    while t<hi and voiced(t):t+=.01
    # a sentence end keeps a little more air than a mid-sentence join
    return round(min(hi,t+(.16 if re.search(r'[.?!।]$',w['w']) else .07)),3)

# ---------- import
def probe(f):
    d=json.loads(run('ffprobe','-v','error','-show_streams','-show_format','-of','json',f));v=[s for s in d['streams'] if s['codec_type']=='video' and not s.get('disposition',{}).get('attached_pic')]
    if not v:sys.exit(f'{f} has no picture')
    if not any(s['codec_type']=='audio' for s in d['streams']):sys.exit(f'{f} has no sound, so there is nothing to cut to')
    return v[0],float(d['format']['duration'])
def imp(raw,sid,work):
    out=f'{work}/{sid}.mp4';wav=f'{work}/{sid}.wav';v,dur=probe(raw)
    if not os.path.exists(out) or os.path.getmtime(out)<os.path.getmtime(raw):
        hdr=v.get('color_transfer') in('arib-std-b67','smpte2084')
        # frames on the graphics chip are not turned upright by FFmpeg itself, so sideways HDR phone clips are turned here
        rot=round(next((float(d['rotation']) for d in v.get('side_data_list',[]) if 'rotation' in d),0))%360
        turn={90:'transpose=cclock,',270:'transpose=clock,',180:'hflip,vflip,'}.get(rot,'')
        pre=['-display_rotation','0','-hwaccel','videotoolbox','-hwaccel_output_format','videotoolbox_vld'] if hdr and MAC else []
        vf=('scale_vt=color_matrix=bt709:color_primaries=bt709:color_transfer=bt709,hwdownload,format=p010le,'+turn if hdr and MAC else HDR if hdr else '')+"scale='if(lt(iw,ih),1080,-2)':'if(lt(iw,ih),-2,1080)':flags=lanczos,fps=30,format=yuv420p"
        run('ffmpeg','-v','error','-y',*pre,'-i',raw,'-map','0:v:0','-map','0:a:0','-vf',vf,'-c:v','libx264','-preset','veryfast','-crf','13','-g','15','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-c:a','aac','-b:a','192k','-ar','48000','-movflags','+faststart',out+'.tmp.mp4');os.replace(out+'.tmp.mp4',out)
        run('ffmpeg','-v','error','-y','-i',out,'-vn','-af','aresample=async=1:first_pts=0','-ac','2','-ar','48000','-c:a','pcm_s16le',wav)
        th=f'{work}/thumb-{sid}';os.makedirs(th,exist_ok=True);run('ffmpeg','-v','error','-y','-i',out,'-vf','fps=1,scale=-2:480','-q:v','4',th+'/%04d.jpg')
    m,_=probe(out);return {'id':sid,'raw':os.path.basename(raw),'dur':float(m['duration']),'w':m['width'],'h':m['height']}
def face(s,work):
    fs=sorted(glob.glob(f"{work}/thumb-{s['id']}/*.jpg"));fs=fs[::max(1,len(fs)//40)]
    if not os.path.exists(HERE+'/bin/face'):return None
    r=[list(map(float,l.split())) for l in run(HERE+'/bin/face',*fs).splitlines() if l!='-'] if fs else []
    if len(r)<max(1,len(fs)*.25):return None
    x,y,w,h=np.median(np.array(r),0);return dict(x=round(x,4),y=round(y,4),w=round(w,4),h=round(h,4))
def crops(s):
    # speaker panel 1080x917 with the head about 41% of its height, and a full 9:16 frame
    W,H,f=s['w'],s['h'],s['face']
    def fit(asp,h,cx,cy,at):
        h=min(h,H,W/asp);w=h*asp;x=min(max(cx-w/2,0),W-w);y=min(max(cy-h*at,0),H-h);e=lambda v:int(v)//2*2
        return [e(x),e(y),e(w),e(h)]
    cx,cy=((f['x']+f['w']/2)*W,(f['y']+f['h']/2)*H) if f else (W/2,H*.42)
    s['crop']=fit(1080/917,max(917/1.7,f['h']*H/.41) if f else 1e9,cx,cy,.47);s['cropFull']=fit(1080/1920,1e9,cx,cy,.4)
def thumbs(s,work):
    d=f"{work}/strip-{s['id']}";os.makedirs(d,exist_ok=True);x,y,w,h=s['crop']
    run('ffmpeg','-v','error','-y','-i',f"{work}/{s['id']}.mp4",'-vf',f'fps=1,crop={w}:{h}:{x}:{y},scale=320:-2','-q:v','4',d+'/%04d.jpg');s['thumbs']=len(glob.glob(d+'/*.jpg'))
def loud(wav):
    a=np.frombuffer(sp.run(['ffmpeg','-v','error','-i',wav,'-af','highpass=f=90','-ac','1','-ar',str(SR),'-f','s16le','-'],capture_output=True,check=True).stdout,np.int16).astype(np.float32)/32768
    n=len(a)//160;e=np.sqrt((a[:n*160].reshape(n,160)**2).mean(1)+1e-10);db=20*np.log10(e);db=np.convolve(db,np.ones(3)/3,'same')
    lo,hi=np.percentile(db,8),np.percentile(db,92);return a,db,lo+(hi-lo)*.38

def model(size):
    from faster_whisper import WhisperModel
    o=dict(device='cpu',compute_type='int8',cpu_threads=min(10,os.cpu_count() or 4))
    try:return WhisperModel(size,local_files_only=True,**o) # no internet once the model is here
    except Exception:print(f'downloading the "{size}" speech model, this once',flush=True);return WhisperModel(size,**o)
def listen(V):
    """Transcribe the finished cut and compare it with the words that should be in it. Marks leftovers and clipped words."""
    W=json.load(open(V+'/words.json'));C=json.load(open(V+'/cut.json'));wav=V+'/work/listen.wav';L=[];K=[];J=[];at=0
    n=lambda t:re.sub(r"[^\w']",'',t.lower())
    for w in W:
        if str(w.get('flag','')).startswith('listen:'):del w['flag']
    for s in C['segs']:
        a=int(s['in']*FPS+.5);k=max(1,int(s['out']*FPS+.5)-a);L.append([s['src'],a,k]);J.append(at/FPS)
        q=[w for w in W if w['src']==s['src'] and s['in']<=(w['t0']+w['t1'])/2<s['out']];K+=[(w,at/FPS+w['t0']-s['in'],w is q[0] or w is q[-1]) for w in q];at+=k
    run(sys.executable,os.path.join(os.path.dirname(os.path.abspath(__file__)),'mix.py'),V,wav,json.dumps(L))
    g,_=model('small').transcribe(wav,word_timestamps=True,condition_on_previous_text=False,language=json.load(open(V+'/project.json'))['sources'][0].get('lang'),initial_prompt='Um, uh, so, um.')
    H=[w for x in g for w in x.words or [] if n(w.word)];bad=[]
    for op,a,b,c,d in difflib.SequenceMatcher(None,[n(k[0]['w']) for k in K],[n(h.word) for h in H],autojunk=False).get_opcodes():
        if op=='insert' and any(abs(H[c].start-j)<.7 or abs(H[d-1].end-j)<.7 for j in J):bad.append((K[min(a,len(K)-1)][0],'listen: I still hear "'+' '.join(h.word.strip() for h in H[c:d])+'" before this'))
        if op=='delete' and any(k[2] for k in K[a:b]):bad.append((K[a][0],'listen: this may be cut too tight'))
    for w,m in bad:w['flag']=m;print(f"  check {[round(t,1) for k,t,_ in K if k is w][0]}s, \"{w['w']}\": {m[8:]}")
    json.dump(W,open(V+'/words.json','w'),ensure_ascii=False);os.remove(wav);print('listened to the cut:',f'{len(bad)} places to check' if bad else 'it matches the transcript')

def main():
    a=[x for x in sys.argv[1:] if not x.startswith('--')];o=sys.argv[1:];V=a[0];work=V+'/work';os.makedirs(work,exist_ok=True)
    lang=o[o.index('--lang')+1] if '--lang' in o else None
    if lang in a:a.remove(lang)
    raws=sorted(f for f in glob.glob(V+'/raw/*') if re.search(r'\.(mp4|mov|m4v|mkv|webm|avi)$',f,re.I))
    if not raws:sys.exit(f'Put your recordings in {V}/raw first')
    src=[];env={}
    for i,r in enumerate(raws):
        s=imp(r,'abcdefghijklmnopqrstuvwxyz'[i],work);s['face']=face(s,work);crops(s);thumbs(s,work);src.append(s);env[s['id']]=loud(f"{work}/{s['id']}.wav")
        pk=np.clip((env[s['id']][1]+60)/55,0,1);json.dump([int(x*99) for x in pk],open(f"{work}/{s['id']}.peaks.json",'w'))
        print(f"{s['id']}: {s['raw']}  {s['dur']:.1f}s  {s['w']}x{s['h']}  face {'found' if s['face'] else 'NOT found, framing is centred'}",flush=True)
    json.dump({'fps':FPS,'sources':src},open(V+'/project.json','w'),indent=1)
    if '--again' in o or not os.path.exists(V+'/words.json'):
        M=model('small' if '--fast' in o else 'large-v3');W=[]
        for s in src:
            it,info=M.transcribe(env[s['id']][0],language=lang,word_timestamps=True,condition_on_previous_text=False,beam_size=5,initial_prompt=None if (lang or 'en')!='en' else 'Um, so, uh, I was... I was saying, um, okay.')
            for g in it:
                for w in g.words or []:
                    t=w.word.strip()
                    if t:W.append({'i':len(W),'src':s['id'],'t0':round(w.start,3),'t1':round(max(w.end,w.start+.04),3),'w':t,'p':round(w.probability,2)})
            s['lang']=info.language
        json.dump({'fps':FPS,'sources':src},open(V+'/project.json','w'),indent=1)
        json.dump(W,open(V+'/words.json','w'),ensure_ascii=False)
    W=json.load(open(V+'/words.json'));segs=[]
    if not W:sys.exit('No speech was found in the recording')
    for s in src:
        ws=[w for w in W if w['src']==s['id']]
        if ws:judge(snap(ws,env[s['id']][1],env[s['id']][2]));segs+=[g for g in segments(ws,env[s['id']][1],env[s['id']][2]) if not g.update(out=min(g['out'],int(s['dur']*FPS)/FPS)) and g['out']-g['in']>.06]
    json.dump(W,open(V+'/words.json','w'),ensure_ascii=False)
    if os.path.exists(V+'/cut.json') and '--again' not in o:print('kept your existing cut.json');return
    json.dump({'segs':segs,'text':{},'approved':False},open(V+'/cut.json','w'),indent=1)
    raw=sum(s['dur'] for s in src);cut=sum(s['out']-s['in'] for s in segs);c=lambda y:sum(w.get('why')==y for w in W)
    print(f"{raw:.1f}s raw -> {cut:.1f}s cut, {len(segs)} clips. Dropped words: {c('repeat')} repeated, {c('stutter')} stuttered, {c('filler')} filler. To check: {sum('flag' in w for w in W)}");listen(V)

def demo():
    def mk(t):
        ws=[];x=0
        for tok in t.split():
            if tok=='|':x+=.8;continue
            ws.append(dict(i=len(ws),src='a',t0=x,t1=x+.25,w=tok,p=.9));x+=.3
        judge(ws);return ' '.join(w['w'] for w in ws if 'why' not in w)
    def eq(t,w):
        g=mk(t);assert g.lower()==w.lower(),g
    eq('Everybody is showing | um | Everybody is showing you their editor. | Step one.','Everybody is showing you their editor. Step one.')
    eq('So the the first step is easy.','So the first step is easy.')
    eq('We need to we need to download these.','We need to download these.')
    eq('Open the player and trim it. | sorry | Open the player and trim the clip.','Open the player and trim the clip.')
    # parallel sentences are not retakes
    eq('One folder is for raw footage. | One folder is for references and music.','One folder is for raw footage. One folder is for references and music.')
    eq('That is very very good.','That is very very good.')
    # "um" at 3.4-3.9 s, real "everybody" from 5.0 s, but both timed too early
    db=np.full(700,-60.);db[170:230]=db[340:390]=db[500:560]=-20
    ws=snap([dict(w='you,',t0=1.7,t1=2.2),dict(w='um,',t0=2.2,t1=3.52),dict(w='everybody',t0=3.74,t1=5.18),dict(w='is',t0=5.18,t1=5.6)],db,-40)
    assert [(w['t0'],w['t1']) for w in ws]==[(1.7,2.3),(3.36,3.9),(4.96,5.18),(5.18,5.6)],ws
    print('cut ok')
if __name__=='__main__':demo() if sys.argv[1:]==['--test'] else listen(sys.argv[1]) if '--listen' in sys.argv else main()
