import sys; W=sys.argv[1]
import numpy as np, os, subprocess, json, soundfile as sf
SR=48000; D=23.5417; N=int(SR*D); rng=np.random.default_rng(4); A=os.environ['AUDIO_DIR']; V='../voice/'
def load(p,ss=0,d=None):
    return np.frombuffer(subprocess.run(['ffmpeg','-v','error','-ss',str(ss)]+(['-t',str(d)] if d else [])+['-i',p,'-f','f32le','-ac','1','-ar',str(SR),'-'],capture_output=True,check=True).stdout,np.float32).astype(float)
fx,vo,mu=[np.zeros(N+SR*10) for _ in range(3)]
def put(b,x,t,g=1): i=int(t*SR); b[i:i+len(x)]+=x*g
x=load(f'vo_{W}.wav')[:N]; put(vo,x,0,1.25)
def S(p,t,g,ss=0,d=None):
    x=load(f'{A}/sfx/{p}.mp3',ss,d); x=x/abs(x).max(); 
    if d: n=int(.06*SR); x[-n:]*=np.linspace(1,0,n)
    put(fx,x,t,g)
import random
TM=json.load(open('tm.json')); P,H,C,J=TM['press'],TM['hop'],TM['card'],TM['reject']
def pop(f): q=np.arange(int(.09*SR))/SR; return np.sin(2*np.pi*(f*q+f*2.2*q*q))*np.exp(-q*42)*np.minimum(1,q*900)
r=random.Random(9); n=28; P0=[P+.28+.9*(i/n)+r.uniform(-.06,.06) for i in r.sample(range(n),n)]; kn=np.zeros_like(fx)
for i,p in enumerate(sorted(P0)): put(kn,pop(420*2**(-(i/n)*1.0)*[1,1.12,1.26,1.5][i%4]),p+.08,.5)
fx+=.55*kn/abs(kn).max()
S('transition/wind-swoosh-short',0,.28); S('transition/air-woosh-quick',2.0,.22); S('ui/switch-tap',P-.03,.6); S('impact/bass-hit-short',P,.5)
S('transition/whoosh-swirl',H-.3,.3,0,.9); S('impact/hit-weak',H+.4,.5,0,.3); S('ui/chime-crystal',H+.84,.22,0,.6); S('impact/hit-weak',H+.52,.25,0,.3)
S('ui/ui-message-pop',C,.38); S('ui/ui-select-click',J-.03,.55); S('ui/ui-success-soft',J+.35,.4); S('impact/hit-weak',J+.67,.25,0,.3)
for q in(17.34,17.59): S('transition/swoosh-quick',q,.15); S('impact/hit-weak',q+.5,.25,0,.3)
S('ui/chime-crystal',21.67,.2)
t=np.arange(len(mu))/SR
a=load(A+'/bgm/cat-walk.mp3',14,5.2); a=a/abs(a).max(); n=int(.12*SR); a[-n:]*=np.linspace(1,0,n); a=a[:int(4.6*SR)]; a[-2000:]*=np.linspace(1,0,2000); put(mu,a,0,.30)
b=load(A+'/bgm/house-vibez.mp3',0,D-7.3+.1); b=b/abs(b).max(); e=np.interp(np.arange(len(b))/SR,[0,.05,14.8,16.1],[0,1,1,0]); put(mu,b*e,7.3,.24)
env=np.convolve(abs(vo[::96]),np.ones(100)/100,'same'); duck=1-.5*np.interp(t,np.arange(len(env))*96/SR,np.clip(env*9,0,1))
m=(mu*duck+fx*.62+vo)[:N]; m=np.tanh(m*1.1)/1.1; sf.write(f'mix0_{W}.wav',m,SR)
subprocess.run('ffmpeg -v error -y -i mix0_'+W+'.wav -af loudnorm=I=-14:TP=-1.5:LRA=8 -ar 48000 -ac 2 mix_'+W+'.wav',shell=True,check=True)
for nm,x in(('vo',vo),('mu',mu*duck),('fx',fx*.62)):
    print(nm,[round(20*np.log10(np.sqrt((x[int(i*SR):int((i+2)*SR)]**2).mean())+1e-6)) for i in range(0,21,2)])

