from scene import *
import numpy as np
FPS=24; DUR=21.6
cl=lambda x,a=0,b=1:max(a,min(b,x)); seg=lambda t,a,b:cl((t-a)/(b-a)); mix=lambda a,b,k:a+(b-a)*k
ease=lambda x:x*x*(3-2*x); out=lambda x:1-(1-x)**3
def back(x): c=1.9; return 1+(c+1)*(x-1)**3+c*(x-1)**2
def mixv(a,b,k): return tuple(mix(p,q,k) for p,q in zip(a,b))
stage(); T=tower(); HB=next(o for o in T if o['hot']); E=Helper('edit'); G=Helper('agent'); A=Helper('ask'); B=Bot()
NB=block(99,BW-.025,FIX,random.Random(3)); HERE=os.path.dirname(os.path.abspath(__file__)); SIM=HERE+'/sim.npz'
YANK=3.9; SIMLEN=66
def simulate():
    import bpy
    bpy.ops.rigidbody.world_add(); W=S.rigidbody_world; W.time_scale=1.0; W.substeps_per_frame=20; W.solver_iterations=30; S.render.fps=24; S.frame_start=1; S.frame_end=SIMLEN+1; W.point_cache.frame_end=SIMLEN+2
    def add(o,kind,shape,**k):
        bpy.context.view_layer.objects.active=o; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.ops.rigidbody.object_add(type=kind); r=o.rigid_body; r.collision_shape=shape
        for a,b in k.items(): setattr(r,a,b)
    fl=box('fl',(60,60,1),BAND,loc=(0,0,-.5),bev=.001); add(fl,'PASSIVE','BOX',friction=.8,restitution=.15)
    rng=random.Random(2)
    for o in T:
        if o is HB: continue
        add(o,'ACTIVE','BOX',mass=1,friction=.55,restitution=.12,use_margin=True,collision_margin=.002,linear_damping=.05,angular_damping=.12)
    for o in T:
        if o is HB: continue
        x,y,z=o['home']; k=max(0,z-1.4)/3.2; near=math.exp(-((x)**2+(z-1.4)**2)/1.2)
        v=Vector((rng.uniform(-.35,.35)*k+.25*x*k*.5,-(3.1*k**1.2)*rng.uniform(.8,1.15)-1.5*near,.0)); h=Vector((x,y,z)); rb=o.rigid_body
        a=(-1.0*k*rng.uniform(.4,1.2),rng.uniform(-.5,.5)*k,rng.uniform(-.5,.5)*k); n0=3+int(3*(1-k))
        rb.kinematic=True; rb.keyframe_insert('kinematic',frame=1)
        for f in range(1,n0+1): o.location=h+v*((f-1)/24); o.rotation_euler=tuple(-q*(f-1)/24 for q in a); o.keyframe_insert('location',frame=f); o.keyframe_insert('rotation_euler',frame=f)
        rb.kinematic=False; rb.keyframe_insert('kinematic',frame=n0+1)
    M=[]
    for f in range(1,SIMLEN+2):
        S.frame_set(f); M.append([np.array(o.matrix_world) for o in T])
    np.savez(SIM,m=np.array(M)); a=np.array(M)[:,:,:3,3]; print('SIM z start',a[0,:,2].max(),'end',a[-1,:,2].max(),'y',a[-1,:,1].min(),a[-1,:,1].max(),'x',a[-1,:,0].min(),a[-1,:,0].max())
if __name__=='__main__' and sys.argv[-1]=='sim': simulate(); sys.exit()
Z=np.load(SIM)['m']
def tower_at(f):   # f simulated frame (float)
    f=cl(f,0,SIMLEN); i=int(f); k=f-i; j=min(i+1,SIMLEN)
    for n,o in enumerate(T):
        if o is HB: continue
        a,b=Matrix(Z[i][n]),Matrix(Z[j][n]); la,qa,_=a.decompose(); lb,qb,_=b.decompose(); o.rotation_mode='QUATERNION'; o.location=la.lerp(lb,k); o.rotation_quaternion=qa.slerp(qb,k)
