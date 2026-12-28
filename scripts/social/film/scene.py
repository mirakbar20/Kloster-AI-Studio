import bpy, bmesh, math, random, sys, os, json, time
from mathutils import Vector, Matrix, Euler
from math import sin, cos, pi, radians as rad
bpy.ops.wm.read_factory_settings(use_empty=True)
S=bpy.context.scene; COL=S.collection
def lin(h):
    h=h.lstrip('#'); c=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    return tuple((x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4) for x in c)+(1,)
MATS={}
def mat(name,col,rough=.5,sss=0,coat=0,emit=0,metal=0,sheen=0,bump=0):
    if name in MATS: return MATS[name]
    m=bpy.data.materials.new(name); 
    try: m.use_nodes=True
    except Exception: pass
    nt=m.node_tree; b=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED'); I=b.inputs; c=lin(col)
    I['Base Color'].default_value=c; I['Roughness'].default_value=rough; I['Metallic'].default_value=metal
    if sss: I['Subsurface Weight'].default_value=sss; I['Subsurface Radius'].default_value=(.3,.15,.08); I['Subsurface Scale'].default_value=.25
    if coat: I['Coat Weight'].default_value=coat; I['Coat Roughness'].default_value=.08
    if sheen: I['Sheen Weight'].default_value=sheen; I['Sheen Roughness'].default_value=.4
    if emit: I['Emission Color'].default_value=c; I['Emission Strength'].default_value=emit
    if bump:
        n=nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=90; n.inputs['Detail'].default_value=3
        tc=nt.nodes.new('ShaderNodeTexCoord'); bp=nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=bump; bp.inputs['Distance'].default_value=.01
        nt.links.new(tc.outputs['Object'],n.inputs['Vector']); nt.links.new(n.outputs[0],bp.inputs['Height']); nt.links.new(bp.outputs[0],I['Normal'])
    MATS[name]=m; return m
def empty(name,parent=None,loc=(0,0,0)):
    o=bpy.data.objects.new(name,None); COL.objects.link(o); o.parent=parent; o.location=loc; return o
def mesh(name,v,f,m,parent=None,loc=(0,0,0),smooth=True,sub=0):
    me=bpy.data.meshes.new(name); me.from_pydata(v,[],f); me.update()
    if smooth: me.polygons.foreach_set('use_smooth',[True]*len(me.polygons))
    o=bpy.data.objects.new(name,me); COL.objects.link(o); me.materials.append(m); o.parent=parent; o.location=loc
    if sub: s=o.modifiers.new('s','SUBSURF'); s.levels=sub; s.render_levels=sub
    return o
def sphere(name,r,m,parent=None,loc=(0,0,0),e=1.0,seg=40,ez=None):
    """superellipsoid, r=(rx,ry,rz); e<1 is boxier"""
    if not isinstance(r,tuple): r=(r,)*3
    ez=ez or e; p=lambda x,k: math.copysign(abs(x)**k,x); v=[];f=[]; n=seg//2
    for i in range(n+1):
        a=-pi/2+pi*i/n
        for j in range(seg):
            b=2*pi*j/seg; v.append((r[0]*p(cos(a),ez)*p(cos(b),e),r[1]*p(cos(a),ez)*p(sin(b),e),r[2]*p(sin(a),ez)))
    for i in range(n):
        for j in range(seg):
            f.append((i*seg+j,i*seg+(j+1)%seg,(i+1)*seg+(j+1)%seg,(i+1)*seg+j))
    return mesh(name,v,f,m,parent,loc)
def box(name,s,m,parent=None,loc=(0,0,0),bev=.06,seg=4):
    x,y,z=[a/2 for a in s]; v=[(a*x,b*y,c*z) for a in(-1,1) for b in(-1,1) for c in(-1,1)]
    f=[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)]
    o=mesh(name,v,f,m,parent,loc); b=o.modifiers.new('b','BEVEL'); b.width=bev; b.segments=seg; b.limit_method='NONE'
    w=o.modifiers.new('w','WEIGHTED_NORMAL'); w.keep_sharp=False; return o
def tube(name,pts,m,parent=None,loc=(0,0,0),ryk=1,seg=36,sub=1):
    """loft of (x,z,r) in the xz plane"""
    v=[];f=[]; n=len(pts)
    for i,(x,z,r) in enumerate(pts):
        a=pts[max(0,i-1)]; b=pts[min(n-1,i+1)]; dx,dz=b[0]-a[0],b[1]-a[1]; L=math.hypot(dx,dz) or 1; nx,nz=dz/L,-dx/L
        for j in range(seg):
            q=2*pi*j/seg; v.append((x+nx*r*cos(q),ryk*r*sin(q),z+nz*r*cos(q)))
    for i in range(n-1):
        for j in range(seg): f.append((i*seg+j,i*seg+(j+1)%seg,(i+1)*seg+(j+1)%seg,(i+1)*seg+j))
    f.append(tuple(range(seg))[::-1]); f.append(tuple(range((n-1)*seg,n*seg)))
    return mesh(name,v,f,m,parent,loc,sub=sub)
