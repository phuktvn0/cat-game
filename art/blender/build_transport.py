"""Parcel & Paw • logistics traffic, equipment, cartons. Cycles, 4.3+.
blender -b --factory-startup -t 4 --python-exit-code 1 -P art/blender/build_transport.py -- --save
The in-game actors are not furniture: their pivots and orientation are driven by Phaser.
"""
from pathlib import Path
from math import pi, cos, sin
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view
import bpy,sys
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT))
import depot as D
from depot import box as B, tube as T, pill as P, beam as beam, parcel, ARGV, option
OUT=ROOT.parents[1]/'art-work'/'transport-renders'
OUT.mkdir(exist_ok=True,parents=True)
side=(0,pi/2,0)
front=(pi/2,0,0)
def tire(x,y,r=.197,w=.123,trim='steel',hub='ink'):
    T('Tyre',(x,y,r),r,w,'tire',side,b=w*.28)
    T('Rim',(x,y,r),r*.637,w*1.043,trim,side,b=w*.103)
    T('Hub',(x,y,r),r*.357,w*1.129,hub,side,b=w*.098)
def display(x,y,z,w=.38):
    B('Display',(x,y,z),(w,.096,.213),'ink',.031)
    B('Signal',(x,y-.048,z),(.76*w,.023,.072),'electric',.009)
def handles(y,z,c='ink',w=.707):
    beam('Handle',(-w/2,y,z),(w/2,y,z),.043,c)
    for i in [-1,1]:
        beam('Grip',(i*(w/2-.126),y,z),(i*(w/2+.027),y,z),.064,'night')
def shuttle(k):
    if k=='agv':
        B('Chassis',(0,0,.337),(1.367,1.596,.537),'milk',.218)
        B('Bumper',(0,0,.516),(1.376,1.599,.247),'gold',.107)
        B('Turntable',(0,0,.64),(1.16,1.366,.11),'ink',.054)
        display(0,-.786,.334,.737)
        for i in [-1,1]:
            for j in [-1,1]:tire(.629*i,.464*j,.193,.144)
        parcel(0,0,.695,.998,'kraft')
    if k=='cart':
        for i in [-1,1]:
            for j in [-1,1]:tire(.528*i,.517*j,.145,.104)
        B('Platform',(0,0,.304),(1.362,1.541,.173),'azure',.056)
        B('Edge',(0,-.756,.345),(1.208,.043,.063),'gold')
        for i in [-1,1]:
            beam('Upright',(.459*i,.686,.312),(.459*i,.756,1.522),.058,'blue')
            for j in [-1,1]:parcel(.306*i,-.073+.284*j,.39,.599,'kraft' if i!=j else 'wood')
        handles(.756,1.527,'blue',1.001)
    if k=='dolly':
        B('Shelf',(0,-.054,.172),(.979,1.113,.123),'red',.047)
        for i in [-1,1]:
            tire(.434*i,.405,.208,.192)
            beam('Handle',(.351*i,.343,.221),(.351*i,.51,1.858),.049,'coral')
            beam('Grip',(.351*i,.51,1.858),(.351*i,.849,1.964),.059,'ink')
        beam('Bridge',(-.351,.464,1.481),(.351,.464,1.481),.043,'red')
        for i in range(2):parcel(0,-.116+i*.035,.228+i*.671,.78,'wood' if i==1 else 'kraft')
    if k=='palletjack':
        for i in [-1,1]:
            B('Fork',(.428*i,.203,.189),(.267,1.724,.17),'orange',.05)
            tire(.426*i,.857,.113,.137);tire(.116*i,-.991,.196,.166)
            B('Slat',(.445*i,.193,.341),(.156,1.37,.234),'oak')
        for i in range(5):B('Plank',(0,-.348+i*.263,.47),(1.197,.232,.079),'honey',.015)
        B('Head',(0,-.663,.317),(1.182,.327,.502),'orange',.058)
        T('Piston',(0,-.895,.462),.146,.394,'slate')
        beam('Steer',(0,-.895,.559),(0,-1.152,1.485),.077,'ink')
        for i in [-1,1]:beam('Grip',(0,-1.152,1.485),(.341*i,-1.154,1.873),.057,'ink')
        handles(-1.154,1.873,'ink')
        for i in [-1,1]:
            for j in range(2):
                for u in range(2):parcel(i*.283,-.159+j*.545,.507+u*.468,.542,'wood' if i==1 else 'kraft')
