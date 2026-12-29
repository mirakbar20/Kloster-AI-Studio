# "The red button": the robot presses it without looking and the project is gone; Kloster covers it and asks first
from scene import *
import json as _j
FPS=24; HERE=os.path.dirname(os.path.abspath(__file__)); TM=_j.load(open(HERE+'/tm.json')); PRESS,HOP,REJ,DUR=TM['press'],TM['hop'],TM['reject'],TM['dur']
cl=lambda x,a=0,b=1:max(a,min(b,x)); seg=lambda t,a,b:cl((t-a)/(b-a)); mix=lambda a,b,k:a+(b-a)*k
ease=lambda x:x*x*(3-2*x); out=lambda x:1-(1-x)**3
def back(x): c=1.9; return 1+(c+1)*(x-1)**3+c*(x-1)**2
def mixv(a,b,k): return tuple(mix(p,q,k) for p,q in zip(a,b))
stage(); T=tower(); E=Helper('edit'); G=Helper('agent'); A=Helper('ask'); B=Bot(); OFF=(0,0,-40)
for o in T:   # an ordinary tower: no glowing block today
    if o['hot']: o.data.materials[0]=PAL[3]
G.pose(OFF); A.pose(OFF)
WHITE=mat('btnbase','#FFFFFF',.3,coat=.5); RIM=mat('btnrim','#2F5BFF',.3,coat=.6); RED=mat('btnred','#FF3B24',.22,sss=.1,coat=1,emit=.12)
BX,BY=.55,-3.3; BTN=empty('btn',None,(BX,BY,0))
tube('base',[(0,0,.98),(0,.05,1.06),(0,.42,1.02),(0,.50,.96)],WHITE,BTN,sub=2,seg=64); tube('rng',[(.80*cos(2*pi*i/64),.80*sin(2*pi*i/64),.07) for i in range(65)],RIM,BTN,(0,0,.52),seg=12,sub=0).rotation_euler=(-pi/2,0,0)
CAP=empty('cap',BTN,(0,0,.50)); tube('cp',[(0,0,.70),(0,.30,.71),(0,.42,.66),(0,.50,.54),(0,.53,.30)],RED,CAP,sub=2,seg=64)
GLASS=bpy.data.materials.new('glass'); GLASS.use_nodes=True; gb=next(n for n in GLASS.node_tree.nodes if n.type=='BSDF_PRINCIPLED').inputs
gb['Base Color'].default_value=lin('#BFE0FF'); gb['Roughness'].default_value=.04; gb['Alpha'].default_value=.15; gb['Coat Weight'].default_value=1; S.cycles.transparent_max_bounces=8
DOME=empty('dome'); R=1.16; n=14; pts=[(0,0,R),(0,.55,R)]+[(0,.55+.85*sin(a*pi/2/n),max(.03,R*cos(a*pi/2/n))) for a in range(1,n+1)]; tube('dm',pts,GLASS,DOME,seg=64,sub=1)
tube('dr',[(R*cos(2*pi*i/64),R*sin(2*pi*i/64),.07) for i in range(65)],GOLD,DOME,(0,0,.06),seg=12,sub=0).rotation_euler=(-pi/2,0,0); sphere('knob',.15,GOLD,DOME,(0,0,1.50))
rng=random.Random(9); POP=[PRESS+.28+.9*(i/len(T))+rng.uniform(-.06,.06) for i in rng.sample(range(len(T)),len(T))]
def gone(t):   # the blocks of the project vanish one by one
    for o,p in zip(T,POP):
        q=seg(t,p,p+.20) if t<HOP-.01 else 0; h=o['home']; s=(1+.28*sin(pi*min(1,q*2)))*(1 if q<.5 else 1-(q-.5)*2); o.location=(h[0],h[1]-.45*q,h[2]+.12*q); o.scale=(max(.001,s),)*3; o.rotation_euler=(0,rad(20*q),0); 
        if q>=1: o.location=OFF