def smoothpts(p,k=5):
    out=[]
    for i in range(len(p)-1):
        a,b,c,d=p[max(0,i-1)],p[i],p[i+1],p[min(len(p)-1,i+2)]
        for s in range(k):
            t=s/k; out.append(tuple(.5*((2*b[q])+(-a[q]+c[q])*t+(2*a[q]-5*b[q]+4*c[q]-d[q])*t*t+(-a[q]+3*b[q]-3*c[q]+d[q])*t**3) for q in range(3)))
    return out+[p[-1]]
def capsule(name,w,h,m,parent,loc): return sphere(name,(w/2,.02,h/2),m,parent,loc,e=.8,ez=.45 if h>w else .8,seg=28)

HOOD=mat('hood','#FFE2A0',.62,sss=.25,sheen=.5,bump=.12); GOLD=mat('gold','#D08A2A',.55,sss=.1,sheen=.3,bump=.1)
DARK=mat('dark','#1E120B',.18,coat=.6); LIMB=mat('limb','#24160E',.5); GLOW=mat('glow','#FFF4DC',.5,emit=2.2); BAND=mat('band','#FFF3DC',.6)
LAMP=mat('lamp','#FF4A26',.3,emit=.55,coat=.3)

class Helper:
    def __init__(s,kind):
        s.root=empty('H'+kind); s.sq=empty('sq',s.root); r=s.sq
        W,H,spine,face,tip={
         'edit':(1.0,1.0,[(0,.12,.80),(0,.2,.93),(0,.42,1.01),(0,.85,1.02),(0,1.25,.95),(-.02,1.6,.78),(.08,1.88,.55),(.32,2.08,.39),(.62,2.14,.27),(.9,2.05,.17),(1.05,1.9,.09)],(.80,.63,.98),(1.12,1.82)),
         'agent':(.8,.8,[(0,.12,.62),(0,.2,.74),(0,.42,.80),(0,.85,.80),(-.02,1.18,.72),(-.06,1.45,.55),(-.2,1.7,.38),(-.42,1.84,.27),(-.66,1.82,.18),(-.82,1.68,.09)],(.62,.55,.84),(-.89,1.6)),
         'ask':(.75,1.5,[(0,.12,.56),(0,.2,.66),(0,.45,.72),(0,1.3,.72),(0,2.0,.70),(0,2.35,.60),(.0,2.62,.40),(.0,2.9,.23),(.0,3.15,.13),(-.02,3.35,.06)],(.56,.48,1.88),(-.02,3.47))}[kind]
        tube('body',smoothpts(spine),HOOD,r,ryk=.92)
        fx,fz,cz=face; R=max(p[2] for p in spine)*.92; s.fy=-R; s.cz=cz; s.face=(fx,fz)
        s.f=empty('f',r,(0,0,cz))
        sphere('rim',(fx+.07,.34,fz+.07),GOLD,s.f,(0,-R+.20,0),e=.75,ez=.8,seg=56); sphere('fc',(fx,.34,fz),DARK,s.f,(0,-R+.14,0),e=.75,ez=.8,seg=56)
        s.look=empty('look',s.f,(0,0,0)); q=fx/.8; y=-R-.205
        s.eyes=[capsule('e',.15*q,.36*q,GLOW,s.look,(sx*.27*q,y+.015,.12*q)) for sx in(-1,1)]
        n=20; v=[(0,0,0)]+[(.17*q*cos(pi+pi*i/n),0,.17*q*sin(pi+pi*i/n)) for i in range(n+1)]
        s.smile=mesh('sm',v,[(0,i+1,i+2) for i in range(n)],GLOW,s.look,(0,y,-.16*q),smooth=False); so=s.smile.modifiers.new('so','SOLIDIFY'); so.thickness=.025
        s.o=sphere('mo',(.07*q,.02,.09*q),GLOW,s.look,(0,y,-.24*q))
        br=max(p[2] for p in spine[:4]); n=48; ring=tube('band',[(br*1.004*cos(2*pi*i/n),br*1.004*sin(2*pi*i/n),.032) for i in range(n+1)],BAND,r,(0,0,.33),seg=10,sub=0); ring.rotation_euler=(-pi/2,0,0); ring.scale=(1,1,.92)
        s.lamp=sphere('lamp',.17 if kind!='ask' else .15,LAMP,r,(tip[0],0,tip[1]))
        s.arms=[]
        for sx in(-1,1):
            a=empty('arm',r,(sx*br*.90,-.12,.78)); tube('l',smoothpts([(0,.05,.15),(0,-.1,.155),(0,-.35,.13),(0,-.55,.12)],3),GOLD,a); sphere('h',.165,LIMB,a,(0,0,-.66)); s.arms.append(a)
            sphere('ft',(.24*W**.5,.28,.15),LIMB,r,(sx*br*.42,-.05,.1))
        s.pose()
    def pose(s,loc=(0,0,0),rot=0,sq=0,look=(0,0),blink=0,mouth='smile',talk=0,arms=(20,20),fwd=(0,0),lean=0):
        s.root.location=loc; s.root.rotation_euler=(0,rad(lean),rad(rot)); s.sq.scale=(1-sq*.5,1-sq*.5,1+sq)
        s.look.location=(look[0]*.12,0,look[1]*.08); s.look.rotation_euler=(rad(-look[1]*3),0,rad(look[0]*8))
        for e in s.eyes: e.scale=(1+blink*.25,1,max(.1,1-blink))
        s.smile.hide_render=mouth!='smile'; s.o.hide_render=mouth!='o'; s.smile.scale=(1,1,1-.65*talk); s.o.scale=(1,1,1+talk*.6)
        for a,sx,d,f in zip(s.arms,(-1,1),arms,fwd): a.rotation_euler=(rad(-f),rad(-sx*d),0)