def machine(k):
    if k=='robotarm':
        T('Platform',(0,.509,.121),.446,.242,'night',b=.056)
        T('Swivel',(0,.509,.283),.35,.135,'orange')
        pts=[(0,.509,.345),(0,.868,.931),(0,.404,1.627),(0,-.54,1.398)]
        for a,b in zip(pts,pts[1:]):
            beam('Arm',a,b,.148,'gold')
            T('Joint',b,.176,.376,'orange',side,b=.038)
            T('Axle',b,.119,.404,'ink',side,b=.018)
        T('Actuator',(0,-.54,1.22),.092,.294,'slate')
        for i in [-1,1]:
            beam('Claw',(0,-.54,1.103),(.288*i,-.54,.925),.052,'night')
            beam('Claw',(.288*i,-.54,.925),(.288*i,-.54,.729),.047,'night')
        parcel(0,-.54,.44,.516,'honey')
    if k=='scanarch':
        for i in [-1,1]:
            B('Foot',(.773*i,0,.094),(.359,.772,.188),'night',.049)
            B('Sensor',(.773*i,0,.982),(.247,.46,1.923),'aluminium',.092)
            B('Laser',(.667*i,0,1.072),(.089,.224,.803),'night')
        B('Bridge',(0,0,1.957),(1.795,.456,.475),'steel',.082)
        display(0,-.229,1.926,.572)
        beam('Scan',(-.647,0,.879),(.647,0,.879),.022,'red')
    if k=='shelf':
        for i in [-1,1]:
            for j in [-1,1]:B('Post',(i*.711,j*.354,1.007),(.114,.113,2.017),'oak')
        for n in range(4):
            B('Shelf',(0,0,.184+n*.6),(1.592,.836,.105),'honey')
            if n==3:continue
            for i in [-1,1]:
                p=(n+int(i>0))%4
                B('Parts bin',(.333*i,0,.451+n*.6),(.578,.615,.435),['red','azure','leaf','yellow'][p],.058)
                B('Nameplate',(.333*i,-.303,.501+n*.6),(.267,.043,.119),'cream')
    if k=='sorter':
        B('Sorter',(0,0,.606),(1.537,1.389,1.211),'teal',.144)
        B('Kick plate',(0,0,.137),(1.508,1.381,.22),'slate',.068)
        for i in [-1,0,1]:
            B('Chute',(.436*i,-.737,.407),(.361,.588,.274),'aluminium',.052,(.413,0,0))
            B('Exit',(.436*i,-.713,.653),(.336,.083,.332),'night',.027)
        B('Belt',(0,0,1.201),(1.164,1.413,.079),'ink')
        for i in range(8):
            T('Roller',(0,-.586+i*.169,1.249),.076,1.095,'steel',side)
        for x in [-.647,.647]:B('Scanner',(x,.464,1.478),(.213,.326,.66),'teal')
        beam('Rail',(-.626,.46,1.714),(.626,.46,1.714),.065,'slate')
        display(-.197,-.678,.952)
        parcel(0,-.183,1.315,.58,'honey')
