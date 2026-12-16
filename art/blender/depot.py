"""Cat Game • Parcel & Paw • editable Blender miniature stage kit.
blender -b --factory-startup -t 6 -P depot.py -- [hall names] [--level=1] [--samples=12] [--size=100] [--no-render] [--save]
Drop the render PNGs through pack.py for the Phaser RGBA/WebP releases.

Ba cấp phòng phải khác nhau ngay khi nhìn lướt, nhưng lưới 9×9 ô, camera và khung 760×744 giữ nguyên:
  cấp 1  xưởng tạm: trần thấp 3,8 m, sàn bê tông nứt/ván cũ, gạch lộ, ống điện nổi, bóng đèn dây, cửa sổ nhỏ.
  cấp 2  kho chuẩn: trần 4,8 m, ốp tường, ray đèn, cửa sổ lớn nhìn ra phố, đồ đạc đầy đủ.
  cấp 3  trung tâm hiện đại: trần 5,7 m, dải kính trên cao, vách kính lớn nhìn sang sảnh mở rộng phía sau,
         sàn bóng ô 1 m khớp lưới đặt đồ, viền LED.
Mọi thứ nằm sau tường chỉ nhìn thấy qua ô kính (xem cap() và giới hạn ngang trong annex_floor()).
"""
import bpy,bmesh,math,random,os,sys
from math import sin,cos,pi,radians,sqrt
from mathutils import Vector,Euler,Matrix
from pathlib import Path
ROOT=Path(__file__).resolve().parent
ARGV=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
def option(key,default):return next((x.split('=',1)[1] for x in ARGV if x.startswith('--'+key+'=')),default)
R=ROOT/'renders'
# Swatches encoded in sRGB. Units are game-stage metres.
C={'ink':'333E49','night':'263845','edging':'233C46','boots':'365062','bay':'4A7477','brass':'E9AE52','gold':'FFC95A','sand':'F6C978','white':'FFFAED','milk':'FCEAD0','cream':'FFEECE','shell':'F9DBB1','foam':'F4F5DC','putty':'C6BCAC','beige':'E6D4BA','red':'D85740','peach':'F5966D','rose':'D9776A','pink':'FFB9A7','orange':'EE8041','brick':'B65739','oak':'B4784F','cedar':'905940','honey':'DC9B5B','wood':'D9A66A','paper':'F4D597','label':'FFFBE7','kraft':'CF8850','leaf':'368860','tip':'97C864','forest':'286A54','water':'3399B0','azure':'409FC9','sky':'8ECED9','glow':'FFF9BD','blue':'397BB1','ice':'D4E8EF','aluminium':'A2BEC9','slate':'778F9D','clay':'AD674C','jade':'3BA990','teal':'1C817F','darkteal':'176367','mint':'83CEB1','pale':'C0E5CE','rust':'A95344','coral':'EE795D','moss':'89B27B','lime':'B1CE62','ocean':'356789','pool':'68C5D9','electric':'75F5DB','yellow':'FFDC76','lav':'AFA7D2','indigo':'555B91','berry':'B65069','steel':'718691','road':'697984','glass':'8DCFD8','pane':'B5E4DF','tire':'38434B','bark':'744C35','board':'E2B984','cloud':'E8F4E9',
 # tier-1 weathering and tier-3 polish
 'concrete':'C9C1B3','grime':'A99F90','plaster':'E2D2BA','dust':'B8AE9F','mortar':'D7C9B4','grass':'8DB86A','turf':'78A65A','dirt':'B9935F','pier':'A9784E','deck':'C08A58','asphalt':'5E6C77','polish':'E7ECE5','graphite':'343C58','graphite2':'3B4462','navy':'2D4A6B','navy2':'335274','hull':'E8ECF4','gloss':'DDE5EE','gloss2':'D2DCE7','screen':'2E8BE8','skypane':'9AD6EF','hull2':'D3DCE8','void':'262B4A','violet':'B48CFF','holo':'86ECFF','futuresky':'D6C8F7','tower':'E4E9F2','walnut':'8A5A3B','terrazzo':'EFE6D8','parquet':'D29A5E','skyglow':'BFE7F0','dusk':'F7D9B0','window':'DDF4F6','led':'7FF7E0',
 # per-room wall materials (room redesign)
 'peachplaster':'EFD3BC','barnwood':'C08E5F','barnwood2':'AD7C50','barngap':'7A5236','tin':'A9BBC6','tin2':'93A8B5','tinrib':'C3D1D9','lemon':'F6E3A6','frostwall':'DCE8EE','frostseam':'B9CCD6','creamstripe':'FCEEDB','rosewall':'F4CFC4','mintwall':'D5ECDD','skywall':'D9E9F3','navywall':'2F4B6B','subway':'F5F2EA','grout':'D9D2C4','cinder':'D3D7DA','cinder2':'C3C9CD','oil':'8C8577'}
def linear(s):
 s=C.get(s,s).lstrip('#')
 return tuple(((v/255+.055)/1.055)**2.4 if v>10 else v/3294.6 for v in bytes.fromhex(s))
def swatch(c):
 if c in mats:return mats[c]
 lit=c.startswith('lit:')
 m=bpy.data.materials.new(c);v=linear(c[4:] if lit else c);m.diffuse_color=(*v,1)
 m.use_nodes=True;nodes=m.node_tree.nodes;links=m.node_tree.links
 sh=nodes.get('Principled BSDF');sh.inputs['Base Color'].default_value=(*v,1);sh.inputs['Roughness'].default_value=.7
 sh.inputs['Specular IOR Level'].default_value=.18
 if c in ['glow','electric','pane','glass','sky','skyglow','dusk','led','violet','holo','futuresky','screen','skypane']:
  sh.inputs['Emission Color'].default_value=(*v,1)
  sh.inputs['Emission Strength'].default_value={'glow':1.24,'electric':1.24,'led':1.6,'skyglow':.95,'dusk':.9,'violet':1.7,'holo':1.25,'futuresky':.95,'screen':1.25,'skypane':.45}.get(c,.35)
 if lit:
  sh.inputs['Emission Color'].default_value=(*v,1);sh.inputs['Emission Strength'].default_value=.85
 if c in ('graphite','graphite2','navy','navy2'):sh.inputs['Roughness'].default_value=.24;sh.inputs['Specular IOR Level'].default_value=.42
 if c=='holo':
  # Hologram: a see-through sheet of light.
  sh.inputs['Alpha'].default_value=.34;sh.inputs['Roughness'].default_value=.1
 if c in ('gloss','gloss2'):sh.inputs['Roughness'].default_value=.05;sh.inputs['Specular IOR Level'].default_value=1.0
 if c=='skypane':sh.inputs['Alpha'].default_value=.82;sh.inputs['Roughness'].default_value=.08
 if c in ('hull','hull2'):sh.inputs['Roughness'].default_value=.2;sh.inputs['Specular IOR Level'].default_value=.55
 if c=='window':
  # Clear pane: thin tint and a little sheen so it still reads as glass over the vista behind.
  sh.inputs['Alpha'].default_value=.16;sh.inputs['Roughness'].default_value=.06;sh.inputs['Specular IOR Level'].default_value=.5
 if c in ['polish','terrazzo']:sh.inputs['Roughness'].default_value=.32;sh.inputs['Specular IOR Level'].default_value=.35
 mats[c]=m;return m
def mesh(d,shape,b,c):
 key=(tuple(round(a,4) for a in d),shape,b,c)
 if key in geo:return geo[key]
 bm=bmesh.new()
 if shape=='pill':bmesh.ops.create_uvsphere(bm,u_segments=16,v_segments=10,radius=.5)
 elif shape in ('drum','cone','pot'):bmesh.ops.create_cone(bm,cap_ends=True,cap_tris=False,segments=28,radius1=(.36 if shape=='pot' else .5),radius2=.5 if shape!='cone' else .20,depth=1)
 else:bmesh.ops.create_cube(bm,size=1)
 for v in bm.verts:v.co.x*=d[0];v.co.y*=d[1];v.co.z*=d[2]
 # Soft toy-like forms (as in cozy tycoon art): every edge gets a rounded bevel that grows with
 # the part's own thickness, so small props read chunky and round while walls keep a soft edge.
 if shape!='pill' and min(d)>.004:
  soft=SOFT*min(d)*(1 if min(d)<1.2 else .5)
  b=min(max(b,soft),.48*min(d),.22)
  if b>.003:bmesh.ops.bevel(bm,geom=list(bm.edges),offset=b,segments=5 if b>=.06 else 4 if b>=.02 else 3,affect='EDGES',clamp_overlap=True,profile=.5)
 for f in bm.faces:f.smooth=True
 bm.normal_update()
 m=bpy.data.meshes.new(shape+' · '+c);bm.to_mesh(m);bm.free();m.materials.append(swatch(c));geo[key]=m;return m
SOFT=float(option('soft','.32'))
def soften(x):
 # Flat faces stay flat, rounded bevels shade smoothly (largest faces own the normals).
 if x.type=='MESH' and len(x.data.polygons)>6:
  w=x.modifiers.new('Soft normals','WEIGHTED_NORMAL');w.mode='FACE_AREA';w.weight=100;w.keep_sharp=False
def layer(name):
 global group
 group=bpy.data.collections.new(name);scene.collection.children.link(group)
# Tier-1 halls are one metre smaller on both rear sides. Rather than re-placing every prop, the room
# is built at full size and a 1 m strip that holds nothing (XC..XC+1 across x, YC-1..YC across y) is
# cut out: every set-dressing object left of XC moves +1 in x, every one behind YC moves -1 in y,
# rigidly, so nothing is stretched. Walls ('perp': only the two wall planes move) and floors are
# rebuilt at the smaller size explicitly. SHR is 0 everywhere else, which leaves all output unchanged.
SHR=0;XC=-99.;YC=99.;WARP=None
# Room growth: a tier-2 hall holds 12x12 one-metre cells and a tier-3 hall 15x15 (tier 1: 9x9). The two
# rear walls move out by G metres (SHR=-G drives the wall and floor builders), and every piece keeps
# its size and moves to the same relative spot on the bigger floor: mx/my stretch the 9 m floor
# linearly away from the front corner (4.5,-4.5) and shift anything at or behind a rear wall rigidly.
# The camera backs off by the same factor, so the floor keeps its place in the 760 x 744 frame while
# walls, props and cats all read (9/(9+G)) smaller.
G=0;CUR=None;MOVED={'L':[],'R':[]}
def mx(x):return x-G if x<-4.5 else x if x>4.5 else 4.5-(4.5-x)*(9+G)/9
def my(y):return y+G if y>4.5 else y if y<-4.5 else -4.5+(y+4.5)*(9+G)/9
def mu(side,u):return my(u) if side=='L' else mx(u)
def wall_span(side,pad):
 # Centre and length of a run along the whole wall (wall ends -5.005..5.005 grown with the room).
 a,b=(-5.005,5.005-SHR) if side=='L' else (-5.005+SHR,5.005)
 return (a+b)/2,b-a+pad
# Pre-warp cut lines per interior room, chosen where no object crosses the removed strips.
CUT={'inbound':(-1.5,.75),'sorting':(-1.5,.75),'power_plant':(1.0,2.5),'cat_lounge':(-1.5,-.25),
 'cold_chain':(-2.0,1.5),'dispatch':(.5,-.5),'fleet_garage':(-1.5,2.5)}
OPEN0={'L':[],'R':[]}
def shrink_dressing(report=True):
 # Move the set dressing as whole pieces: parts that touch form one piece (a rack with its
 # parcels, a bar with its counter), and each piece shifts by where its centre lies.
 bpy.context.view_layer.update()
 objs=[o for o in scene.objects if o.type=='MESH' and o.users_collection and o.users_collection[0].name.startswith('03')]
 bb=[]
 for o in objs:
  pts=[o.matrix_world@Vector(c) for c in o.bound_box]
  bb.append([f(getattr(q,a) for q in pts) for a in 'xyz' for f in (min,max)])
 n=len(objs);par=list(range(n));tol=.05
 def root(i):
  while par[i]!=i:par[i]=par[par[i]];i=par[i]
  return i
 order=sorted(range(n),key=lambda i:bb[i][0])
 for k,i in enumerate(order):
  for j in order[k+1:]:
   if bb[j][0]>bb[i][1]+tol:break
   if all(bb[i][2*a]<=bb[j][2*a+1]+tol and bb[j][2*a]<=bb[i][2*a+1]+tol for a in (1,2)):par[root(i)]=root(j)
 groups={}
 for i in range(n):groups.setdefault(root(i),[]).append(i)
 moved=[]
 for m in groups.values():
  x0,x1=min(bb[i][0] for i in m),max(bb[i][1] for i in m);y0,y1=min(bb[i][2] for i in m),max(bb[i][3] for i in m)
  wl,wr=x0<-4.6,y1>4.6
  dx=1 if (wl or (x0+x1)/2<XC) else 0
  dy=-1 if (wr or (y0+y1)/2>YC) else 0
  long_=(wl and y1-y0>6) or (wr and x1-x0>6)
  if wl and not long_:
   for o in OPEN0['L']:
    if o[0]-.6<y1 and o[1]+.6>y0:dy=-1 if (o[0]+o[1])/2>YC else 0;break
  if wr and not long_:
   for o in OPEN0['R']:
    if o[0]-.6<x1 and o[1]+.6>x0:dx=1 if (o[0]+o[1])/2<XC else 0;break
  if long_:
   # Wall-length pieces (garlands) keep their run; they are clipped to the shorter wall where built.
   dx,dy=(1,0) if wl else (0,-1)
  for i in m:objs[i].location.x+=dx;objs[i].location.y+=dy
  moved.append((sorted({objs[i].name.split('.')[0] for i in m})[:3],[x0+dx,x1+dx,y0+dy,y1+dy,min(bb[i][4] for i in m),max(bb[i][5] for i in m)],(dx,dy),wl,wr))
 if report:
  B=4.85-SHR
  for k,(a,A,da,wla,wra) in enumerate(moved):
   if A[1]<-B-.02 or A[2]>B+.02:continue
   if (not wla and A[0]<-B+.02) or (not wra and A[3]>B-.02) or A[3]>B+.1 or A[0]<-B-.1:print('  OUTSIDE',theme,a,[round(v,2) for v in A[:4]])
   for b,Bb,db,_,_ in moved[k+1:]:
    if da!=db and Bb[1]>=-B-.02 and Bb[2]<=B+.02 and all(A[2*q]<Bb[2*q+1]-.03 and Bb[2*q]<A[2*q+1]-.03 for q in range(3)):print('  OVERLAP',theme,a,b)
def grow_dressing():
 # Pieces of the set dressing (03), tier equipment (04) and rooftop facade (05) are built on the 9 m
 # plan. Parts that touch form one piece, which keeps its size and moves to its spot on the grown
 # floor; on a rear wall it rides with the wall and slides along it with any opening it sits in.
 bpy.context.view_layer.update()
 keep=('03','04','05')
 objs=[o for o in scene.objects if o.type=='MESH' and o.users_collection and o.users_collection[0].name[:2] in keep]
 bb=[]
 for o in objs:
  pts=[o.matrix_world@Vector(c) for c in o.bound_box]
  bb.append([f(getattr(q,a) for q in pts) for a in 'xyz' for f in (min,max)])
 n=len(objs);par=list(range(n));tol=.05
 def root(i):
  while par[i]!=i:par[i]=par[par[i]];i=par[i]
  return i
 order=sorted(range(n),key=lambda i:bb[i][0])
 for k,i in enumerate(order):
  for j in order[k+1:]:
   if bb[j][0]>bb[i][1]+tol:break
   if all(bb[i][2*a]<=bb[j][2*a+1]+tol and bb[j][2*a]<=bb[i][2*a+1]+tol for a in (1,2)):par[root(i)]=root(j)
 groups={}
 for i in range(n):groups.setdefault(root(i),[]).append(i)
 def opening(side,a,b):
  for o0,o1,d in MOVED[side]:
   if o0-.6<b and o1+.6>a:return d
  return None
 def stretch(o,box_,wl,wr):
  # Long pieces (garlands, rails, annex floors) stretch along their length to the grown wall or floor.
  x0,x1,y0,y1=box_[:4]
  nx0,nx1=(x0-G,x1-G) if wl else (mx(x0),mx(x1))
  ny0,ny1=(y0+G,y1+G) if wr else (my(y0),my(y1))
  sx=(nx1-nx0)/(x1-x0) if x1-x0>1.0 else 1.0
  sy=(ny1-ny0)/(y1-y0) if y1-y0>1.0 else 1.0
  c=Vector(((x0+x1)/2,(y0+y1)/2,0));nc=Vector(((nx0+nx1)/2,(ny0+ny1)/2,0))
  o.matrix_world=Matrix.Translation(nc)@Matrix.Diagonal((sx,sy,1,1))@Matrix.Translation(-c)@o.matrix_world
 for m in groups.values():
  x0,x1=min(bb[i][0] for i in m),max(bb[i][1] for i in m);y0,y1=min(bb[i][2] for i in m),max(bb[i][3] for i in m)
  wl,wr=x0<-4.6,y1>4.6
  if x1-x0>6 or y1-y0>6:
   for i in m:stretch(objs[i],bb[i],bb[i][0]<-4.6 and wl,bb[i][3]>4.6 and wr)
   continue
  cx,cy=(x0+x1)/2,(y0+y1)/2
  dx=-G if wl else mx(cx)-cx
  dy=G if wr else my(cy)-cy
  if wl and not wr:
   d=opening('L',y0,y1)
   if d is not None:dy=d
  if wr and not wl:
   d=opening('R',x0,x1)
   if d is not None:dx=d
  for i in m:objs[i].location.x+=dx;objs[i].location.y+=dy
 for o in scene.objects:
  if o.type=='LIGHT' and o.data.type!='SUN' and o.users_collection and o.users_collection[0].name[:2] in keep:
   x,y=o.location.x,o.location.y
   o.location.x,o.location.y=(x-G if x<-4.6 else mx(x)),(y+G if y>4.6 else my(y))
def warp(x,y):
 if not SHR or not WARP:return x,y
 if WARP=='perp':
  # Along-wall coordinates of the wall being built are already final; only its own plane moves.
  if CUR=='L':return (x+SHR if x<-4.0 else x),y
  if CUR=='R':return x,(y-SHR if y>4.0 else y)
  return (x+SHR if x<-4.0 else x),(y-SHR if y>4.0 else y)
 return (x+SHR if x<XC else x),(y-SHR if y>YC else y)
def ulim(side):return (-4.72,4.72-SHR) if side=='L' else (-4.72+SHR,4.72)
def obj(name,shape,p,d,c,b=0,r=(0,0,0)):
 x=bpy.data.objects.new(name,mesh(d,shape,b,c));group.objects.link(x)
 p=tuple(p);x.location=warp(p[0],p[1])+tuple(p[2:]);x.rotation_euler=r
 if shape!='pill':soften(x)
 return x
def box(name,p,d,c,b=.025,r=(0,0,0)):return obj(name,'tile',p,d,c,b,r)
def pill(name,p,d,c,r=(0,0,0)):return obj(name,'pill',p,d,c,0,r)
def tube(name,p,rad,h,c,r=(0,0,0),b=.015,t='drum'):return obj(name,t,p,(rad*2,rad*2,h),c,b,r)
def beam(name,start,end,rad,c):
 v=Vector(end)-Vector(start);return tube(name,(Vector(start)+Vector(end))/2,rad,v.length,c,v.to_track_quat('Z','Y').to_euler())
def flat(name,pts,c,z=0):
 # One flat polygon (annex floors, ground beyond walls).
 m=bpy.data.meshes.new(name);m.from_pydata([(x,y,z) for x,y in pts],[],[list(range(len(pts)))]);m.materials.append(swatch(c))
 x=bpy.data.objects.new(name,m);group.objects.link(x);return x
def T(*v):return v[min(lv,len(v))-1]
VOFF=0
def bw(side,u,v,z):
 # left: u grows toward rear; right: u grows toward foreground; v grows into room (negative = behind the wall)
 # VOFF pushes a fixture back into a wall recess (tier 3 built-ins) without rewriting its geometry.
 v+=VOFF
 return (v-4.85,u,z) if side=='L' else (u,4.85-v,z)