BOT=mat('bot','#5B62F0',.22,coat=1); BOT2=mat('bot2','#EEF0FF',.3,coat=.6); STEEL=mat('steel','#9AA3C4',.25,metal=.9); EYE=mat('eye','#7DF3FF',.4,emit=5); SCR=mat('scr','#0B0E24',.1,coat=1)
class Bot:
    def __init__(s):
        s.root=empty('B'); r=s.root; sphere('b',(.95,.9,.86),BOT,r,e=.85,ez=.9,seg=64); sphere('v',(.70,.3,.47),SCR,r,(0,-.68,.06),e=.7,ez=.75,seg=56)
        box('ch',(1.96,1.86,.10),BOT2,r,(0,0,-.46),bev=.05).scale=(.86,.86,1)
        s.look=empty('l',r); s.eyes=[sphere('e',(.12,.03,.15),EYE,s.look,(sx*.27,-.985,.08)) for sx in(-1,1)]
        for sx in(-1,1): sphere('ear',(.12,.26,.26),BOT2,r,(sx*.96,0,.05))
        tube('an',[(0,.8,.04),(0,1.15,.03)],STEEL,r); s.ant=sphere('ab',.10,EYE,r,(0,0,1.2))
        s.arm=[]
        for sx in(-1,1):
            a=empty('a',r,(sx*.86,-.15,-.25)); tube('u',[(0,0,.09),(0,-.75,.08)],STEEL,a); sphere('j',.13,BOT,a); sphere('h',(.2,.2,.17),BOT2,a,(0,0,-.82))
            for k in(-1,1): tube('c',smoothpts([(k*.12,-.9,.055),(k*.2,-1.05,.05),(k*.1,-1.2,.035)],3),STEEL,a)
            s.arm.append(a)
        t=sphere('thr',(.36,.36,.14),STEEL,r,(0,0,-.84)); s.pose()
    def pose(s,loc=(0,0,3),rot=0,tilt=0,pitch=0,look=(0,0),blink=0,happy=0,arms=(25,25),fwd=(0,0)):
        s.root.location=loc; s.root.rotation_euler=(rad(pitch),rad(tilt),rad(rot)); s.look.location=(look[0]*.14,0,look[1]*.09)
        for e in s.eyes: e.scale=(1+.2*happy,1,max(.12,1-blink-.4*happy))
        for a,sx,d,f in zip(s.arm,(-1,1),arms,fwd): a.rotation_euler=(rad(-f),rad(-sx*d),0)

