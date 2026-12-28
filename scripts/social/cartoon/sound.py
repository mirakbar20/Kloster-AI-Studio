import numpy as np, os, subprocess
from scipy.signal import lfilter, butter
SR=44100; D=29; N=SR*D; rng=np.random.default_rng(7)
A=os.environ['AUDIO_DIR']
def load(p,ss=0,d=None):
    c=['ffmpeg','-v','error','-ss',str(ss)]+(['-t',str(d)] if d else [])+['-i',f'{A}/{p}','-f','f32le','-ac','1','-ar',str(SR),'-']
    return np.frombuffer(subprocess.run(c,capture_output=True,check=True).stdout,np.float32).astype(float)
F={'а':(800,1250,2600),'о':(500,900,2500),'у':(330,720,2400),'э':(560,1800,2600),'е':(480,2000,2700),'и':(300,2250,3000),'ы':(340,1700,2500),'ё':(480,1100,2500),'ю':(330,1100,2400),'я':(750,1500,2600)}
def reson(x,f,bw):
    r=np.exp(-np.pi*bw/SR); return lfilter([1-r],[1,-2*r*np.cos(2*np.pi*f/SR),r*r],x)
def syl(v,dur,f0,f1,fs,kind,cons):
    n=int(dur*SR); t=np.arange(n)/SR; f=np.linspace(f0,f1,n)*(1+0.018*np.sin(2*np.pi*6*t)); ph=np.cumsum(f)/SR
    src=2*(ph%1)-1
    if kind=='r': src=np.sign(np.sin(2*np.pi*ph))*0.7+0.4*np.sin(4*np.pi*ph)*np.sin(2*np.pi*55*t)
    src=src+0.03*rng.standard_normal(n); y=sum(reson(src,ff*fs,bw)*g for ff,bw,g in zip(F[v],(90,120,190),(1,.8,.45)))
    e=np.minimum(1,np.minimum(t/0.018,(dur-t)/0.045)).clip(0); y=y*e; y/=abs(y).max()+1e-9
    c=np.zeros(0)
    if cons in 'сшщчцзж': m=int(.05*SR); b,a=butter(2,[3000/(SR/2),9000/(SR/2)],'band'); c=lfilter(b,a,rng.standard_normal(m))*np.hanning(m)*.35
    elif cons in 'пткбдг': m=int(.018*SR); c=rng.standard_normal(m)*np.exp(-np.arange(m)/(.004*SR))*.3
    return np.concatenate([c,y])
def speak(text,a,b,who):
    base,fs,g={'t':(190,1.08,.62),'r':(330,1.35,.5),'k':(290,1.3,.55)}[who]; T=text.lower(); L=[(T[i-1] if i else ' ',c) for i,c in enumerate(T) if c in F]; n=len(L); d=(b-a-.3)/n; d=min(d,.21); out=[]
    ex='!' in T; q=T.endswith('?')
    for i,(c,v) in enumerate(L):
        k=i/max(1,n-1); p=base*(1+.22*np.sin(i*2.1)*(1.4 if ex else .7))*(1.25-.3*k if not q else .9+.55*k**2)
        if n==1: p=base*1.3
        out.append(syl(v,(d*.88 if n>1 else .75),p,p*(1.1 if q and i==n-1 else .93),fs,who,c)); out.append(np.zeros(int(d*.1*SR)))
    return np.concatenate(out)*g
fx=np.zeros(N+SR*4); vo=np.zeros(N+SR*4)
def put(buf,x,t,g=1): i=int(t*SR); x=x[:len(buf)-i]; buf[i:i+len(x)]+=x*g
def meow(d,hi): # cat
    n=int(d*SR); t=np.linspace(0,1,n); f=hi*(.75+.5*np.sin(np.pi*np.minimum(1,t*1.15))-.25*t); ph=np.cumsum(f)/SR; s=2*(ph%1)-1; o=np.zeros(n); B=1024
    w=[('и',0,.3),('э',.2,.55),('а',.4,.8),('у',.7,1.0)]
    for v,a,b in w: e=np.interp(t,[a-.12,a+.04,b-.05,b+.1],[0,1,1,0]); o+=e*sum(reson(s,ff*1.35,bw)*g for ff,bw,g in zip(F[v],(110,140,200),(1,.8,.4)))
    o*=np.minimum(1,np.minimum(t/.06,(1-t)/.2)).clip(0); return o/abs(o).max()