def panel(side,name,u,v,z,w,d,h,c,b=.025):
 return box(name,bw(side,u,v,z),(d,w,h) if side=='L' else (w,d,h),c,b)
def disc(side,name,u,v,z,rad,d,c):
 return tube(name,bw(side,u,v,z),rad,d,c,(0,pi/2,0) if side=='L' else (pi/2,0,0))
def cap(d):
 # Tallest object at depth d behind the wall's back face that stays hidden under the wall top.
 # The camera ray falls 1.078 m per metre of depth (pitch 37.3° on the 45° diagonal).
 return H-1.078*d-.18
def begin(kind,level):
 global scene,mats,geo,lv,H,theme,trim,accent,floor,cap_c,panelcolor,rand,OPEN,PILLARS
 lv=level;theme=kind;rand=random.Random(350+level*17+len(kind));OPEN={'L':[],'R':[]};PILLARS={'L':[],'R':[]}
 H=T(3.8,4.8,5.7)
 scene=bpy.data.scenes.new(kind.upper()+' • '+str(lv))
 bpy.context.window.scene=scene
 scene.render.engine='CYCLES';scene.cycles.device='CPU';scene.cycles.samples=int(option('samples','28'));scene.cycles.use_denoising=False;scene.cycles.max_bounces=2;scene.cycles.diffuse_bounces=1;scene.cycles.glossy_bounces=1;scene.cycles.transparent_max_bounces=6;scene.cycles.use_adaptive_sampling=False;scene.cycles.sample_clamp_indirect=2
 scene.render.resolution_x=760;scene.render.resolution_y=744;scene.render.resolution_percentage=int(option('size','100'));scene.render.film_transparent=True
 scene.render.image_settings.file_format='PNG';scene.render.image_settings.color_mode='RGBA';scene.render.image_settings.compression=18
 scene.render.filepath='//renders/'+stem(kind,lv)+'.png';scene.view_settings.view_transform='Standard';scene.view_settings.exposure=T(-.04,.05,.1)
 scene.world=bpy.data.worlds.new('Daylight');scene.world.use_nodes=True;s=scene.world.node_tree.nodes['Background']
 s.inputs[0].default_value=T((.86,.86,.88,1),(.82,.91,1,1),(.84,.93,1,1));s.inputs[1].default_value=T(.66,.78,.86)
 layer('00 • Studio & projection')
 f=(9+G)/9;cam=bpy.data.cameras.new('Phaser • 760 × 744');cam.type='ORTHO';cam.ortho_scale=14.62*f
 ob=bpy.data.objects.new('Orthographic camera',cam);group.objects.link(ob)
 # A grown hall is framed f times wider around its own floor centre: the floor fills the same pixels.
 aim=Vector((-G/2,G/2,2.67*f));ob.location=aim+Vector((16,-16,17.25))*f
 ob.rotation_euler=(aim-ob.location).to_track_quat('-Z','Y').to_euler();scene.camera=ob
 def light(name,xyz,power,color,angle):
  l=bpy.data.lights.new(name,type='SUN');l.energy=power;l.angle=angle;l.color=color
  a=bpy.data.objects.new(name,l);group.objects.link(a);a.location=xyz;a.rotation_euler=(Vector((0,0,0))-Vector(xyz)).to_track_quat('-Z','Y').to_euler()
 # Wide sun discs give soft, rounded shadow edges instead of hard cut-outs.
 light('Apricot key',(4,-8,12),T(1.9,2.12,2.2),T((1,.83,.64),(1,.87,.72),(1,.93,.84)),.62)
 light('Distant bounce',(6,4,7),T(.42,.52,.66),T((.78,.84,.95),(.72,.88,1),(.74,.9,1)),.9)
 trim,accent,floor,panelcolor,cap_c=styles[kind]
 if lv==1:
  cap_c='oak';panelcolor='plaster'
  trim={'cold_chain':'blue','power_plant':'boots','fleet_garage':'boots','dispatch':'boots'}.get(kind,'cedar')
 if lv==2:
  cap_c='brass';panelcolor='foam'
  trim,accent={'inbound':('forest','gold'),'sorting':('darkteal','mint'),'dispatch':('blue','gold'),'cat_lounge':('forest','peach'),'cold_chain':('ocean','sky'),'power_plant':('ocean','gold'),'fleet_garage':('ocean','coral'),'customs_hq':('darkteal','gold'),'airport':('blue','coral'),'drone_hub':('indigo','mint')}.get(kind,(trim,accent))
 if lv==3:
  cap_c='led';trim='void'
  # Feature wall colour per hall, as in the 2D tier-3 art: teal shop, navy depot, icy halls elsewhere.
  panelcolor={'inbound':'3AA3A6','dispatch':'3C5D96','sorting':'BFE3D6','power_plant':'EFE2B8','cold_chain':'C2DDF2','fleet_garage':'F2D2C8','cat_lounge':'EADFCF'}.get(kind,'hull')
  accent={'inbound':'peach','sorting':'jade','dispatch':'pool','cat_lounge':'brass','cold_chain':'sky','power_plant':'gold','fleet_garage':'coral','customs_hq':'teal','airport':'azure','drone_hub':'lav'}.get(kind,accent)
 panelcolor=WALL.get(kind,{}).get(lv,{}).get('upper',panelcolor)

# ───────────────────────── foundation and floors ─────────────────────────
def concrete_floor(n=4,tone=None):
 # Each tier-1 room pours its own slab tone so the starting halls do not look alike.
 tone=tone or {'sorting':('DCCBAA','D3C19E','E0D0B1','CDBB98'),'power_plant':('AEB8BD','A4AFB5','B4BEC2','9DA8AE'),
  'fleet_garage':('B9B2A6','AFA89B','BEB7AB','A79F92'),'cold_chain':('D7E0E4','CDD8DD','DCE4E8','C6D2D8')}.get(theme,('CFC7B9','C7BEB0','D2CABD','C4BBAD'))
 wx=(10-SHR)/n
 for j in range(n):
  for k in range(n):box('Cast slab',(-5+SHR+(j+.5)*wx,-5+(k+.5)*wx,-.032),(wx-.03,wx-.03,.07),tone[(j*3+k*5)%len(tone)],.02)
def weathering(spots,keep=lambda x,y:True):
 # Faint oil stains and hairline cracks read as a run-down start without hiding the floor.
 wood=floor_kind in ('oldwood','wood')
 for i in range(spots):
  x,y=rand.uniform(-4.2,4.2),rand.uniform(-4.2,4.2)
  if not keep(x,y):continue
  for k in range(3):
   r=rand.uniform(.12,.3);a=rand.uniform(0,pi)
   obj('Stain','drum',(x+rand.uniform(-.22,.22),y+rand.uniform(-.22,.22),.003+k*.001),(r*2.4,r*1.5,.008),('A77E58' if wood else 'B7AE9F') if k else ('9E7652' if wood else 'ADA394'),0,(0,0,a))
 for i in range(spots+3):
  x,y=rand.uniform(-4,4),rand.uniform(-4,4);a=rand.uniform(0,pi)
  if not keep(x,y):continue
  for k in range(3):
   box('Crack',(x+cos(a)*k*.34,y+sin(a)*k*.34,.006),(.38,.018,.01),'A69C8D',0,(0,0,a+(k%2)*.5-.25))
def planks(width=.59,tones=('E4BA86','EBC391','EAC18D','EFCA99'),run=3.45,gap=.014):
 n=int((10.04-SHR)/width)+1;X0,Y1=-5.02+SHR,5.02-SHR
 for j in range(n):
  y=-5.02+width*(j+.5)
  if y-width/2>=Y1-.01:break
  w=min(width,Y1-(y-width/2))
  for k in range(int((10.04-SHR)/run)+2):
   a=max(X0,X0+k*run-(run/2 if j%2 else 0));b=min(5.02,X0+(k+1)*run-(run/2 if j%2 else 0))
   if b-a>.01:box('Floor board',((a+b)/2,y-(width-w)/2,-.024),(b-a-gap,w-gap,.056),tones[(j*3+k)%len(tones)],.01)
def grid_tiles(c,alt=None,gap=.02):
 # Tier 3: one-metre tiles on the same seams as the placement grid (cell centres on whole metres).
 ex=[-5.04-G]+[k+.5 for k in range(-5-G,5)]+[5.04]
 ey=[-5.04]+[k+.5 for k in range(-5,5+G)]+[5.04+G]
 for i,(a,b) in enumerate(zip(ex,ex[1:])):
  for j,(p,q) in enumerate(zip(ey,ey[1:])):
   box('Polished tile',((a+b)/2,(p+q)/2,-.032),(b-a-gap,q-p-gap,.07),alt if alt and (i+j)%2 else c,.012)
def base(ground=None):
 global floor_kind
 layer('01 • Foundation')
 ground=ground or floor;floor_kind=ground
 # A grown hall (SHR=-G) widens toward both rear walls; the front corner stays put.
 c2=(SHR/2,-SHR/2);cx,cy=c2;E=10-SHR
 if lv==1:
  box('Rough foundation',c2+(-.45,),(10.26-SHR,10.26-SHR,.73),'grime',.08)
  box('Plain top lip',c2+(-.155,),(10.3-SHR,10.3-SHR,.24),'dust',.05)
 else:
  # Tier 3 sits on a light hull plinth (a dark base boxed the room in and made it read smaller).
  box('Chamfered foundation',c2+(-.45,),(E+.26,E+.26,.73),'edging' if lv==2 else 'hull2',.18)
  box('Foundation inlay',c2+(-.34,),(E+.29,E+.29,.14),accent if lv==2 else 'led',.06)
  box('Inset top lip',c2+(-.155,),(E+.32,E+.32,.24),trim if lv==2 else 'hull',.1)
 box('Subfloor',(SHR/2,-SHR/2,-.089),(10.08-SHR,10.08-SHR,.165),'putty' if ground not in ('road','slate','water','asphalt') else 'slate',.04)
 if ground=='concrete':concrete_floor()
 elif ground=='oldwood':planks(.74,('B98A5E','C69669','AF8158','C99C70','A97B52'),2.6,.03)
 elif ground=='wood':planks()
 elif ground=='parquet':planks(.42,('D9A66A','C98F55','DDAA70','CE9459'),1.7,.012)
 elif ground in ('graphite','navy'):
  # Tier 3: dark polished slabs on the placement grid, every seam a thin light line in the room colour.
  grid_tiles(ground,ground+'2',.012)
  for k in range(-5-G,5):box('Seam light',(k+.5,cy,.006),(.035,E,.012),'lit:'+accent,0)
  for k in range(-5,5+G):box('Seam light',(cx,k+.5,.006),(E,.035,.012),'lit:'+accent,0)
  for a in (-5.0-G,5.0):box('Edge light',(a,cy,.008),(.06,E+.06,.014),'led',0)
  for a in (-5.0,5.0+G):box('Edge light',(cx,a,.008),(E+.06,.06,.014),'led',0)
 elif ground=='gloss':
  # Tier 3: mirror-gloss white tiles on the placement grid, a light loop on the grid border and an inner loop.
  grid_tiles('gloss','gloss2',.014)
  for a,c,t in ((4.5+G/2,'led',.06),(2.5+G/2,'lit:'+accent,.045)):
   for sgn in (-1,1):
    box('Floor light',(cx+sgn*a,cy,.007),(t,2*a+t,.012),c,0);box('Floor light',(cx,cy+sgn*a,.007),(2*a+t,t,.012),c,0)
  for a in (-5.0-G,5.0):box('Edge light',(a,cy,.008),(.06,E+.06,.014),'led',0)
  for a in (-5.0,5.0+G):box('Edge light',(cx,a,.008),(E+.06,.06,.014),'led',0)
 elif ground=='walnut':planks(.42,('8A5A3B','7E5034','946342','80553A'),1.7,.012)
 elif ground in ('polish','terrazzo','ice-polish'):grid_tiles({'ice-polish':'polish'}.get(ground,ground),'EEF1EA' if ground!='terrazzo' else 'F4ECDF')
 elif ground=='none':pass
 else:
  n=round((6 if theme!='airport' else 4)*E/10);w=E/n
  for j in range(n):
   for k in range(n):box('Porcelain tile',(cx+(j+.5-n/2)*w,cy+(k+.5-n/2)*w,-.032),(w-.013,w-.013,.07),ground,.018)
 if lv>=2:
  for j in (-4.36,4.36):
   for p in ((5.14,my(j),-.47),(mx(j),-5.14,-.47)):box('Corner brace',p,(.123,.52,.43) if p[0]>5 else (.52,.123,.43),trim,.05)
   for p in ((5.205,my(j),-.49),(mx(j),-5.205,-.49)):pill('Rivet',p,(.09,.09,.09),'sand' if lv==2 else 'electric')
 if lv==3:
  for j in range(-3,4+G):
   for p in ((5.15,j,-.5),(j-G,-5.15,-.5)):box('Power rail',p,(.05,.65,.072) if p[0]>5 else (.65,.05,.072),'electric',.019)

# ───────────────────────── walls with real openings ─────────────────────────
def run(side,name,v,zc,h,d,c,b=.03,u0=-4.9,u1=4.9):
 # A horizontal run along the wall, broken wherever an opening reaches its height.
 if side=='L':u1=min(u1,4.9-SHR)
 else:u0=max(u0,-4.9+SHR)
 cuts=[(o[0],o[1]) for o in OPEN[side] if o[2]<zc+h/2 and o[3]>zc-h/2]
 a=u0
 for c0,c1 in sorted(cuts)+[(u1,u1)]:
  if c0-a>.03:panel(side,name,(a+min(c0,u1))/2,v,zc,min(c0,u1)-a,d,h,c,b)
  a=max(a,c1)
# Wall material per room and tier, so every hall reads as its own place at a glance.
#   upper: wall colour · pattern: surface drawn over it · dado: lower wall · band: rail between them
WALL={
 'inbound':{1:dict(upper='peachplaster',dado=('planks','barnwood',1.05),trim='cedar'),
            2:dict(upper='creamstripe',pattern=('stripes','rosewall',.24,.3))},
 'sorting':{1:dict(upper='barnwood',pattern=('planks','barnwood','barnwood2',.38),trim='bark',post='cedar'),
            2:dict(upper='shell',dado=('tiles','subway',1.55),band='honey')},
 'dispatch':{1:dict(upper='concrete',dado=('brick',None,1.75),trim='slate',post='steel'),
             2:dict(upper='cinder',pattern=('cinder','cinder2'),dado=('paint','darkteal',1.2),band='gold')},
 'power_plant':{1:dict(upper='tin',pattern=('tin','tinrib'),trim='slate',post='steel'),
                2:dict(upper='skywall',dado=('paint','navywall',1.3),band='hazard')},
 'cat_lounge':{1:dict(upper='lemon',dado=('planks','honey',1.0),trim='cedar'),
               2:dict(upper='mintwall',pattern=('dots','rose',.48,.055))},
 'fleet_garage':{1:dict(upper='tin2',pattern=('tin','tin'),trim='slate',post='steel'),
                 2:dict(upper='skywall',dado=('paint','ocean',1.05),band='checker')},
 'cold_chain':{1:dict(upper='frostwall',pattern=('panels','frostseam',1.25),trim='steel',post='aluminium'),
               2:dict(upper='skywall',dado=('tiles','subway',2.55),band='sky')},
}
def spec():return WALL.get(theme,{}).get(lv,{})
def zsegs(side,u,w,z0,z1,m=.2):
 # Vertical extent of a strip at u that keeps clear of every opening (with room for its frame).
 holes=sorted((o[2]-m,o[3]+m) for o in OPEN[side] if o[0]-m<u+w/2 and o[1]+m>u-w/2)
 lo=z0
 for a,b in holes+[(z1,z1)]:
  a=min(a,z1)
  if a-lo>.06:yield lo,a
  lo=max(lo,b)
U0,U1=-4.72,4.72
def strips(side,name,z0,z1,w,step,c,d=.03,v=.095,b=.006,start=None,alt=None):
 U0,U1=ulim(side)
 u=(U0 if start is None else start)+w/2;i=0
 while u<U1:
  for a,bb in zsegs(side,u,w,z0,z1):panel(side,name,u,v+(.012 if alt and i%2 else 0),(a+bb)/2,w,d,bb-a,(alt if alt and i%2 else c),b)
  u+=step;i+=1
def courses(side,name,z0,z1,w,h,colors,d=.04,b=.02,v=.095):
 U0,U1=ulim(side)
 # Running-bond blocks (bricks, tiles, cinder blocks) laid between z0 and z1.
 r=0;z=z0+h/2
 while z+h/2<=z1+.01:
  u=U0+(w/2 if r%2 else 0)
  while u-w/2<U1:
   lo,hi=max(u-w/2,U0),min(u+w/2,U1)
   if hi-lo>.08 and any(a<=z-h/2+.001 and bb>=z+h/2-.001 for a,bb in zsegs(side,(lo+hi)/2,hi-lo,z-h/2,z+h/2,.12)):
    panel(side,name,(lo+hi)/2,v,z,hi-lo-.035,d,h-.035,colors[(r*7+int((u+5)/w)*3)%len(colors)],b)
   u+=w
  r+=1;z+=h
def pattern(side,kind,z0,z1,*a):
 U0,U1=ulim(side)
 if kind=='stripes':strips(side,'Wallpaper stripe',z0,z1,a[1],a[1]+a[2],a[0],.02,b=.004)
 elif kind=='planks':strips(side,'Wall plank',z0,z1,a[2]-.035,a[2],a[0],.05,b=.012,alt=a[1])
 elif kind=='tin':
  strips(side,'Corrugation',z0,z1,.075,.24,a[0],.05,b=.03)
  for z in (z0+.04,(z0+z1)/2,z1-.04):run(side,'Sheet lap',.13,z,.035,.04,'slate',.01,U0,U1)
 elif kind=='cinder':courses(side,'Cinder block',z0,z1,.62,.31,[panelcolor,a[0],panelcolor],.03,.03)
 elif kind=='panels':
  strips(side,'Panel seam',z0,z1,.04,a[1],a[0],.02,b=.008,start=U0+a[1]-.02)
  for z in (z0+.15,z1-.15):run(side,'Panel rail',.11,z,.05,.035,a[0],.01,U0,U1)
 elif kind=='dots':
  st,r=a[1],a[2];k=0;z=z0+st/2
  while z<z1-.1:
   u=U0+st/2+(st/2 if k%2 else 0)
   while u<U1:
    if any(lo<=z-r and hi>=z+r for lo,hi in zsegs(side,u,2*r,z-r,z+r)):disc(side,'Wallpaper dot',u,.1,z,r,.02,a[0])
    u+=st
   k+=1;z+=st*.8
def dado(side,kind,c,h):
 U0,U1=ulim(side)
 if kind=='planks':
  run(side,'Dado backer',.09,h/2,h,.03,'barngap',.01,U0,U1)
  strips(side,'Dado plank',0,h,.25,.29,c,.05,b=.014,alt='honey' if c!='honey' else 'wood')
 elif kind=='brick':courses(side,'Brick course',0,h,.46,.2,['brick','clay','brick','rust'],.05,.018)
 elif kind=='tiles':
  run(side,'Grout bed',.09,h/2,h,.03,'grout',.01,U0,U1)
  courses(side,'Wall tile',0,h,.3,.155,[c],.03,.025,v=.1)
 elif kind=='paint':run(side,'Painted dado',.095,h/2,h,.03,c,.01,U0,U1)
 return h
