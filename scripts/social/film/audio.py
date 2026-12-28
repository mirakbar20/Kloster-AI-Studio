import numpy as np, os, subprocess, json, soundfile as sf
SR=48000; D=25.2; N=int(SR*D); rng=np.random.default_rng(4); A=os.environ['AUDIO_DIR']; V=''
def load(p,ss=0,d=None):
    return np.frombuffer(subprocess.run(['ffmpeg','-v','error','-ss',str(ss)]+(['-t',str(d)] if d else [])+['-i',p,'-f','f32le','-ac','1','-ar',str(SR),'-'],capture_output=True,check=True).stdout,np.float32).astype(float)
fx,vo,mu=[np.zeros(N+SR*10) for _ in range(3)]
def put(b,x,t,g=1): i=int(t*SR); b[i:i+len(x)]+=x*g
T={'n1':.15,'b1':2.95,'b2':6.3,'n2':7.25,'n3':9.25,'k1':12.95,'n4':13.75,'n5':18.6,'n6':22.95}; dur=json.load(open(V+'dur.json'))
for k,t in T.items():
    x=load(V+f'l_{k}.wav'); x/=np.sqrt((x[abs(x)>.02]**2).mean())*1/.16
    if k[0]=='b': q=np.arange(len(x))/SR; d=int(.011*SR); y=np.pad(x,(d,0))[:len(x)]; x=.75*x*(1+.25*np.sin(2*np.pi*70*q))+.45*y
    put(vo,x,t,{'n':1,'b':.95,'k':1.0}[k[0]]); print(k,t,round(t+len(x)/SR,2))
def S(p,t,g,ss=0,d=None):
    x=load(f'{A}/sfx/{p}.mp3',ss,d); x=x/abs(x).max(); 
    if d: n=int(.06*SR); x[-n:]*=np.linspace(1,0,n)
    put(fx,x,t,g)
# knocks of the blocks from the simulated fall
Z=np.load('sim.npz')['m'][:,:,:3,3]; v=np.diff(Z,axis=0)*24; dv=np.linalg.norm(np.diff(v,axis=0)-np.array([0,0,-9.81/24]),axis=2); c=0; YANK=3.9
def knock(s):
    f=rng.uniform(240,620)*(1.25-.5*min(1,s)); q=np.arange(int(.16*SR))/SR; x=sum(a*np.sin(2*np.pi*f*r*q+rng.uniform(0,6))*np.exp(-q*k) for a,r,k in((1,1,38),(.5,2.3,60),(.3,4.1,95))); x[:240]+=rng.standard_normal(240)*np.linspace(.6,0,240); return x
kn=np.zeros_like(fx)
for f in range(4,len(dv)):
    for b in np.where(dv[f]>1.1)[0]:
        s=min(1,dv[f,b]/6); put(kn,knock(s),YANK+(f+1)/24+rng.uniform(0,.03),.10+.30*s); c+=1
print('knocks',c); fx+=.55*kn/abs(kn).max()*1.2
fa=np.array([np.linalg.norm(v[f]) for f in range(len(v))])
S('transition/wind-swoosh-short',0,.35); S('ui/switch-tap',3.42,.35); S('transition/swoosh-quick',3.82,.5); S('impact/bass-hit-short',5.35,.5); S('impact/gravel-fall-hit',5.4,.4); S('ui/ui-popup-dry',6.22,.3)
r=kn[int(3.9*SR):int(6.2*SR)][::-1]; r=np.interp(np.linspace(0,len(r)-1,int(1.0*SR)),np.arange(len(r)),r); put(fx,r/abs(r).max(),8.18,.4); S('transition/whoosh-swirl',8.15,.4,0,1.2)
S('transition/swoosh-quick',9.32,.3); S('impact/hit-weak',9.88,.4,0,.3); S('ui/ui-message-pop',11.06,.4); S('ui/ui-option-select',13.02,.25); S('transition/air-woosh-quick',14.35,.25); S('ui/ui-tone-quick',15.02,.18)
S('ui/ui-select-click',17.27,.5); S('transition/sweep-short',17.45,.3); S('impact/hit-weak',18.1,.45,0,.3); S('ui/ui-success-soft',18.12,.45)
for t in(18.7,18.95): S('transition/swoosh-quick',t,.18); S('impact/hit-weak',t+.5,.3,0,.3)
S('ui/chime-crystal',22.95,.22)
t=np.arange(len(mu))/SR
a=load(A+'/bgm/cat-walk.mp3',14,4.2); a=a/abs(a).max(); n=int(.12*SR); a[-n:]*=np.linspace(1,0,n); a=a[:int(3.95*SR)]; a[-2000:]*=np.linspace(1,0,2000); put(mu,a,0,.30)
b=load(A+'/bgm/house-vibez.mp3',0,D-9.3+.1); b=b/abs(b).max(); e=np.interp(np.arange(len(b))/SR,[0,.05,14.6,15.8],[0,1,1,0]); put(mu,b*e,9.35,.26)
env=np.convolve(abs(vo[::96]),np.ones(100)/100,'same'); duck=1-.5*np.interp(t,np.arange(len(env))*96/SR,np.clip(env*9,0,1))
m=(mu*duck+fx*.62+vo)[:N]; m=np.tanh(m*1.1)/1.1; sf.write('mix0.wav',m,SR)
subprocess.run('ffmpeg -v error -y -i mix0.wav -af loudnorm=I=-14:TP=-1.5:LRA=8 -ar 48000 -ac 2 mix.wav',shell=True,check=True)
for nm,x in(('vo',vo),('mu',mu*duck),('fx',fx*.62)):
    print(nm,[round(20*np.log10(np.sqrt((x[int(i*SR):int((i+2)*SR)]**2).mean())+1e-6)) for i in range(0,25,2)])
json.dump(T,open('starts.json','w'))