def motor(k):
    bike=k=='bicycle'
    tri=k=='tricycle'
    c='blue' if bike or tri else 'red'
    rad=.378 if bike else .294
    for y in [-.804,.799]:
        if tri and y>0:
            for i in [-1,1]:tire(.53*i,y,.309,.189,'ice')
        else:
            tire(0,y,rad,.087 if bike else .196,'aluminium','steel')
            if bike:
                T('Spokes',(0,y,rad),.271,.105,'ice',side)
                for i in range(7):
                    B('Spoke',(0,y,rad),(.119,.025,.555),'slate',.007,(i*pi/7,0,0))
                T('Fastener',(0,y,rad),.059,.154,'blue',side)
        for i in [-1,1]:beam('Fork',(.115*i,y,rad),(.076*i,y*.718,.883),.039 if bike else .069,c)
    beam('Frame',(0,-.605,.657),(0,.103,.392),.066,c)
    beam('Frame',(0,.103,.392),(0,.796,.347),.068,c)
    beam('Seat post',(0,.103,.392),(0,.207,1.094),.061,'ink')
    beam('Steering column',(0,-.64,.817),(0,-.536,1.217),.061,'night')
    handles(-.536,1.208,'steel',.638)
    if bike:
        beam('Seat stay',(0,.826,.375),(0,.207,1.048),.05,'ocean')
        beam('Crossbar',(0,.207,.852),(0,-.536,.771),.04,'blue')
        T('Crank',(0,.076,.398),.123,.187,'ocean',side)
        for i in [-1,1]:
            beam('Pedal arm',(0,.076,.398),(.147*i,.134*i,.393-.125*i),.031,'slate')
            B('Pedal',(.167*i,.134*i,.393-.125*i),(.139,.104,.056),'ink')
        P('Saddle',(0,.216,1.094),(.331,.491,.146),'night')
        B('Basket',(0,-.977,1.006),(.756,.617,.384),'honey',.063)
        for j in range(3):B('Rattan',(0,-.977,.875+.142*j),(.782,.641,.045),'oak',.018)
        parcel(.022,-.969,1.123,.431,'kraft')
    else:
        B('Deck',(0,-.034,.39),(.511,1.271,.155),c,.061)
        P('Fender',(0,-.799,.543),(.392,.617,.164),c)
        P('Body',(0,.424,.648),(.582,1.164,.616),c)
        B('Scooter apron',(0,-.557,.794),(.516,.246,.874),c,.113,(-.256,0,0))
        P('Seat',(0,.251,.978),(.567,.716,.216),'night')
        T('Bezel',(0,-.651,1.173),.17,.311,c,front,b=.057)
        T('Headlight',(0,-.807,1.173),.122,.058,'glow',front)
        for i in [-1,1]:
            beam('Mirror stalk',(.23*i,-.543,1.222),(.346*i,-.521,1.438),.017,'ink')
            P('Mirror',(.346*i,-.521,1.438),(.164,.087,.13),'steel')
        if tri:
            B('Rear bed',(0,1.027,.684),(1.326,1.14,.181),'ocean')
            for i in range(3):B('Slat',(0,1.027,.873+.182*i),(1.285,1.071,.163),'honey',.016)
            for i in [-1,1]:
                for j in [-1,1]:
                    B('Post',(.619*i,1.027+.505*j,1.036),(.105,.091,.543),'oak')
                    parcel(.285*i,1.027+.251*j,1.149,.477,'wood' if i==j else 'paper')
        else:
            B('Courier trunk',(0,.866,1.195),(.773,.738,.61),'orange',.075)
            B('Box rim',(0,.866,1.437),(.794,.753,.086),'night',.033)
            B('Latch',(.391,.867,1.354),(.043,.135,.136),'ink')
def truck(k):
    van=k in ['van','minivan']
    ev=k=='etruck';semi=k=='semi'
    c={'truck':'red','boxtruck':'leaf','semi':'blue','etruck':'ice','minivan':'white','van':'white'}[k]
    stripe='teal' if ev else 'azure' if van else c
    wb=4.332 if semi else 3.051 if not van else 2.79
    frontY=-wb/2;back=wb/2
    B('Chassis',(0,0,.363),(1.328,wb,.326),'night',.134)
    for i in [-1,1]:
        for y in ([frontY+.57,-.413,.215,back-.464,back-1.069] if semi else [frontY+.531,back-.551]):
            tire(i*.609,y,.306,.22,'electric' if ev else 'aluminium','steel')
    cab=frontY+.587
    B('Cab',(0,cab,.874),(1.351,1.194,.781),c,.154)
    B('Cab glass',(0,cab+.072,1.343),(1.306,1.089,.812),'night',.151)
    B('Windshield',(0,cab-.452,1.375),(1.09,.128,.497),'ocean',.057)
    B('Roof',(0,cab+.102,1.762),(1.38,1.136,.197),c,.089)
    for i in [-1,1]:
        B('Window',(i*.634,cab+.061,1.393),(.08,.733,.503),'ocean',.039)
        B('Door rib',(i*.634,cab+.489,1.387),(.117,.128,.656),c,.039)
        B('Handle',(i*.667,cab+.318,1.026),(.052,.163,.066),'night')
        B('Door mirror',(i*.701,cab-.344,1.294),(.129,.186,.31),'ink',.057)
        B('Headlight',(i*.436,frontY,.723),(.271,.103,.16),'glow',.04)
        B('Tail lamp',(i*.479,back,.62),(.154,.078,.204),'red')
    B('Bumper',(0,frontY,.446),(1.327,.137,.182),'slate',.058)
    for j in range(3): B('Grille',(0,frontY-.012,.662+.093*j),(.527,.071,.054),'night')
    B('Fleet badge',(0,frontY-.012,.977),(.216,.041,.104),'gold')
    if semi:
        for j in range(4):B('Running light',(-.423+j*.278,cab-.454,1.78),(.121,.064,.087),'gold')
        for i in [-1,1]:T('Chrome',(.636*i,frontY+1.24,1.257),.068,1.394,'steel')
    start=frontY+(1.31 if semi else 1.186)
    middle=(back+start)/2;length=back-start
    h=1.296 if van else 1.551 if ev else 1.657
    cargo='orange' if semi else c
    B('Box body',(0,middle,.559+h/2),(1.377,length,h),cargo,.144 if van else .109 if ev else .058)
    for i in [-1,1]:
        if van or ev:
            B('Fleet stripe',(.685*i,middle,.902),(.038,length-.073,.155),stripe,.014)
            B('Cargo reveal',(.684*i,middle,1.372),(.026,length-.306,.623),'ice' if van else 'white',.012)
            if ev:B('Range light',(.679*i,middle,.623),(.024,length-.073,.078),'electric')
        else:
            B('Roof rail',(.673*i,middle,h+.514),(.074,length,.087),'aluminium')
            B('Skirting',(.673*i,middle,.594),(.074,length,.082),'aluminium')
            for j in [-1,1]:B('Corner',(.673*i,middle+j*(length/2-.045),h/2+.55),(.087,.098,h),'aluminium')
            if semi:
                for j in range(15):B('Rib',(.69*i,start+.204+j*.177,1.379),(.045,.067,1.377),'coral')
            else:
                T('Logo',(.694*i,middle,1.387),.398,.028,'cream',side)
                for a,b,r in [(-.177,.104,.057),(-.067,.174,.065),(.067,.174,.065),(.177,.104,.057),(-.075,-.089,.109),(.075,-.089,.109),(0,-.038,.111)]:
                    T('Paw',(.716*i,middle+a,1.38+b),r,.031,c,side)
    if ev:
        B('Running light',(0,frontY-.019,.955),(1.221,.085,.072),'electric')
        B('Roof fairing',(0,cab+.355,1.917),(1.249,.672,.297),'ice',.116,(.243,0,0))