OFF=(0,0,-40); HOME=Vector(HB['home'])
import json as _j
L=_j.load(open(HERE+'/talk.json'))
def talk(who,t):
    for k,(a,b,w) in L.items():
        if w==who and a<=t<b: return .5+.5*sin((t-a)*26)
    return 0
def base(t):
    first=t<9.25
    bob=.08*sin(t*3.1)
    NB.location=OFF; NB.scale=(1,1,1)
    if first:
        E.pose(OFF);G.pose(OFF);A.pose(OFF)
        tower_at((t-YANK)*24 if t>YANK else 0)
        come=out(seg(t,-.5,.9)); reach=ease(seg(t,2.75,3.4)); pull=out(seg(t,YANK-.05,YANK+.35)); up=ease(seg(t,YANK+.3,YANK+1.0)); face=ease(seg(t,5.5,6.15))
        P=mixv((4.6,-3.2,5.4),(1.0,-2.3,4.0),come); P=mixv(P,(.98,-1.5,2.42),reach); P=mixv(P,(1.0,-3.4,2.6),pull); P=mixv(P,(1.0,-3.2,5.4),up); P=mixv(P,(.35,-4.6,2.95),face)
        P=(P[0],P[1],P[2]+bob*(1-reach)+.10*face*abs(sin((t-6.1)*9))*seg(t,6.1,6.2)*(1-seg(t,6.9,7.2)))
        lk=(-.7*come*(1-face),mix(-.5,-1,reach)*(1-face)); hap=back(seg(t,6.15,6.4)) if t>6.15 else 0; hap*=1-seg(t,7.3,7.45)
        shiver=.03*sin(t*70)*seg(t,3.45,3.6)*(1-seg(t,YANK,YANK+.1))
        a0=mix(mix(28,2,reach),14,face); f0=mix(mix(18,-42,reach),35,pull); f0=mix(f0,60,face)
        B.pose((P[0]+shiver,P[1],P[2]),rot=mix(-16,-6,face),tilt=mix(6,-8*pull,reach)*(1-face),look=lk,happy=hap,blink=1 if 1.5<t<1.62 or 7.5<t<7.62 else 0,arms=(a0,mix(35,115*hap+30,face)),fwd=(f0,20+10*sin(t*4)))
        bpy.context.view_layer.update(); hand=B.arm[0].matrix_world@Vector((0,0,-1.22))
        k=ease(seg(t,YANK-.12,YANK+.18)); HB.rotation_mode='XYZ'; HB.location=Vector((HOME[0]+shiver,HOME[1],HOME[2])).lerp(hand+Vector((0,-.1,-.12)),k); HB.rotation_euler=(rad(-10*k),rad(12*k*sin(t*3)),rad(14*k)); HB.scale=(1,)*3
        sh=.0
        if YANK+.25<t<YANK+2: sh=.10*math.exp(-(t-YANK-.55)**2/.12)
        push=ease(seg(t,0,3)); c1=ease(seg(t,YANK-.1,YANK+.6)); c2=ease(seg(t,5.6,7.7))
        pos=mixv(mixv((-.3,-14.2,3.5),(-.1,-13.0,3.1),push),(0,-16.2,3.1),c1); pos=mixv(pos,(.1,-13.2,2.9),c2); tg=mixv(mixv((.15,0,2.9),(.15,0,2.75),push),(.1,0,2.75),c1); tg=mixv(tg,(.3,-3,2.45),c2)
        r=random.Random(int(t*24)); cam((pos[0]+sh*r.uniform(-1,1),pos[1],pos[2]+sh*r.uniform(-1,1)),tg,50,f=2.8,focus=(0,-1.2,2.4) if t<5.5 else (.3,mix(-1.2,-4.2,c2),2.6))
        return
    # second half: the calm way
    tower_at(0); HB.rotation_mode='XYZ'; HB.rotation_euler=(0,0,0); HB.location=HOME; HB.scale=(1,)*3
    IN=9.35; hop=seg(t,IN,IN+.55); ek=mixv((-4.2,-2.6,0),(-.55,-2.6,0),out(hop)); ez=1.0*sin(pi*hop); land=seg(t,IN+.55,IN+.95); sq=-.22*sin(pi*land)*(1-land)+.10*sin(pi*hop)
    show=back(seg(t,11.05,11.5)) if t>11.05 else 0; ask=seg(t,12.85,13.05); GO=17.3; go=seg(t,GO,GO+.25); fin=ease(seg(t,18.45,19.3))
    tk=talk('k',t); nag=0   # the robot reaches for the block, Kloster gives it a look
    side=0
    ex=mixv(ek,(-.14,-3.1,0),fin); ja=sum(.5*sin(pi*seg(t,a,a+.42)) for a in(18.05,20.2)); 
    look=(mix(mix(.0,.0,ask),1.0,side),mix(.1,.6*show*(1-ask),1-side)*(1-fin)); 
    bl=.62*side; bl=max(bl,1 if (13.2<t<13.32 or 16.8<t<16.92 or 21.2<t<21.32) else 0)
    armup=show*(1-ease(seg(t,GO+.1,GO+.5))); w=ease(seg(t,20.0,20.3))
    E.pose((ex[0],ex[1],ez+ja*.9),rot=mix(0,14,side)+mix(6,0,fin)*(1-side),sq=sq+.03*sin(t*4)-.10*sin(pi*seg(t,11.0,11.2)),look=look,blink=bl,mouth='smile' if side<.4 else 'o',talk=tk,arms=(mix(20,158,armup),mix(mix(20,158,armup),140+18*sin(t*9),w*seg(t,20,20.2))),fwd=(8,8))
    # the new block
    if t>11.05:
        ov=(ex[0]+.12,-2.75,3.05+.05*sin(t*3.3)); k=ease(seg(t,GO+.15,GO+.75)); p=Vector(ov).lerp(HOME+Vector((0,-1.5*(1-seg(t,GO+.55,GO+.85)),0)),k); NB.location=p if t<GO+.85 else HOME; s=max(.01,show)*mix(1.12,1,k); NB.scale=(s,)*3; NB.rotation_euler=(rad(-6*(1-k)),0,rad((8*sin(t*1.7))*(1-k)))
    o=ease(seg(t,GO,GO+.35)); d=ease(seg(t,GO+.3,GO+.6)); HB.location=(HOME[0]+1.9*d,-1.6*o,HOME[2]+.9*d); s=max(.001,1-d); HB.scale=(s,)*3
    if t>GO+.62: HB.location=OFF
    # wave of joy through the tower
    for o in T:
        if o is HB: continue
        r=(Vector(o['home'])-HOME).length; q=(t-(GO+.85)-r*.09)/.35
        if 0<q<1: o.location.y-=.16*sin(pi*q)
    if GO+.85<t<GO+1.2: NB.location.y-=.10*sin(pi*(t-GO-.85)/.35)
    bx=mixv((5.2,-2.5,3.9),(1.45,-2.9,3.4),nag); B.pose((bx[0],bx[1],bx[2]+bob),rot=-22,tilt=-8*nag,look=(-.9,-.1) if side<.5 else (-.6,-.7),arms=(mix(20,72,ease(seg(t,14.6,14.95))*(1-side)),25),fwd=(20,20)) if nag>0 else B.pose(OFF)
    for H,a,x,rt,y in((A,18.7,-1.88,8,-2.5),(G,18.95,1.88,-8,-2.9)):
        h=seg(t,a,a+.5); l=seg(t,a+.5,a+.85)
        if t<a: H.pose(OFF); continue
        j=.45*sin(pi*seg(t,a+1.45,a+1.85)); wv=ease(seg(t,20.1,20.4))
        H.pose((mix(x*2.9,x,out(h)),y,.8*sin(pi*h)+j),rot=-rt,sq=-.2*sin(pi*l)*(1-l)+.03*sin(t*4+x),look=(0,.1),blink=1 if (20.6+x*.1)<t<(20.72+x*.1) else 0,mouth='smile',arms=(mix(20,135+18*sin(t*9),wv) if x<0 else 20,mix(20,135+18*sin(t*9+1),wv) if x>0 else 20))
    c0=ease(seg(t,10.6,13.0)); pos=mixv((-.3,-14.2,3.5),(-.15,-12.6,2.9),c0); tg=mixv((.15,0,2.9),(-.12,-1,2.5),c0); c3=ease(seg(t,GO,GO+.9)); pos=mixv(pos,(.35,-12.6,3.1),c3); tg=mixv(tg,(0,-.6,2.55),c3); pos=mixv(pos,(0,-16.4-.2*(t-19),2.55),fin); tg=mixv(tg,(0,-2,2.35),fin)
    cam(pos,tg,50,f=2.8,focus=(0,mix(mix(-3.2,-.45,c3*(1-fin)),-3.8,fin),2))
