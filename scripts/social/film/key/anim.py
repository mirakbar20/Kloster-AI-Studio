# "The key": the robot pushes the code with the key in it; Kloster keeps the key in a safe
from scene import *
import json as _j
FPS=24; HERE=os.path.dirname(os.path.abspath(__file__)); TM=_j.load(open(HERE+'/tm.json'))
GRAB,PUSH,END=TM['grab'],TM['push'],TM['end']
cl=lambda x,a=0,b=1:max(a,min(b,x)); seg=lambda t,a,b:cl((t-a)/(b-a)); mix=lambda a,b,k:a+(b-a)*k
ease=lambda x:x*x*(3-2*x); out=lambda x:1-(1-x)**3
def mixv(a,b,k): return tuple(mix(p,q,k) for p,q in zip(a,b))
stage(); T=tower(); E=Helper('edit'); G=Helper('agent'); A=Helper('ask'); B=Bot(); OFF=(0,0,-40); G.pose(OFF); E.pose(OFF)
ORIG=[o.data.materials[0] for o in T]
for i,o in enumerate(T):
    if o['hot']: ORIG[i]=PAL[3]; o.data.materials[0]=PAL[3]
def near(x,z): return min(range(len(T)),key=lambda i:(T[i]['home'][0]-x)**2+(T[i]['home'][2]-z)**2)
PACK=sorted({near(0,2.6),near(-.9,2.6),near(.9,2.6),near(0,3.2),near(-.5,2.0)})
def ring(name,r,th,m,parent,loc=(0,0,0)):
    cu=bpy.data.curves.new(name,'CURVE'); cu.dimensions='3D'; cu.bevel_depth=th; cu.bevel_resolution=5; sp=cu.splines.new('POLY'); sp.points.add(47)
    for j,p in enumerate(sp.points): p.co=(r*cos(2*pi*j/48),0,r*sin(2*pi*j/48),1)
    sp.use_cyclic_u=True; o=bpy.data.objects.new(name,cu); COL.objects.link(o); cu.materials.append(m); o.parent=parent; o.location=loc; return o
# the key
GOLDK=mat('key','#FFC21A',.22,metal=.75,emit=.35,coat=.6)
KEY=empty('key'); ring('bow',.36,.12,GOLDK,KEY,(-.55,0,0)); box('stem',(1.15,.2,.2),GOLDK,KEY,(.35,0,0),bev=.09)
box('t1',(.16,.2,.34),GOLDK,KEY,(.66,0,-.22),bev=.05); box('t2',(.16,.2,.26),GOLDK,KEY,(.9,0,-.18),bev=.05)
# the safe
SM=mat('safe','#4B5685',.3,metal=.5,coat=.6); SD=mat('safed','#1B2244',.6); SL=mat('safel','#C9D2F2',.25,metal=.85); SB=mat('safeb','#2F6BFF',.3,coat=.6)
SAFE=empty('safe'); W,H,D=1.85,1.75,1.1
box('bk',(W,.16,H),SM,SAFE,(0,D/2,H/2+.2),bev=.07); box('in',(W-.3,.05,H-.3),SD,SAFE,(0,D/2-.1,H/2+.2),bev=.01)
for sx in(-1,1): box('sd',(.18,D,H),SM,SAFE,(sx*(W/2-.09),0,H/2+.2),bev=.08)
for z in(.29,H+.11): box('tb',(W,D,.18),SM,SAFE,(0,0,z),bev=.08)
for sx in(-1,1): box('leg',(.3,.4,.2),SL,SAFE,(sx*.6,0,.1),bev=.07)
DOOR=empty('door',SAFE,(W/2-.08,-D/2-.06,H/2+.2))
box('panel',(W-.22,.18,H-.22),SB,DOOR,(-(W/2-.08),0,0),bev=.09)
WHEEL=empty('wheel',DOOR,(-(W/2-.08),-.17,0)); ring('wr',.36,.065,SL,WHEEL)
for a in(0,60,120): box('sp',(.72,.07,.09),SL,WHEEL,(0,0,0),bev=.03).rotation_euler=(0,rad(a),0)
sphere('hub',.13,SL,WHEEL)
def hide(o,h):
    o.hide_render=h
    for c in o.children: hide(c,h)
# coins that fly to the robot: the bill
COIN=[]
for i in range(16):
    c=empty('coin'); o=sphere('c',(.27,.07,.27),GOLDK,c,e=1,ez=1,seg=24); COIN.append(c)
SAT=(1.25,-3.3,0)
def carry(t):
    """offset of the package the robot holds, or None"""
    top=(1.0,5.3)
    if GRAB<=t<6.4: k=ease(seg(t,PUSH,PUSH+1.1)); return (mix(0,top[0],k),mix(0,top[1]-2.6,k))
    if 6.4<=t<7.1: k=ease(seg(t,6.4,7.1)); return (mix(top[0],0,k),mix(top[1]-2.6,0,k))
    if 11.6<=t: k=ease(seg(t,12.1,13.4)); return (mix(0,3.4,k),mix(0,7.5,k))
    return None
SHOT={
 'A':((.6,-21.0,4.6),(.1,-1,3.8),(.4,-19.8,4.4),(.1,-1,3.75),58,3.4,(0,-1,2.8)),
 'B':((-.4,-22.5,5.3),(.2,-1,4.7),(0,-21.5,5.4),(.3,-1,4.9),57,3.4,(1,-2,5)),
 'C':((-.4,-21.0,4.4),(.05,-2,3.5),(-.2,-19.4,4.0),(.05,-2,3.25),58,3.4,(0,-3,1.6)),
 'D':((0,-21.5,4.7),(.05,-1.5,3.85),(.2,-20.2,4.4),(.05,-1.5,3.6),57,3.4,(0,-2.5,2))}
