# "Ask": the robot smashes blocks when only asked a question; in Ask mode a glass dome keeps it out
from scene import *
import json as _j
FPS=24; HERE=os.path.dirname(os.path.abspath(__file__)); TM=_j.load(open(HERE+'/tm.json'))
CARD,PRESS,BONK,END=TM['card'],TM['press'],TM['bonk'],TM['end']
cl=lambda x,a=0,b=1:max(a,min(b,x)); seg=lambda t,a,b:cl((t-a)/(b-a)); mix=lambda a,b,k:a+(b-a)*k
ease=lambda x:x*x*(3-2*x); out=lambda x:1-(1-x)**3
def mixv(a,b,k): return tuple(mix(p,q,k) for p,q in zip(a,b))
stage(); T=tower(); E=Helper('edit'); G=Helper('agent'); A=Helper('ask'); B=Bot(); OFF=(0,0,-40); G.pose(OFF); E.pose(OFF)
WRONG=mat('wrong','#D5101C',.3,emit=.7,coat=.4); ORIG=[o.data.materials[0] for o in T]
for i,o in enumerate(T):
    if o['hot']: ORIG[i]=PAL[3]
def near(x,z): return min(range(len(T)),key=lambda i:(T[i]['home'][0]-x)**2+(T[i]['home'][2]-z)**2)
BAD=[near(1.2,3.9),near(.6,3.2),near(1.2,2.5),near(.3,2.0),near(1.2,1.2)]
assert len(set(BAD))==5
HIT=[TM['hit']+.5*k for k in range(5)]
def glass(name,col,gloss,base):
    m=bpy.data.materials.new(name); m.use_nodes=True; nt=m.node_tree; nt.nodes.clear()
    o=nt.nodes.new('ShaderNodeOutputMaterial'); tr=nt.nodes.new('ShaderNodeBsdfTransparent'); tr.inputs[0].default_value=lin(col)
    gl=nt.nodes.new('ShaderNodeEmission'); gl.inputs[0].default_value=lin('#FFFFFF'); gl.inputs[1].default_value=gloss
    lw=nt.nodes.new('ShaderNodeLayerWeight'); lw.inputs[0].default_value=.35
    mr=nt.nodes.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value=.25; mr.inputs['To Min'].default_value=base; mr.inputs['To Max'].default_value=.75
    mx=nt.nodes.new('ShaderNodeMixShader')
    nt.links.new(lw.outputs['Facing'],mr.inputs['Value']); nt.links.new(mr.outputs[0],mx.inputs[0]); nt.links.new(tr.outputs[0],mx.inputs[1]); nt.links.new(gl.outputs[0],mx.inputs[2]); nt.links.new(mx.outputs[0],o.inputs[0]); return m
# the glass dome over the tower
DOME=empty('dome'); RX,RY,RH=2.15,1.15,5.35
prof=[(1,0),(1,.2),(1,.45),(1,.68)]+[(cos(rad(a)),.68+.32*sin(rad(a))) for a in range(10,90,10)]+[(.02,1)]
n=64; v=[];f=[]
for r,h in prof: v+=[(RX*r*cos(2*pi*j/n),RY*r*sin(2*pi*j/n),RH*h) for j in range(n)]
for i in range(len(prof)-1):
    for j in range(n): f.append((i*n+j,i*n+(j+1)%n,(i+1)*n+(j+1)%n,(i+1)*n+j))
mesh('glass',v,f,glass('g','#E4F3FF',1.05,.05),DOME)
RIM=mat('dr','#2F6BFF',.25,coat=1,emit=.25)
def ring(name,rx,ry,z,r,m,parent):
    cu=bpy.data.curves.new(name,'CURVE'); cu.dimensions='3D'; cu.bevel_depth=r; cu.bevel_resolution=4; sp=cu.splines.new('POLY'); sp.points.add(95)
    for j,p in enumerate(sp.points): p.co=(rx*cos(2*pi*j/96),ry*sin(2*pi*j/96),z,1)
    sp.use_cyclic_u=True; o=bpy.data.objects.new(name,cu); COL.objects.link(o); cu.materials.append(m); o.parent=parent; return o