SHOT={
 'A':((-.2,-16.8,4.2),(.35,-1.5,2.85),(.1,-15.4,4.0),(.4,-1.5,2.85),50,3.2,(.5,-4,1.5)),
 'B':((-1.7,-11.8,3.4),(.95,-3.2,2.75),(-1.3,-11.0,3.2),(.98,-3.2,2.7),50,2.2,(.6,-4.1,1.3)),
 'C':((.5,-16.2,3.9),(.55,-1.5,3.0),(.5,-17.0,3.9),(.55,-1.5,3.0),50,4,(.4,-1.5,2)),
 'D':((1.2,-13.2,3.0),(1.35,-3.4,3.3),(1.2,-12.4,3.0),(1.35,-3.4,3.3),50,2.4,(1.4,-4.4,3.2)),
 'E':((-.2,-18.0,3.9),(-.15,-1.8,2.9),(-.2,-17.2,3.7),(-.15,-1.8,2.85),50,3.2,(-.6,-4,1.5)),
 'F':((.4,-18.0,3.7),(-.12,-2.4,3.8),(.1,-17.4,3.6),(-.12,-2.4,3.75),50,2.8,(-.6,-4.2,1.5)),
 'G':((-.5,-17.2,3.6),(-.35,-1.8,2.95),(-.4,-16.2,3.4),(-.35,-1.8,2.8),50,3.2,(-.8,-4.2,1.5))}
