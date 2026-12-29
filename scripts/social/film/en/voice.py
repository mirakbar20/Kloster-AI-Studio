# lines of the English narrator -> clean, levelled, placed piece by piece on the film's clock
import sys,json,subprocess,numpy as np,soundfile as sf
P=json.load(open('takes_en.json')); Q='../qwen/'
F='highpass=f=75,equalizer=f=250:t=q:w=1:g=-1.5,equalizer=f=4500:t=q:w=1:g=2.5,acompressor=threshold=-22dB:ratio=3:attack=6:release=120:makeup=4dB,aresample=48000'
V={}; out=np.zeros(48000*26); end=0
for k,L in P.items():
    x,sr=sf.read(Q+L['file']); tp=L.get('tempo',1); st=[]
    for a,b,t in L['seg']:
        z=x[int(max(0,a-.05)*sr):int((b+.10)*sr)].copy(); z[:240]*=np.linspace(0,1,240); z[-960:]*=np.linspace(1,0,960)
        sf.write('t.wav',z,sr); subprocess.run(['ffmpeg','-v','error','-y','-i','t.wav','-af',f'atempo={tp},'+F,'t2.wav'],check=True); st.append([t,sf.read('t2.wav')[0]])
    al=np.concatenate([z for _,z in st]); g=.13/np.sqrt((al[abs(al)>.02]**2).mean())
    for t,z in st:
        assert t>=end-.12,(k,t,end); i=int((t-.05/tp)*48000); out[i:i+len(z)]+=z*g; end=t+len(z)/48000-.15/tp
    V[k]=dict(t=st[0][0],d=round(end-st[0][0],2),at=L.get('at',[])); print(k,st[0][0],round(end,2))
sf.write('vo_en.wav',out,48000); json.dump(V,open('voice.json','w'))