ring('base',RX,RY,.1,.11,RIM,DOME); sphere('knob',.22,RIM,DOME,(0,0,RH+.12))
SHINE=mat('shine','#FFFFFF',.3,emit=1.4)
def arcline(a0,a1,h0,h1,r):
    cu=bpy.data.curves.new('s','CURVE'); cu.dimensions='3D'; cu.bevel_depth=r; sp=cu.splines.new('POLY'); sp.points.add(15)
    for j,p in enumerate(sp.points):
        k=j/15; a=rad(mix(a0,a1,k)); p.co=(RX*1.005*cos(a),RY*1.005*sin(a),mix(h0,h1,k),1); p.radius=sin(pi*(.08+.84*k))
    sp.use_cyclic_u=False; o=bpy.data.objects.new('s',cu); COL.objects.link(o); cu.materials.append(SHINE); o.parent=DOME
arcline(212,222,1.1,3.6,.035); arcline(226,229,3.0,3.5,.025)
# ripple where the hammer lands
RIP=empty('rip'); ring('rp',1,1,0,.035,SHINE,RIP).rotation_euler=(pi/2,0,0)
# hammer
HAM=empty('ham'); WOOD=mat('wood','#C98A52',.55,coat=.2); HEAD=mat('hh','#4B5685',.28,metal=.6,coat=.5)
box('handle',(.16,.16,1.25),WOOD,HAM,(0,0,.55),bev=.07); box('hd',(.95,.55,.55),HEAD,HAM,(0,0,1.28),bev=.14)
# magnifying glass
MAG=empty('mag'); MF=mat('mf','#27336E',.25,coat=1)
ring('mr',.5,.5,0,.085,MF,MAG).rotation_euler=(pi/2,0,0)
mesh('lens',[(0,0,0)]+[(.5*cos(2*pi*j/40),0,.5*sin(2*pi*j/40)) for j in range(40)],[(0,1+j,1+(j+1)%40) for j in range(40)],glass('l','#EAF6FF',1.2,.1),MAG)
box('mh',(.2,.2,.62),MF,MAG,(0,0,-.82),bev=.09)
def hide(o,h):
    o.hide_render=h
    for c in o.children: hide(c,h)
def state(t,k):
    """0 as before, 1 smashed, 3 just put back"""
    u=3.75+(4-k)*.13
    if t<HIT[k]: return 0
    return 1 if t<u else (3 if t<u+.4 else 0)
def blocks(t):
    for i,o in enumerate(T):
        o.data.materials[0]=ORIG[i]; h=Vector(o['home']); o.location=h; o.rotation_euler=(0,0,0); o.scale=(1,1,1)
    for k,i in enumerate(BAD):
        o=T[i]; h=Vector(o['home']); s=state(t,k); sg=1 if k%2 else -1; q=out(seg(t,HIT[k],HIT[k]+.2))
        if s==1:
            sh=.035*sin(t*31+k)*(1-seg(t,HIT[k],HIT[k]+1.0))
            o.data.materials[0]=WRONG; o.location=h+Vector((.28*q+sh,-.5*q,-.05*q)); o.rotation_euler=(0,rad(sg*8*q),rad(12*q))
        elif s==3:
            u=3.75+(4-k)*.13; b=1-out(seg(t,u,u+.4)); o.data.materials[0]=FIX; o.location=h+Vector((.28*b,-.5*b,0)); o.rotation_euler=(0,rad(sg*8*b),rad(12*b))
SHOT={
 'A':((.9,-20.6,4.3),(.4,-1,3.4),(.7,-19.4,4.1),(.4,-1,3.35),58,3.4,(0,-.5,2.5)),
 'B':((-.6,-22.5,5.0),(0,-1,3.6),(-.3,-21.5,4.8),(0,-1,3.55),57,3.4,(0,-.8,2.6)),
 'C':((-.5,-21.5,4.4),(.2,-2,3.65),(-.3,-20.8,4.2),(.2,-2,3.55),57,3.4,(0,-2.5,1.8)),
 'D':((1.0,-21.0,4.4),(.45,-1.5,3.5),(.8,-20.0,4.2),(.45,-1.5,3.45),57,3.4,(0,-1.5,2.6)),
 'E':((-.3,-21.0,4.4),(.2,-2,3.6),(-.1,-20.2,4.2),(.2,-2,3.5),57,3.4,(-.3,-2,1.8))}
def swing(t,h,rest,back,hit):
    """hammer angle around one blow at time h"""
    if t<h-.3 or t>h+.18: return None
    if t<h-.12: return mix(rest,back,ease(seg(t,h-.3,h-.12)))
    if t<h: return mix(back,hit,seg(t,h-.12,h)**2)
    return mix(hit,rest,ease(seg(t,h+.06,h+.18)))
