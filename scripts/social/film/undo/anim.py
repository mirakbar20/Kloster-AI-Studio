# "Undo": the robot changes six blocks, the helper fixes one by hand, then everything else goes back
from scene import *
import json as _j
FPS=24; HERE=os.path.dirname(os.path.abspath(__file__)); TM=_j.load(open(HERE+'/tm.json'))
FIXT,CARD,PRESS,END=TM['fix'],TM['card'],TM['press'],TM['end']
cl=lambda x,a=0,b=1:max(a,min(b,x)); seg=lambda t,a,b:cl((t-a)/(b-a)); mix=lambda a,b,k:a+(b-a)*k
ease=lambda x:x*x*(3-2*x); out=lambda x:1-(1-x)**3
def mixv(a,b,k): return tuple(mix(p,q,k) for p,q in zip(a,b))
stage(); T=tower(); E=Helper('edit'); G=Helper('agent'); A=Helper('ask'); B=Bot(); OFF=(0,0,-40); G.pose(OFF); A.pose(OFF)
WRONG=mat('wrong','#D5101C',.3,emit=.7,coat=.4)
MINE=mat('mine','#0FBF63',.3,emit=.45,coat=.5); ORIG=[o.data.materials[0] for o in T]
for i,o in enumerate(T):
    if o['hot']: ORIG[i]=PAL[3]
def near(x,z): return min(range(len(T)),key=lambda i:(T[i]['home'][0]-x)**2+(T[i]['home'][2]-z)**2)
BAD=[near(.9,3.9),near(-.9,3.2),near(.6,2.5),near(-1.2,.9),near(1.2,1.5),near(0,3.25)]
assert len(set(BAD))==6
GOOD=BAD[5]; HIT=[.35,.85,1.35,1.85,2.35,2.85]
# the big undo button
BTN=empty('btn',None,(1.15,-3.9,0)); WHITE=mat('wh','#FFFFFF',.35,emit=.25); BLUE=mat('ub','#2F6BFF',.3,coat=.5); BASE=mat('bs','#F1F3FF',.4,coat=.4)
box('base',(1.55,1.1,.34),BASE,BTN,(0,0,.17),bev=.16)
CAP=empty('cap',BTN,(0,0,.34)); box('top',(1.3,.9,.36),BLUE,CAP,(0,0,.18),bev=.17)
FACE=empty('face',BTN,(0,-.62,.95))
box('plate',(1.05,.12,.95),BLUE,FACE,(0,0,0),bev=.22)
arc=[(.27*cos(rad(a)),.27*sin(rad(a))-.04,.062) for a in range(-40,151,10)]
tube('arc',arc,WHITE,FACE,(0,-.1,0),seg=12,sub=0)
hx,hz=.27*cos(rad(150)),.27*sin(rad(150))-.04
tube('head',[(hx+.0,hz+.06,.17),(hx-.07,hz-.08,.09),(hx-.13,hz-.2,.005)],WHITE,FACE,(0,-.1,0),seg=12,sub=0)
def state(t,i,k):
    """0 as before, 1 changed by the AI, 2 fixed by hand, 3 just put back"""
    h=HIT[k]
    if t<h: return 0
    if i==GOOD and t>=FIXT: return 2
    u=PRESS+.35+(4-k)*.24
    if i!=GOOD and t>=u: return 3 if t<u+.45 else 0
    return 1
def blocks(t):
    for i,o in enumerate(T):
        o.data.materials[0]=ORIG[i]; h=Vector(o['home']); o.location=h; o.rotation_euler=(0,0,0); o.scale=(1,1,1)
    for k,i in enumerate(BAD):
        o=T[i]; h=Vector(o['home']); s=state(t,i,k); sg=1 if k%2 else -1
        if s==1:
            q=out(seg(t,HIT[k],HIT[k]+.22)); sh=.035*sin(t*31+k)*(1-seg(t,HIT[k],HIT[k]+1.2))
            o.data.materials[0]=WRONG; o.location=h+Vector((sg*.12*q+sh,-.42*q,0)); o.rotation_euler=(0,rad(sg*7*q),rad(sg*11*q))
        elif s==2:
            q=seg(t,FIXT,FIXT+.35); o.data.materials[0]=MINE; p=1+.16*sin(pi*q)+.05*sin(pi*seg(t,PRESS+1.9,PRESS+2.4))+.07*sin(pi*seg(t,13.4,14.0)); o.scale=(p,p,p); o.location=h+Vector((0,-.2,0))
        elif s==3:
            u=PRESS+.35+(4-k)*.24; q=seg(t,u,u+.45); o.data.materials[0]=FIX; o.location=h+Vector((sg*.12*(1-out(q)),-.42*(1-out(q))-.14*sin(pi*q),0)); o.rotation_euler=(0,rad(sg*7*(1-out(q))),rad(sg*11*(1-out(q))))
