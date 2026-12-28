# take + the edges of its nine lines -> clean, levelled lines on the film's clock
import sys,json,subprocess,numpy as np,soundfile as sf
name,tempo=sys.argv[1],float(sys.argv[2]); T=json.load(open('takes.json'))[name]; ST=dict(s1=.15,s2=3.95,s3=5.75,s4=7.0,s5=9.45,s6=11.05,s7=15.5,s8=17.45,s9=19.2)
F='highpass=f=75,equalizer=f=250:t=q:w=1:g=-1.5,equalizer=f=4500:t=q:w=1:g=2.5,acompressor=threshold=-22dB:ratio=3:attack=6:release=120:makeup=4dB,aresample=48000'
V={}; out=np.zeros(48000*23)
for k,parts in T['seg'].items():
    fix=T.get('fix',{}).get(k); x,sr=sf.read(fix['file'] if fix else T['file']); tp=fix['tempo'] if fix else tempo; parts=fix['seg'] if fix else parts
    y=np.concatenate([np.concatenate([np.zeros(int(.16*sr)) if i else np.zeros(0),(lambda z:(z.__setitem__(slice(0,240),z[:240]*np.linspace(0,1,240)),z.__setitem__(slice(-480,None),z[-480:]*np.linspace(1,0,480)),z)[2])(x[int(max(0,a-.05)*sr):int((b+.09)*sr)].copy())]) for i,(a,b) in enumerate(parts)])
    sf.write('t.wav',y,sr); subprocess.run(['ffmpeg','-v','error','-y','-i','t.wav','-af',f'atempo={tp},'+F,'t2.wav'],check=True); z,_=sf.read('t2.wav'); z*=.13/np.sqrt((z[abs(z)>.02]**2).mean())
    i=int(ST[k]*48000); out[i:i+len(z)]+=z; V[k]=dict(t=ST[k],d=round(len(z)/48000-.1,2)); print(k,ST[k],round(ST[k]+V[k]['d'],2))
sf.write(f'vo_{name}.wav',out,48000); json.dump(V,open(f'voice_{name}.json','w'))