for a,b,w,x in [(2.9,4.7,'t','Я просил одну кнопку!'),(5.1,7.5,'r','Готово! И стену, и лампу, и кота!'),(8.5,10.7,'r','Ещё холодильник улучшил!'),(14.0,15.7,'t','Что ты вообще поменял?!'),(16.0,17.4,'r','Всё!'),(19.9,22.2,'k','Вот правка. Оставить?'),(22.6,23.7,'t','Оставляй!')]: put(vo,speak(x,a,b,w),a)
def scream(d,f0,f1): return syl('а',d,f0,f1,1.1,'t',' ')
put(vo,scream(.5,300,210),11.75,.5); put(vo,meow(.5,620),.55,.5); put(vo,meow(.42,430),24.93,.6)
def S(p,t,g,ss=0,d=None):
    x=load('sfx/'+p,ss,d); x=x/(abs(x).max()+1e-9); 
    if d: x[-2000:]*=np.linspace(1,0,2000)
    put(fx,x,t,g)
S('fluid/water-bubble.mp3',0,.3,0,1.2); S('transition/whoosh-fast.mp3',1.3,.5)
for t in (3.7,5.0,6.0,6.9,7.6): S('fluid/sand-swish.mp3',t,.28,0,.9)
S('transition/sweep-fast-small.mp3',8.35,.4); S('fluid/water-splash.mp3',8.95,.45,0,1.4)
for i in range(6): S('impact/hit-weak.mp3',10.92+i*.14,.22,0,.12)
S('transition/swoosh-quick.mp3',11.72,.5); S('impact/hit-blow.mp3',12.24,.75); S('fluid/water-splash.mp3',12.24,.5,0,1.2)
S('data/glitch-electric-small.mp3',12.72,.45); S('impact/impact-deep-whoosh.mp3',12.86,.6,0,1.6); S('data/glitch-static.mp3',13.2,.2,0,.7)
S('impact/metal-spring-hit.mp3',15.85,.55); S('film/vinyl-scratch-small.mp3',17.95,.75); S('ui/ui-popup-dry.mp3',19.02,.6); S('light/sparkle-touch.mp3',19.1,.25); S('paper/paper-slide.mp3',19.72,.5)
S('ui/ui-success-soft.mp3',23.55,.55); S('transition/sweep-short.mp3',24.05,.3); S('ui/ui-message-pop.mp3',26.0,.4); S('ui/ui-message-pop.mp3',26.6,.45); S('light/sparkle-wand.mp3',27.15,.35)
m=load('bgm/cat-walk.mp3',0,D+1); m=m/abs(m).max(); mu=np.zeros(N+SR*4); mu[:len(m)]=m; t=np.arange(len(mu))/SR
env=np.interp(t,[0,17.45,17.55,18.6,19.0,28.0,29.0],[1,1,0,0,.8,.8,0]); lv=np.convolve(abs(vo[::100]),np.ones(80)/80,'same'); duck=1-.55*np.interp(t,np.arange(len(lv))*100/SR,np.clip(lv*8,0,1))
mix=(mu*env*duck*.34+fx*.75+vo*.85)[:N]; mix=np.tanh(mix*1.25)*.88
mix.astype(np.float32).tofile('mix.f32')
subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(SR),'-ac','1','-i','mix.f32','-af','loudnorm=I=-15:TP=-1.5:LRA=9','-ar','48000','-ac','2','mix.wav'],check=True); print('sound ok')
