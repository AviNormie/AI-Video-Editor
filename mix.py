# mix.py <video folder> <out.wav> <[[src, first frame, frames], ...]>  joins the speech on exact frames, then levels it to -14 LUFS
import sys,json,subprocess as sp,wave,numpy as np
V,out,L=sys.argv[1],sys.argv[2],json.loads(sys.argv[3]);R=48000;Q=R//30;F=int(R*.006);A={}
def src(s):
    if s not in A:
        w=wave.open(f'{V}/work/{s}.wav');A[s]=np.frombuffer(w.readframes(w.getnframes()),np.int16).reshape(-1,2).astype(np.float32)
    return A[s]
o=[]
for s,a,n in L:
    x=src(s)[a*Q:(a+n)*Q].copy();x=np.pad(x,((0,n*Q-len(x)),(0,0)));r=np.linspace(0,1,F)[:,None];x[:F]*=r;x[-F:]*=r[::-1];o.append(x)
raw=out+'.raw.wav';w=wave.open(raw,'wb');w.setnchannels(2);w.setsampwidth(2);w.setframerate(R);w.writeframes(np.concatenate(o).astype(np.int16).tobytes());w.close()
T='loudnorm=I=-14:TP=-1.5:LRA=11';e=sp.run(['ffmpeg','-hide_banner','-i',raw,'-af','highpass=f=70,'+T+':print_format=json','-f','null','-'],capture_output=True,text=True).stderr
m=json.loads(e[e.rindex('{'):e.rindex('}')+1]);T+=''.join(f':measured_{k}={m["input_"+j]}' for k,j in(('I','i'),('TP','tp'),('LRA','lra'),('thresh','thresh')))+f':offset={m["target_offset"]}:linear=true'
sp.run(['ffmpeg','-v','error','-y','-i',raw,'-af','highpass=f=70,'+T,'-ar',str(R),'-c:a','pcm_s16le',out],check=True)
