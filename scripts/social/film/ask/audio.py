import sys; W=sys.argv[1]
import numpy as np, subprocess, glob, json, soundfile as sf
SR=48000; D=21.5833; N=int(SR*D); rng=np.random.default_rng(4); A=glob.glob('/root/.claude/plugins/synced/*/74655670*/assets/audio')[0]; V='../voice/'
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
TM=json.load(open('tm.json')); C,P,K=TM['card'],TM['press'],TM['bonk']; R=5.3
def pop(f): q=np.arange(int(.09*SR))/SR; return np.sin(2*np.pi*(f*q+f*2.2*q*q))*np.exp(-q*42)*np.minimum(1,q*900)
S('transition/wind-swoosh-short',0,.28)
for k in range(5): h=TM['hit']+.5*k; S('transition/swoosh-quick',h-.25,.14); S('impact/hit-weak',h,.5,0,.3); put(fx,pop(330*2**(-k/8)),h,.35)
S('transition/whoosh-swirl',3.7,.28,0,1.0)
for k in range(5): put(fx,pop(380*2**(k/6)),3.75+k*.13,.4)
S('transition/air-woosh-quick',4.75,.35); S('impact/bass-hit-short',5.3,.55); S('ui/chime-crystal',5.38,.2,0,.8); S('transition/air-woosh-quick',6.2,.28)
S('ui/ui-message-pop',C,.38); S('ui/ui-success-soft',P,.4); S('transition/swoosh-quick',K-.25,.18); S('impact/bass-hit-short',K,.4); S('ui/chime-crystal',K+.02,.35,0,.9); S('ui/chime-crystal',14.6,.16,0,.6)
for q in(15.4,15.65): S('transition/swoosh-quick',q,.15); S('impact/hit-weak',q+.5,.25,0,.3)
S('ui/chime-crystal',19.73,.2)
t=np.arange(len(mu))/SR
a=load(A+'/bgm/cat-walk.mp3',14,5.6); a=a/abs(a).max(); n=int(.12*SR); a[-n:]*=np.linspace(1,0,n); a=a[:int(5.1*SR)]; a[-2000:]*=np.linspace(1,0,2000); put(mu,a,0,.30)
b=load(A+'/bgm/house-vibez.mp3',0,D-R+.1); b=b/abs(b).max(); e=np.interp(np.arange(len(b))/SR,[0,.05,D-R-1.4,D-R],[0,1,1,0]); put(mu,b*e,R,.24)
env=np.convolve(abs(vo[::96]),np.ones(100)/100,'same'); duck=1-.5*np.interp(t,np.arange(len(env))*96/SR,np.clip(env*9,0,1))
m=(mu*duck+fx*.62+vo)[:N]; m=np.tanh(m*1.1)/1.1; sf.write(f'mix0_{W}.wav',m,SR)
subprocess.run('ffmpeg -v error -y -i mix0_'+W+'.wav -af loudnorm=I=-14:TP=-1.5:LRA=8 -ar 48000 -ac 2 mix_'+W+'.wav',shell=True,check=True)
for nm,x in(('vo',vo),('mu',mu*duck),('fx',fx*.62)):
    print(nm,[round(20*np.log10(np.sqrt((x[int(i*SR):int((i+2)*SR)]**2).mean())+1e-6)) for i in range(0,20,2)])

