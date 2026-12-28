#!/usr/bin/env python3
"""library.py <video folder>: prepares every library/*.mp4 for the montage. Only new or changed files are processed."""
import sys,os,json,glob,subprocess as sp
from concurrent.futures import ThreadPoolExecutor
V=sys.argv[1];w=V+'/work';[os.makedirs(f'{w}/{d}',exist_ok=True) for d in('lib','hq','wall')]
run=lambda *a:sp.run(a,check=True,capture_output=True,text=True).stdout
old={x['id']:x for x in json.load(open(V+'/library.json'))} if os.path.exists(V+'/library.json') else {}
views=dict(l.split() for l in open(V+'/library/views.txt')) if os.path.exists(V+'/library/views.txt') else {}
def one(f):
    i=os.path.basename(f)[:-4];p=json.loads(run('ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=width,height:format=duration','-of','json',f));s=p['streams'][0];hq=f'{w}/hq/{i}.mp4'
    if not os.path.exists(hq) or os.path.getmtime(hq)<os.path.getmtime(f):
        small=min(s['width'],s['height'])<700
        # soft 360p files: clean the blocks, enlarge, then sharpen; good files are only enlarged
        vf='fps=30,'+('hqdn3d=1.5:1.2:3:3,' if small else '')+'scale=1080:1920:force_original_aspect_ratio=increase:flags=lanczos,crop=1080:1920,'+('cas=0.55,unsharp=7:7:0.55:3:3:0' if small else 'cas=0.25')+',format=yuv420p'
        c=['-an','-c:v','libx264','-preset','veryfast']
        run('ffmpeg','-v','error','-y','-i',f,'-vf',vf,*c,'-crf','15','-g','15',hq+'.tmp.mp4');os.replace(hq+'.tmp.mp4',hq)
        run('ffmpeg','-v','error','-y','-i',hq,'-vf','scale=540:960',*c,'-crf','23','-g','6','-movflags','+faststart',f'{w}/lib/{i}.mp4')
        os.makedirs(f'{w}/lib/{i}',exist_ok=True);[os.remove(x) for x in glob.glob(f'{w}/lib/{i}/*.jpg')];run('ffmpeg','-v','error','-y','-i',hq,'-vf','fps=2,scale=180:320','-q:v','4',f'{w}/lib/{i}/%04d.jpg')
    m=json.load(open(f[:-4]+'.info.json')) if os.path.exists(f[:-4]+'.info.json') else {};d=float(run('ffprobe','-v','error','-show_entries','stream=duration','-of','csv=p=0',hq).split()[0].strip(','))
    return {**{'about':'','moments':[]},**old.get(i,{}),'id':i,'file':f'library/{i}.mp4','dur':round(d,3),'w':s['width'],'h':s['height'],'views':int(views.get(i,0)),'date':m.get('upload_date',''),'caption':(m.get('description') or '').strip(),'thumbs':len(glob.glob(f'{w}/lib/{i}/*.jpg'))}
fs=sorted(glob.glob(V+'/library/*.mp4'));L=list(ThreadPoolExecutor(4).map(one,fs));L.sort(key=lambda x:-x['views']);json.dump(L,open(V+'/library.json','w'),ensure_ascii=False,indent=1)
# the wall: 7x7, most viewed reel in the middle, 16 moving frames
c=sorted(range(49),key=lambda k:(k//7-3)**2+(k%7-3)**2);T=[None]*49
for x,k in zip(L,c):T[k]=x['id']
T=[t or L[k%len(L)]['id'] for k,t in enumerate(T)]
a=[];[a.extend(['-ss','1.5','-t','3.4','-i',f'{w}/lib/{t}.mp4']) for t in T]
F=''.join(f'[{k}:v]fps=5,scale=154:274,setsar=1,tpad=stop_mode=clone:stop_duration=4,trim=end_frame=16,setpts=N/5/TB[t{k}];' for k in range(49))+''.join(f'[t{k}]' for k in range(49))+'xstack=inputs=49:layout='+'|'.join(f'{k%7*154}_{k//7*274}' for k in range(49))+',scale=1620:2880:flags=lanczos'
run('ffmpeg','-v','error','-y',*a,'-filter_complex',F,'-frames:v','16','-q:v','3',f'{w}/wall/%02d.jpg');print(len(L),'reels ready,',sum(x['w']<700 for x in L),'of them low resolution')