def seek(t):
    gone(t); bob=.07*sin(t*3.1); BTN.location=(BX,BY,0); up=1.02   # height of the resting cap above the floor
    if t<HOP:
        E.pose(OFF); DOME.location=OFF
        come=out(seg(t,-.6,.8)); aim=ease(seg(t,TM['b']-.05,TM['b']+.6)); win=ease(seg(t,PRESS-.42,PRESS-.12)); hit=ease(seg(t,PRESS-.12,PRESS)); off=ease(seg(t,PRESS+.22,PRESS+.75))
        z0=mix(5.0,3.75,come); z=mix(z0,3.05,aim); z=mix(z,3.45,win*(1-hit)); z=mix(z,2.30,hit)-.0; z=mix(z,3.55,off)
        x=mix(mix(3.4,1.55,come),BX+.86,aim); y=BY+.15; x=mix(x,BX+1.05,off)
        sad=ease(seg(t,TM['oops'],TM['oops']+.3)); scan=sin((t-TM['oops'])*4.2)*sad if t<TM['oops']+1.1 else 0
        hap=(seg(t,TM['b']+.3,TM['b']+.5))*(1-seg(t,PRESS+.9,PRESS+1.0))
        B.pose((x,y,z+bob*(1-win)),rot=mix(-14,-6,aim)+14*scan,tilt=6*(1-aim),pitch=10*sad,look=(mix(-.6,-.5,aim)*(1-sad)+scan,mix(-.8,-1,aim)*(1-off)+mix(0,-.3,sad)*off),happy=hap*.9,blink=1 if .95<t<1.07 or TM['oops']+.75<t<TM['oops']+.87 else 0,arms=(mix(10,0,aim),mix(28,120,hap)*(1-sad)+18*sad+6*sin(t*12)*hap),fwd=(mix(mix(24,0,aim),25,off),15))
        if sad>0:
            for e in B.eyes: e.scale=mixv(tuple(e.scale),(1.1,1,1.2 if e.scale[2]>.3 else .12),sad)
        push=hit*(1-ease(seg(t,PRESS+.18,PRESS+.4))); CAP.scale=(1+.05*push,1+.05*push,1-.42*push); CAP.rotation_euler=(0,0,0)
    else:
        k=seg(t,HOP,HOP+.5); land=seg(t,HOP+.5,HOP+.9); ez=1.5*sin(pi*(.5+.5*k)); EX=(-1.5,-3.8); j=sum(.75*sin(pi*seg(t,a,a+.42)) for a in(REJ+.25,REJ+.78)); show=ease(seg(t,TM['card'],TM['card']+.3))*(1-ease(seg(t,REJ,REJ+.3)))
        bl=1 if (HOP+1.7<t<HOP+1.82 or TM['card']+1.3<t<TM['card']+1.42) else 0; sd=ease(seg(t,HOP+.8,HOP+1.0))*(1-ease(seg(t,TM['card']-.1,TM['card']+.1)))
        E.pose((mix(-3.4,EX[0],out(k)),EX[1],ez+j),rot=mix(10,16,sd),sq=-.24*sin(pi*land)*(1-land)+.03*sin(t*4),look=(.75*sd+.2*show,.5*sd+.8*show),blink=bl,mouth='line' if sd>.5 else 'smile',brow=.6*sd,arms=(mix(18,150,show)+(130*seg(t,REJ+.2,REJ+.35)),mix(18,95,(1-show)*seg(t,HOP,HOP+.3)*(1-seg(t,REJ,REJ+.2)))+130*seg(t,REJ+.2,REJ+.35)),fwd=(10,18))
        dz=2.6*(1-seg(t,HOP,HOP+.42)**2); sh=.05*math.exp(-(t-HOP-.42)*9)*sin((t-HOP-.42)*60) if t>HOP+.42 else 0
        DOME.location=(BX+sh,BY,dz); CAP.scale=(1,1,1)
        # the robot dives for the button, its claw meets the glass, it bounces off and waits
        dive=ease(seg(t,HOP+.35,HOP+.85)); bon=out(seg(t,HOP+.85,HOP+1.15)); set_=ease(seg(t,HOP+1.15,HOP+1.8)); go=ease(seg(t,REJ+.15,REJ+.9))
        z=mix(mix(4.3,2.98,dive),3.95,bon); z=mix(z,3.55,set_); x=mix(BX+.86,BX+1.05,bon); x=mix(x,x+3.4,go); wob=math.exp(-(t-HOP-.85)*4)*sin((t-HOP-.85)*22) if t>HOP+.85 else 0
        droop=ease(seg(t,REJ,REJ+.25)); a=TM['card']
        B.pose((x,BY+.15,z+bob*set_),rot=mix(-8,22,go),tilt=14*wob,pitch=8*droop,look=(-.6,-.9 if t<a else mix(-.1,-.5,droop)),blink=1 if a+.6<t<a+.72 else 0,arms=(mix(0,16,bon)+20*wob,mix(24,16,bon)),fwd=(mix(0,26,bon),22))
        for i,o in enumerate(T):
            r=(Vector(o['home'])-Vector((0,0,2))).length; q=(t-(REJ+.3)-r*.09)/.35
            if 0<q<1: o.location.y-=.16*sin(pi*q)
    for a,b,n in TM['shots']:
        if a<=t<b: break
    if n=='I': raise SystemExit('the end card comes from the first film')
    p0,g0,p1,g1,ln,f,fo=SHOT[n]; k=seg(t,a,b); k=mix(k,out(k),.6); p=list(mixv(p0,p1,k)); r=random.Random(int(t*24)); s=.07*math.exp(-abs(t-PRESS-.03)*9)*(t>PRESS)+.05*math.exp(-abs(t-HOP-.45)*10)*(t>HOP+.42)
    p[0]+=s*r.uniform(-1,1); p[2]+=s*r.uniform(-1,1); cam(p,mixv(g0,g1,k),ln,f=f,focus=fo)
if __name__=='__main__':
    a=sys.argv[1:]
    if a[0]=='stills':
        setup(int(a[1]),int(a[1])*16//9,6)
        for t in a[2:]: seek(float(t)); S.render.filepath=f'{HERE}/st/{float(t):05.2f}.png'; bpy.ops.render.render(write_still=True)
    else:
        setup(int(a[3]),int(a[3])*16//9,6,threads=int(a[4])); os.makedirs(HERE+'/fr',exist_ok=True)
        for f in range(int(a[1]),int(a[2]),int(a[5])):
            p=f'{HERE}/fr/{f:04d}.png'
            if os.path.exists(p): continue
            seek(f/FPS); S.render.filepath=HERE+f'/fr/tmp{a[1]}.png'; bpy.ops.render.render(write_still=True); os.replace(S.render.filepath,p)