def seek(t):
    bob=.07*sin(t*3.1); c=carry(t)
    for i,o in enumerate(T):
        h=Vector(o['home']); o.location=h; o.rotation_euler=(0,0,0)
        if c and i in PACK:
            lift=seg(t,GRAB,GRAB+.25) if t<6 else (1-seg(t,6.9,7.1) if t<10 else seg(t,11.6,11.85))
            o.location=h+Vector((c[0],-.9*lift,c[1])); o.rotation_euler=(0,rad(4*sin(t*9+i)*lift),0)
    # robot
    rest=(2.35,5.0)
    if t<GRAB: k=ease(seg(t,GRAB-.9,GRAB)); x,z=mix(rest[0],0,k),mix(rest[1]+.3,3.9,k)
    elif t<10.6: x,z=(c[0],3.9+c[1]) if c else (0,3.9)
    else:
        if t<11.6: k=ease(seg(t,10.6,11.6)); x,z=mix(6.0,0,k),mix(7.2,3.9,k)
        else: x,z=c[0],3.9+c[1]
    if 7.1<=t<10.6: k=ease(seg(t,7.1,7.8)); x,z=mix(0,6.0,k),mix(3.9,7.2,k)
    gleeful=seg(t,PUSH,PUSH+.3)*(1-seg(t,6.3,6.6))+seg(t,13.4,13.7)*0
    B.pose((x,-2.0,z+.35+bob),rot=-10,tilt=10*sin(t*7)*gleeful,pitch=8,look=(-.4,-.6),blink=1 if (4.9<t<5.02 or 12.9<t<13.02) else 0,happy=.85*gleeful,arms=(30+25*gleeful,30+25*gleeful),fwd=(35,35))
    # coins: from the tower to the robot
    for i,o in enumerate(COIN):
        u=(t-(4.1+i*.13))/.9; on=0<u<1; hide(o,not on)
        if on:
            s=(-1.6+(i%5)*.55,-2.4,.6+(i%3)*.4); e=(x,-2.6,z); k=ease(u)
            o.location=(mix(s[0],e[0],k),-2.6,mix(s[2],e[2],k)+1.4*sin(pi*u)*((i%2)*2-1)*.6); o.rotation_euler=(0,0,t*7+i)
    # safe
    d=seg(t,6.7,7.3); z=10*(1-d*d) if t<7.3 else .2*abs(sin(pi*seg(t,7.3,7.6))); SAFE.location=(SAT[0],SAT[1],z); hide(SAFE,t<6.7)
    DOOR.rotation_euler=(0,0,rad(105*(1-ease(seg(t,9.0,9.5))))); WHEEL.rotation_euler=(0,rad(420*ease(seg(t,9.6,10.4))),0)
    # helper
    come=out(seg(t,7.0,7.7)); put=ease(seg(t,8.1,8.9))
    inside=(SAT[0],SAT[1]-.1,1.15)
    if t<7.0: A.pose(OFF)
    else:
        P=mixv((-4.4,-3.6,0),(-1.15,-3.7,0),come); hop=.8*sin(pi*seg(t,7.0,7.7)); joy=.35*abs(sin(pi*seg(t,13.6,14.6)*2)); step=ease(seg(t,8.1,8.8))*(1-ease(seg(t,9.0,9.4))); P=(P[0]+.55*step,P[1],P[2]+hop+joy)
        A.pose(P,rot=mix(6,26,step),sq=.03*sin(t*4),look=(.4*seg(t,7.7,8.0),-.1+.5*seg(t,12.0,12.4)*(1-seg(t,13.4,13.8))),blink=1 if (9.9<t<10.02 or 14.0<t<14.12) else 0,mouth='smile',arms=(20+110*seg(t,13.6,13.9),30+70*seg(t,7.9,8.2)),fwd=(10,20+45*step))
    # where the key is
    front=(-.05,-1.1,2.65)
    if t<GRAB: pos=front
    elif t<7.1: pos=(front[0]+c[0],-2.5,front[2]+c[1])
    elif t<8.1: pos=mixv((front[0],-2.5,front[2]),(-.5,-4.0,1.9),ease(seg(t,7.6,8.1)))
    else: pos=mixv((-.5,-4.0,1.9),inside,put); pos=(pos[0],pos[1],pos[2]+.7*sin(pi*put))
    KEY.location=pos; s=mix(1.15,.9,put); KEY.scale=(s,s,s); KEY.rotation_euler=(0,rad(-12+4*sin(t*3)*(1-put)),0); hide(KEY,t>=9.5)
    if t>=END: raise SystemExit('the end card comes from the first film')
    for a,b,n in TM['shots']:
        if a<=t<b: break
    p0,g0,p1,g1,ln,f,fo=SHOT[n]; k=seg(t,a,b); k=mix(k,out(k),.6); p=list(mixv(p0,p1,k)); r=random.Random(int(t*24))
    s=.07*math.exp(-abs(t-GRAB-.05)*10)+.13*math.exp(-abs(t-7.34)*9)*(t>7.3)+.05*math.exp(-abs(t-9.52)*10)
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