def seek(t):
    blocks(t); bob=.07*sin(t*3.1)
    # robot
    pts=[(-.4,(2.05,4.7))]+[(HIT[k],(2.1,T[i]['home'][2]+.75)) for k,i in enumerate(BAD)]+[(3.6,(2.1,4.0)),(4.6,(2.4,5.0)),(10.9,(2.4,5.0)),(BONK,(2.55,3.5)),(13.2,(2.4,4.9))]
    for (a,pa),(b,pb) in zip(pts,pts[1:]):
        if t<b: break
    q=ease(seg(t,max(a,b-.5),b)); x=mix(pa[0],pb[0],q); z=mix(pa[1],pb[1],q)
    rec=math.exp(-(t-BONK)*5) if t>BONK else 0; x+=.75*rec*abs(cos((t-BONK)*9)); dizzy=seg(t,BONK,BONK+.1)*(1-seg(t,13.2,13.6))
    ang=-35
    for h in HIT+[BONK]:
        s=swing(t,h,-35,35,-105)
        if s is not None: ang=s
    if t>BONK+.18: ang=mix(-35,60,ease(seg(t,BONK+.18,BONK+.7)))
    y=-1.9
    B.pose((x,y,z+bob),rot=-16,tilt=-6*sin(pi*q)+14*dizzy*sin(t*14)*rec,pitch=6,look=(-.7,-.5),blink=1 if (7.9<t<8.02 or 12.0<t<12.5) else 0,happy=.8*(1-seg(t,3.2,3.5)),arms=(25+30*dizzy,60),fwd=(10,45))
    HAM.location=(x-1.05,y-.35,z-.55+bob); HAM.rotation_euler=(0,rad(ang),rad(-8))
    # dome
    d=seg(t,4.6,5.3); dz=9*(1-d*d) if t<5.3 else .22*abs(sin(pi*seg(t,5.3,5.6)))*(1-seg(t,5.3,5.6))
    DOME.location=(0,0,dz); hide(DOME,t<4.6)
    rp=seg(t,BONK,BONK+.6); hide(RIP,not(BONK<=t<BONK+.6)); RIP.location=(1.15,-1.15,3.45); r=.15+1.3*out(rp); RIP.scale=(r,1,r)
    # helper with the magnifying glass
    come=out(seg(t,6.2,6.95))
    if t<6.2: A.pose(OFF); hide(MAG,True)
    else:
        hide(MAG,False)
        P=mixv((-4.2,-3.4,0),(-1.05,-3.5,0),come); hop=.9*sin(pi*seg(t,6.2,6.95)); joy=.3*abs(sin(pi*seg(t,13.3,14.3)*2)); P=(P[0],P[1],P[2]+hop+joy)
        peer=ease(seg(t,7.0,7.5))*(1-ease(seg(t,13.1,13.5))); scan=sin((t-7.5)*2.4)*seg(t,7.5,7.9)*(1-seg(t,PRESS,PRESS+.3))
        A.pose(P,rot=mix(10,20,peer),sq=.03*sin(t*4)-.12*sin(pi*seg(t,PRESS,PRESS+.3)),look=(.3*peer+.25*scan,.35*peer),blink=1 if (8.4<t<8.52 or 13.6<t<13.72) else 0,mouth='smile',arms=(20+90*seg(t,13.3,13.6),40+60*peer),fwd=(10,20+30*peer))
        MAG.location=(P[0]+1.15+.22*scan,P[1]-.35,P[2]+1.75+.12*sin(t*2.4)*peer-.5*(1-peer)); MAG.rotation_euler=(0,rad(-22),0)
    if t>=END: raise SystemExit('the end card comes from the first film')
    for a,b,n in TM['shots']:
        if a<=t<b: break
    p0,g0,p1,g1,ln,f,fo=SHOT[n]; k=seg(t,a,b); k=mix(k,out(k),.6); p=list(mixv(p0,p1,k)); r=random.Random(int(t*24))
    s=sum(.06*math.exp(-abs(t-h-.05)*14) for h in HIT)+.12*math.exp(-abs(t-5.34)*9)*(t>5.3)+.1*math.exp(-abs(t-BONK-.04)*9)*(t>BONK)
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
