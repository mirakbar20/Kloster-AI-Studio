from scene import *
k=sys.argv[1]; stage('#7F9FFF' if k=='avatar' else '#DCE6FF')
E=Helper('edit'); G=Helper('agent'); A=Helper('ask'); OFF=(0,0,-40)
if k=='avatar':
    G.pose(OFF); A.pose(OFF); E.pose((0,0,0),rot=8,look=(.15,.15),arms=(12,12)); E.root.location.x=-.02
    cam((.05,-13,1.8),(.05,0,1.14),146,f=0); setup(1024,1024,32,2)
else:
    w,h,x0,ln,cz=(2560,1440,3.75,34,1.35) if k=='yt' else (1500,500,5.6,72,1.35)
    A.pose((x0-2.0,-.2,0),rot=10,look=(-.2,.1),arms=(135,20)); E.pose((x0,-1.1,0),rot=0,look=(-.2,.1),arms=(20,20)); G.pose((x0+1.95,-.3,0),rot=-10,look=(-.2,.1),arms=(20,130))
    d=15 if k=='yt' else 14
    cam((0,-d,2.3 if k=='yt' else 1.9),(0,0,cz),ln,f=0); setup(w,h,24,2)
S.render.filepath=os.path.abspath(k+'_raw.png'); bpy.ops.render.render(write_still=True)