# tower: blocks with "lines of code" on the front
BW,BH,BD=1.18,.56,.9
PAL=[mat('p0','#FFE3A0',.45,sss=.15,coat=.15),mat('p1','#F4EFE6',.45,sss=.15,coat=.15),mat('p2','#8FB4FF',.45,sss=.1,coat=.15),mat('p3','#FF8E73',.45,sss=.15,coat=.15),mat('p4','#5E78D8',.45,coat=.15)]
INK=[mat('i0','#2A3358',.6),mat('i1','#FF6B4A',.6),mat('i2','#5B7BFF',.6),mat('i3','#FFFFFF',.6)]
HOT=mat('hot','#FF5A36',.35,emit=.9,coat=.4); FIX=mat('fix','#2F7BFF',.3,emit=.55,coat=.4)
def block(i,w,m,rng):
    o=box(f'blk{i}',(w,BD,BH),m,bev=.075); dark=m in(PAL[4],HOT,FIX); x=-w/2+.16; row=[.1,-.1]
    for z in row:
        x=-w/2+.17
        for k in range(rng.choice([1,2,2])):
            L=rng.uniform(.16,.42)
            if x+L>w/2-.14: break
            box('c',(L,.02,.075),INK[3] if dark else rng.choice(INK[:3]),o,(x+L/2,-BD/2-.004,z),bev=.009,seg=2); x+=L+.08
    return o
ROWS=8; HOTI=None
def tower():
    global HOTI
    rng=random.Random(5); L=[]; k=0; last=None
    for r in range(ROWS):
        ws=[BW]*3 if r%2==0 else [BW/2,BW,BW,BW/2]; x=-1.5*BW
        for w in ws:
            m=rng.choice([p for p in PAL if p is not last]); last=m
            hot=(r==2 and abs(x+w/2)<.01)
            o=block(k,w-.025,HOT if hot else m,rng); o['home']=(x+w/2,0,BH/2+r*(BH+.004)); o['hot']=hot
            if hot: HOTI=k
            o.location=o['home']; L.append(o); x+=w; k+=1
    return L
def light(name,loc,tgt,size,power,col):
    d=bpy.data.lights.new(name,'AREA'); d.size=size; d.energy=power; d.color=lin(col)[:3]; o=bpy.data.objects.new(name,d); COL.objects.link(o); o.location=loc; o.rotation_euler=(Vector(tgt)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); return o
def stage(bg='#3C4A86'):
    m=mat('floor',bg,.7); n=24; prof=[(-14,0)]+[(4+4*sin(a*pi/2/n),4-4*cos(a*pi/2/n)) for a in range(n+1)]+[(8,26)]
    v=[];f=[]
    for y,z in prof: v+=[(-30,y,z),(30,y,z)]
    for i in range(len(prof)-1): f.append((2*i,2*i+1,2*i+3,2*i+2))
    mesh('stage',v,f,m)
    light('key',(-5.5,-6.5,9),(0,0,2),4.5,1150,'#FFE9CF'); light('fill',(7,-6,4),(0,0,2),6,260,'#A9BEFF'); light('rim',(4.5,4.8,8),(0,0,2.4),3,800,'#BFD0FF'); light('rim2',(-5,3.5,5),(0,0,2),2.5,420,'#FFB38F')
    w=bpy.data.worlds.new('w'); S.world=w; 
    try: w.use_nodes=True
    except Exception: pass
    b=next(x for x in w.node_tree.nodes if x.type=='BACKGROUND'); b.inputs[0].default_value=lin('#6E7FC0'); b.inputs[1].default_value=.35
cd=bpy.data.cameras.new('cam'); CAM=bpy.data.objects.new('cam',cd); COL.objects.link(CAM); S.camera=CAM; cd.lens=60; cd.sensor_fit='VERTICAL'; cd.sensor_height=36
def cam(pos,tgt,lens=60,f=4.0,focus=None):
    CAM.location=pos; CAM.rotation_euler=(Vector(tgt)-Vector(pos)).to_track_quat('-Z','Y').to_euler(); cd.lens=lens; cd.dof.use_dof=f>0; cd.dof.aperture_fstop=f; cd.dof.focus_distance=(Vector(focus or tgt)-Vector(pos)).length
def setup(w=720,h=1280,spp=24,threads=0):
    S.render.engine='CYCLES'; c=S.cycles; c.device='CPU'; c.samples=spp; c.use_denoising=True; c.denoiser='OPENIMAGEDENOISE'; c.denoising_quality='BALANCED'; c.denoising_prefilter='FAST'; c.use_adaptive_sampling=True; c.adaptive_threshold=.05
    c.max_bounces=5; c.diffuse_bounces=3; c.glossy_bounces=3; c.transmission_bounces=1; c.caustics_reflective=False; c.caustics_refractive=False; c.sample_clamp_indirect=4
    S.render.resolution_x=w; S.render.resolution_y=h; S.render.resolution_percentage=100; S.render.use_persistent_data=True
    if threads: S.render.threads_mode='FIXED'; S.render.threads=threads
    S.view_settings.view_transform='Khronos PBR Neutral'; S.view_settings.exposure=.38
    S.render.image_settings.file_format='PNG'
