# "The door": a link says docs and leads somewhere else; Kloster shows the whole address and asks
from scene import *
import json as _j
FPS=24; HERE=os.path.dirname(os.path.abspath(__file__)); TM=_j.load(open(HERE+'/tm.json'))
OPEN,REW,CARD,NO,END=TM['open'],TM['rewind'],TM['card'],TM['cancel'],TM['end']
cl=lambda x,a=0,b=1:max(a,min(b,x)); seg=lambda t,a,b:cl((t-a)/(b-a)); mix=lambda a,b,k:a+(b-a)*k
ease=lambda x:x*x*(3-2*x); out=lambda x:1-(1-x)**3
def mixv(a,b,k): return tuple(mix(p,q,k) for p,q in zip(a,b))
stage(); T=tower(); E=Helper('edit'); G=Helper('agent'); A=Helper('ask'); B=Bot(); OFF=(0,0,-40); G.pose(OFF); A.pose(OFF)
for o in T:
    if o['hot']: o.data.materials[0]=PAL[3]
    h=o['home']; o['home']=(h[0]-1.05,h[1],h[2])
FR=mat('frame','#F7F8FF',.3,coat=.5); WOOD=mat('door','#5B7BFF',.35,coat=.4); VOID=mat('void','#07040F',1); RING=mat('ring','#8A4BFF',.4,emit=2.2); KNOB=mat('knob','#F09A3E',.25,metal=.6); NAVY=mat('navy','#1A2350',.6)
DX,DY=.95,-3.0; DOOR=empty('door',None,(DX,DY,0))
for x in(-.98,.98): box('jamb',(.24,.42,3.25),FR,DOOR,(x,0,1.62),bev=.08)
box('lintel',(2.2,.42,.26),FR,DOOR,(0,0,3.33),bev=.08)
box('void',(1.74,.04,3.2),VOID,DOOR,(0,.19,1.6),bev=.005)
SW=empty('swirl',DOOR,(0,.12,1.65))
for i,r in enumerate((.70,.50,.31,.15)):
    n=40; a0=i*1.9; tube(f'sw{i}',[(r*cos(a0+4.6*k/n),r*sin(a0+4.6*k/n),.015+.05*k/n) for k in range(n+1)],RING,SW,seg=10,sub=0)
H=empty('hinge',DOOR,(.86,-.14,0))
box('panel',(1.72,.12,3.16),WOOD,H,(-.86,0,1.6),bev=.05); sphere('knob',.12,KNOB,H,(-1.48,-.14,1.45))
box('plate',(1.28,.04,.58),FR,H,(-.86,-.09,2.35),bev=.08)
cu=bpy.data.curves.new('docs','FONT'); cu.body='docs'; cu.size=.50; cu.align_x='CENTER'; cu.align_y='CENTER'; cu.extrude=.02; cu.offset=.008
tx=bpy.data.objects.new('docs',cu); COL.objects.link(tx); tx.parent=H; tx.location=(-.86,-.13,2.36); tx.rotation_euler=(pi/2,0,0); cu.materials.append(NAVY)
rng=random.Random(4); ORDER=rng.sample(range(len(T)),len(T))
def suck(t):   # behind the door there is nothing but a hole: the blocks fly into it
    goal=Vector((DX,DY+.1,1.7))
    for o,i in zip(T,ORDER):
        a=OPEN+.55+i/len(T)*1.25; q=seg(t,a,a+.75) if t<REW else 0; h=Vector(o['home'])
        mid=(h+goal)/2+Vector((-.6,-.9,1.1)); p=h*(1-q)**2+mid*2*q*(1-q)+goal*q*q
        o.location=p if q<1 else OFF; s=1-.86*q*q; o.scale=(s,s,s); o.rotation_euler=(q*5*((i%3)-1),q*7,q*4*((i%2)*2-1))
SHOT={
 'A':((-.3,-19.6,4.3),(-.05,-2,3.55),(-.1,-18.2,4.1),(0,-2,3.45),57,3.4,(.6,-3.1,1.8)),
 'B':((2.1,-17.6,4.0),(.15,-2,3.35),(1.5,-16.4,3.8),(.2,-2,3.25),53,3.4,(.5,-3.1,1.8)),
 'C':((-.6,-19.0,4.1),(-.05,-2,3.55),(-.4,-18.2,3.9),(-.05,-2,3.5),57,3.4,(-.3,-4.2,1.2)),
 'D':((-.3,-19.4,4.0),(-.05,-2.2,3.9),(-.2,-18.6,3.9),(-.05,-2.2,3.85),57,3.2,(-.3,-4.2,1.4)),
 'E':((.4,-18.4,4.1),(-.1,-2,3.5),(.2,-17.2,3.9),(-.1,-2,3.4),57,3.4,(-.3,-4.2,1.3))}