def lift():
    for i in [-1,1]:
        for y in [-.436,.631]:tire(i*.455,y,.293 if y<0 else .236,.213)
        B('Mast',(.437*i,-.747,1.096),(.129,.123,2.059),'night')
        B('Fork',(.327*i,-1.279,.173),(.152,1.124,.089),'steel')
        B('Fork upright',(.327*i,-.859,.572),(.153,.083,.877),'ink')
        for y in [-.377,.69]:B('Roll cage',(.407*i,y,1.251),(.099,.092,1.359),'night')
    B('Body',(0,.126,.517),(.952,1.624,.591),'gold',.119)
    B('Counterweight',(0,.631,.864),(1.027,.637,.472),'gold',.088)
    B('Seat',(0,.172,.863),(.702,.562,.169),'ink',.064)
    B('Back',(0,.405,1.177),(.621,.194,.612),'ink',.088)
    B('Cross brace',(0,-.741,2.018),(.931,.127,.115),'night')
    B('Canopy',(0,.149,1.972),(1.069,1.347,.146),'night',.069)
    B('Flasher',(.289,.562,2.121),(.154,.154,.184),'orange',.037)
    B('Bar',(0,-.881,.982),(.98,.115,.111),'steel')
def drone():
    P('Fuselage',(0,0,1.492),(1.205,1.308,.61),'orange')
    B('Battery',(0,0,1.786),(.573,.554,.134),'gold',.063)
    for i in [-1,1]:
        for j in [-1,1]:
            tip=(.822*i,.822*j,1.512)
            beam('Arm',(0,0,1.443),tip,.094,'night')
            T('Motor',tip,.151,.309,'orange',b=.05)
            T('Rotor',(.822*i,.822*j,1.711),.087,.143,'ink')
            P('Propeller',(.822*i,.822*j,1.795),(.137,.929,.042),'night',(0,0,.261*i*j))
            beam('Sling',(.254*i,.251*j,1.305),(.424*i,.381*j,.309),.037,'ink')
        P('Light',(.263*i,-.556,1.474),(.173,.13,.115),'glow')
    parcel(0,0,.074,.848,'wood')
    for i in [-1,1]:B('Cradle',(.36*i,0,.069),(.105,.773,.126),'night')