TM=_j.load(open(HERE+'/tm.json')); K=TM['knots']; SH=TM['shots']
def old(t):
    for (a,b,c,d) in K:
        if a<=t<b: return mix(c,d,(t-a)/(b-a))
    return K[-1][3]
SHOT={ # pos0,tgt0,pos1,tgt1,lens,f,focus
 'A':((-.3,-14.0,3.3),(.4,0,2.95),(-.1,-12.8,3.1),(.4,0,2.85),50,2.8,(.6,-1.6,3)),
 'B':((-2.0,-10.2,2.9),(.45,-.6,3.0),(-1.5,-9.4,2.7),(.4,-.6,2.75),50,2.0,(.3,-.8,1.5)),
 'C':((1.9,-15.0,1.5),(.1,0,3.0),(1.5,-16.2,1.5),(.15,0,3.95),50,4,(0,-1,2)),
 'D':((-.3,-14.2,2.5),(.2,-4.4,2.75),(-.1,-13.4,2.6),(.2,-4.4,2.75),50,2.4,(.35,-5.3,2.9)),
 'E':((.5,-13.6,2.6),(-.15,-1,2.45),(.2,-12.9,2.5),(-.15,-1,2.4),50,2.8,(-.5,-3.4,1.2)),
 'F':((1.6,-11.6,2.6),(-.3,-2.6,2.55),(1.1,-11.0,2.6),(-.3,-2.6,2.55),50,2.4,(-.45,-3.2,2)),
 'G':((-.2,-13.0,2.6),(-.2,-1.5,2.15),(-.1,-12.5,2.6),(-.2,-1.5,2.15),50,2.8,(-.5,-3.4,1.6)),
 'H':((2.6,-12.4,2.4),(-.15,-1,2.15),(2.2,-11.7,2.3),(-.15,-1,2.1),50,2.0,(0,-.45,1.45)),
 'I':((0,-18.2,2.5),(0,-2,2.45),(0,-17.4,2.5),(0,-2,2.45),50,2.8,(0,-4,1.5))}
def seek(t):
    base(old(t))
    for a,b,n in SH:
        if a<=t<b: break
    p0,g0,p1,g1,ln,f,fo=SHOT[n]; k=seg(t,a,b); k=mix(k,out(k),.6); p=list(mixv(p0,p1,k)); o=old(t)
    if n=='C': r=random.Random(int(t*24)); q=.13*math.exp(-(o-YANK-1.0)**2/.10); p[0]+=q*r.uniform(-1,1); p[2]+=q*r.uniform(-1,1)
    if n=='D':
        q=ease(seg(t,TM['oops'],TM['oops']+.3)); B.root.rotation_euler.x+=rad(16*q); B.look.location.z-=.10*q; B.look.location.x-=.05*q
        for e in B.eyes: e.scale=mixv(tuple(e.scale),(1.12,1,1.18 if not TM['oops']+.75<t<TM['oops']+.87 else .12),q)
        for x in B.arm: x.rotation_euler.y*=1-.75*q
    if n=='I':
        for H in(E,G,A): H.root.location.z=max(0,H.root.location.z)
    cam(p,mixv(g0,g1,k),ln,f=f,focus=fo)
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