def seek(t):
    suck(t); bob=.07*sin(t*3.1)
    if t<REW:
        E.pose(OFF); op=out(seg(t,OPEN,OPEN+.45)); H.rotation_euler=(0,0,rad(112*op)); DOOR.location=(DX,DY,0)
        come=out(seg(t,-.6,.9)); grab=ease(seg(t,OPEN-.6,OPEN-.05)); back=ease(seg(t,OPEN+.05,OPEN+.55)); oops=ease(seg(t,OPEN+1.6,OPEN+1.95))
        P=mixv((-3.6,-3.4,5.0),(-1.0,-3.6,3.2),come); P=mixv(P,(-.55,-3.8,2.0),grab); P=mixv(P,(-.95,-3.6,3.5),back)
        wave=sin(t*7)*(1-grab)
        B.pose((P[0],P[1],P[2]+bob*(1-grab)),rot=mix(14,30,grab)*(1-oops),tilt=5*wave,pitch=9*oops,look=(.8*(1-oops),mix(-.2,-.6,grab)*(1-oops)-.1),happy=(1-grab)*seg(t,.6,.9)+.0,blink=1 if (1.5<t<1.62 or OPEN+2.3<t<OPEN+2.42) else 0,arms=(18,mix(70+28*wave,92,grab)*(1-oops)+14*oops),fwd=(10,mix(20,40,grab)))
    else:
        H.rotation_euler=(0,0,0)
        k=seg(t,REW,REW+.55); land=seg(t,REW+.55,REW+.95); j=sum(.7*sin(pi*seg(t,a,a+.42)) for a in(NO+.45,NO+.95))
        show=ease(seg(t,CARD-.1,CARD+.25))*(1-ease(seg(t,NO,NO+.25))); yes=seg(t,NO+.4,NO+.6)
        E.pose((mix(-3.6,-.55,out(k)),-4.2,1.5*sin(pi*(.5+.5*k))+j),rot=mix(8,14,show),sq=-.22*sin(pi*land)*(1-land)+.03*sin(t*4),look=(.5*show,.8*show),blink=1 if (REW+1.7<t<REW+1.82 or CARD+1.4<t<CARD+1.52) else 0,mouth='smile',arms=(mix(20,150,max(show,yes)),mix(20,95,(1-show)*seg(t,REW+.5,REW+.8)*(1-yes))+130*yes),fwd=(10,18))
        sink=ease(seg(t,NO+.1,NO+.75)); DOOR.location=(DX,DY,-3.7*sink)
        go=ease(seg(t,NO+.2,NO+1.0)); x=mix(1.0,4.6,go)
        B.pose((1.55,-2.0,4.25+bob),rot=-14,pitch=7*seg(t,NO,NO+.2),look=(-.6,-.8),blink=1 if CARD+.7<t<CARD+.82 else 0,arms=(16,16),fwd=(22,22))
        if t>NO: B.root.location.x=mix(1.55,5.6,go)
        for o in T:
            r=(Vector(o['home'])-Vector((-1.05,0,2))).length; q=(t-(NO+.6)-r*.09)/.35
            if 0<q<1: o.location.y-=.16*sin(pi*q)
    if t>=END: raise SystemExit('the end card comes from the first film')
    for a,b,n in TM['shots']:
        if a<=t<b: break
    p0,g0,p1,g1,ln,f,fo=SHOT[n]; k=seg(t,a,b); k=mix(k,out(k),.6); p=list(mixv(p0,p1,k)); r=random.Random(int(t*24)); s=.06*seg(t,OPEN+.3,OPEN+.6)*(1-seg(t,OPEN+2.0,OPEN+2.5))
    p[0]+=s*r.uniform(-1,1); p[2]+=s*r.uniform(-1,1); SW.rotation_euler=(0,t*3.4,0); cam(p,mixv(g0,g1,k),ln,f=f,focus=fo)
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