def carton(k):
    c={'blue':'blue','green':'leaf','kraft':'kraft','pink':'rose','purple':'indigo','red':'red','teal':'teal','yellow':'gold','cooler':'ice'}[k]
    gift=k in ['pink','purple','red']
    if k=='cooler':
        B('Cold crate',(0,0,.46),(.992,.992,.921),'ice',.133)
        B('Lid',(0,0,.869),(1.05,1.05,.24),'white',.097)
        for i in [-1,1]:
            B('Clip',(.487*i,0,.766),(.105,.203,.235),'ocean')
            B('Clip',(0,.487*i,.766),(.203,.105,.235),'ocean')
        return
    B('Box',(0,0,.479),(.991,.989,.958),c,.054)
    if gift:
        trim={'pink':'cream','red':'gold','purple':'lav'}[k]
        B('Lid',(0,0,.836),(1.042,1.042,.227),c,.047)
        B('Ribbon',(0,0,.492),(1.046,.187,.983),trim,.02)
        B('Ribbon',(0,0,.491),(.177,1.046,.982),trim,.02)
        for i in range(4):
            a=i*pi/2
            P('Bow',(.176*sin(a),.176*cos(a),1.091),(.203,.441,.236),trim,(.274,0,-a))
        T('Knot',(0,0,1.136),.126,.154,trim)
    elif k in ['kraft','teal']:
        B('Packing tape',(0,0,.953),(1.012,.226,.038),'paper',.01)
        B('Seal',(.499,0,.837),(.031,.226,.252),'paper')
        B('Postage',(.51,-.136,.4),(.033,.414,.222),'white',.008)
        B('Barcode',(.527,-.127,.413),(.012,.251,.088),'night',.004)
    else:
        T('Label',(.501,0,.478),.299,.044,'white',side)
        for x,z,r in [(-.151,.066,.053),(-.056,.123,.058),(.056,.123,.058),(.151,.066,.053),(-.063,-.061,.084),(.063,-.061,.084),(0,-.02,.082)]:
            T('Paw',(.528,x,.481+z),r,.034,c,side)
def make(name):
    D.begin('inbound',1)
    scene=D.scene;scene.name=name
    D.layer('01 • '+name)
    prefix,k=name.split('-')
    if prefix=='box':carton(k)
    elif prefix=='eq':
        if k in ['agv','cart','dolly','palletjack']:shuttle(k)
        else:machine(k)
    elif k in ['bicycle','motorbike','tricycle']:motor(k)
    elif k=='forklift':lift()
    elif k=='drone':drone()
    else:truck(k)
    scene.cycles.samples=int(option('samples','20'))
    scene.render.resolution_x=scene.render.resolution_y=384
    bpy.context.view_layer.update()
    projected=[world_to_camera_view(scene,scene.camera,ob.matrix_world @ v.co) for ob in D.group.objects for v in ob.data.vertices]
    loX,hiX=min(p.x for p in projected),max(p.x for p in projected)
    loY,hiY=min(p.y for p in projected),max(p.y for p in projected)
    off=Vector(((loX+hiX)/2-.5,(loY+hiY)/2-.5,0))*scene.camera.data.ortho_scale
    scene.camera.location+=scene.camera.rotation_euler.to_matrix() @ off
    scene.camera.data.ortho_scale*=max(hiY-loY,hiX-loX)*1.041
    if '--no-render' not in ARGV:
        scene.render.filepath=str(OUT/(name+'.png'))
        bpy.ops.render.render(write_still=True)
    scene.render.filepath='//renders/'+name+'.png'
    return scene
keys=('box-blue box-cooler box-green box-kraft box-pink box-purple box-red box-teal box-yellow '
      'veh-bicycle veh-motorbike veh-tricycle veh-boxtruck veh-minivan veh-etruck veh-semi '
      'veh-drone veh-forklift veh-truck veh-van '
      'eq-agv eq-cart eq-dolly eq-palletjack eq-robotarm eq-scanarch eq-shelf eq-sorter').split()
bpy.ops.wm.read_factory_settings(use_empty=True)
init=bpy.context.scene
made=[make(key) for key in option('only',','.join(keys)).split(',')]
if '--save' in ARGV:
    assert len(made)==28, 'A partial build must not replace the full Blender kit.'
    bpy.context.window.scene=bpy.data.scenes.get('veh-truck') or made[0]
    bpy.data.scenes.remove(init)
    for area in bpy.context.screen.areas:
        if area.type=='VIEW_3D':
            area.spaces.active.region_3d.view_perspective='CAMERA'
            area.spaces.active.shading.color_type='MATERIAL'
            area.spaces.active.overlay.show_overlays=False
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'Parcel-Traffic.blend'),compress=True)