def band(side,kind,z):
 U0,U1=ulim(side)
 if kind=='hazard':
  run(side,'Hazard band',.11,z,.26,.04,'ink',.02,U0,U1)
  u=U0+.12
  while u<U1:
   if any(lo<=z-.13 for lo,hi in zsegs(side,u,.2,z-.13,z+.13)):
    b=panel(side,'Hazard stripe',u,.13,z,.13,.03,.3,'yellow',.008)
    if side=='L':b.rotation_euler[0]=.55
    else:b.rotation_euler[1]=-.55
   u+=.34
  run(side,'Band lip',.14,z+.15,.04,.05,'yellow',.015,U0,U1);run(side,'Band lip',.14,z-.15,.04,.05,'yellow',.015,U0,U1)
 elif kind=='checker':
  for r in (0,1):
   u=U0+.1;i=0
   while u<U1:
    if any(True for _ in zsegs(side,u,.2,z-.2+r*.2,z+r*.2,.12)):panel(side,'Checker tile',u,.11,z-.1+r*.2,.19,.03,.19,'ink' if (i+r)%2 else 'white',.02)
    u+=.2;i+=1
 else:run(side,'Chair rail',.17,z,.13,.16,kind,.04,U0,U1)
def dress(side):
 sp=spec()
 if not sp:return False
 top=H-.22;lo=0
 if 'dado' in sp:
  k=sp['dado'];lo=dado(side,k[0],k[1],k[2])
  if lv==1 and k[0]!='brick':run(side,'Dado cap',.17,lo,.09,.14,sp.get('trim','cedar'),.03,*ulim(side))
 if 'pattern' in sp:pattern(side,sp['pattern'][0],lo+(.12 if lo else .3),top,*sp['pattern'][1:])
 if 'band' in sp:band(side,sp['band'],lo)
 return 'dado' in sp or lv==1

# ───────────────────────── signature wall pieces (one story per room) ─────────────────────────
def tilt(o,side,a):
 if side=='L':o.rotation_euler[0]=a
 else:o.rotation_euler[1]=-a
 return o
def clock(side,u,z,r=.34,rim=None):
 disc(side,'Clock rim',u,.12,z,r,.1,rim or trim)
 disc(side,'Clock face',u,.17,z,r-.06,.04,'white')
 for k in range(4):
  a=k*pi/2;panel(side,'Clock tick',u+(r-.13)*cos(a),.2,z+(r-.13)*sin(a),.035,.02,.035,'ink',.01)
 tilt(panel(side,'Hour hand',u+.05,.21,z+.05,.035,.02,r*.55,'ink',.012),side,-.8)
 panel(side,'Minute hand',u,.22,z+r*.3,.025,.02,r*.62,'ink',.01)
 disc(side,'Clock pin',u,.23,z,.035,.02,accent)
def frame(side,u,z,w,h,art='hills',rim='oak'):
 panel(side,'Picture frame',u,.11,z,w,.07,h,rim,.03)
 panel(side,'Picture mat',u,.15,z,w-.1,.02,h-.1,'milk',.01)
 iw,ih=w-.24,h-.24
 if art=='hills':
  panel(side,'Art sky',u,.17,z+ih*.15,iw,.01,ih*.7,'pane',.005)
  panel(side,'Art hill',u-iw*.15,.18,z-ih*.2,iw*.7,.01,ih*.45,'leaf',.1)
  panel(side,'Art hill',u+iw*.2,.185,z-ih*.28,iw*.6,.01,ih*.3,'tip',.08)
  disc(side,'Art sun',u+iw*.25,.18,z+ih*.25,ih*.13,.01,'gold')
 elif art=='stamp':
  panel(side,'Stamp',u,.17,z,iw,.01,ih,accent,.02)
  panel(side,'Stamp field',u,.18,z,iw-.1,.01,ih-.1,'cream',.01)
  disc(side,'Stamp paw',u,.19,z-ih*.08,ih*.17,.01,accent)
  for a in (-1,0,1):disc(side,'Stamp toe',u+a*ih*.16,.19,z+ih*.17+(.03 if a==0 else 0),ih*.07,.01,accent)
 elif art=='cat':
  panel(side,'Art ground',u,.17,z,iw,.01,ih,'peach',.01)
  disc(side,'Cat head',u,.185,z-ih*.08,ih*.26,.01,'white')
  for a in (-1,1):tilt(panel(side,'Cat ear',u+a*ih*.17,.18,z+ih*.13,ih*.17,.01,ih*.17,'white',.02),side,.785)
  for a in (-1,1):disc(side,'Cat eye',u+a*ih*.1,.19,z-ih*.05,ih*.035,.01,'ink')
 elif art=='chart':
  panel(side,'Chart ground',u,.17,z,iw,.01,ih,'cloud',.01)
  for k in range(4):hk=ih*(.3+.15*((k*3)%4));panel(side,'Chart bar',u-iw*.33+k*iw*.22,.18,z-ih/2+hk/2+.04,iw*.15,.01,hk,[accent,'azure','jade','gold'][k],.01)
 elif art=='car':
  panel(side,'Poster ground',u,.17,z,iw,.01,ih,'gold',.01)
  panel(side,'Poster car',u,.185,z-ih*.1,iw*.75,.01,ih*.25,'red',.06)
  panel(side,'Poster cab',u-iw*.05,.19,z+ih*.08,iw*.4,.01,ih*.2,'red',.06)
  for a in (-1,1):disc(side,'Poster wheel',u+a*iw*.23,.2,z-ih*.24,ih*.09,.01,'ink')
def shelf(side,u,z,w,items):
 panel(side,'Wall shelf',u,.27,z,w,.36,.07,'oak' if lv<3 else 'hull2',.03)
 for a in (-1,1):tilt(panel(side,'Shelf bracket',u+a*(w/2-.15),.2,z-.13,.05,.2,.22,'ink',.01),side,0)
 n=len(items)
 for i,it in enumerate(items):
  uu=u-w/2+(i+.5)*w/n;x,y,_=bw(side,uu,.3,0);zz=z+.035
  if it=='pot':
   tube('Shelf pot',(x,y,zz+.12),.12,.24,'white',b=.03,t='pot')
   for k in range(5):a=k*2*pi/5;pill('Shelf leaf',(x+.07*cos(a),y+.07*sin(a),zz+.34),(.11,.17,.26),['leaf','tip','forest'][k%3],(0,.5,a))
  elif it=='trail':
   tube('Shelf pot',(x,y,zz+.11),.13,.22,'clay',b=.03,t='pot')
   for k in range(4):pill('Trailing vine',(x+.06*cos(k*1.6),y+.06*sin(k*1.6),zz-.12-.12*(k%2)),(.09,.09,.42+.12*(k%2)),'leaf' if k%2 else 'tip')
  elif it=='parcel':box('Shelf parcel',(x,y,zz+.16),(.3,.3,.3),'kraft',.03)
  elif it=='jar':tube('Shelf jar',(x,y,zz+.15),.1,.3,'glass',b=.03);tube('Jar lid',(x,y,zz+.31),.1,.04,accent)
  elif it=='mug':tube('Shelf mug',(x,y,zz+.09),.08,.18,['white','peach','mint'][i%3],b=.02)
  elif it=='books':
   for k in range(4):panel(side,'Book',uu-.15+k*.1,.3,zz+.17+.02*(k%2),.085,.26,.32+.04*(k%2),['berry','ocean','gold','jade'][k],.015)
  elif it=='can':tube('Oil can',(x,y,zz+.14),.09,.28,['red','gold','ocean'][i%3],b=.02)
def hanging_plant(side,u,z):
 beam('Plant hook',bw(side,u,.1,z+.65),bw(side,u,.45,z+.65),.02,'brass')
 for k in range(3):beam('Plant cord',bw(side,u,.45,z+.65),bw(side,u+.14*cos(k*2.1),.45+.14*sin(k*2.1),z+.12),.008,'kraft')
 x,y,_=bw(side,u,.45,0)
 tube('Hanging pot',(x,y,z),.19,.26,'white' if theme!='cat_lounge' else 'peach',b=.04,t='pot')
 for k in range(6):
  a=k*pi/3;pill('Hanging vine',(x+.16*cos(a),y+.16*sin(a),z-.22-.15*(k%3)),(.11,.11,.45+.25*(k%3)),['leaf','tip','forest'][k%3])
def garland(side,u0,u1,z,n=11,sag=.35):
 pts=[]
 for i in range(n):
  t=i/(n-1);u=u0+(u1-u0)*t;zz=z-sag*4*t*(1-t)-(.1 if i%2 else 0)*0
  pts.append(bw(side,u,.22,zz))
 for a,b in zip(pts,pts[1:]):beam('Light wire',a,b,.008,'ink')
 for i,p in enumerate(pts[1:-1]):pill('Garland bulb',(p[0],p[1],p[2]-.09),(.1,.1,.14),'glow' if i%3 else 'lit:FFC48A')
def board(side,u,z,w,h,kind='menu'):
 panel(side,'Board frame',u,.11,z,w,.07,h,'oak' if lv<3 else 'hull2',.04)
 panel(side,'Board face',u,.15,z,w-.14,.03,h-.14,'night' if kind=='menu' else ('kraft' if kind=='cork' else 'pale'),.02)
 if kind=='menu':
  panel(side,'Chalk title',u,.17,z+h/2-.24,w*.5,.01,.08,'white',.02)
  for k in range(4):
   panel(side,'Chalk line',u-w*.12,.17,z+h/2-.45-k*.17,w*.42,.01,.04,'white',.01)
   disc(side,'Price dot',u+w*.3,.17,z+h/2-.45-k*.17,.04,.01,['gold','peach','mint','gold'][k])
  x,y,_=bw(side,u-w*.3,.18,0)
  disc(side,'Chalk cup',u-w*.28,.17,z-h/2+.28,.11,.01,'peach')
 elif kind=='cork':
  for k in range(5):
   pu=u-w*.33+(k%3)*w*.33;pz=z+(.18 if k<3 else -.2)
   tilt(panel(side,'Pinned note',pu,.17,pz,.26,.01,.3,['label','paper','pink','mint','shell'][k],.01),side,.12*(k%2*2-1))
   disc(side,'Push pin',pu,.19,pz+.11,.03,.02,['red','azure','gold'][k%3])
 elif kind=='map':
  panel(side,'Map river',u+w*.1,.165,z,.12,.01,h-.2,'pool',.03)
  for k in range(3):panel(side,'Map road',u,.17,z-h*.3+k*h*.3,w-.2,.01,.05,'white',.01)
  for k in range(3):panel(side,'Map road',u-w*.35+k*w*.3,.172,z,.05,.01,h-.2,'white',.01)
  tilt(panel(side,'Map route',u-w*.1,.18,z+h*.05,.05,.01,h*.75,'red',.01),side,.9)
  for k,(a,b) in enumerate(((-.3,.25),(.05,-.2),(.3,.15),(-.15,-.3))):
   disc(side,'Map pin',u+a*w,.19,z+b*h,.06,.02,['red','gold','jade','azure'][k])
def gauges(side,u,z,n=3,plate=None):
 w=n*.62+.2
 panel(side,'Gauge plate',u,.12,z,w,.08,.8,plate or ('steel' if lv==1 else trim),.05)
 for k in range(n):
  gu=u-w/2+.41+k*.62
  disc(side,'Gauge rim',gu,.17,z+.05,.25,.06,'brass' if lv==1 else 'aluminium')
  disc(side,'Gauge face',gu,.21,z+.05,.2,.02,'cream')
  disc(side,'Gauge zone',gu+.09,.22,z+.12,.06,.01,'red')
  tilt(panel(side,'Gauge needle',gu,.235,z+.1,.025,.01,.17,'ink',.008),side,.5-k*.45)
  panel(side,'Gauge label',gu,.17,z-.29,.34,.02,.07,'label',.01)
def warning(side,u,z,s=.6):
 tilt(panel(side,'Warning sign',u,.12,z,s,.04,s,'ink',.06),side,pi/4)
 tilt(panel(side,'Warning face',u,.15,z,s-.1,.02,s-.1,'yellow',.05),side,pi/4)
 tilt(panel(side,'Bolt',u-.03,.17,z+.07,.07,.01,s*.42,'ink',.01),side,-.35)
 tilt(panel(side,'Bolt',u+.03,.17,z-.07,.07,.01,s*.42,'ink',.01),side,-.35)
def extinguisher(side,u):
 panel(side,'Extinguisher bracket',u,.12,.95,.18,.06,.5,'ink',.02)
 x,y,_=bw(side,u,.3,0)
 tube('Extinguisher',(x,y,.85),.13,.75,'red',b=.06)
 tube('Valve',(x,y,1.28),.06,.14,'ink');beam('Hose',(x,y,1.3),bw(side,u+.18,.42,.7),.025,'ink')
def thermometer(side,u,z,r=.42):
 disc(side,'Thermo rim',u,.12,z,r,.1,'blue')
 disc(side,'Thermo face',u,.17,z,r-.07,.03,'white')
 for k in range(7):
  a=pi*1.2-k*pi*1.4/6;disc(side,'Thermo mark',u+(r-.15)*cos(a),.2,z+(r-.15)*sin(a),.03,.01,'azure' if k<4 else 'red')
 tilt(panel(side,'Thermo needle',u-.06,.22,z+.06,.03,.01,r*.6,'ink',.01),side,.8)
 disc(side,'Thermo hub',u,.23,z,.05,.02,'blue')
 panel(side,'Thermo label',u,.13,z-r-.18,.62,.05,.2,'blue',.04)
 panel(side,'Thermo text',u,.16,z-r-.18,.4,.02,.06,'white',.01)
def frost(side,u,z,s=1):
 for k in range(5):disc(side,'Frost',u+(k-2)*.22*s,.1,z+.12*sin(k*1.7)*s,(.16+.06*(k%2))*s,.015,'white')
def hose_reel(side,u,z):
 disc(side,'Reel drum',u,.15,z,.42,.16,'gold')
 disc(side,'Reel hub',u,.24,z,.18,.04,'ink')
 for k in range(3):disc(side,'Hose coil',u,.235,z,.36-k*.05,.02,'ink' if k%2 else 'red')
def signature():
 # Wall pieces that tell what each room is for; floor cells stay exactly as the grid needs.
 t,one=theme,lv==1
 if lv==3:
  # Same story, future finish: white frames, holo faces.
  if t=='inbound':clock('L',2.0,2.7,.34,'hull2');frame('L',3.3,2.45,.85,1.05,'stamp','hull2')
  elif t=='sorting':frame('L',3.5,2.25,1.1,.85,'chart','hull2')
  elif t=='dispatch':clock('L',3.95,2.7,.3,'hull2')
  elif t=='power_plant':warning('R',-3.4,2.6,.6);extinguisher('R',-4.15);gauges('L',3.95,2.1,1,'hull2')
  elif t=='cat_lounge':board('L',2.6,2.5,1.3,1.5,'menu');hanging_plant('L',4.05,3.0);frame('L',3.85,1.75,.6,.7,'cat','hull2')
  elif t=='fleet_garage':clock('L',3.95,2.9,.3,'hull2');frame('L',3.95,1.85,.6,.8,'car','hull2')
  elif t=='cold_chain':thermometer('L',3.85,2.6,.4)
  return
 if t=='inbound':
  if one:
   board('L',3.3,2.35,1.3,1.0,'cork');shelf('R',4.0,2.55,.9,['parcel','jar'])
  else:
   clock('L',2.35,3.2,.36)
   frame('L',3.55,3.05,.8,1.0,'stamp',trim);frame('L',3.55,1.95,.8,.7,'hills')
   hanging_plant('R',4.35,2.85);shelf('L',2.35,2.2,1.1,['pot','parcel','jar'])
 elif t=='sorting':
  if one:board('L',3.1,2.3,1.4,1.0,'cork');shelf('R',4.2,2.4,.7,['jar'])
  else:
   clock('R',1.75,3.35,.32)
   for i in range(3):
    for j in range(3):
     uu=2.55+i*.62;zz=1.95+j*.48
     panel('L','Sort bin',uu,.24,zz,.56,.4,.38,['coral','jade','gold'][j],.06)
     panel('L','Bin label',uu,.45,zz+.06,.3,.02,.1,'label',.01)
   frame('L',2.0,3.5,.9,.7,'chart',trim)
 elif t=='dispatch':
  if one:board('L',3.3,2.3,1.4,1.0,'cork');shelf('R',-3.9,2.5,.9,['can','can'])
  else:
   board('L',3.25,2.55,1.9,1.35,'map');clock('R',-3.9,3.45,.32)
   panel('R','Dock sign',.78,.12,H-.62,1.6,.06,.34,trim,.08);panel('R','Dock sign face',.78,.16,H-.62,1.4,.02,.2,'lit:FFE08A',.06)
 elif t=='power_plant':
  if one:gauges('L',2.9,2.1,2);warning('R',-3.55,2.5,.6)
  else:
   gauges('L',2.85,1.95,3);warning('R',-3.6,3.0,.62);extinguisher('R',-3.95)
 elif t=='cat_lounge':
  if one:
   garland('L',-4.3,4.3-1.1*SHR,3.35,15-2*SHR,.4);frame('L',2.5,2.3,.8,.95,'cat');board('R',3.3,2.4,1.1,1.25,'menu')
  else:
   board('L',2.2,2.6,1.3,1.5,'menu');frame('L',3.65,2.95,.75,.9,'cat',trim)
   hanging_plant('L',3.65,1.75) if False else None
   garland('R',-4.4,-2.7,3.9,6,.25);hanging_plant('L',4.25,3.2)
   shelf('R',3.3,1.9,1.0,['mug','mug','trail']) if False else None
 elif t=='fleet_garage':
  if one:frame('L',2.6,2.35,.75,1.0,'car','cedar');shelf('L',3.7,2.3,.8,['can','can']);hose_reel('R',-3.6,2.2)
  else:
   frame('L',2.5,2.75,.8,1.05,'car',trim);clock('L',3.75,3.2,.32);shelf('L',3.75,2.15,.9,['can','can','can'])
   hose_reel('R',-3.55,2.4);extinguisher('R',-4.15)
 elif t=='cold_chain':
  if one:
   thermometer('L',.9,2.5,.38);frost('L',3.9,3.0);frost('R',-2.0,3.2,.8)
  else:
   thermometer('R',-3.45,2.75,.45);frost('R',-3.6,1.25,.7)
   panel('R','Cold sign',-3.45,.12,1.55,1.1,.05,.3,'blue',.05);panel('R','Cold sign text',-3.45,.15,1.55,.8,.02,.08,'white',.01)