SHOT={
 'A':((-.5,-20.4,4.4),(0,-2,3.65),(-.2,-19.0,4.2),(0,-2,3.55),59,3.2,(0,-.5,2.5)),
 'B':((1.6,-18.6,4.2),(0,-2,3.45),(1.0,-17.6,4.0),(0,-2,3.4),59,3.2,(0,-.5,2.5)),
 'C':((-.8,-19.6,4.1),(.05,-2,3.4),(-.5,-18.8,3.9),(.05,-2,3.35),59,3.4,(0,-3.5,1.4)),
 'D':((0,-20.8,4.6),(0,-2,3.8),(.2,-19.8,4.4),(0,-2,3.75),57,3.2,(0,-.5,2.6)),
 'E':((-.3,-19.0,4.0),(-.05,-2,3.35),(-.1,-17.8,3.8),(-.05,-2,3.3),59,3.2,(-.3,-1.5,1.4))}
def seek(t):
    blocks(t); bob=.07*sin(t*3.1)
    # robot: rushes from block to block, then backs off
    pts=[(-.4,(-2.0,4.7))]+[(HIT[k],(cl(T[i]['home'][0]+(-1.7 if T[i]['home'][0]>0 else 1.7),-1.85,1.85),T[i]['home'][2]+1.0)) for k,i in enumerate(BAD)]+[(3.7,(0,5.0)),(5.9,(0,5.0)),(6.6,(1.6,4.85))]
    for (a,pa),(b,pb) in zip(pts,pts[1:]):
        if t<b: break
    q=ease(seg(t,max(a,b-.34),b)); x=mix(pa[0],pb[0],q); z=mix(pa[1],pb[1],q)
    shrug=ease(seg(t,3.6,3.9))*(1-ease(seg(t,5.9,6.3))); calm=seg(t,PRESS,PRESS+.3)
    B.pose((x,-2.1,z+bob),rot=(-14 if x>0 else 14)*(1-shrug),tilt=(pb[0]-pa[0])*9*sin(pi*q)+8*shrug*sin(t*4),pitch=8*(1-shrug),look=((-.7 if x>0 else .7)*(1-shrug),-.6*(1-shrug)),blink=1 if (4.3<t<4.42 or 10.9<t<11.02) else 0,happy=.8*seg(t,.0,.1)*(1-seg(t,3.2,3.5)),arms=(20+55*shrug,20+55*shrug),fwd=(38*(1-shrug)*(1-calm),38*(1-shrug)*(1-calm)))
    # helper: comes, fixes one block by hand, jumps on the undo button
    come=out(seg(t,5.9,6.6)); hop=seg(t,PRESS-.5,PRESS); land=seg(t,PRESS,PRESS+.4)
    BTN.location=(1.15,-3.9,mix(-2.2,0,out(seg(t,6.3,6.9)))); CAP.location.z=.34-.2*sin(pi*cl(land*1.6))-.08*(t>PRESS)
    if t<5.9: E.pose(OFF)
    else:
        P=mixv((-3.9,-3.4,0),(-.95,-3.7,0),come); P=(P[0],P[1],P[2]+.9*sin(pi*seg(t,5.9,6.6)))
        tap=sin(pi*seg(t,FIXT-.3,FIXT+.3))
        P=mixv(P,(-.55,-2.3,1.55),tap)
        if t>=PRESS-.5: P=mixv((-.95,-3.7,0),(1.15,-3.9,.62),ease(hop)); P=(P[0],P[1],P[2]+1.5*sin(pi*hop))
        if t>=PRESS+.4:
            back=ease(seg(t,PRESS+.5,PRESS+1.0)); P=mixv((1.15,-3.9,.62),(-.9,-3.9,0),back); P=(P[0],P[1],P[2]+1.0*sin(pi*back))
        cheer=seg(t,PRESS+1.9,PRESS+2.2); joy=.35*abs(sin(pi*seg(t,PRESS+1.9,PRESS+2.8)*2))
        E.pose((P[0],P[1],P[2]+joy),rot=mix(10,22,tap),sq=-.2*sin(pi*cl(land*1.5))+.03*sin(t*4),look=(.3*tap+.35*seg(t,12.2,12.6),.6*tap),blink=1 if (7.1<t<7.22 or 13.2<t<13.32) else 0,mouth='smile',arms=(20+110*cheer,20+100*tap+60*seg(t,12.3,12.7)),fwd=(10,18+50*tap))
    if t>=END: raise SystemExit('the end card comes from the first film')
    for a,b,n in TM['shots']:
        if a<=t<b: break
    p0,g0,p1,g1,ln,f,fo=SHOT[n]; k=seg(t,a,b); k=mix(k,out(k),.6); p=list(mixv(p0,p1,k)); r=random.Random(int(t*24))
    s=sum(.05*math.exp(-abs(t-h-.05)*14) for h in HIT)+.08*math.exp(-abs(t-PRESS-.04)*9)*(t>PRESS)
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
