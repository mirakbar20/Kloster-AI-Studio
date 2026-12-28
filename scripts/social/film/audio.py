import sys; W=sys.argv[1]
import numpy as np, os, subprocess, json, soundfile as sf
SR=48000; D=21.6; N=int(SR*D); rng=np.random.default_rng(4); A=os.environ['AUDIO_DIR']; V='../voice/'
def load(p,ss=0,d=None):
    return np.frombuffer(subprocess.run(['ffmpeg','-v','error','-ss',str(ss)]+(['-t',str(d)] if d else [])+['-i',p,'-f','f32le','-ac','1','-ar',str(SR),'-'],capture_output=True,check=True).stdout,np.float32).astype(float)
fx,vo,mu=[np.zeros(N+SR*10) for _ in range(3)]
def put(b,x,t,g=1): i=int(t*SR); b[i:i+len(x)]+=x*g
x=load(f'vo_{W}.wav')[:N]; put(vo,x,0,1.25)
def S(p,t,g,ss=0,d=None):
    x=load(f'{A}/sfx/{p}.mp3',ss,d); x=x/abs(x).max(); 
    if d: n=int(.06*SR); x[-n:]*=np.linspace(1,0,n)
    put(fx,x,t,g)
# knocks of the blocks from the simulated fall
Z=np.load('sim.npz')['m'][:,:,:3,3]; v=np.diff(Z,axis=0)*24; dv=np.linalg.norm(np.diff(v,axis=0)-np.array([0,0,-9.81/24]),axis=2); c=0; YANK=3.1
def knock(s):
    f=rng.uniform(240,620)*(1.25-.5*min(1,s)); q=np.arange(int(.16*SR))/SR; x=sum(a*np.sin(2*np.pi*f*r*q+rng.uniform(0,6))*np.exp(-q*k) for a,r,k in((1,1,38),(.5,2.3,60),(.3,4.1,95))); x[:240]+=rng.standard_normal(240)*np.linspace(.6,0,240); return x
kn=np.zeros_like(fx)
for f in range(4,len(dv)):
    for b in np.where(dv[f]>1.1)[0]:
        s=min(1,dv[f,b]/6); put(kn,knock(s),YANK+(f+1)/24+rng.uniform(0,.03),.10+.30*s); c+=1
print('knocks',c); fx+=.55*kn/abs(kn).max()*1.2
fa=np.array([np.linalg.norm(v[f]) for f in range(len(v))])
S('transition/wind-swoosh-short',0,.3); S('transition/air-woosh-quick',1.5,.22); S('ui/switch-tap',2.62,.35); S('transition/swoosh-quick',3.02,.5); S('impact/bass-hit-short',4.5,.4)
S('transition/whoosh-swirl',6.6,.32,0,.9); S('impact/hit-weak',7.66,.35,0,.3); S('ui/ui-message-pop',9.4,.38); S('ui/ui-option-select',12.25,.25); S('ui/ui-select-click',14.12,.55)
S('transition/sweep-short',14.3,.3); S('impact/hit-weak',14.95,.45,0,.3); S('ui/ui-success-soft',15.0,.42)
for a in(15.42,15.67): S('transition/swoosh-quick',a,.15); S('impact/hit-weak',a+.5,.25,0,.3)
S('ui/chime-crystal',19.75,.2)
t=np.arange(len(mu))/SR
a=load(A+'/bgm/cat-walk.mp3',14,4.2); a=a/abs(a).max(); n=int(.12*SR); a[-n:]*=np.linspace(1,0,n); a=a[:int(3.15*SR)]; a[-2000:]*=np.linspace(1,0,2000); put(mu,a,0,.30)
b=load(A+'/bgm/house-vibez.mp3',0,D-6.9+.1); b=b/abs(b).max(); e=np.interp(np.arange(len(b))/SR,[0,.05,13.3,14.6],[0,1,1,0]); put(mu,b*e,6.9,.24)
env=np.convolve(abs(vo[::96]),np.ones(100)/100,'same'); duck=1-.5*np.interp(t,np.arange(len(env))*96/SR,np.clip(env*9,0,1))
m=(mu*duck+fx*.62+vo)[:N]; m=np.tanh(m*1.1)/1.1; sf.write(f'mix0_{W}.wav',m,SR)
subprocess.run('ffmpeg -v error -y -i mix0_'+W+'.wav -af loudnorm=I=-14:TP=-1.5:LRA=8 -ar 48000 -ac 2 mix_'+W+'.wav',shell=True,check=True)
for nm,x in(('vo',vo),('mu',mu*duck),('fx',fx*.62)):
    print(nm,[round(20*np.log10(np.sqrt((x[int(i*SR):int((i+2)*SR)]**2).mean())+1e-6)) for i in range(0,21,2)])