def walls():
 layer('02 • Envelope')
 global CUR
 for side in ['L','R']:
  CUR=side
  holes=OPEN[side]
  ends=(-5.005,5.005-SHR) if side=='L' else (-5.005+SHR,5.005)
  cuts=sorted({*ends,*[o[0] for o in holes],*[o[1] for o in holes]})
  for a,b in zip(cuts,cuts[1:]):
   spans=sorted((o[2],o[3]) for o in holes if o[0]<=a+1e-6 and o[1]>=b-1e-6)
   lo=0
   for z0,z1 in spans+[(H-.02,H-.02)]:
    if z0-lo>.004:panel(side,'Cast wall',(a+b)/2,-.08,(lo+z0)/2,b-a,.32,z0-lo,panelcolor,.012)
    lo=max(lo,z1)
  u=-4.84 if side=='L' else 4.84
  own=dress(side) if lv<3 else False
  sp=spec();t1=sp.get('trim','cedar');p1=sp.get('post','oak')
  if lv==1:
   # Bare plaster over a scuffed lower band, timber plates and surface-run conduit.
   if 'dado' not in sp:run(side,'Scuffed band',.1,.47,.94,.05,'mortar',.01)
   run(side,'Timber skirting',.17,.11,.22,.15,t1)
   panel(side,'Top plate',(-SHR/2 if side=='L' else SHR/2),-.05,H-.08,10.1-SHR,.42,.2,t1,.05)
   panel(side,'Cut face',u,-.02,H/2,.36,.44,H,p1,.05)
   lo,hi=ulim(side);beam('Conduit',bw(side,lo+.12,.2,H-.42),bw(side,hi-.12,.2,H-.42),.035,'slate')
   for k in (-3,0,3):panel(side,'Junction box',mu(side,k),.24,H-.42,.22,.1,.22,'steel',.02)
  elif lv==2:
   if not own:
    run(side,'Wainscot',.115,.72,1.44,.13,trim_c(),.025)
    lo,hi=ulim(side)
    for i in range(int(lo//.55)+1,int(hi//.55)+1):
     if not any(o[0]<i*.55<o[1] and o[2]<1.3 for o in holes):panel(side,'V-groove',i*.55,.192,.68,.027,.023,1.25,'edging',.006)
    run(side,'Chair rail',.205,1.43,.135,.18,accent,.04)
   panel(side,'Ceiling rail',*wall_span(side,.09)[:1],-.05,H-.07,wall_span(side,.09)[1],.43,.23,trim_c(),.065)
   panel(side,'Lacquer',wall_span(side,.02)[0],-.04,H+.081,wall_span(side,.02)[1],.4,.09,accent,.034)
   run(side,'Skirting',.2,.115,.23,.19,'edging',.05)
   panel(side,'Cut face',u,-.02,H/2,.36,.44,H,trim_c(),.068)
   panel(side,'Post inset',u,.15,H/2,.09,.14,H-.5,accent,.02)
   for z in [.27,H-.32]:panel(side,'Collar',u,-.019,z,.404,.49,.23,cap_c,.048)
   panel(side,'Track',wall_span(side,-.31)[0],.18,H-.37,wall_span(side,-.31)[1],.21,.17,'ink')
   for i in [-2.95,0,2.95]:panel(side,'Track light',mu(side,i),.29,H-.38,2.12,.09,.085,'glow',.03)
   for i in range(3):panel(side,'Status inlay',(-4 if side=='L' else 4)+i*.17,.214,3.95,.086,.08,.33,cap_c,.03)
  else:
   # Sci-fi hull: white gloss panels over a dark plinth, glowing seams, rounded ribs between the
   # viewports, a lit cornice and hovering halo lights in place of beams and cables.
   # Airy hull: a low light plinth and slim light framing, so the hall reads open and tall.
   run(side,'Plinth',.13,.24,.48,.15,'hull2',.04)
   run(side,'Plinth glow',.21,.5,.03,.04,'led',.01)
   run(side,'Floor glow',.23,.03,.04,.06,'lit:'+accent,.01)
   for z in (2.5,3.85):run(side,'Hull seam',.095,z,.03,.03,'hull2',.005)
   for k in range(-3,4):
    uk=mu(side,k*1.25)
    if not any(o[0]-.1<uk<o[1]+.1 for o in holes):panel(side,'Hull seam',uk,.095,(1.25+H-.5)/2,.03,.03,H-1.75,'hull2',.005)
   panel(side,'Cornice',wall_span(side,.09)[0],.08,H-.18,wall_span(side,.09)[1],.36,.2,'hull2',.08)
   panel(side,'Cornice glow',wall_span(side,-.11)[0],.27,H-.3,wall_span(side,-.11)[1],.03,.03,'led',.008)
   panel(side,'Cut face',u,-.02,H/2,.3,.44,H,'hull2',.09)
   panel(side,'Edge glow',u,.21,H/2,.05,.05,H-.5,'led',.01)
   r0,r1=(-4.62,4.62-SHR) if side=='L' else (-4.62+SHR,4.62)
   for k in sorted({r0,r1,*[max(r0,min(r1,q)) for q in PILLARS[side]]}):
    panel(side,'Hull rib',k,.1,H/2,.16,.2,H-.2,'hull2',.07)
    panel(side,'Rib glow',k,.21,(H+.8)/2,.03,.02,H-1.3,'led',.005)
 if lv==3:
  CUR='L';skylight('L',-4.6,mu('L',3.3));CUR='R';skylight('R',-4.6+SHR,4.6)
 CUR=None
 if lv==3:
  box('Corner column',(-4.62,4.62,H/2),(.26,.26,H),'hull2',.1)
  box('Corner glow',(-4.43,4.43,H/2),(.04,.04,H-.6),'led',.01)
 else:box('Corner beam',(-4.60,4.60,H/2),(.315,.315,H),trim_c() if lv>1 else spec().get('trim','cedar'),.05)
 box('Corner cap',(-4.867,4.867,H+.08),(.528,.528,.169),(accent if lv==2 else 'led') if lv>1 else 'oak',.04)
 tube('Copper rivet',(-4.867,4.867,H+.18),.092,.048,'brass')
def trim_c():return trim
def brickwork(side,u,z,cols,rows,w=.46):
 # Plaster fallen off: a ragged patch of exposed brick (only on plastered walls).
 if spec().get('pattern',('',))[0] in ('planks','tin','panels'):return
 for r in range(rows):
  n=cols-abs(r-rows//2)
  for c in range(n):
   panel(side,'Exposed brick',u+(c-n/2+.5)*w+(r%2)*w/2,.1,z+r*.2,w-.04,.06,.17,'brick' if (r+c)%3 else 'clay',.012)
def sky_vista(side,u0,u1,z0,z1,depth=.85,kind=None):
 # Daylight backdrop for an ordinary window: sky plate, a hedge and a few town or tree silhouettes.
 s=1 if side=='L' else -1;sh=depth+.32
 a,b=sorted((u0+s*sh,u1+s*sh));a-=.5;b+=.5
 if side=='L':a=max(a,-4.85+depth+.25)
 else:b=min(b,4.85-depth-.25)
 top=min(cap(depth),z1)
 panel(side,'Sky plate',(a+b)/2,-.24-depth,(z0-1.5+top)/2,b-a,.04,top-z0+1.5,'skyglow',0)
 d2=depth*.62;top2=cap(d2)
 panel(side,'Hedge',(a+b)/2,-.24-d2,max(.1,z0-1.05)/2,b-a,.12,max(.2,z0-1.05),'leaf',.04)
 kind=kind or ('trees' if theme in ('cat_lounge','cold_chain') else 'town')
 if lv==3 and kind!='trees':
  # Future skyline: lilac dusk, slender towers with light bands and a hover car.
  panel(side,'Future sky',(a+b)/2,-.24-depth+.02,(z0-1.5+top)/2,b-a,.02,top-z0+1.5,'futuresky',0)
  n=max(2,int((b-a)/.7))
  for i in range(n):
   u=a+(i+.5)*(b-a)/n;h=min(top2,z0+.4+(z1-z0)*(.35+.25*((i*5)%3)))
   panel(side,'Sky tower',u,-.24-d2,h/2,(b-a)/n*.62,.12,h,'tower' if i%2 else 'hull2',.08)
   for k in range(3):panel(side,'Tower band',u,-.24-d2+.07,h-.25-k*.5,(b-a)/n*.64,.02,.05,'led' if (i+k)%2 else 'violet',.005)
  pill('Hover car',bw(side,(a+b)/2,-.24-d2*.6,min(top2,z1)-.35),(.5,.5,.16) if side=='R' else (.5,.5,.16),'hull')
  pill('Hover glow',bw(side,(a+b)/2,-.24-d2*.6,min(top2,z1)-.43),(.36,.36,.05),'violet')
  return
 n=max(2,int((b-a)/.85))
 for i in range(n):
  u=a+(i+.5)*(b-a)/n
  if kind=='town' and i%3!=1:
   h=min(top2,z0-.2+(.7+.45*((i*7)%3))*(z1-z0)*.55)
   panel(side,'Town block',u,-.24-d2,h/2,(b-a)/n-.06,.1,h,['peach','milk','shell','pale'][i%4],.03)
   for k in range(2):panel(side,'Lit window',u+(k-.5)*.26,-.24-d2+.06,h-.32-k*.42,.15,.02,.2,'glow' if lv>1 else 'sand',.005)
  else:
   h=min(top2-.1,z0+.2+.35*(i%2))
   panel(side,'Tree trunk',u,-.24-d2,h/2-.2,.09,.08,h-.4,'bark',.01)
   pill('Tree crown',bw(side,u,-.24-d2,h-.15),(.62,.62,.7) if side=='L' else (.62,.62,.7),['leaf','tip','forest'][i%3])
def window(side,u,z0,z1,w,frame='milk',lights=3,sill=True,vista=True,kind=None):
 # A true opening through the wall: reveal, frame, mullions, clear pane and something behind it.
 OPEN[side].append((u-w/2,u+w/2,z0,z1))
 rv=trim if lv>1 else 'cedar'
 if lv==3:
  frame=rv='void'
  for cu in (u-w/2+.12,u+w/2-.12):
   for cz in (z0+.12,z1-.12):
    box('Viewport corner',bw(side,cu,.14,cz),(.16,.3,.3) if side=='L' else (.3,.16,.3),'void',.05,(pi/4,0,0) if side=='L' else (0,pi/4,0))
  panel(side,'Viewport glow',u,.27,z0-.02,w,.03,.03,'led',.005)
 for dz,hh in ((z0-.07,.14),(z1+.07,.14)):panel(side,'Window reveal',u,.12,dz,w+.34,.12,hh,rv,.03)
 for du in (-1,1):panel(side,'Window reveal',u+du*(w/2+.1),.12,(z0+z1)/2,.2,.12,z1-z0+.28,rv,.03)
 for du in (-1,1):panel(side,'Frame',u+du*(w/2-.03),.05,(z0+z1)/2,.06,.26,z1-z0,frame,.01)
 for dz in (z0+.03,z1-.03):panel(side,'Frame',u,.05,dz,w,.26,.06,frame,.01)
 for i in range(1,lights):panel(side,'Mullion',u-w/2+i*w/lights,-.02,(z0+z1)/2,.06 if lv<3 else .04,.12,z1-z0,frame if lv<3 else 'void',.01)
 if lv<3 and z1-z0>1.1:panel(side,'Transom',u,-.02,z0+(z1-z0)*.62,w,.12,.05,frame,.01)
 panel(side,'Pane',u,-.1,(z0+z1)/2,w-.04,.02,z1-z0-.04,'window',0)
 if sill:panel(side,'Sill',u,.3,z0-.1,w+.4,.5,.1,'oak' if lv<3 else 'milk',.03)
 if vista:sky_vista(side,u-w/2,u+w/2,z0,z1,kind=kind)
def annex_floor(side,c,light=420,clip=False):
 # Floor of the extension hall behind tier-3 glass. It is a trapezoid so nothing behind the wall
 # can poke out past the wall ends on screen (x+y of a hidden point must stay inside the wall's span).
 # With halls on both sides the right one stops at the left wall line, so the two never overlap.
 if side=='L':pts=[bw('L',u,v,0)[:2] for u,v in ((-4.65,-.24),(10.4,-.24),(10.4,-5.6),(.6,-5.6))]
 else:
  far=-5.09 if clip else -10.4
  pts=[bw('R',u,v,0)[:2] for u,v in ((4.65,-.24),(far,-.24),(far,-5.6),(-.6,-5.6))]
 flat('Annex floor',pts,c,.002 if side=='L' else .003)
 l=bpy.data.lights.new('Annex fill',type='AREA');l.energy=light;l.size=7;l.color=(1,.97,.92)
 a=bpy.data.objects.new('Annex fill',l);group.objects.link(a)
 a.location=bw(side,1.5 if side=='L' else -1.5,-3.2,H+1.4);a.visible_camera=False
def annex_box(side,name,u,d0,d1,w,h,c,z=0,b=.03):
 # Box behind the wall between depths d0..d1, clipped to the hidden height cap and to the
 # wall's on-screen span (a hidden point at depth d must stay d metres inside the wall end).
 h=min(h,cap(d1)-z)
 if h<=.02:return None
 if side=='L' and u-w/2<-4.8+d1:return None
 if side=='R' and u+w/2>4.8-d1:return None
 return panel(side,name,u,-.24-(d0+d1)/2,z+h/2,w,d1-d0,h,c,b)
def glass_wall(side,u0,u1,z0=1.3,z1=None,mull=1.2):
 z1=z1 or H-.8;w=u1-u0
 window(side,(u0+u1)/2,z0,z1,w,'night',max(2,round(w/mull)),sill=False,vista=False)
 PILLARS[side]+= [u0-.12,u1+.12]
def bays(side,*spans,z0=1.3):
 for u0,u1 in spans:glass_wall(side,u0,u1,z0)
def recess(side,u0,u1,z0,z1,depth=1.35,c='night',lit=True):
 # Built-in niche: the fixture stands inside the wall, so the strip in front of it stays floor.
 OPEN[side].append((u0,u1,z0,z1))
 s=1 if side=='L' else -1;spread=depth+.45
 a,b=sorted((u0,u1+s*spread)) if side=='L' else sorted((u0+s*spread,u1))
 top=min(cap(depth),z1+.2)
 panel(side,'Niche back',(a+b)/2,-.24-depth,top/2,b-a,.08,top,c,.01)
 panel(side,'Niche floor',(a+b)/2,-.24-depth/2,z0+.01 if z0>0 else .012,b-a,depth+.1,.04 if z0==0 else .1,'night' if z0>0 else 'slate',.01)
 far=b if side=='L' else a
 panel(side,'Niche side',far,-.24-depth/2,top/2,.08,depth+.1,top,c,.01)
 for k in (u0,u1):panel(side,'Niche jamb',k,.12,(z0+z1)/2,.12,.16,z1-z0+.1,'night',.02)
 panel(side,'Niche head',(u0+u1)/2,.12,z1+.06,u1-u0+.12,.16,.12,'night',.02)
 if lit:panel(side,'Niche light',(u0+u1)/2,.05,z1-.06,u1-u0-.1,.06,.03,'led',.005)
 PILLARS[side]+= [u0-.12,u1+.12]
def clerestory(side,u0,u1,z0=None,z1=None):
 # High ribbon of glass that makes the tier-3 ceiling read taller.
 z0=z0 or H-1.45;z1=z1 or H-.72;w=u1-u0
 window(side,(u0+u1)/2,z0,z1,w,'night',max(2,round(w/.9)),sill=False,kind='sky')
def visible_u(side,u0,u1,d):
 # Window span u0..u1 as seen at depth d behind the wall (rays slide toward the back corner).
 s=1 if side=='L' else -1;return sorted((u0+s*(d+.32),u1+s*(d+.32)))
def inwall(depth=1.35):
 # Context: shift every fixture call back so its front sits flush with the wall face.
 class Ctx:
  def __enter__(self):
   global VOFF;self.old=VOFF;VOFF=-depth
  def __exit__(self,*a):
   global VOFF;VOFF=self.old
 return Ctx()

def screen(side,u,z,w,h,bars=7):
 # Big bright wall display: dark bezel, blue glowing panel, header, bar chart and a trend line.
 panel(side,'Screen bezel',u,.12,z,w+.18,.16,h+.18,'void',.05)
 panel(side,'Screen',u,.205,z,w,.02,h,'screen',0)
 panel(side,'Screen header',u,.218,z+h/2-.1,w*.92,.01,.07,'lit:white',0)
 for i in range(bars):
  bh=(h*.55)*(.35+.65*abs(sin(i*1.3+u)))
  panel(side,'Screen bar',u-w*.42+(i+.5)*w*.5/bars,.218,z-h/2+.1+bh/2,w*.5/bars*.6,.01,bh,'lit:white' if i%2 else 'led',0)
 for i in range(5):
  a=u+w*.12+i*w*.07;b=a+w*.07
  beam('Screen trend',bw(side,a,.22,z-h*.1+.12*sin(i)),bw(side,b,.22,z-h*.1+.12*sin(i+1)),.012,'lit:white')
 disc(side,'Screen dial',u+w*.33,.218,z+h*.12,min(w,h)*.13,.01,'led')
def skylight(side,u0=-4.6,u1=4.6,depth=1.5,rise=.65):
 # Glazed roof band along the wall head: reads as a taller, daylit hall at a glance.
 import math
 th=math.atan2(rise,depth);L=math.hypot(depth,rise);n=max(2,round((u1-u0)/1.15));w=(u1-u0)/n
 rot=(0,-th,0) if side=='L' else (-th,0,0)
 for i in range(n):
  u=u0+(i+.5)*w
  box('Skylight pane',bw(side,u,depth/2-.1,H+.1+rise/2),(L,w-.07,.04) if side=='L' else (w-.07,L,.04),'skypane',.01,rot)
 for i in range(n+1):
  u=u0+i*w;beam('Skylight rafter',bw(side,u,-.1,H+.1),bw(side,u,depth-.1,H+.1+rise),.045,'hull2')
 beam('Skylight ridge',bw(side,u0,depth-.1,H+.1+rise),bw(side,u1,depth-.1,H+.1+rise),.06,'hull2')
 beam('Skylight ridge glow',bw(side,u0,depth-.06,H+.03+rise),bw(side,u1,depth-.06,H+.03+rise),.02,'led')
def front_edges():
 # The open front edges change silhouette per tier (outside the placement cells, which stop at ±4.5).
 layer('06 • Front edges')
 if lv==1:
  # Leftover stubs of a demolished brick wall at the far ends of both open edges.
  for k in range(4):
   h=.95-k*.2;box('Brick stub',(4.82,3.2-SHR+k*.45,h/2),(.26,.44,h),'brick' if k%2 else 'clay',.03)
   box('Brick stub',(-3.2+SHR-k*.45,-4.82,h/2),(.44,.26,h),'clay' if k%2 else 'brick',.03)
 elif lv==2:
  # Low parapet with a painted cap and a cut front corner, like the 2D standard halls.
  a,b=my(-4.2),5.0+G;c,d=-5.0-G,mx(4.2)
  box('Parapet',(4.83,(a+b)/2,.24),(.24,b-a,.48),panelcolor,.03);box('Parapet cap',(4.83,(a+b)/2,.5),(.3,b-a,.07),trim,.02)
  box('Parapet',((c+d)/2,-4.83,.24),(d-c,.24,.48),panelcolor,.03);box('Parapet cap',((c+d)/2,-4.83,.5),(d-c,.3,.07),trim,.02)
  box('Corner chamfer',(4.62,-4.62,.24),(.3,1.25,.48),panelcolor,.03,(0,0,pi/4));box('Chamfer cap',(4.62,-4.62,.5),(.36,1.3,.07),accent,.02,(0,0,pi/4))
 else:
  # Glass balustrade on lit posts.
  for a in [k*1.15 for k in range(-4,5)]:
   tube('Rail post',(4.85,my(a),.3),.045,.6,'hull2');tube('Rail post',(mx(a),-4.85,.3),.045,.6,'hull2')
  ya,yb=my(-4.7),my(4.7);xa,xb=mx(-4.7),mx(4.7)
  box('Balustrade glass',(4.85,(ya+yb)/2,.3),(.03,yb-ya,.52),'window',.005);box('Balustrade glass',((xa+xb)/2,-4.85,.3),(xb-xa,.03,.52),'window',.005)
  box('Top rail',(4.85,(ya+yb)/2,.6),(.07,yb-ya,.05),'led',.01);box('Top rail',((xa+xb)/2,-4.85,.6),(xb-xa,.07,.05),'led',.01)
def holo(side,u,z,w,h,v=.34,bars=6,c='led'):
 # Floating hologram screen on a slim wall emitter.
 panel(side,'Holo emitter',u,.16,z-h/2-.1,w*.7,.18,.08,'hull2',.03)
 panel(side,'Hologram',u,v,z,w,.012,h,'holo',0)
 for dz in (-h/2,h/2):panel(side,'Holo edge',u,v+.01,z+dz,w,.015,.02,c,0)
 for i in range(bars):
  bh=(h-.2)*(.3+.6*abs(sin(i*1.7+u)))
  panel(side,'Holo bar',u-w/2+(i+.5)*w/bars,v+.012,z-h/2+.1+bh/2,w/bars*.5,.01,bh,c if i%3 else 'violet',0)
def projector(x,y,s=1):
 # Floor projector with a cat-paw hologram turning above it (stands only on cells the grid keeps closed).
 tube('Holo pedestal',(x,y,.24*s),.3*s,.48*s,'hull',b=.08);tube('Pedestal glow',(x,y,.49*s),.24*s,.03,'led')
 tube('Holo beam',(x,y,1.05*s),.34*s,1.1*s,'holo',(pi,0,0),t='cone')
 r=(pi/2,0,pi/4);ax=Vector((.7071,.7071,0))
 c=Vector((x,y,1.75*s))
 tube('Paw pad',c,.26*s,.02,'violet',r)
 for a,b in ((-.24,.28),(-.08,.4),(.08,.4),(.24,.28)):tube('Paw toe',c+ax*(a*s)+Vector((0,0,b*s)),.085*s,.02,'led',r)
def monorail(side,u0,u1,v=1.05,z=None,pods=4):
 # Overhead parcel rail along the wall head: trays glide above the floor, never on it.
 z=z or H-1.15
 beam('Monorail',bw(side,u0,v,z),bw(side,u1,v,z),.07,'hull2')
 panel(side,'Rail glow',(u0+u1)/2,v,z-.075,abs(u1-u0),.04,.02,'led',.004)
 n=max(1,int(abs(u1-u0)/1.6))
 for i in range(n+1):
  u=u0+(u1-u0)*i/n;beam('Rail hanger',bw(side,u,.1,z+.38),bw(side,u,v,z+.03),.022,'steel')
 for i in range(pods):
  u=u0+(u1-u0)*(i+.5)/pods
  beam('Pod arm',bw(side,u,v,z-.04),bw(side,u,v,z-.5),.03,'hull2')
  panel(side,'Pod tray',u,v,z-.55,.66,.66,.08,'hull',.035)
  panel(side,'Pod glow',u,v,z-.6,.5,.5,.02,'violet',.005)
  x,y,_=bw(side,u,v,0);parcel(x,y,z-.52,.46,['kraft','coral','paper','mint'][i%4])

# ───────────────────────── shared dressing ─────────────────────────
def curtains(side,u,z0,z1,w,c=None):
 # Indoor window dressing: everything hangs flat against the wall, nothing juts into the room.
 # Brass rod, a box-pleated striped valance and two full gathered drapes held by tie-backs.
 c=c or accent
 top=z1+.46
 panel(side,'Curtain rod',u,.32,top+.03,w+1.0,.07,.07,'brass',.035)
 for du in (-1,1):disc(side,'Rod finial',u+du*(w/2+.54),.32,top+.03,.09,.14,'brass')
 n=max(7,int(w/.42)|1)
 for i in range(n):
  a=u+w*((i+.5)/n-.5);col=c if i%2==0 else 'white'
  panel(side,'Valance pleat',a,.33+.03*(i%2),top-.24,w/n+.02,.09,.46,col,.06)
 panel(side,'Valance band',u,.4,top-.03,w+.1,.04,.08,'brass',.02)
 for du in (-1,1):
  edge=u+du*(w/2+.12)
  h=top-.12-(z0-.4)
  for k in range(5):
   fu=edge+du*(k*.13-.26)
   panel(side,'Drape fold',fu,.27+.05*(k%2),z0-.4+h/2,.17,.12,h,c if k<4 else 'cream',.08)
  panel(side,'Tie-back',edge+du*.02,.4,(z0+z1)/2-.15,.72,.06,.11,'brass',.04)
def welcome_sign(side,u,z,w=1.9):
 # Lit sign over the inside of the entrance, flush on the wall: paw badge plus "text" bars.
 panel(side,'Sign board',u,.1,z,w,.12,.58,'edging',.2)
 panel(side,'Sign face',u,.18,z,w-.18,.04,.42,'lit:FFE9B0',.16)
 pu=u-w/2+.36
 disc(side,'Sign badge',pu,.21,z,.17,.03,accent)
 for a,b,r in [(-.07,.05,.035),(0,.075,.035),(.07,.05,.035),(0,-.03,.06)]:disc(side,'Sign paw',pu+a,.235,z+b,r,.02,'white')
 for k,ww in enumerate((.9,.62)):panel(side,'Sign text',pu+.3+ww/2,.22,z+.08-k*.17,ww,.02,.09,trim,.04)
 for du in (-1,1):
  panel(side,'Sconce arm',u+du*(w/2+.26),.2,z+.06,.07,.3,.07,'brass',.03)
  tube('Sconce bulb',bw(side,u+du*(w/2+.26),.36,z-.05),.1,.16,'glow',b=.04)
def parcel(x,y,z,s=.72,hue='kraft'):
 box('Shipping carton',(x,y,z+s*.43),(s,s*.88,s*.86),hue,.046)
 box('Tape',(x,y,z+s*.435),(s*.192,s*.888,s*.87),'paper',.008)
 box('Thermal label',(x+s*.506,y-s*.16,z+s*.45),(.013,s*.4,s*.245),'label',.008)
 box('Code',(x+s*.518,y-s*.16,z+s*.458),(.012,s*.214,s*.058),'ink',.004)
def crate(x,y,z=0,s=.8):
 box('Timber crate',(x,y,z+s/2),(s,s,s),'wood',.02)
 for k in (-1,1):
  box('Crate slat',(x+s*.505,y,z+s/2+k*s*.28),(.02,s*.96,s*.14),'oak',.005)
  box('Crate slat',(x,y-s*.505,z+s/2+k*s*.28),(s*.96,.02,s*.14),'oak',.005)
 box('Crate brace',(x+s*.51,y,z+s/2),(.02,s*.14,s*.9),'oak',.005,(pi/4,0,0))
def pallet(x,y,z=0,s=1.1):
 for k in (-1,0,1):box('Pallet block',(x,y+k*s*.42,z+.06),(s,.13,.12),'oak',.01)
 for k in range(5):box('Pallet board',(x+(k-2)*s*.22,y,z+.15),(s*.17,s,.04),'wood',.008)
def barrel(x,y,c='rust',h=1.0):
 tube('Drum',(x,y,h/2),.32,h,c,b=.03)
 for z in (.2*h,.8*h):tube('Drum hoop',(x,y,z),.335,.05,'ink',b=.01)
 tube('Bung',(x+.12,y-.1,h+.01),.05,.03,'ink')
def bucket(x,y):
 tube('Bucket',(x,y,.2),.2,.4,'azure',b=.02,t='pot');tube('Water',(x,y,.36),.16,.02,'sky')
def broom(side,u):
 a=bw(side,u,.25,.05);b=bw(side,u+.25,.22,1.55)
 beam('Broom stick',a,b,.022,'oak');box('Broom head',(a[0],a[1],.12),(.34,.34,.18),'sand',.04)
def bulb(x,y,drop=None):
 # Tier-1 light: a caged bulb on a bent conduit bracket, fixed to the nearer wall (no ceiling to hang from).
 side,u=('L',y) if x+4.85<4.85-y else ('R',x)
 u=max(-4.2,min(4.2,u));z=H-.5
 beam('Bracket',bw(side,u,.12,z),bw(side,u,.72,z),.028,'slate')
 tube('Bracket plate',bw(side,u,.1,z),.08,.05,'steel',(0,pi/2,0) if side=='L' else (pi/2,0,0))
 tube('Cord',bw(side,u,.72,z-.2),.012,.4,'ink')
 tube('Socket',bw(side,u,.72,z-.45),.05,.12,'ink')
 pill('Bare bulb',bw(side,u,.72,z-.6),(.18,.18,.22),'glow')
 for k in range(4):
  a=k*pi/2;beam('Cage wire',bw(side,u+.1*cos(a),.72+.1*sin(a),z-.5),bw(side,u+.1*cos(a),.72+.1*sin(a),z-.72),.008,'ink')
def sprout(x,y,z=0,s=1):
 tube('Clay planter',(x,y,z+.32*s),.407*s,.64*s,'white',b=.05,t='pot')
 tube('Glazed rim',(x,y,z+.59*s),.435*s,.13*s,('rose' if theme=='cat_lounge' else accent) if lv<3 else 'led',b=.04)
 tube('Loam',(x,y,z+.65*s),.374*s,.035*s,'bark')
 for i in range(7):
  a=i*2*pi/7;d=.26 if i%2 else .17
  pill('Rubber leaf',(x+cos(a)*d*s,y+sin(a)*d*s,z+(1.041+(.21 if i%2 else 0))*s),(.27*s,.39*s,(1.14 if i%2 else .894)*s),['tip','forest','leaf'][i%3],(0,.63 if i%2 else .28,a))
def paw(side,u,z,size=1):
 disc(side,'Medallion',u,.28,z,1.04*size,.27,trim if lv<3 else 'hull2')
 disc(side,'Gilded edge',u,.439,z,.917*size,.08,'gold' if lv<3 else 'led')
 disc(side,'Lacquer badge',u,.498,z,.84*size,.061,accent)
 for a,b,r in [(-.46,.185,.14),(-.168,.405,.164),(.168,.405,.164),(.46,.185,.14),(-.164,-.232,.224),(.164,-.232,.224),(0,-.11,.25)]:
  disc(side,'Paw',u+a*size,.556+.047*(b+.44)+.016*a,z+b*size,r*size,.06,'white')
def lamp(x,y,z,c):
 if lv==1:return bulb(x,y,min(z,H-.75))
 if lv==3:
  tube('Orb ring',(x,y,z),.4,.06,'hull',b=.02);pill('Floating orb',(x,y,z-.12),(.42,.42,.3),'glow')
  tube('Orb halo',(x,y,z+.05),.3,.02,'lit:'+c);return
 top=H-.46
 beam('Lamp arm',(-4.70,y,top) if abs(x)>abs(y) else (x,4.70,top),(x,y,top),.042,'ink')
 tube('Drop cable',(x,y,(top+z)/2),.031,top-z,'ink')
 tube('Pendant top',(x,y,z+.11),.14,.18,'brass')
 tube('Enamel pendant',(x,y,z-.063),.387,.306,c,b=.035,t='cone')
 pill('Warm lamp',(x,y,z-.23),(.48,.48,.268),'glow')
def rack(side,u,w=3.05,n=3,mode='box',top=3.44):
 up=trim if trim!='white' else 'slate'
 if lv==1:up='oak'
 if lv==3:up='hull2'
 for q in [-1,1]:
  for v in [.4,1.42]:panel(side,'Rack upright',u+q*(w/2-.1),v,top/2,.137,.148,top,up)
 for j in range(n+1):
  z=.25+j*(top-.36)/n
  panel(side,'Shelf beam',u,.91,z,w,1.23,.124,('wood' if lv==1 else accent if lv==2 else 'hull') if mode!='tool' else 'ink',.04)
  if lv==3:panel(side,'Shelf glow',u,1.53,z,w,.02,.04,'led',.005)
  if j<n:
   for k in range(3):
    x,y,_=bw(side,u+(k-1)*w*.298,.967,0)
    if mode=='ice':
     panel(side,'Chilled tote',u+(k-1)*w*.298,.93,z+.367,w*.26,.88,.58,'ice',.047)
     panel(side,'Blue lid',u+(k-1)*w*.298,.93,z+.667,w*.26+.04,.93,.116,'azure',.045)
     panel(side,'Seal',u+(k-1)*w*.298,1.378,z+.377,.31,.032,.154,'blue',.02)
    elif mode=='tool':
     tube('Parts bin',(x,y,z+.395),.274,.65,['peach','azure','milk'][k]);tube('Lid',(x,y,z+.724),.28,.08,'ink')
    elif mode=='cup':
     if lv==1 and (j+k)%2:continue
     tube('Canister',(x,y,z+.36),.216,.58,['white','jade','paper'][(j+k)%3]);tube('Stopper',(x,y,z+.65),.22,.1,'honey')
    elif lv>1 or (j+k)%2==0:parcel(x,y,z+.064,min(w*.245,.775),['kraft','wood','shell','coral' if lv>1 else 'wood'][(k+2*j)%4])
def door(side,u,w=2.36,roll=False,h=3.58):
 h=min(h,H-.55)
 panel(side,'Entry shadow',u,.25,h/2,w+.39,.31,h,'edging',.08)
 panel(side,'Threshold',u,.48,.048,w+.48,.99,.095,'steel',.034)
 if not roll and lv==3:
  # Sliding hatch: thick rounded frame, two dark leaves split by a light seam, hologram sign above.
  dh=h-.17
  panel(side,'Hatch frame',u,.32,h/2,w+.5,.4,h+.1,'void',.16)
  panel(side,'Hatch trim',u,.36,h/2,w+.12,.4,h-.1,'hull2',.08)
  for k in (-1,1):
   panel(side,'Hatch leaf',u+k*(w/4+.01),.5,dh/2+.06,w/2-.04,.2,dh,'hull2',.05)
   panel(side,'Leaf window',u+k*(w/4+.01),.61,dh*.68,w/2-.4,.02,dh*.3,'holo',.01)
   panel(side,'Leaf glow',u+k*(w/2-.08),.61,dh/2+.06,.04,.02,dh-.3,'lit:'+accent,.005)
  panel(side,'Hatch seam',u,.61,dh/2+.06,.05,.03,dh-.2,'led',.005)
  panel(side,'Hatch lintel glow',u,.53,h+.02,w+.3,.04,.05,'led',.008)
  panel(side,'Door holo',u,.6,h+.45,w*.55,.015,.42,'holo',0)
  return
 if not roll:
  dh=h-.17
  if lv==1:
   # Plain timber leaf with a small pane.
   panel(side,'Timber door',u,.47,dh/2+.06,w*.8,.19,dh,'cedar',.05)
   for k in (-1,0,1):panel(side,'Door plank',u+k*w*.26,.58,dh/2+.06,.03,.04,dh-.1,'bark',.005)
   panel(side,'Door pane',u,.6,dh*.72,w*.36,.06,dh*.22,'glass',.02)
   pill('Knob',bw(side,u+w*.32,.62,1.2),(.16,.16,.16),'brass')
  else:
   panel(side,'Front door',u,.47,dh/2+.06,w,.19,dh,trim,.06)
   panel(side,'Stile',u,.63,dh*.62,w*.81,.14,dh*.56,'milk',.048)
   panel(side,'Daylight',u,.73,dh*.62,w*.70,.08,dh*.5,'glass',.03)
   panel(side,'Bar',u,.79,dh*.71,w*.71,.094,.085,'white')
   panel(side,'Mullion',u,.79,dh*.62,.086,.09,dh*.52,'white')
   pill('Knob',bw(side,u+w*.425,.792,1.3),(.205,.205,.205),'gold')
   panel(side,'Kick',u,.58,.53,w*.8,.1,.49,accent)
   if lv==3:panel(side,'Door LED',u,.6,dh+.12,w+.2,.05,.05,'led',.01)
 else:
  slats=int((h-.4)/.269)
  for i in range(slats):
   panel(side,'Shutter',u,.564,.235+i*.269,w,.18,.256,('rust' if i%3==0 else 'steel') if lv==1 else ('aluminium' if i%2 else 'A9C3CB') if lv==2 else ('hull' if i%2 else 'hull2'),.035)
   if lv==3 and i%3==1:panel(side,'Shutter glow',u,.66,.235+i*.269,w-.1,.02,.04,'led',.005)
  for dx in [-1,1]:
   panel(side,'Rail',u+dx*w/2,.68,h/2-.1,.162,.2,h-.22,trim if lv<3 else 'hull2')
   panel(side,'Bumper',u+dx*w/2,.78,.512,.29,.228,1.02,'brass' if lv>1 else 'gold')
   for iz in range(2):panel(side,'Warning band',u+dx*w/2,.905,.32+iz*.443,.3,.03,.14,'edging',.01)
  panel(side,'Rubber threshold',u,.725,.18,w,.15,.146,'ink')
  if lv>1:
   for dx in [-1,0,1]:panel(side,'Shutter slit',u+w*.257*dx,.69,h*.57,w*.217,.18,.293,'bay',.077)
  panel(side,'Header',u,.55,h,w+.56,.6,.45,trim if lv<3 else 'hull2',.085 if lv<3 else .16)
  for i in range(3):disc(side,'Lane light',u+(i-1)*.278,.901,h,.09,.08,('electric' if i==2 else 'slate') if lv>1 else 'sand' if i==1 else 'slate',)
  if lv==3:panel(side,'Header LED',u,.86,h-.25,w+.4,.04,.05,'led',.01)
def floorline(x,y,w,d,c='white'):box('Painted line',(x,y,.015),(w,d,.02),c,.006)
def barrier(x,y,h=1.03):
 if lv==3:
  tube('Bollard',(x,y,h/2),.11,h,'hull',b=.05);tube('Bollard ring',(x,y,h*.72),.115,.06,'led',b=.01)
  pill('Bollard cap',(x,y,h),(.2,.2,.1),'lit:'+accent);return
 tube('Safety post',(x,y,h/2+.034),.105,h,'gold' if lv>1 else 'orange');tube('Safety foot',(x,y,.082),.215,.165,'ink');tube('Pipe cap',(x,y,h+.02),.113,.115,'ink')
 for i in range(2):tube('Warning band',(x,y,.364+i*.336),.108,.114,'ink')
def badge(u):
 s='L'
 panel(s,'Badge reader',u,.39,1.78,.58,.35,.97,'edging',.068)
 panel(s,'Status panel',u,.586,1.91,.421,.06,.43,'electric' if lv==3 else 'gold',.025)
 for i in range(3):disc(s,'Key',u+(i-1)*.136,.595,1.49,.041,.068,'white')
def hardware(badge_u=3.4):
 layer('04 • Tier-specific equipment')
 if lv>=2:
  badge(badge_u)
  for x in [-3.23,3.23]:
   for y in [-3.23,3.23]:
    floorline(x,y,.08,.71,'milk' if lv==2 else 'electric')
    floorline(x-.315*(1 if x>0 else -1),y+.31*(1 if y>0 else -1),.69,.08,'milk' if lv==2 else 'electric')
 if lv==3:
  for side in ['R','L']:
   for k in [-3,-2,-1,1,2,3]:panel(side,'Air vent',k,.2,H-.03,.73,.092,.079,'edging')
  # Glowing inlay just inside the front edges: the floor reads as one bright, open plate.
  for j in range(-4,5):
   floorline(j+.0,-4.82,.62,.05,'electric');floorline(4.82,j+.0,.05,.62,'electric')

# ───────────────────────── rooms ─────────────────────────
def shop():
 door('L',-2.999,T(1.9,2.39,2.9),h=T(3.0,3.58,3.9))
 if lv==2:welcome_sign('L',-2.999,4.02)
 paw('L',.955,T(2.55,3.013,3.1),T(.7,.925,.95))
 panel('L','Coir mat',-3,1.75,.055,2.63,1.52,.077,accent if lv>1 else 'dirt',.038)
 if lv>1:
  for i in range(7):panel('L','Mat rib',-3+(i-3)*.286,1.75,.099,.09,1.21,.025,'milk',.009)
 if lv==1:
  window('R',2.1,1.55,2.75,1.7,'board',2)
  brickwork('R',-2.6,1.1,6,5);brickwork('L',3.4,.4,4,4)
  crate(-4.1,3.9,0,.8);crate(-4.1,3.05,0,.72);crate(-4.05,3.5,.78,.6)
  pallet(-2.8,4.12)
  broom('R',4.15);bucket(4.3,4.2)
  # A trestle table stands in for the counter that the player buys.
  panel('R','Notice board',-1.0,.16,2.15,1.25,.06,.9,'oak',.02)
  for k in range(3):panel('R','Paper note',-1.3+k*.32,.2,2.2-.12*(k%2),.24,.02,.3,['label','paper','shell'][k],.004)
  bulb(-1.2,1.6,2.75);bulb(1.6,-1.0,2.75)
 elif lv==2:
  window('R',2.037,1.6,3.15,3.46,'milk',3)
  curtains('R',2.037,1.6,3.15,3.46)
  sprout(3.896,3.897,0,.854)
  for i in range(2):parcel(-4.042,3.76-i*.817,0,.883,['kraft','wood'][i])
  parcel(-4.05,3.59,.76,.632,'paper')
  lamp(-3.69,-1.42,3.86,'orange');lamp(-1.172,3.62,3.74,accent)
  lockers(-2.728,3)
 else:
  # Parcel boutique: storefront glass onto a showroom wing, a high window band, pickup lockers
  # hung on the wall and an overhead parcel rail. The floor along both walls stays open.
  glass_wall('R',-.7,4.55)
  clerestory('L',-1.3,4.55)
  lockers(-2.75,3,rows=3)
  monorail('R',-4.4,4.5)
  projector(-4.0,3.0,.95)
  screen('R',-2.75,4.55,2.7,.95)
  annex_floor('R','terrazzo')
  for i,x in enumerate([-3.6,-2.1,-.6,.9,2.4]):
   for d0 in (.7,1.9,3.1):
    d1=d0+1.0
    h=annex_box('R','Showroom shelf',x,d0,d1,.5,2.6,'hull2')
    if h:
     for k in range(3):
      z=.35+k*.78
      if z+.5<cap(d1):
       for q in (0,1):
        v=-.24-(d0+.27+q*.46)
        box('Shelf parcel',bw('R',x+.29,v,z+.22),(.12,.36,.34),['coral','mint','paper','azure','gold'][(i+k+q)%5],.02)
  for d in (1.2,2.4,3.6):
   for x in (-2.85,-1.35,.15,1.65):
    if x+.1<4.7-d:floorline(*bw('R',x,-.24-d,0)[:2],.06,.5,'peach')
def lockers(u,cols,rows=2):
 h=rows*.6
 panel('R','Slot display',u,.493,2.88,cols*.84+.12,.618,h+.2,trim,.087)
 if lv==3:panel('R','Locker glow',u,.81,2.88-h/2-.12,cols*.84,.03,.04,'led',.005)
 for i in range(cols):
  for j in range(rows):
   z=2.88+(j-(rows-1)/2)*.6
   panel('R','Locker',u+(i-(cols-1)/2)*.814,.846,z,.753,.176,.539,['milk','mint','paper'][(i+j)%3] if lv<3 else ['hull','hull2'][(i+j)%2],.05 if lv<3 else .09)
   panel('R','Locker pull',u+(i-(cols-1)/2)*.814,.946,z+.04,.238,.056,.051,'ink' if lv<3 else 'led')
def sorting():
 door('L',-3.46,1.934,h=T(3.0,3.58,3.9))
 # Bench, scanning cats and rack upgrade are dynamic Phaser sprites on this wall.
 if lv==1:
  panel('L','Chalk board',.975,.214,2.75,2.4,.1,.95,'forest',.04)
  panel('L','Board frame',.975,.17,2.75,2.55,.06,1.1,'oak',.02)
  for i in range(4):panel('L','Chalk tally',.3+i*.42,.27,2.75,.05,.02,.45,'white',.005)
 elif lv==3:screen('L',.975,3.85,3.1,.95)
 else:
  panel('L','Sort status',.975,.214,3.719,3.166,.177,.764,trim,.082)
  for i in range(5):
   panel('L','Lane',-.095+i*.535,.333,3.718,.412,.095,.365,['milk','cream',accent,'electric','electric'][i],.034)
 if lv==3:
  # The rack is built into a lit niche so the strip of floor in front of the wall stays usable.
  recess('R',-2.55,.85,0,4.15,1.5)
  with inwall(1.45):rack('R',-.85,3.9,4,top=3.85)
 else:rack('R',-.85,T(3.0,3.72,3.9),T(2,3,4),top=T(2.6,3.44,4.1))
 if lv==1:
  window('R',3.0,1.6,2.7,1.3,'board',2)
  brickwork('R',2.8,.35,4,4);brickwork('L',-1.6,1.4,3,3)
  for j in range(2):crate(-3.95,3.95,j*.74,.74)
  crate(3.9,4.1,0,.7);pallet(1.9,4.12);broom('L',3.0)
  bulb(-1.5,.6,2.75);bulb(1.9,1.0,2.75)
  weathering(0)
 elif lv==2:
  window('R',2.96,1.85,3.55,2.054,'milk',2)
  for j in range(3):parcel(-3.87,3.98,j*.722,.84,['paper','kraft','wood'][j])
  for j in range(2):parcel(3.98,4.024,j*.681,.787,['kraft','shell'][j])
  lamp(-2.98,2.737,3.98,accent)
 else:
  # Automated sort hall: glass on both walls onto a bulk-rack wing and the sort lines,
  # an overhead parcel rail, and the rack set into the wall.
  recess('R',1.25,3.25,0,4.15,1.45)
  with inwall(1.4):rack('R',2.25,1.9,4,top=3.85)
  glass_wall('L',-1.7,2.35,z1=3.05)
  monorail('R',-4.4,4.5)
  annex_floor('R','polish',clip=True)
  for x in [-1.4,.2,1.8,3.4]:
   for d0 in (1.6,2.6,3.6):
    h=annex_box('R','Bulk rack',x,d0,d0+.92,.55,3.4,'hull2')
    if h:
     for z in (.5,1.3,2.1,2.9):
      if z+.5<cap(d0+.92):annex_box('R','Rack tote',x,d0+.05,d0+.87,.62,.34,['jade','paper','coral','azure'][int(z+x)%4],z,.02)
  annex_box('R','Belt frame',2.27,.5,1.25,2.45,.82,'steel')
  for k in range(3):annex_box('R','Belt parcel',1.45+k*.85,.62,1.12,.5,.42,['kraft','paper','wood'][k],.82,.02)
  annex_floor('L','polish',440)
  for i,u in enumerate([.9,2.5,4.1,5.7]):
   annex_box('L','Sort belt',u,.7,4.4,.75,.78,'steel')
   annex_box('L','Belt skin',u,.7,4.4,.62,.05,'ink',.78,.01)
   for k in range(3):annex_box('L','Line parcel',u,1.0+k*1.1,1.5+k*1.1,.45,.4,['kraft','paper','coral'][(i+k)%3],.83,.02)
   for q in (-1,1):annex_box('L','Scanner post',u+q*.48,2.0,2.2,.1,1.9,'hull2')
   annex_box('L','Scanner bar',u,2.0,2.2,1.06,.12,'lit:'+accent,1.8,.02)
 if lv>1:
  u=-.85
  panel('R','Track fascia',u,1.501 if lv==2 else .2,T(0,3.34,3.95),T(0,3.42,3.62),.175,.136,'electric' if lv==3 else 'gold')
def dispatch():
 door('R',.782,5.38,True,h=T(3.2,3.58,3.9))
 paw('L',-2.39,T(2.45,2.958,3.1),T(.7,.833,.86))
 for x,y,s,hue in [(-3.773,3.65,1.023,'kraft'),(-3.655,2.38,.988,'wood'),(-2.638,3.67,1,'honey'),(-3.732,-3.38,.927,'paper')]:
  if lv==1 and hue in ('honey','paper'):crate(x,y,0,.85)
  else:parcel(x,y,0,s,hue)
 if lv>1:parcel(-3.81,3.598,.884,.91,'wood');parcel(-3.655,2.38,.856,.702,'paper')
 for x in [-1.968,3.6]:
  barrier(x,3.416)
  for j in range(5):floorline(x,2.612-j*.754,.107,.467,'white' if lv>1 else 'sand')
 if lv==1:
  window('L',1.0,1.6,2.7,1.3,'board',2)
  brickwork('L',-.6,.4,4,4);brickwork('R',-3.3,1.6,3,3)
  tube('Old tire',(-4.2,-1.6,.18),.42,.34,'tire',b=.06);tube('Old tire',(-4.2,-1.6,.5),.42,.3,'tire',b=.06)
  pallet(-4.05,.4);pallet(-4.05,.4,.2)
  weathering(7,lambda x,y:x>-3.2 and y<2.6)
  bulb(-1.0,.0,2.75)
 elif lv==2:
  window('L',.96,1.95,3.6,2.329,'milk',3)
  lamp(-3.361,3.286,4.02,'gold')
  for i in range(5):panel('R','Lane display',-2.884,.386,2+i*.198,.7,.08,.113,'electric' if i<3 else 'ink')
 else:
  glass_wall('L',-1.25,3.2)
  clerestory('R',-4.55,-2.15);clerestory('L',-4.4,-3.35)
  monorail('L',-1.2,4.5)
  screen('R',-3.45,3.2,1.9,1.3)
  for i in range(3):barrier(-3.64,-2+i*1.04)
  # Fleet yard behind the glass: marked bays with parked vans and pallet stacks.
  annex_floor('L','aluminium')
  for i,u in enumerate([.6,2.7,4.8,6.9,9.0]):
   for d in (1.0,2.4,3.8):
    x,y,_=bw('L',u-.95,-.24-d-.6,0)
    if u-.95-.04>-4.7+d+1.25:floorline(x,y,1.25,.07,'gold')
   d0=1.15;van(u,d0,['white','azure','coral','white','mint'][i])
   annex_box('L','Yard pallet',u,3.3,4.1,.9,.55,'wood')
   annex_box('L','Yard load',u,3.36,4.04,.75,.95,'kraft',.15)
def van(u,d0,c):
 # Parked delivery van seen from behind the dispatch glass (nose toward the wall).
 annex_box('L','Van body',u,d0+.55,d0+2.3,1.05,1.55,c,.08,.12)
 annex_box('L','Van cab',u,d0,d0+.6,1.0,1.05,c,.08,.1)
 annex_box('L','Windscreen',u,d0+.02,d0+.3,.86,.42,'glass',.62,.04)
 for dd in (d0+.35,d0+1.9):
  for du in (-.5,.5):annex_box('L','Van wheel',u+du,dd-.17,dd+.17,.14,.34,'tire',0,.05)
def construction():
 for s in ['L','R']:
  for i in range(5):
   k=(i-2)*2.19
   panel(s,'Timber stud',k,.075,2.131,.21,.209,4.247,'oak')
   panel(s,'Metal anchor',k,.075,.282,.282,.278,.57,'steel')
  for j in range(3):panel(s,'Lumber',0,.057,.208+j*1.987,9.39,.19,.219,'wood')
  for i in range(3):
   for j in range(5-i):
    panel(s,'Brickwork',(-3.72 if s=='L' else -.739)+.93*j+i*.239,.251,.271+i*.405,.901,.36,.384,'red' if (i+j)%2 else 'coral',.031)
  for i in [-1,1]:
   k=(-2.86 if s=='L' else 2.86)+i*1.18
   panel(s,'Scaffold',k,1.134,1.821,.113,.114,3.621,'steel')
  for j in range(2):panel(s,'Workbench',(-2.86 if s=='L' else 2.86),.767,.286+j*2.12,2.866,1.018,.132,'oak')
 for x,y in [(4,3.4),(-3.75,-3.19),(-2.41,3.96)]:barrier(x,y)
 for j in range(3):parcel(-3.951,3.76,.775*j,.903,'wood')
 for y in [-1.8,1.3]:
  box('Construction barricade',(4.447,y,.593),(.14,2.343,.363),'gold')
  for j in range(5):box('Angled stripe',(4.531,y+(j-2)*.469,.591),(.071,.237,.373),'ink',.01,(0.294,0,0))
  for j in [-1,1]:box('Foot',(4.456,y+j*.832,.227),(.209,.211,.5),'steel')
def cafe():
 if lv==1:
  window('L',-1.8,2.0,3.0,1.7,'board',2,kind='trees')
  brickwork('L',.7,1.1,4,4)
 elif lv==2:
  window('L',-1.8,1.95,3.65,3.72,'milk',3,kind='trees')
  curtains('L',-1.8,1.95,3.65,3.72)
 else:
  glass_wall('L',-4.45,1.2)
  clerestory('R',-4.5,1.55)
  screen('R',2.75,3.05,1.4,.9,bars=4)
 rack('R',T(-.2,-.56,-.56),T(3.0,3.9,3.9),T(2,3,3),'cup',top=T(2.7,3.44,3.6))
 sprout(-3.8,3.86,0,T(1.0,1.623,1.75))
 seats=T(1,3,3)
 for n in range(seats):
  x=-3.622;y=-3.189+1.308*n
  box('Velvet seat',(x,y,.37),(1.502,1.289,.585),'berry' if lv>1 else 'slate',.175)
  box('Velour cushion',(x+.109,y,.754),(1.404,1.267,.367),'pink' if lv>1 else 'aluminium',.17)
  box('Velvet back',(x-.678,y,1.118),(.445,1.29,1.317),'rose' if lv>1 else 'steel',.194)
  pill('Bouclé pillow',(x-.338,y,1.147),(.552,.894,.72),['gold','mint','milk'][n],(0,-.31,0))
 for y in [-3.869,-3.189+.654+(seats-1)*1.308]:box('Armrest',(-3.66,y,.641),(1.612,.244,1.034),'rose' if lv>1 else 'steel',.115)
 # espresso bar
 bw_=T(3.2,4.808,5.2)
 panel('R','Bar',.256,1.289,.624,bw_,1.376,1.223,trim,.107)
 if lv>1:
  for i in range(17 if lv==2 else 19):panel('R','Fluting',.252+(i-(8 if lv==2 else 9))*.269,1.996,.61,.139,.082,.878,accent if lv==2 else ('led' if i%2 else 'hull'),.026)
 else:
  for i in range(5):panel('R','Bar plank',.256+(i-2)*.62,1.99,.61,.03,.04,1.1,'bark',.005)
 panel('R','Counter',.256,1.289,1.287,bw_+.27,1.64,.181,T('oak','honey','hull'),.079)
 for n in range(lv):
  x=-1.227+n*1.34
  tube('Saucer',(x,3.232,1.416),.287,.053,'white');tube('Mug',(x,3.232,1.612),.177,.366,'white');tube('Latte',(x,3.232,1.803),.14,.018,'cedar')
  pill('Foam',(x,3.223,1.819),(.148,.157,.024),'milk')
 if lv==1:
  box('Coffee machine',(.9,3.2,1.75),(.6,.5,.75),'steel',.06);tube('Carafe',(.9,2.92,1.55),.12,.3,'glass')
  bulb(-.8,.4,2.8);bulb(1.6,-1.4,2.8)
 else:
  for x in [-.837,1.172]:lamp(x,2.855,T(0,3.746,4.25),accent)
  paw('R',3.226,2.97,.864);sprout(3.847,3.691,0,1.422)
  tube('Rug border',(.018,-.91,.043),2.005,.066,accent)
  tube('Round rug',(.018,-.91,.084),1.893,.051,'shell')
 if lv==3:
  for n in range(8):
   a=n*pi/4;box('Rug stitches',(.018+1.703*cos(a),-.91+1.703*sin(a),.114),(.119,.376,.015),'honey',.005,(0,0,a))
  # Garden terrace behind the glass wall: lawn, trees and bistro tables under string lights.
  annex_floor('L','grass',480)
  for i in range(14):
   d=rand.uniform(1.0,4.2);u=rand.uniform(-2.2,6.6)+d
   h=cap(d+.4)
   if h<.9:continue
   tube('Terrace trunk',bw('L',u,-.24-d,0)[:2]+(min(h,2.6)*.35,),.07,min(h,2.6)*.7,'bark')
   pill('Terrace crown',bw('L',u,-.24-d,min(h,2.6)*.72),(1.1,1.1,1.0),['leaf','tip','forest','moss'][i%4])
  for i in range(6):
   d=1.35+(i%2)*1.1;u=-2.8+i*1.35+d
   tube('Bistro table',bw('L',u,-.24-d,.38)[:2]+(.38,),.36,.06,'white');tube('Bistro leg',bw('L',u,-.24-d,0)[:2]+(.18,),.05,.36,'ink')
   for q in (-1,1):tube('Bistro stool',bw('L',u+q*.5,-.24-d,0)[:2]+(.14,),.17,.28,'gold')
  for i in range(16):pill('String light',bw('L',-4.0+i*.62+1.1,-.24-1.1,min(cap(1.1),3.0)-.15*sin(i*.8)),(.11,.11,.13),'glow')
def locker(side,u,kind):
 ht=3.162 if lv>1 else 2.4
 panel(side,'Utility cabinet',u,.89,ht/2,1.54,1.392,ht,('ice' if kind=='freezer' else trim) if lv<3 else 'hull',.128 if lv<3 else .2)
 panel(side,'Gasket',u,1.602,ht*.54,1.351,.124,ht*.775,'edging',.082)
 panel(side,'Infill',u,1.689,ht*.54,1.215,.105,ht*.725,('glass' if kind=='freezer' else 'bay') if lv<3 else ('holo' if kind=='freezer' else 'void'),.058)
 for i in range(3):
  panel(side,'Radiator grille',u,1.614,.154+.098*i,1.095,.076,.051,'slate',.019)
 if kind=='freezer':
  for j in range(3 if lv>1 else 2):
   panel(side,'Frosted shelf',u,1.749,.89+.608*j,1.15,.043,.082,'white')
   for k in [-1,0,1]:panel(side,'Bottle',u+.322*k,1.75,1.138+.608*j,.199,.074,.331,'sky' if k==0 else 'ice')
  panel(side,'Door handle',u+.593,1.806,ht*.54,.071,.187,.83,trim)
 else:
  for j in range(4 if lv>1 else 3):
   panel(side,'Rack module',u,1.784,.982+.46*j,.924,.13,.31,'night',.048)
   for k in range(3):disc(side,'Pilot light',u-.302+k*.16,1.86,.984+.46*j,.039,.038,('electric' if k!=2 else 'gold') if lv>1 else ('sand' if k==0 else 'slate'))
 panel(side,'Status lamp',u,1.59,ht-.16,.719,.081,.079,('electric' if lv>1 else 'sand') if lv<3 else 'led')
 if lv==3:panel(side,'Cabinet glow',u,1.62,.06,1.3,.03,.04,'violet',.005)
def cold():
 door('L',-3.262,2.152,lv>1,h=T(3.0,3.58,3.9))
 if lv==1:
  # Strip curtain instead of a powered door.
  for i in range(8):panel('L','PVC strip',-3.262+(i-3.5)*.27,.55,1.55,.24,.03,2.7,'pane' if i%2 else 'ice',.01)
 # Tier 3 sets the freezers and the rack back into the walls: the floor in front of them is usable.
 with inwall(.5 if lv==3 else 0):
  for i in range(T(1,3,3)):locker('L',-.985+i*1.625,'freezer')
 with inwall(.25 if lv==3 else 0):rack('R',-.411,3.821,T(2,3,4),'ice',top=T(2.6,3.44,4.0))
 for x in [2.371,3.504][:T(1,2,2)]:
  ez=T(2.4,2.956,3.25)
  box('Evaporator',(x,4.315,ez),(1.032,.937,1.213),'white',.097)
  for j in range(5):box('Blower fin',(x,3.831,ez-.34+j*.165),(.713,.099,.076),'slate' if lv<3 else 'led',.026)
  if lv>=2:
   cy=4.1 if lv==3 else 3.856
   box('Cold chest',(x,cy,.592),(1.103,1.2,1.17),'ice',.11);box('Lid',(x,cy-.006,1.187),(1.132,1.243,.196),'blue',.081)
 if lv==1:
  box('Chest freezer',(3.2,3.9,.48),(1.8,1.0,.95),'white',.09);box('Freezer lid',(3.2,3.88,.98),(1.84,1.04,.1),'ice',.04)
  for j in range(2):box('Foam cooler',(-4.0,3.9,.25+j*.48),(.8,.62,.46),'white',.06)
  brickwork('R',3.0,1.4,3,3)
  bulb(.6,.2,2.75)
 snow=T(.7,1,1.15)
 for i in range(3):
  a=i*pi/3;box('Snowflake',(.46,-1.355,.024),(.105,2.121*snow,.031),'white' if lv<3 else 'screen',.011,(0,0,a))
  for q in [-1,1]:
   for n in [-1,1]:
    x=.46-q*sin(a)*.675*snow+n*cos(a)*.159;y=-1.355+q*cos(a)*.675*snow+n*sin(a)*.159
    box('Branch',(x,y,.047),(.084,.485*snow,.025),'white' if lv<3 else 'screen',.011,(0,0,a-q*n*.79))
 if lv==3:
  glass_wall('R',-4.6,-2.2)
  clerestory('L',-1.85,4.5)
  projector(-4.1,4.1,.85)
  # Deep-freeze aisle behind the partition, lit cold blue.
  annex_floor('R','ice',420)
  for x in [-6.2,-4.8,-3.4]:
   for d0 in (.8,1.9,3.0):
    annex_box('R','Freeze rack',x,d0,d0+.8,.5,3.3,'aluminium')
    for z in (.45,1.25,2.05):
     if z+.45<cap(d0+.8):annex_box('R','Frozen tote',x,d0+.05,d0+.75,.6,.36,['azure','white','sky'][int(z)%3],z,.02)
  for i in range(5):
   x,y,_=bw('R',-4.2-i*.9,-.24-1.6,0);floorline(x,y,.08,1.6,'electric')
def garage():
 door('R',.205,T(4.0,4.773,4.773),True,h=T(3.2,3.58,3.9))
 panel('L','Tool board',-.85,.381,T(2.2,2.566,2.65),T(3.0,4.501,4.6),.282,T(1.5,2.078,2.2),T('board','edging','void'),.081)
 if lv==3:
  for dz in (-1.12,1.12):panel('L','Tool board glow',-.85,.53,2.65+dz,4.5,.02,.04,'led',.005)
 for i in range(T(4,8,8)):
  u=T(-2.0,-2.6,-2.6)+i*.49;z=T(2.0,2.274,2.35)+(.192 if i%2 else 0)
  panel('L','Spanner',u,.568,z,.118,.115,1.119*T(.8,1,1),'aluminium')
  disc('L','Spanner nose',u,.591,z+.564*T(.8,1,1),.169,.106,'aluminium')
  disc('L','Cutout',u,.654,z+.567*T(.8,1,1),.079,.05,'ink')
  panel('L','Rubber grip',u,.594,z-.366,.179,.16,.564,['gold','red','mint'][i%3],.059)
 with inwall(.3 if lv==3 else 0):
  bc=T('oak','red','hull')
  panel('L','Bench',-.789,.827,.65,T(3.2,4.626,4.626),1.382,1.291,bc,.085)
  panel('L','Stone worktop',-.789,.827,1.387,T(3.4,4.813,4.813),1.477,.181,('steel' if lv==2 else 'void') if lv>1 else 'cedar',.062)
  if lv>1:
   for j in range(3):
    for i in range(3):
     panel('L','Drawer',-.789+(j-1)*1.48,1.537,.291+.37*i,1.381,.108,.317,'coral' if lv==2 else 'hull2',.054)
     panel('L','Drawer pull',-.789+(j-1)*1.48,1.617,.324+.37*i,.514,.046,.058,'ink' if lv==2 else 'led',.019)
 tr=.52 if lv==3 else .636
 stacks=[(-4.05,3.95,3),(4.0,4.05,4),(-4.05,-3.9,2)] if lv==3 else [(-3.816,3.679,T(2,3,3)),(3.741,3.715,lv+1),(-3.741,-3.813,T(1,2,2))]
 for x,y,n in stacks:
  for j in range(n):
   if lv==3:
    tube('Energy cell',(x,y,.239+j*.479),tr,.43,'hull',b=.09);tube('Cell band',(x,y,.239+j*.479),tr+.012,.05,'led' if j%2 else 'violet')
    continue
   tube('Spare tire',(x,y,.239+j*.479),tr,.478,'tire',b=.092)
   tube('Rim',(x,y,.479+j*.479),tr*.634,.051,'aluminium' if lv>1 else 'rust')
   tube('Hub',(x,y,.509+j*.479),.185,.021,'ink')
 for x in [-2.123,2.123]:
  floorline(x,-.89,.124,5.53,'gold' if lv>1 else 'sand');barrier(x,2.232)
  if lv>1:
   box('Lift',(x,-.4,.116),(.558,4.467,.21),trim if lv==2 else 'blue',.079)
   for i in range(6):floorline(x,-2+i*.79,.413,.115,'gold')
   if lv==3:box('Lift rail',(x,-.39,.227),(.138,4.15,.022),'electric')
 if lv==1:
  window('R',3.75,1.6,2.7,1.2,'board',2)
  brickwork('L',3.0,.5,4,5);brickwork('R',-3.7,1.4,3,3)
  barrel(-4.1,.6,'rust');barrel(-4.1,1.35,'ocean')
  weathering(9,lambda x,y:-3.3<x and y<2.9)
  bulb(.0,-.5,2.8)
 elif lv==2:
  window('R',3.75,1.85,3.45,1.5,'milk',2)
  lamp(-3.47,2.286,3.796,'gold')
 else:
  glass_wall('R',2.95,4.7);glass_wall('R',-4.6,-2.6)
  glass_wall('L',1.8,3.3)
  screen('R',.2,4.7,2.8,.7)
  # EV bays behind the side glass: vans on chargers.
  annex_floor('L','aluminium',440)
  for i,u in enumerate([3.6,5.6,7.6]):
   van(u,1.15,['white','coral','azure'][i])
   annex_box('L','Charger',u-.85,.45,.75,.32,1.6,'hull2')
   annex_box('L','Charger glow',u-.85,.43,.47,.22,.5,'lit:'+accent,.9,.01)
   x,y,_=bw('L',u-.95,-.24-1.0,0);floorline(x,y,.07,1.4,'gold')
  # Service hall: lifted cars and tool chests on every bay.
  annex_floor('R','polish',clip=True)
  for i,x in enumerate([-3.6,-1.6,.4,2.4]):
   d0=1.1
   annex_box('R','Lift post',x-.8,d0,d0+.25,.2,2.2,'coral')
   annex_box('R','Lift post',x+.8,d0,d0+.25,.2,2.2,'coral')
   annex_box('R','Car body',x,d0+.3,d0+2.2,1.35,.75,['azure','white','gold','mint','coral','white'][i],.9,.12)
   annex_box('R','Car roof',x,d0+.85,d0+1.7,1.15,.45,['azure','white','gold','mint','coral','white'][i],1.65,.1)
   annex_box('R','Tool chest',x+.9,2.9,3.4,.6,1.0,'red',0,.05)
   x0,y0,_=bw('R',x,-.24-2.3,0)
   if x+.85<4.7-2.3:floorline(x0,y0,1.6,.07,'gold')
def power():
 with inwall(.5 if lv==3 else 0):
  for i in range(T(1,3,3)):locker('L',-3.237+i*1.669,'grid')
 if lv==1:
  # Fuse box and a scrap board where the generator monitor will be.
  panel('R','Fuse box',.15,.25,2.3,1.1,.22,1.2,'steel',.05)
  for k in range(4):panel('R','Breaker',-.2+k*.24,.37,2.38,.14,.04,.3,['gold','slate','slate','red'][k],.01)
  beam('Cable drop',bw('R',.15,.3,2.9),bw('R',.15,.3,H-.4),.03,'ink')
 elif lv==3:
  screen('R',.15,3.2,4.4,1.6,bars=10)
  projector(-4.1,4.1,.9)
 else:
  panel('R','Generator monitor',.15,.314,3.107,4.763,.28,1.728,trim,.118)
  panel('R','Glazing',.15,.477,3.107,4.55,.13,1.55,'night',.053)
  for n in range(12):
   d=.199+1.02*abs(sin(n*.477))
   panel('R','Signal',-1.771+n*.347,.565,2.461+d/2,.228,.07,d,'electric' if n<9 else 'gold',.028)
 # Tier 3 slims the alternators to the strip by the wall so the rows in front of them open up.
 ar=.58 if lv==3 else .717
 for i in range(T(2,3,3)):
  x=-1.86+i*2.425;y=4.17 if lv==3 else 3.663
  if lv==3:
   # Fusion core: white shell, light rings and a violet core floating in a hologram column.
   tube('Reactor base',(x,y,.2),ar+.06,.4,'hull2',b=.08)
   tube('Reactor shell',(x,y,1.05),ar,1.3,'hull',b=.14)
   for j in range(3):tube('Reactor ring',(x,y,.62+j*.4),ar+.03,.06,'violet' if j==1 else 'led',b=.01)
   tube('Energy column',(x,y,2.05),ar*.55,.72,'holo')
   pill('Fusion core',(x,y,2.05),(ar*.75,ar*.75,ar*.75),'violet')
   tube('Reactor cap',(x,y,2.47),ar*.8,.1,'hull2',b=.04)
   beam('Energy conduit',(x,y,2.32),(x,4.49,2.32),.07,'led')
   continue
  tube('Alternator',(x,y,.922),ar,1.806,'aluminium' if lv>1 else 'rust',b=.118)
  for j in range(4):tube('Ring',(x,y,.311+j*.364),ar+.032,.171,trim)
  tube('Terminal',(x,y,1.913),.373,.34,accent)
  beam('Copper pipe',(x,y,2.019),(x,4.49,2.019),.109,'honey')
 for i in range(2):
  j=T(2.6,3.151,3.151)+i*.49
  pc,pr=('honey',.11) if lv<3 else ('led',.06)
  beam('Copper line',(-4.412,1.205,j),(-4.412,4.43,j),pr,pc);beam('Copper line',(-4.412,4.43,j),(-2.803,4.43,j),pr,pc)
  beam('Downpipe',(-2.803,4.43,j),(-2.803,4.43,.63),pr,pc)
 for j in range(2):barrier(-1.676+3.315*j,3.62 if lv==3 else 2.516)
 for j in range(8):floorline(-1.595+j*.479,3.47 if lv==3 else 2.499,.262,.076,'brass' if lv>1 else 'sand')
 if lv==1:
  window('R',3.7,1.6,2.6,1.2,'board',2)
  brickwork('R',-3.3,.4,5,6);brickwork('L',2.6,.6,4,5);brickwork('R',2.0,2.2,3,3)
  barrel(3.9,4.15,'ink');barrel(3.15,4.2,'rust',.9)
  weathering(8,lambda x,y:y<2.2)
  bulb(.2,.2,2.75)
 elif lv==2:
  window('R',3.7,1.85,3.4,1.65,'milk',2)
 else:
  glass_wall('R',2.75,4.7);glass_wall('L',1.05,3.3)
  clerestory('R',-4.55,2.45);clerestory('L',-4.55,.85)
  for n in [1,-1]:
   for i in range(6):floorline(2.31*n,-2.26+i*.72,.128,.487,'gold')
  # Battery hall behind the side glass: banks of cells with level lights.
  annex_floor('L','polish',440)
  for i,u in enumerate([2.6,4.1,5.6,7.1]):
   for d0 in (.8,2.2):
    if annex_box('L','Battery bank',u,d0,d0+1.0,1.0,2.4,'hull2'):
     for k in range(4):annex_box('L','Cell light',u,d0-.03,d0+.01,.8,.05,'lit:'+accent,.4+k*.5,.005)
  # Turbine hall behind the glass: generator drums and humming transformers.
  annex_floor('R','polish',420,clip=True)
  for i,x in enumerate([-1.2,.9,3.0]):
   annex_box('R','Turbine plinth',x,1.0,3.3,1.5,.35,'hull2')
   for k in range(3):annex_box('R','Turbine casing',x,1.15+k*.72,1.75+k*.72,1.25,1.4,'aluminium' if k!=1 else 'gold',.35,.12)
   annex_box('R','Transformer',x,3.6,4.3,1.2,.9,'ocean',0,.06)
   annex_box('R','Coil glow',x,3.62,4.28,1.25,.08,'electric',.6,.01)
def beacon(x,y,r=.12):
 tube('Ground light',(x,y,.063),r*1.38,.121,'ink' if lv<3 else 'hull');pill('Lamp',(x,y,.142),(r*2,r*2,.184),'led' if lv==3 else 'glow')
def terminal(x,y,w,d,h,storeys=1):
 box('Terminal base',(x,y,h*.421),(w,d,h*.837),'white',.087)
 box('Terminal fascia',(x,y,h*.847),(w+.024,d+.021,h*.312),trim,.047)
 if lv==3:
  box('Terminal glow',(x,y,h*.69),(w+.05,d+.05,.04),'led',.01)
  box('Terminal crown',(x,y,h*1.01),(w+.06,d+.06,.04),'violet',.01)
 for s in range(storeys):
  zz=h*(.828 if storeys==1 else .3+.45*s)
  for i in range(max(2,round(w/.51))):
   n=max(2,round(w/.51));box('Ribbon window',(x+(i-(n-1)/2)*w/n,y-d/2-.028,zz),(w/n-.072,.11,h*.236/max(1,storeys*.7)),'glass',.024)
  for i in range(max(2,round(d/.51))):
   n=max(2,round(d/.51));box('Ribbon window',(x+w/2+.031,y+(i-(n-1)/2)*d/n,zz),(.115,d/n-.073,h*.236/max(1,storeys*.7)),'glass',.021)
 box('Colour band',(x,y,h*.603),(w+.079,d+.08,.158),accent,.042)
 box('Roof',(x,y,h+.033),(w+.311,d+.305,.231),trim,.076)
 box('Roof inset',(x,y,h+.156),(w-.203,d-.204,.093),'aluminium',.023)
 for i in range(3):box('Roof louver',(x+.165*i,y,h+.255),(.123,.731,.142),'steel',.032)
def shack(x,y,w,d,h,c='pier'):
 # Tier-1 timber hut with a lean-to roof.
 box('Hut walls',(x,y,h/2),(w,d,h),c,.03)
 for k in range(int(w/.22)):box('Hut board',(x-w/2+.11+k*.22,y-d/2-.01,h/2),(.02,.02,h),'bark',.004)
 for k in range(int(d/.22)):box('Hut board',(x+w/2+.01,y-d/2+.11+k*.22,h/2),(.02,.02,h),'bark',.004)
 box('Hut roof',(x,y,h+.12),(w+.4,d+.4,.12),'rust',.03,(.12,0,0))
 box('Hut door',(x+w/2+.02,y,h*.38),(.04,d*.32,h*.72),'cedar',.01)
 box('Hut window',(x,y-d/2-.02,h*.62),(w*.32,.04,h*.25),'glass',.01)
def radio(x,y,z):
 tube('Beacon stand',(x,y,z+.385),.062,.766,'slate');pill('Red light',(x,y,z+.82),(.183,.183,.216),'red')
def container(x,y,z,c,l=1.274,w=1.14,h=.792,face='y'):
 box('Sea freight',(x,y,z+h/2),(l,w,h) if face=='y' else (w,l,h),c,.043)
 for q in range(5):
  if face=='y':box('Corrugation',(x+(q-2)*l*.18,y-w/2-.007,z+h/2),(.071,.068,h*.85),c,.015)
  else:box('Corrugation',(x+w/2+.007,y+(q-2)*l*.18,z+h/2),(.068,.071,h*.85),c,.015)
def customs():
 # Water on the back-right quay; crane and customs office on the left strip.
 box('Harbour',(0,3.562,.047),(10.023,2.869,.078),'water',.035)
 for n in range(27):
  x=rand.uniform(-4.51,4.48);y=rand.uniform(2.263,4.825)
  box('Ripple',(x,y,.103),(rand.uniform(.18,.86),.071,.015),['pool','sky','glass'][n%3],.006)
 box('Quay',(0,2.093,.153),(10.006,.243,.318),T('pier','steel','hull2'),.044)
 if lv==3:box('Quay glow',(0,1.965,.3),(10.0,.03,.03),'led',.005)
 for x in [-4.43,-2.11,.283,2.25,4.431]:
  tube('Mooring',(x,1.815,.267),.128,.539,T('bark','night','hull'));tube('Cap',(x,1.815,.548),.226,.124,T('oak','brass','led'))
 if lv==1:
  # Fishing jetty: timber hut, rowing boat, a hand winch and a few barrels.
  shack(-3.75,-.9,1.4,1.9,1.9)
  box('Rowboat',(1.0,3.4,.22),(2.2,.95,.36),'cedar',.18);box('Boat rim',(1.0,3.4,.4),(2.3,1.02,.06),'oak',.03)
  for k in (-1,0,1):box('Thwart',(1.0+k*.6,3.4,.38),(.12,.9,.04),'wood',.01)
  for x,y in [(-3.9,-3.4),(-3.3,-3.6)]:barrel(x,y,'cedar',.8)
  for j in range(2):crate(-3.9,1.0,j*.7,.7)
  beam('Jib post',(-3.4,1.35,0),(-3.4,1.35,2.6),.09,'cedar');beam('Jib arm',(-3.4,1.35,2.5),(-3.4,3.2,2.3),.07,'cedar')
  beam('Jib rope',(-3.4,3.1,2.28),(-3.4,3.1,1.0),.015,'sand');crate(-3.4,3.1,.45,.5)
  for i in range(10):box('Plank seam',(rand.uniform(-2,4),rand.uniform(-4.3,1.2),.004),(rand.uniform(.6,1.4),.03,.01),'bark',0)
  return
 x=1.237
 hull=T(0,5.945,7.2);yb=3.684
 box('Barge hull',(x,yb,.524),(hull,1.259 if lv==2 else 1.5,.621 if lv==2 else .8),'ink',.227)
 box('Barge stripe',(x,yb,.429),(hull+.05,1.283 if lv==2 else 1.53,.124),'red',.066);box('Deck',(x,yb,.802 if lv==2 else .95),(hull-.2,1.246 if lv==2 else 1.48,.18),'white',.076)
 terminal(3.236 if lv==2 else 4.1,3.667,1.09,1.082 if lv==2 else 1.3,1.851 if lv==2 else 2.4);radio(3.245 if lv==2 else 4.1,3.688,2.05 if lv==2 else 2.6)
 stacks=[(0,1),(1,0),(2,1)] if lv==2 else [(i,j) for i in range(4) for j in range(2+(i%2))]
 for i,j in stacks:
  xx=(-.857 if lv==2 else -1.9)+i*1.337
  container(xx,3.64,(1.0 if lv==2 else 1.12)+j*.824,['red','gold','jade','azure','coral'][(i+2*j)%5])
 # Crane, two rails and suspended crate.
 tall=T(0,1,1.45)
 for x in [-3.846,-2.714]:
  box('Gantry foot',(x,1.528,.224),(.542,1.571,.446),trim,.046)
  box('Gantry leg',(x,1.57,2.197*tall),(.283,.31,3.911*tall),accent,.037)
  beam('Stay',(x,1.743,2.19*tall),(x,3.611,3.911*tall),.073,trim)
  box('Gantry',(x,2.57+(tall-1)*1.2,4.064*tall),(.292,4.229+(tall-1)*2.4,.325),accent,.034)
 for y in [.621,1.538,3.952+(tall-1)*2.4]:box('Cross brace',(-3.285,y,4.075*tall),(1.43,.248,.326),trim,.038)
 cy=3.895+(tall-1)*.9
 for x in [-3.621,-2.949]:beam('Cable',(x,cy,3.997*tall),(x,cy,2.022+(tall-1)*.6),.035,'ink')
 if lv==2:parcel(-3.283,3.884,1.131,1.043,'wood')
 else:container(-3.285,cy,1.4,'gold',1.2,.9,.7,'x')
 for j in range(2 if lv==2 else 3):parcel(-3.981,-2.914,.864*j,1.002,'kraft')
 terminal(-3.799,-.88,1.587,1.921,2.315 if lv==2 else 3.4,1 if lv==2 else 2)
 if lv==3:
  for i in range(7):beacon(4.649,-4.278+.856*i)
  for i in range(7):floorline(.587,-4.112+i*.84,.109,.594,'milk')
  for i in range(5):floorline(-1.8+i*1.4,-4.6,.9,.08,'gold')
  # Container stacks fill the left strip toward the front.
  for j in range(2):container(-3.9,-3.9,j*.82,['azure','coral'][j],1.2,1.0,.8,'x')
  tube('Yard mast',(-4.6,-2.2,2.0),.05,4.0,'steel')
  pill('Mast lamp',(-4.6,-2.2,4.05),(.35,.35,.16),'led')
  # Hover freighter drone over the water.
  pill('Hover drone',(-.6,3.6,2.9),(1.1,.7,.32),'hull');pill('Drone glow',(-.6,3.6,2.72),(.8,.5,.06),'violet')
  container(-.6,3.6,2.05,'azure',.9,.7,.5,'x')
def airport():
 if lv==1:
  # Grass strip with a rolled-dirt runway, shed hangar and a little high-wing plane.
  box('Dirt runway',(-.45,0,.008),(4.1,10.0,.03),'dirt',.01)
  for i in range(9):floorline(-.45,-4.4+i*1.1,.08,.5,'sand')
  for x in (-2.48,1.58):box('Runway verge',(x,0,.012),(.12,10.0,.03),'C9A46E',.01)
  shack(-3.75,-.3,1.7,2.6,2.0,'pier')
  x,y=-3.6,3.3
  for k in range(4):beam('Lookout leg',(x-.5+(k%2),y-.5+(k//2),0),(x-.4+.8*(k%2),y-.4+.8*(k//2),2.2),.06,'cedar')
  box('Lookout deck',(x,y,2.25),(1.1,1.1,.1),'oak',.02)
  for k in (-1,1):box('Deck rail',(x+k*.52,y,2.5),(.05,1.1,.4),'oak',.01);box('Deck rail',(x,y-k*.52,2.5),(1.1,.05,.4),'oak',.01)
  box('Lookout roof',(x,y,3.2),(1.3,1.3,.1),'rust',.02);beam('Roof post',(x,y,2.3),(x,y,3.15),.04,'cedar')
  x=3.5;y=1.5
  for xx in [-.3,.3]:tube('Wheel',(x+xx,y-.4,.15),.15,.11,'tire',(0,pi/2,0))
  pill('Fuselage',(x,y,.6),(.6,2.6,.62),'white')
  box('High wing',(x,y-.2,1.0),(3.0,.6,.08),'gold',.03)
  box('Prop',(x,y-1.33,.62),(.9,.04,.1),'ink',.01)
  box('Tail',(x,y+1.15,.9),(.08,.5,.6),'gold',.02);box('Tailplane',(x,y+1.15,.66),(1.0,.3,.06),'gold',.02)
  for j in range(3):crate(-3.9,-2.6,j*.62,.62)
  x=3.693;y=-3.511
  tube('Sock pole',(x,y,1.2),.046,2.4,'white');tube('Base',(x,y,.124),.32,.23,'steel')
  for i in range(5):tube('Windsock',(x,y+.233*i,2.4-i*.043),.265-i*.033,.247,'white' if i%2 else 'orange',(pi/2-.175,0,0),b=.013)
  return
 # Runway and terminal span the original back edge so live planes remain legible in center.
 for x in (-2.35,2.35):floorline(x,0,.088,9.956,'white' if lv<3 else 'led')
 for i in range(7):floorline(0,-4.38+1.469*i,.147,.748,'white')
 for i in range(7):
  if i==3:continue
  floorline((i-3)*.546,-3.85,.262,1.44,'white')
 for sign in [-1,1]:
  for n in range(7):
   y=-4.29+1.401*n
   beacon(sign*2.612,y,.082)
   floorline(4.631*sign,y,.269,.71,'gold')
 # watch tower and pennant
 x,y=-3.608,3.259;tz=T(0,1,1.45)
 tube('ATC base',(x,y,1.329*tz),.569,2.635*tz,'white',b=.062)
 for z in [.782,1.781]:tube('ATC stripe',(x,y,z*tz),.578,.247,accent if lv<3 else 'led',b=.019)
 if lv==3:tube('Holo ring',(x,y,2.745*tz+1.35),1.45,.03,'holo',b=0)
 tube('Platform',(x,y,2.745*tz),.985,.286,trim,b=.053)
 tube('Panorama glass',(x,y,2.745*tz+.46),.944,.733,'glass',b=.025,t='pot')
 for n in range(10):
  a=n*pi/5;beam('Rib',(x+.661*cos(a),y+.661*sin(a),2.745*tz+.12),(x+.917*cos(a),y+.917*sin(a),2.745*tz+.81),.037,trim)
 tube('ATC roof',(x,y,2.745*tz+.9),1.127,.213,trim,b=.061)
 radio(x,y,2.745*tz+1.04)
 x=3.693;y=-3.511
 tube('Sock pole',(x,y,1.493),.046,2.967,'white');tube('Base',(x,y,.124),.32,.23,'steel')
 for i in range(5):tube('Windsock',(x,y+.233*i,2.967-i*.043),.265-i*.033,.247,'white' if i%2 else 'orange',(pi/2-.175,0,0),b=.013)
 terminal(-3.68,-.264,1.798,3.291,T(0,2.08,3.3),T(0,1,2))
 if lv==2:
  for j in range(2):parcel(-3.771,-2.507-j*.903,0,.764,'wood')
 # aircraft parked beside live runway
 x=3.622;y=1.756;s=T(0,1,1.22)
 for xx in [-.356,.356]:tube('Wheel',(x+xx*s,y,.187*s),.198*s,.156,'tire',(0,pi/2,0))
 pill('Fuselage',(x,y,.838*s),(.84*s,4.081*s,.846*s),'white')
 pill('Cockpit',(x,y-.937*s,1.145*s),(.662*s,1.031*s,.429*s),'ocean')
 box('Wing',(x,y,1.088*s),(2.81*s,.889*s,.164*s),'white',.079)
 for j in [-1,1]:
  box('Wingtip',(x+j*1.361*s,y,1.183*s),(.116,.753*s,.317*s),accent,.044)
  for e in ([.963] if lv==2 else [.75,1.2]):
   tube('Nacelle',(x+j*e*s,y-.21,.808*s),.238*s*(.8 if lv==3 else 1),.825*s,accent,(pi/2,0,0),b=.084)
 box('Tailplane',(x,y+1.622*s,.968*s),(1.534*s,.433*s,.128),accent,.058)
 box('Fin',(x,y+1.649*s,1.278*s),(.161,.618*s,1.238*s),accent,.07,(-.225,0,0))
 for i in range(4):box('Navigation',(x+.392*s,y+.026+i*.217,.947*s),(.108,.143,.172),'ocean',.051)
 # ULD cargo cans and a tug beside the plane.
 for i in range(T(0,2,5)):
  box('ULD can',(3.0+(i%3)*.75,-1.6-(i//3)*.8,.38),(.62,.62,.7),'aluminium',.06)
  box('ULD lip',(3.0+(i%3)*.75,-1.6-(i//3)*.8,.06),(.68,.68,.08),'steel',.02)
 if lv==3:
  for j in [-1,1]:
   for i in range(6):beacon(j*4.809,-4.175+i*1.556)
  terminal(-3.714,-3.599,1.719,1.933,2.2)
  # Jet bridge from the terminal toward the stand edge, tug and baggage carts.
  box('Jet bridge',(-2.95,-1.7,1.65),(.5,.5,.5),'aluminium',.05)
  box('Tug',(2.4,-3.6,.32),(.6,.9,.42),'gold',.08);box('Tug cab',(2.4,-3.8,.66),(.5,.4,.3),'glass',.04)
  for k in range(3):box('Baggage cart',(2.4,-2.6+k*.75,.3),(.55,.6,.3),'azure',.04)
def drone():
 if lv==1:
  # Bare rooftop: low parapet, stair hut, AC units, a water tank and an aerial.
  for j in (-1,1):
   box('Parapet',(4.95*j,0,.22),(.2,9.9,.44),'putty',.03)
   box('Parapet',(0,4.95*j,.22),(9.9,.2,.44),'putty',.03)
  box('Stair hut',(-3.2,3.4,1.15),(2.0,1.8,2.3),'putty',.05);box('Hut roof',(-3.2,3.4,2.36),(2.2,2.0,.14),'grime',.03)
  box('Hut door',(-2.18,3.4,.95),(.05,.8,1.8),'boots',.02)
  for x in (.4,1.9):
   box('AC unit',(x,4.0,.45),(1.2,.8,.9),'aluminium',.06);tube('AC fan',(x,3.59,.5),.3,.03,'ink',(pi/2,0,0))
  for k in range(4):beam('Tank leg',(2.9+.5*(k%2),3.6+.5*(k//2),0),(2.9+.5*(k%2),3.6+.5*(k//2),1.0),.04,'steel')
  tube('Water tank',(3.15,3.85,1.55),.55,1.1,'azure',b=.05)
  beam('Aerial',(-3.6,3.0,2.4),(-3.6,3.0,3.9),.03,'steel')
  for k in range(3):beam('Aerial rung',(-3.95,3.0,3.0+k*.3),(-3.25,3.0,3.0+k*.3),.015,'steel')
  for j in range(2):crate(-3.9,-3.9,j*.62,.62)
  weathering(8,lambda x,y:y<2.2)
  return
 for j in (-1,1):
  box('Guard',(4.917*j,0,.284),(.176,9.841,.562),trim)
  box('Guard',(0,4.917*j,.284),(9.751,.176,.562),trim)
  for i in range(5):
   y=(i-2)*2.252
   box('Post',(4.936*j,y,.424),(.251,.253,.854),'milk');box('Light',(4.936*j,y,.901),(.276,.284,.092),'electric' if lv==3 else 'glow')
 terminal(1.403,3.596,4.321,1.809,T(0,2.29,3.1),T(0,1,2))
 for j in range(3 if lv==2 else 4):
  box('Solar tile',(.276+j*1.108-(.5 if lv==3 else 0),3.587,T(0,2.668,3.48)),(.996,1.481,.081),'ocean',.025,(.187,0,0))
  for k in [-1,0,1]:box('PV junction',(.276+j*1.108-(.5 if lv==3 else 0),3.587+k*.388,T(0,2.719,3.53)+k*.073),(.966,.043,.042),'aluminium',.009,(.187,0,0))
 radio(-.296,3.771,T(0,2.54,3.35))
 if lv>=2:
  tube('Dome base',(-3.231,3.312,1.094),.866,2.167,'ice',b=.063)
  tube('Dome ring',(-3.231,3.312,2.18),1.122,.196,trim if lv<3 else 'led')
  if lv==3:tube('Radar holo',(-3.231,3.312,3.95),1.5,.03,'holo',b=0)
  pill('Weather dome',(-3.231,3.312,2.659),(2.176,2.176,2.035),'white')
  for j in range(4):box('Sensor',(-2.59,3.355+(j-1.5)*.31,1.358),(.552,.147,.327),'ink')
 if lv==3:
  # Planters soften the deck edge and a lattice comms mast rises behind the dome.
  for i in range(5):
   box('Planter',(-1.2+i*1.35,-4.7,.3),(1.05,.4,.6),'hull',.08);box('Planter glow',(-1.2+i*1.35,-4.49,.12),(.9,.02,.04),'led',.005)
   for k in range(3):pill('Hedge',(-1.55+i*1.35+k*.35,-4.7,.72),(.42,.42,.36),['leaf','tip','forest'][(i+k)%3])
  for k in range(4):beam('Mast leg',(-4.5+.5*(k%2),4.4+.5*(k//2),0),(-4.25,4.65,4.6),.04,'steel')
  for z in (1.2,2.4,3.6):box('Mast ring',(-4.25,4.65,z),(.5,.5,.04),'steel',.01)
  pill('Mast light',(-4.25,4.65,4.7),(.2,.2,.2),'red')
  for i in range(6):floorline(-1.6+i*.9,-3.6,.5,.07,'electric')
 # Do not bake an interactive landing pad into the free floor.
 # Perimeter markers distinguish tiers without occupying the playing surface.
 for side in [-1,1]:
  for i in range(lv*2):
   floorline(4.584*side,-4.1+i*.912,.15,.573,'gold' if lv==1 else 'milk' if lv==2 else 'electric')
  floorline(4.237*side,-4.354,.839,.096,'milk')
  for i in range(lv):floorline(side*(.45+i*.673),2.269,.417,.112,'milk' if lv<3 else 'electric')
 for i in range(lv):parcel(-3.752,-3.651,.598*i,.696,'wood')
def lamp_post(x,y,h=2.6,c='ink'):
 tube('Post foot',(x,y,.08),.16,.16,c);tube('Lamp post',(x,y,h/2),.05,h,c)
 pill('Lantern',(x,y,h+.12),(.28,.28,.34),'glow' if lv<3 else 'led');tube('Lantern cap',(x,y,h+.32),.18,.06,c)
def bush(x,y,s=1):
 for k in range(4):pill('Bush',(x+.22*s*cos(k*1.9),y+.22*s*sin(k*1.9),.28*s+.06*(k%2)),(.62*s,.62*s,.55*s),['leaf','tip','forest','moss'][k])
def gull(x,y,z):
 pill('Gull',(x,y,z+.1),(.16,.28,.16),'white');pill('Gull head',(x,y-.13,z+.22),(.11,.11,.11),'white')
 box('Gull beak',(x,y-.21,z+.21),(.03,.06,.03),'gold',.01)
 for k in (-1,1):box('Gull wing',(x+k*.09,y+.02,z+.13),(.03,.22,.08),'aluminium',.02)
def lifebuoy(x,y,z):
 box('Buoy board',(x,y,z),(.6,.06,.7),'oak' if lv==1 else trim,.03)
 for k in range(8):
  a=k*pi/4;box('Buoy',(x+.2*cos(a),y-.08,z+.2*sin(a)),(.13,.08,.13),'orange' if k%2 else 'white',.05)
def bench(x,y,c='oak'):
 box('Bench seat',(x,y,.42),(1.3,.42,.08),c,.03);box('Bench back',(x,y+.2,.7),(1.3,.06,.4),c,.03)
 for k in (-1,1):box('Bench leg',(x+k*.55,y,.2),(.07,.36,.4),'ink',.02)
def outdoor_extras():
 # Life at the edges of the open-air yards, kept to blocked cells and the outer rim.
 t=theme
 if t=='customs_hq':
  if lv<3:
   lifebuoy(-1.2,1.62,.75);lifebuoy(3.3,1.62,.75) if lv==2 else None
   lamp_post(-4.55,-1.95,2.6,'cedar' if lv==1 else trim)
  for x,z in [(-2.11,.63),(2.25,.63)]:gull(x,1.815,z)
  gull(.8,4.2,.12)
 elif t=='airport' and lv==1:
  for x,y,sz in [(2.5,-4.55,.8),(4.55,-1.7,.9),(4.6,4.55,1.0),(2.35,4.6,.7),(-4.6,-4.6,.8),(-2.6,4.6,.6)]:bush(x,y,sz)
  for i in range(7):
   x=rand.uniform(2.2,4.6);y=rand.uniform(-4.4,4.4)
   if abs(x-3.6)<.9 and -1.2<y<3.2:continue
   pill('Wild flower',(x,y,.08),(.12,.12,.1),['pink','yellow','white'][i%3])
 elif t=='drone_hub' and lv==1:
  sprout(-3.15,-4.35,0,.7);sprout(-1.7,4.35,0,.65)
  bench(-.9,3.25,'cedar')
  beam('Clothes line',(1.2,2.9,1.5),(3.0,2.9,1.5),.01,'ink')
  for k in range(4):box('Laundry',(1.45+k*.42,2.9,1.25),(.3,.03,.42),['pink','sky','yellow','white'][k],.02)
  for x in (1.2,3.0):beam('Line post',(x,2.9,0),(x,2.9,1.55),.03,'steel')
def facade():
 # The drone hub sits on top of the tower: its foundation faces are the building below.
 layer('05 • Rooftop facade')
 for face in ('x','y'):
  for i in range(-4,5):
   p=(5.16,i,-.45) if face=='x' else (i,-5.16,-.45)
   d=(.03,.62,.36) if face=='x' else (.62,.03,.36)
   if lv==2:box('Brick window',p,d,'glass',.01)
   if lv==3:box('Curtain glass',p,(.03,.92,.48) if face=='x' else (.92,.03,.48),'glass',.005)
  if lv==2:
   box('Brick band',(5.15,0,-.72) if face=='x' else (0,-5.15,-.72),(.03,10.2,.12) if face=='x' else (10.2,.03,.12),'brick',.01)
styles={
'customs_hq':('ocean','brass','wood','cream','gold'),
'airport':('ocean','orange','road','cream','gold'),
'drone_hub':('darkteal','sky','aluminium','ice','aluminium'),
'cat_lounge':('forest','rose','wood','cream','gold'),
'power_plant':('ocean','gold','slate','ice','brass'),
'cold_chain':('blue','sky','ice','cloud','aluminium'),
'fleet_garage':('ocean','coral','aluminium','ice','brass'),
'inbound':('teal','coral','wood','cream','gold'),
'sorting':('ocean','honey','beige','shell','brass'),
'dispatch':('darkteal','gold','aluminium','foam','brass'),
'construction':('steel','brass','beige','cream','gold')}
# Floor per room and tier: worn → standard → polished one-metre grid.
GROUND={
'inbound':('oldwood','wood','gloss'),'cat_lounge':('oldwood','wood','walnut'),
'sorting':('concrete','beige','gloss'),'dispatch':('concrete','aluminium','gloss'),
'power_plant':('concrete','slate','gloss'),'fleet_garage':('concrete','aluminium','gloss'),
'cold_chain':('concrete','ice','gloss'),'customs_hq':('oldwood','putty','graphite'),
'airport':('grass','road','graphite'),'drone_hub':('concrete','aluminium','graphite'),'construction':('beige',)}
funcs={'airport':airport,'customs_hq':customs,'drone_hub':drone,'power_plant':power,'cat_lounge':cafe,'fleet_garage':garage,'cold_chain':cold,'inbound':shop,'sorting':sorting,'dispatch':dispatch,'construction':construction}
BADGE={'inbound':2.49,'sorting':3.93,'cold_chain':3.93,'dispatch':3.75,'fleet_garage':3.75,'power_plant':3.75,'cat_lounge':3.65}
def stem(k,n):return 'hall-'+k+('' if k=='construction' else '-'+str(n))
def dump(kind):
 # World bounding boxes of the set dressing (for choosing CUT) and the floor cells it covers.
 import json
 bpy.context.view_layer.update()
 out=[]
 for o in scene.objects:
  if o.type!='MESH' or not o.users_collection or not o.users_collection[0].name.startswith(('03','04','05','06')):continue
  pts=[o.matrix_world@Vector(c) for c in o.bound_box]
  out.append([o.name,o.users_collection[0].name[:2]]+[round(f(p[i] for p in pts),3) for i in range(3) for f in (min,max)])
 (R/('dump-'+stem(kind,lv)+'.json')).write_text(json.dumps({'G':G,'items':out}))
mats={};geo={}
if __name__=='__main__':
 R.mkdir(exist_ok=True)
 bpy.ops.wm.read_factory_settings(use_empty=True)
 base_scene=bpy.context.scene
 kinds=[x for x in ARGV if not x.startswith('--')] or ['inbound','sorting','dispatch','construction','power_plant','cat_lounge','fleet_garage','cold_chain','customs_hq','airport','drone_hub']
 levels=list(map(int,option('level','1,2,3').split(',')))
 made=[]
 for level in levels:
  for kind in kinds:
   if kind=='construction' and level!=1:continue
   # Room tier sets the floor: 9, 12 or 15 one-metre cells a side (construction stays 9).
   G={1:0,2:3,3:6}[level] if kind!='construction' else 0;SHR=-G;CUR=None
   begin(kind,level)
   interior=kind not in ['construction','airport','drone_hub','customs_hq']
   WARP=None
   g=GROUND[kind];base(g[min(lv,len(g))-1])
   if kind=='drone_hub':facade()
   layer('03 • '+kind.replace('_',' ').title()+' set dressing');funcs[kind]()
   if kind in ('customs_hq','airport','drone_hub'):outdoor_extras()
   if interior:
    signature()
    # Openings keep their width and slide to their spot on the grown wall; pillars follow them.
    MOVED={'L':[],'R':[]}
    for side in 'LR':
     moved=[]
     for o in OPEN[side]:
      c=(o[0]+o[1])/2;d=mu(side,c)-c
      MOVED[side].append((o[0],o[1],d));moved.append((o[0]+d,o[1]+d)+tuple(o[2:]))
     PILLARS[side]=[q+next((d for o0,o1,d in MOVED[side] if o0-.3<q<o1+.3),mu(side,q)-q) for q in PILLARS[side]]
     OPEN[side]=moved
    WARP='perp';walls();WARP=None;front_edges();hardware(BADGE.get(kind,3.4))
   if G:grow_dressing()
   WARP=None
   if option('dump',''):dump(kind)
   made.append(scene)
   if '--no-render' not in ARGV:
    scene.render.filepath=str(R/(stem(kind,level)+'.png'))
    bpy.ops.render.render(write_still=True)
    scene.render.filepath='//renders/'+stem(kind,level)+'.png'
 if '--save' in ARGV:
  bpy.context.window.scene=made[0]
  bpy.data.scenes.remove(base_scene)
  for s in bpy.context.screen.areas:
   if s.type=='VIEW_3D':
    s.spaces.active.region_3d.view_perspective='CAMERA'
    s.spaces.active.shading.color_type='MATERIAL'
    s.spaces.active.overlay.show_overlays=False
  bpy.context.preferences.filepaths.save_version=0
  bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/(option('name','Parcel-and-Paw')+'.blend')),compress=True)
