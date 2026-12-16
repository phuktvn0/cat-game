"""Parcel & Paw • modular isometric room props. Blender 4.3+
blender -b -t 4 --factory-startup --python-exit-code 1 -P art/blender/build_props.py -- --save
Arguments: [--only=counter,in_gate] [--samples=20] [--no-render] [--save]
The floor centre of every render is at (128,192); there are 2 art pixels per game pixel.
"""
from pathlib import Path
from math import pi, sin, cos, sqrt
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view
import bpy,sys
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT))
import depot as D
from depot import box as B, tube as T, pill as P, beam as beam, parcel as parcel, ARGV, option
OUT=ROOT.parents[1]/'art-work'/'prop-renders'
OUT.mkdir(exist_ok=True,parents=True)
op=pi/2
front=(op,0,0)
end=(0,op,0)

def disc(x,y,z,r,c,d=.04):
    T('Bezel',(x,y,z),r,d,c,front,b=.01)
def monitor(x,y,z,w,h,case='ink',screen='electric'):
    B('Terminal',(x,y,z),(w,.12,h),case,.04)
    B('Pixel glass',(x,y-.059,z),(w*.84,.034,h*.69),screen,.013)
    B('Barcode',(x,y-.079,z),(w*.5,.02,h*.15),'night',.004)
def legs(w,h,d,trim):
    for i in [-1,1]:
        for j in [-1,1]:
            B('Tapered feet',(i*(w/2-.105),j*(d/2-.103),h/2),(.13,.125,h),trim,.023)
def base(w=1.85,h=.82,d=.825,trim='teal',cap='honey'):
    B('Recessed foot',(0,0,.093),(w-.125,d-.09,.18),'night',.03)
    B('Cabinet',(0,0,h/2),(w,d,h-.193),trim,.065)
    B('Oak top',(0,0,h-.061),(w+.034,d+.048,.122),cap,.04)
def paw(x,y,z,r=.225,ring='coral'):
    disc(x,y,z,r,ring,.052)
    for a,b,s in [(-.49,.18,.149),(-.17,.397,.17),(.17,.397,.17),(.49,.18,.149),(-.18,-.21,.243),(.18,-.21,.243),(0,-.12,.273)]:
        disc(x+a*r,y-.034,z+b*r,s*r,'white',.025)
def wheel(x,y,z,rad=.13):
    T('Rubber',(x,y,z),rad,.12,'tire',front,b=.025)
    T('Hub',(x,y,z),rad*.56,.134,'aluminium',front,b=.02)
def roll(x,y,z,r,c):
    disc(x,y,z,r,c,.17);disc(x,y-.086,z,r*.48,'cream')
def handles(y,z,x=0,c='brass'):
    B('Handle',(x,y,z),(.316,.076,.069),c,.02)
def arch(x,z,h,w,d,trim):
    for i in [-1,1]:
        B('Pillar',(x,i*(d/2-.063),z+h/2),(w,.126,h),trim,.04)
    B('Bridge',(x,0,z+h),(w,d,.115),trim,.046)
    B('Scan light',(x,0,z+h-.071),(w*.72,d-.159,.048),'electric',.016)
def rail(x,y,z,w,d=.8):
    B('Roller housing',(x,y,z),(w,d,.146),'night',.044)
    n=round(w/.17)
    for i in range(n):
        T('Power roller',(x-w/2+(i+.5)*w/n,y,z+.072),.073,d*.83,'aluminium',front)
    for i in [-1,1]:
        B('Glide strip',(x,y+i*d*.458,z+.05),(w,d*.096,.095),'gold',.025)
# Add a cute miniature potted succulent on desks/counters for cozy visual warmth.
def mini_plant(x,y,z):
    T('MiniPot',(x,y,z+.075),.105,.15,'coral',t='pot')
    T('MiniSoil',(x,y,z+.148),.092,.02,'bark')
    for dx,dy,dz,c in ((0,0,.20,'leaf'),(-.055,.02,.19,'moss'),(.055,-.02,.19,'tip'),(0,.05,.185,'moss')):
        P('Leaf',(x+dx,y+dy,z+dz),(.095,.095,.085),c)
    P('Blossom',(x,y,z+.245),(.055,.055,.045),'pink')

def desk(l):
    trim=['teal','ocean','night'][l-1]; edge=['coral','gold','electric'][l-1]
    base(1.877,.851,.814,trim,'honey' if l==1 else 'cream')
    for i in range(-5,6):
        B('Flute',(i*.153,-.414,.414),(.083,.044,.483),['darkteal','blue','teal'][l-1],.022)
    B('Counter trim',(0,-.42,.687),(1.834,.051,.081),edge,.024)
    paw(-.09,-.45,.402,.222,'coral' if l==1 else 'brass' if l==2 else 'teal')
    for i in (-1,1):
        B('Rear drawer',(i*.433,.408,.452),(.813,.023,.491),'cedar' if l==1 else trim,.02)
        handles(.438,.591,i*.433)
    parcel(.485,.021,.851,.525,'wood')
    # Cozy desktop accessories: mini potted succulent, receipt slips, and coral paw-stamp pad.
    mini_plant(-.78,.24,.851)
    B('Receipt stack',(-.06,-.18,.868),(.24,.18,.042),'label',.008)
    B('Stamp pad',(.08,.22,.868),(.16,.13,.038),'coral',.012)
    B('Desk mat',(-.512,.022,.874),(.572,.498,.045),trim)
    if l==1:
        T('Bell foot',(-.52,0,.92),.151,.071,'cedar')
        P('Service bell',(-.52,0,1.001),(.253,.253,.169),'gold')
        T('Chime',(-.52,0,1.103),.033,.067,'night')
    if l>=2:
        T('Screen neck',(-.5,0,1.018),.047,.33,'ink')
        monitor(-.5,-.033,1.217,.501,.337)
        # Cute cat-ear corner toppers on the service monitor.
        for side in (-1,1):
            P('MonEar',(-.5+side*.17,-.033,1.405),(.09,.06,.11),edge)
    if l==3:
        arch(.451,.851,.68,.188,.766,trim)
def bench(l):
    trim=['cedar','ocean','night'][l-1]
    legs(1.849,.765,.831,trim)
    B('Lower shelf',(0,0,.225),(1.812,.773,.126),'honey' if l==1 else 'steel')
    B('Brace',(0,-.328,.57),(1.821,.1,.151),trim)
    paw(0,-.392,.57,.115,'gold' if l==1 else 'coral')
    B('Worktop',(0,0,.758),(1.904,.881,.172),'honey' if l==1 else 'ice',.055)
    for j in [-1,1]:
        B('Parts box',(.394*j,0,.379),(.63,.547,.232),'coral' if j==1 else 'teal',.056)
        B('Pull grip',(.394*j,-.284,.394),(.196,.034,.044),'milk')
    z=.844
    if l>=2: rail(0,0,z+.048,1.829);z+=.198
    parcel(.347,0,z,.542,'kraft')
    # Cozy bench clipboard & sticker roll.
    B('Clipboard',(-.14,-.22,z+.024),(.26,.34,.032),'cedar',.01)
    B('ClipSheet',(-.14,-.22,z+.042),(.20,.26,.012),'label',.004)
    B('ClipGold',(-.14,-.34,z+.052),(.10,.05,.024),'gold',.006)
    if l==1:
        roll(-.54,.151,z+.163,.165,'gold')
        B('Paper',(-.334,-.145,z+.026),(.489,.263,.051),'white',.014)
    elif l==2:
        B('Sorter bin',(-.456,0,z+.158),(.477,.55,.314),'teal',.046)
        handles(-.284,z+.209,-.456)
    else: arch(-.284,z,.674,.267,.86,'ocean')
def baggage(l):
    for x in [-.587,.587]:
        for y in [-.31,.31]:wheel(x,y,.176,.176)
    B('Dolly',(0,0,.377),(1.782,.862,.172),'ocean',.055)
    B('Hazard',(0,-.425,.362),(1.71,.042,.065),'gold')
    for y in [-.361,.361]:
        beam('Handle',(-.764,y,.392),(-.88,y,1.132),.042,'ocean')
    beam('Handlebar',(-.88,-.361,1.132),(-.88,.361,1.132),.054,'orange')
    for x,c,h in [(-.435,'jade',.635),(.041,'gold',.718),(.516,'coral',.561)]:
        B('Trunk',(x,0,.46+h/2),(.424,.643,h),c,.065)
        B('Luggage strap',(x+.084,0,.46+h/2),(.069,.661,h+.015),'cream',.027)
        handles(-.335,.461+h*.58,x,'ink')
        B('Handle top',(x,0,.482+h),(.091,.232,.084),'ink',.024)
def checkout(l):
    base(1.556,.749,.752,['oak','coral','teal'][l-1],'wood' if l==1 else 'white')
    handles(-.383,.517,.398)
    if l==1:
        for i in range(2):
            B('Abacus end',(-.649+i*.781,0,1.011),(.069,.146,.526),'cedar')
        for i in range(4):
            z=.811+i*.134
            beam('Abacus rail',(-.633,0,z),(.117,0,z),.015,'brass')
            for j in range(4):
                P('Bead',(-.552+.117*j+(.206 if i%2 and j>1 else 0),0,z),(.112,.123,.123),'red' if j==0 else 'gold')
    elif l==2:
        B('Till',(-.288,0,.91),(.796,.572,.331),'milk',.07)
        handles(-.294,.863,-.288,'teal')
        monitor(-.291,.156,1.202,.7,.311,'teal')
        for x in range(4):
            for y in range(2):B('Key',(-.517+.153*x,-.181+.139*y,1.092),(.11,.091,.042),'slate' if x!=3 else 'orange')
    else:
        B('Swivel',(-.19,0,.87),(.238,.227,.304),'night')
        monitor(-.191,0,1.214,.919,.618,'ink','sky')
        for i in range(3):B('Keypad',(-.412+.211*i,-.092,1.114),(.145,.025,.06),'white')
    T('Coin stack',(.498,-.095,.822),.123,.15,'brass')
    T('Spare',(.373,.143,.779),.114,.06,'gold')
def plants(l):
    if l==1:
        B('Tiered stand',(.155,.011,.143),(1.037,.669,.285),'oak',.066)
        D.sprout(.151,0,.284,.747);D.sprout(-.635,0,0,.483)
    if l==2:
        legs(1.701,.965,.739,'teal')
        for i in range(2):
            B('Shelf',(0,0,.166+i*.737),(1.794,.728,.135),'honey')
            for j in range(3):
                x=(j-1)*.535;z=.229+i*.737
                D.sprout(x,.08,z,.366)
                for k in range(5):
                    a=k*2*pi/5
                    P('Bloom',(x+.09*sin(a),-.062,z+.47+.09*cos(a)),(.127,.085,.126),['coral','gold','rose'][(i+j)%3])
                disc(x,-.12,z+.47,.063,'white')
    if l==3:
        B('Basin',(0,0,.173),(1.838,.871,.345),'teal',.118)
        B('Pond',(0,0,.352),(1.641,.704,.035),'sky')
        for i in range(3):
            x=(i-1)*.571;h=[.8,1.414,1.044][i]
            B('Aqueduct',(x,.201,h/2),(.513,.378,h),'cream',.086)
            B('Weir',(x,-.027,h),(.431,.438,.092),'teal',.033)
            B('Waterfall',(x,-.241,(h+.362)/2),(.295,.045,h-.277),'pool',.021)
            P('Ripple',(x,-.236,.378),(.372,.245,.061),'white')
def scale(l):
    c=['coral','teal','night'][l-1]
    base(.793,.353,.714,c,'aluminium')
    T('Weigh plate',(0,-.084,.396),.331,.106,'ice')
    parcel(0,-.084,.45,.419,'honey')
    T('Column',(0,.302,.729),.063,.906,c)
    if l==1:
        disc(0,.248,1.275,.372,c,.168);disc(0,.154,1.275,.305,'white')
        beam('Pointer',(-.078,.116,1.432),(0,.116,1.246),.023,'red')
        disc(0,.105,1.265,.063,'ink')
    else:monitor(0,.237,1.105,.698,.37,c)
    if l==3:
        for x in [-1,1]:
            B('Sensor post',(x*.363,-.048,.85),(.124,.34,1.05),'teal',.055)
            B('Laser',(x*.363,-.217,.946),(.045,.036,.398),'electric')
        B('Sensor bridge',(0,-.048,1.325),(.868,.393,.183),'teal',.063)
        monitor(0,-.238,1.29,.49,.232,'night','electric')
        B('LED',(0,.368,.997),(.178,.031,.104),'coral')
def packing(l):
    if l==1:
        for i in [-1,1]:
            for j in [-1,1]:
                B('Corner',(.781*i,.336*j,.421),(.159,.174,.842),'oak')
        B('Crate block',(0,0,.365),(1.54,.627,.627),'cedar')
        for z in [.165,.404,.647]:
            for i in [-1,1]:
                B('Slat',(0,.348*i,z),(1.442,.078,.206),'honey',.015)
        B('Lid',(0,0,.771),(1.728,.847,.122),'wood')
        roll(-.5,0,1.042,.221,'red');parcel(.304,0,.827,.476,'kraft')
    if l==2:
        legs(1.74,.809,.73,'darkteal')
        for y in [-.314,.314]: B('Brace',(0,y,.537),(1.656,.12,.121),'teal')
        B('Cutting board',(0,0,.841),(1.817,.782,.174),'honey')
        B('Cutting mat',(.278,0,.933),(.949,.613,.027),'jade')
        B('Roller frame',(-.614,.009,1.069),(.406,.49,.265),'coral',.05)
        roll(-.62,-.069,1.236,.193,'sand');parcel(.3,-.051,.952,.459,'paper')
    if l==3:
        base(1.86,.583,.813,'night','teal')
        rail(0,0,.573,1.899)
        arch(-.136,.636,.704,.706,.89,'teal')
        monitor(-.126,-.396,1.107,.564,.335)
        parcel(.53,0,.801,.529,'kraft')
        for i in range(5):B('Cooling vent',(-.59+i*.111,-.409,.315),(.051,.048,.195),'steel')
def scanner(l):
    if l==1:
        T('Podium',(0,0,.065),.356,.129,'cedar')
        T('Column',(0,.019,.529),.094,.934,'oak')
        B('Clipboard',(0,0,1.08),(.76,.094,.878),'honey',.033,(-.225,0,0))
        B('Manifest',(0,-.048,1.08),(.63,.037,.751),'milk',.009,(-.225,0,0))
        for i in range(4):
            B('Ink',(-.05+i*.013,-.058-i*.031,1.225-i*.132),(.405,.024,.031),'slate',.009,(-.225,0,0))
        B('Clip',(0,.015,1.448),(.328,.092,.137),'ink')
    if l==2:
        base(.801,.687,.635,'teal','gold')
        B('Charger',(0,0,.769),(.421,.39,.205),'ink',.039)
        beam('Handle',(0,0,.747),(.08,-.12,1.235),.093,'ocean')
        B('Reader',(.074,-.11,1.227),(.419,.531,.279),'teal',.068,(.12,0,0))
        B('Emitter',(.074,-.382,1.21),(.273,.033,.079),'coral')
    if l==3:
        base(.817,.267,.751,'night','sky')
        B('Scan upright',(0,.231,.941),(.587,.313,1.467),'teal',.119)
        B('Hood',(0,0,1.571),(.808,.834,.351),'night',.074)
        B('Projected line',(0,-.406,1.576),(.617,.042,.075),'electric')
        monitor(0,.047,1.108,.505,.309)
        parcel(0,-.18,.275,.386,'wood')
def cooling(l):
    if l<3:
        h=.829 if l==1 else 1.341
        c='honey' if l==1 else 'jade'
        T('Fan foot',(0,0,.072),.338,.136,c,b=.04)
        T('Column',(0,.033,h/2),.073,h,c)
        disc(0,0,h,.435,c,.232)
        disc(0,-.117,h,.378,'night')
        for i in range(4):
            a=i*op+.453
            P('Blade',(.186*sin(a),-.169,h+.186*cos(a)),(.208,.081,.396),'milk',(0,a,0))
        disc(0,-.202,h,.102,'orange',.092)
        disc(0,.132,h,.201,'darkteal' if l==2 else 'oak',.136)
        if l==2:
            for i in range(12):
                a=pi*i/6
                beam('Safety grille',(.088*sin(a),-.252,h+.088*cos(a)),(.416*sin(a),-.14,h+.416*cos(a)),.009,'aluminium')
    else:
        base(.78,1.689,.617,'ice','azure')
        monitor(0,-.306,1.391,.532,.228)
        for i in range(8):
            B('Vent',(0,-.317,.359+i*.111),(.623,.082,.067),'ocean',.019,(-.19,0,0))
        B('Intake',(0,.306,.961),(.542,.039,.899),'slate')
def hydraulic(z,trim):
    B('Base',(0,0,.12),(1.879,.822,.205),'night',.055)
    B('Bed',(0,0,z),(1.859,.866,.159),trim,.044)
    for i in [-1,1]:
        for j in [-1,1]:
            beam('Scissor',(.702*i,.267*j,.18),(-.699*i,.269*j,z),.061,'gold' if i==1 else 'orange')
        disc(0,.319*i,(z+.18)/2,.101,'ink',.097)
    for n in range(6):
        B('Mark',(-.74+n*.256,-.435,z),(.122,.021,.157),'ink',.009,(0,.338,0))
def ramp(l):
    if l==3: hydraulic(.874,'gold');parcel(.455,.02,.956,.556,'wood');return
    c=['honey','steel'][l-1]
    for y in [-.32,.32]:
        B('Support',(.615,y,.235),(.265,.164,.469),'cedar' if l==1 else 'ink')
        B('Edge',(0,y,.307),(1.827,.129,.138),'oak' if l==1 else 'gold',.021,(0,-.26,0))
    for i in range(9):
        x=(i-4)*.207
        B('Grip',(x,0,.301+.264*x),(.2,.817,.113),c,.012,(0,-.26,0))
    if l==2:
        for x in [-.84,.755]:
            for y in [-.389,.389]:
                T('Guard post',(x,y,.521+.265*x),.037,.381,'gold')
        for y in [-.389,.389]:beam('Guard',(-.84,y,.489),(.755,y,.91),.039,'gold')
def board(l):
    c=['oak','teal','night'][l-1]
    for i in [-1,1]:
        B('Foot',(i*.31,0,.075),(.167,.617,.148),c)
        B('Post',(i*.31,.045,.773),(.091,.133,1.521),c)
    B('Frame',(0,0,1.057),(.937,.167,1.108),c,.046)
    B('Route board',(0,-.086,1.058),(.848,.038,.998),['forest','white','ocean'][l-1])
    points=[(-.317,-.123,.813),(-.194,-.123,1.239),(.124,-.123,.982),(.308,-.123,1.399)]
    for p,q in zip(points,points[1:]):beam('Route',p,q,.024,'white' if l!=2 else 'blue')
    for i,p in enumerate(points):disc(*p,.061,['gold','coral'][i%2])
    handles(-.089,.571,c='gold')
def pump(l):
    if l==1:
        for i,x in enumerate([-.441,.258]):
            c=['coral','red'][i]
            B('Jerry can',(x,0,.416),(.633,.575,.837),c,.1)
            B('Handle',(x-.105,0,.882),(.34,.206,.166),'ink',.052)
            T('Cap',(x+.191,0,.874),.085,.094,'gold')
            for j in [-1,1]:B('Bead',(x,-.284,.423),(.078,.038,.551),'brick',.016,(0,.726*j,0))
    else:
        c='red' if l==2 else 'teal'
        B('Island',(0,0,.108),(1.625,.817,.207),'aluminium',.065)
        B('Pump',(-.193,0,.844),(.882,.566,1.395),c,.136)
        monitor(-.198,-.274,1.223,.729,.452,'cream' if l==2 else 'ink','night' if l==2 else 'electric')
        B('Access',(-.194,-.284,.619),(.545,.041,.518),'milk' if l==2 else 'night',.038)
        points=[(.1,.166,1.253),(.569,.118,1.067),(.662,0,.43),(.468,-.18,.296),(.276,-.26,.967)]
        for p,q in zip(points,points[1:]):beam('Hose',p,q,.046,'ink')
        B('Plug',(.277,-.271,.977),(.134,.137,.381),'gold',.024,(0,.145,0))
        if l==3:
            for i in range(3):B('Charge',(-.194,-.311,.521+i*.113),(.28,.03,.064),'electric')
def generator(l):
    B('Cradle',(0,0,.101),(1.806,.817,.197),'oak' if l==1 else 'night',.049)
    if l<3:
        T('Dynamo',(-.268,0,.568),.368,1.065,'teal' if l==1 else 'slate',end,b=.045)
        for i in range(5):
            T('Fin',(-.613+.164*i,0,.568),.381,.059,'darkteal' if l==1 else 'ink',end)
        B('Alternator',(.473,0,.531),(.563,.612,.684),'honey' if l==1 else 'gold',.066)
        if l==1:
            T('Shaft',(.772,0,.576),.077,.137,'aluminium',end)
            beam('Hand crank',(.845,0,.577),(.845,-.189,.922),.045,'ink')
            T('Grip',(.874,-.189,.922),.075,.169,'red',end)
        else:
            B('Fuel tank',(-.148,0,1.016),(1.453,.672,.197),'coral',.057)
            T('Exhaust',(.641,.187,1.106),.081,.569,'ink')
            monitor(.462,-.29,.581,.469,.275)
    else:
        T('Base',(-.217,0,.268),.275,.221,'teal')
        T('Mast',(-.217,0,.875),.062,1.323,'milk')
        B('Nacelle',(-.217,0,1.387),(.251,.638,.267),'teal',.088)
        for i in range(3):
            a=i*2*pi/3+.22
            P('Rotor',(-.217+.347*sin(a),-.341,1.387+.347*cos(a)),(.153,.092,.72),'cream',(0,a,0))
        disc(-.217,-.386,1.387,.131,'orange',.109)
        B('Inverter',(.533,0,.512),(.552,.58,.708),'teal')
        monitor(.533,-.29,.577,.362,.219)
def storage(l):
    if l==1:
        B('Battery',(0,0,.389),(.882,.622,.778),'night',.066)
        B('Lid',(0,0,.764),(.921,.667,.147),'steel',.04)
        for i in [-1,1]:
            T('Contact',(i*.247,0,.914),.097,.177,'red' if i==1 else 'azure')
            B('Polarity',(.229*i,-.314,.443),(.204,.034,.052),'white')
        B('Positive',(.229,-.32,.443),(.046,.024,.198),'white')
    if l==2:
        base(.821,1.44,.711,'teal','gold')
        for i in range(4):
            B('Battery rack',(0,-.361,.324+i*.286),(.672,.115,.219),'ink')
            disc(-.187,-.419,.324+i*.286,.053,'electric')
    if l==3:
        T('Accumulator',(0,0,.806),.343,1.459,'teal')
        for i in range(6):T('Energy coil',(0,0,.38+i*.191),.373,.084,'electric')
        for z in [.143,1.459]:T('Housing',(0,0,z),.451,.279,'night',b=.074)
        T('Cap',(0,0,1.627),.236,.127,'gold');monitor(0,-.371,.923,.487,.386)
        B('Bus bar',(.134,.346,.812),(.178,.123,1.202),'honey')
        B('Breaker',(.139,.394,.871),(.253,.114,.364),'ink')
def panel(l):
    c=['oak','slate','teal'][l-1]
    base(.85,1.39 if l!=3 else .948,.641,c,'cedar' if l==1 else 'night')
    if l==1:
        B('Block',(0,-.322,.71),(.649,.085,.928),'milk')
        for i in [-1,1]:
            beam('Link',(i*.172,-.366,.463),(i*.172,-.408,.972),.042,'steel')
            disc(i*.172,-.361,.446,.087,'ink')
        B('Throw',(0,-.42,1.032),(.512,.085,.124),'red')
    elif l==2:
        for i in [-1,1]:
            disc(i*.196,-.338,1.023,.174,'night')
            disc(i*.196,-.369,1.023,.133,'white')
            beam('Pointer',(i*.196,-.394,1.011),(i*.196+.053,-.395,1.079),.013,'red')
        for i in range(4):B('Switch',(-.25+i*.166,-.347,.626),(.105,.115,.194),'coral' if not i else 'ink')
    else:
        B('Keybed',(0,-.13,1.011),(.735,.287,.13),'jade')
        B('Display',(0,.169,1.277),(.946,.138,.761),'night',.059)
        for i in range(7):
            h=.21+.228*sin(1.33*i)**2
            B('Live plot',(-.311+.105*i,.097,1.058+h/2),(.069,.036,h),'electric' if i<5 else 'gold')

def coffee(l):
    c=['cedar','forest','teal'][l-1]
    base(1.783,.715,.781,c,'honey' if l!=3 else 'milk')
    handles(-.389,.471,-.402);handles(-.389,.471,.402)
    T('Saucer',(.578,-.134,.746),.196,.056,'ice')
    T('Mug',(.578,-.134,.859),.143,.226,'white')
    T('Americano',(.578,-.134,.975),.114,.011,'cedar')
    if l==1:
        P('Kettle',(-.35,0,.967),(.673,.547,.491),'coral')
        T('Lid',(-.35,0,1.192),.207,.051,'milk')
        T('Knob',(-.35,0,1.245),.062,.085,'night')
        beam('Spout',(-.197,-.04,.936),(.106,-.055,1.176),.076,'coral')
        beam('Handle',(-.613,0,1.127),(-.731,0,1.388),.039,'ink')
        beam('Handle',(-.731,0,1.388),(-.099,0,1.388),.039,'ink')
        beam('Handle',(-.099,0,1.388),(-.171,0,1.131),.039,'ink')
        T('Phin',(.578,-.134,1.077),.171,.202,'aluminium')
    else:
        B('Espresso machine',(-.225,.119,1.117),(1.113,.469,.824),'red' if l==2 else 'night',.106)
        B('Group head',(-.225,-.126,1.394),(1.093,.441,.261),'steel',.06)
        B('Drip tray',(-.226,-.131,.79),(1.061,.452,.082),'aluminium')
        for x in [-.467,.021]:
            T('Valve',(x,-.179,1.237),.074,.148,'ink')
            T('Demitasse',(x,-.172,.944),.128,.235,'white')
            disc(x,-.353,1.397,.061,'electric' if l==3 else 'gold')
        if l==3:
            for x in [-.471,.015]:
                T('Hopper',(x,.058,1.68),.174,.32,'cedar',t='pot');T('Lid',(x,.058,1.843),.181,.065,'gold')
            monitor(.528,.199,1.331,.483,.327)
def lounge(l):
    if l==1:
        P('Pet bed',(0,0,.22),(1.741,.919,.453),'rose')
        P('Velvet',(0,-.032,.327),(1.458,.823,.372),'pink')
        P('Bolster',(-.468,.131,.497),(.453,.424,.311),'gold')
        B('Brand tab',(.211,-.438,.228),(.251,.06,.112),'milk')
    if l==2:
        legs(1.653,.245,.759,'cedar')
        B('Settee',(0,0,.348),(1.84,.883,.333),'berry',.123)
        B('Back',(0,.293,.711),(1.794,.326,.837),'rose',.136)
        for i in [-1,1]:
            B('Arm',(.766*i,0,.626),(.302,.874,.407),'rose',.135)
            B('Seat',(.298*i,-.114,.537),(.577,.632,.218),'pink',.089)
            P('Pillow',(.342*i,.011,.819),(.44,.264,.411),'cream' if i==1 else 'gold',(-.21,0,.221*i))
    if l==3:
        B('Felt mat',(0,0,.081),(1.822,.854,.155),'teal',.068)
        for i in [-1,1]:
            h=1.127-.33*i
            T('Sisal',(.454*i,0,h/2),.123,h,'sand')
            for j in range(1,int(h/.132)):T('Jute',(.454*i,0,.118*j),.129,.038,'oak')
            T('Nest',(.454*i,0,h),.423,.174,'rose')
            T('Pillow',(.454*i,0,h+.106),.356,.093,'pink')
        B('Cubby',(-.417,0,.517),(.849,.759,.739),'cream',.151)
        disc(-.417,-.364,.523,.257,'cedar')
        beam('String',(-.099,-.048,1.442),(-.099,-.048,1.12),.014,'gold')
        P('Toy',(-.099,-.048,1.101),(.213,.213,.213),'red')
def lift(l):
    if l==1:
        for x in [-.559,.559]:
            for y in [-.273,.273]:wheel(x,y,.125,.125)
        B('Chassis',(0,0,.227),(1.429,.597,.279),'red',.058)
        beam('Jack',(-.492,0,.265),(.438,0,.659),.115,'coral')
        T('Cradle',(.438,0,.691),.189,.135,'ink')
        beam('Lever',(-.51,0,.283),(-.839,0,1.417),.062,'aluminium')
        beam('Grip',(-.829,-.282,1.392),(-.829,.282,1.392),.069,'ink')
    elif l==2:
        B('Base',(0,0,.104),(1.875,.857,.202),'steel')
        for i in [-1,1]:
            B('Lift post',(.764*i,.055,.875),(.209,.311,1.738),'coral',.056)
            B('Hydraulic rail',(.705*i,-.089,.937),(.068,.091,1.337),'ice')
            B('Fork',(.45*i,-.061,.613),(.793,.176,.134),'gold')
            B('Cap',(.764*i,.055,1.722),(.226,.339,.121),'ink')
            for j in [-1,1]:
                B('Foot',(.363*i,.235*j,.621),(.144,.279,.151),'gold')
        monitor(-.75,-.162,1.045,.292,.297)
    else:
        hydraulic(.71,'red')
        for j in [-1,1]:
            B('Wheel channel',(0,.284*j,.835),(1.863,.221,.079),'steel')
            B('Stop',(.794,.284*j,.919),(.134,.218,.137),'gold')
def tools(l):
    if l==1:
        B('Caddy',(0,0,.294),(.876,.578,.556),'red',.061)
        B('Lid',(0,0,.58),(.901,.612,.191),'coral',.055)
        B('Handle',(0,0,.726),(.473,.163,.119),'ink',.039)
        for x in [-.273,.273]:B('Lock',(x,-.297,.472),(.129,.067,.184),'gold')
        B('Parts card',(.034,-.289,.253),(.313,.039,.146),'cream')
        B('Rear hinges',(.111,.289,.522),(.487,.051,.103),'ink')
    else:
        if l==2:
            for x in [-.309,.309]:
                for y in [-.258,.258]:wheel(x,y,.12,.12)
        h=1.159 if l==2 else 1.611;z=.15 if l==2 else 0
        B('Tool chest',(0,0,z+h/2),(.851,.641,h),'red' if l==2 else 'night',.044)
        B('Steel cap',(0,0,z+h),(.899,.725,.123),'aluminium')
        for i in range(4):
            B('Drawer',(0,-.331,z+.181+.236*i),(.745,.082,.208),'coral' if l==2 else 'teal')
            handles(-.373,z+.223+.236*i,c='ice')
        if l==3:monitor(0,-.348,1.269,.694,.367)
        else:
            for i in range(3):T('Socket',(-.23+i*.231,.031,z+h+.106),.075,.149,'steel')
def cryo(l):
    base(1.728,.704 if l==1 else .931,.818,['blue','ice','ocean'][l-1],'white')
    if l==1:
        handles(-.415,.396,c='cream')
        for x in [-.517,.517]:B('Catch',(x,-.431,.578),(.163,.081,.265),'night')
    if l==2:
        for x in [-.418,.418]:
            B('Top window',(x,0,.941),(.722,.731,.063),'sky')
            handles(-.29,.986,x,'white')
        for i in range(5):
            B('Cold vent',(-.479,-.41,.326+.072*i),(.492,.025,.032),'ocean')
        monitor(.369,-.404,.615,.52,.276)
    if l==3:
        for i in [-1,1]:
            x=.389*i
            T('Dewar',(x,0,1.246),.32,.687,'pool',b=.061)
            for z in [.972,1.393,1.613]:T('Insulation ring',(x,0,z),.337,.098,'white')
            T('Thermal seal',(x,0,1.721),.189,.116,'teal')
        monitor(0,-.409,.54,.621,.321)
        for i in [-1,1]:B('Cold strip',(.567*i,-.404,.527),(.09,.055,.44),'electric')
def coldpack(l):
    if l==1:
        B('Insulated pack',(0,0,.323),(.838,.716,.641),'ice',.061)
        B('Liner',(0,0,.646),(.732,.636,.075),'ocean')
        for i in [-1,1]:
            for j in [-1,1]: B('Ice brick',(.162*i,.122*j,.743+.05*i*j),(.253,.241,.21),'sky' if i==j else 'white',.046,(0,.133*i,.268*j))
        B('Label',(-.053,-.357,.347),(.314,.034,.211),'blue')
    if l>=2:
        base(.79,.881,.773,'ice','slate')
        monitor(0,-.391,.607,.515,.248)
        if l==2:
            B('Vacuum bag',(0,-.148,.922),(.598,.341,.083),'sky')
            B('Vacuum press',(0,.178,1.074),(.843,.385,.312),'blue',.068,(.231,0,0))
            B('Seal',(0,-.037,1.068),(.617,.063,.05),'electric')
        else:
            B('Cabinet',(0,.204,1.238),(.872,.482,.744),'ocean',.056)
            B('Slot',(0,-.148,1.499),(.871,.535,.246),'blue')
            B('Seal',(0,-.413,1.478),(.604,.062,.065),'electric')
            parcel(0,-.174,.883,.422,'sky')
def customs(l):
    if l==3:
        legs(1.676,.68,.78,'night'); rail(0,0,.727,1.912)
        arch(.039,.802,.667,.874,.887,'ocean')
        monitor(.077,-.433,1.184,.626,.431)
        parcel(-.667,0,.929,.423,'coral')
        return
    base(1.774,.782,.748,'oak' if l==1 else 'teal','honey' if l==1 else 'cream')
    for x in [-.433,.433]:
        B('Drawer',(x,-.379,.391),(.779,.043,.397),'cedar' if l==1 else 'darkteal')
        handles(-.407,.479,x)
    B('Form',(.14,-.07,.809),(.706,.438,.04),'white',.011,(0,0,.23))
    T('Stamp',(.569,.165,.841),.129,.104,'red')
    P('Seal',(.569,.165,.983),(.133,.133,.263),'cedar')
    if l==2:
        T('Lamp base',(-.663,0,.842),.151,.106,'ink')
        beam('Arm',(-.663,0,.812),(-.28,-.136,1.258),.041,'steel')
        disc(-.108,-.143,1.267,.327,'ink',.095)
        disc(-.108,-.143,1.267,.264,'glass',.115)
    else:parcel(-.497,.053,.782,.456,'kraft')
def vault(l):
    h=[.801,1.282,1.577][l-1]
    c=['oak','slate','night'][l-1]
    B('Housing',(0,0,h/2),(.869,.72,h),c,.069)
    if l==1:
        for x in [-.289,.289]:
            B('Strap',(x,0,h/2),(.115,.749,h+.023),'brass')
        B('Lid',(0,0,.689),(.911,.762,.176),'cedar')
        B('Hasp',(0,-.401,.553),(.237,.089,.261),'gold')
        disc(0,-.447,.564,.043,'ink')
        B('Iron hinge',(0,.378,.53),(.651,.089,.118),'ink')
        B('Wax seal',(-.086,.017,.801),(.299,.246,.061),'red',.029)
        B('Wax mark',(-.086,.017,.836),(.161,.094,.018),'gold',.007)
    else:
        B('Door',(0,-.355,h/2),(.724,.097,h-.229),'ink',.064)
        for j in range(3):B('Vent',(.085,.363,h*.55+j*.1),(.394,.036,.049),'steel' if l==3 else 'night')
        B('Panel',(0,-.396,h/2),(.654,.052,h-.31),c)
        if l==2:
            disc(0,-.42,.713,.207,'night')
            for i in range(3):B('Spoke',(0,-.448,.713),(.51,.033,.049),'ice',.011,(0,i*pi/3,0))
            disc(0,-.459,.713,.089,'brass',.026)
        if l==3:
            monitor(0,-.422,1.107,.546,.337,'teal')
            for x in [-1,0,1]:
                for y in range(3):disc(.129*x,-.433,.522+y*.136,.037,'white' if x<1 else 'gold')
def helipad(l):
    h=[.075,.269,.346][l-1]
    B('Plate',(0,0,h/2),(1.859,.867,h),'night',.072)
    B('Landing strip',(-.237,0,h+.026),(1.128,.742,.055),'teal',.044)
    for x in [-.457,-.05]:B('H', (x,0,h+.065),(.119,.557,.04),'white')
    B('H',(-.254,0,h+.068),(.377,.103,.044),'white')
    for x in [-.788,.788]:
        for y in [-.329,.329]: T('Beacon',(x,y,h+.056),.062,.102,'gold' if l<2 else 'electric')
    for x in [.437,.575,.716]:B('Arrow',(x,0,h+.044),(.066,.327,.038),'gold')
    if l==2:
        for y in [-.315,.315]:
            T('Mast',(.892,y,.347),.039,.667,'gold')
            P('Beacon',(.892,y,.686),(.119,.119,.143),'red')
    if l==3:
        B('Charger',(.604,.028,.698),(.398,.542,.741),'teal',.069)
        monitor(.604,-.233,.886,.329,.201)
        for y in [-.12,.12]:T('Terminal',(.599,y,1.104),.065,.127,'gold')
def radar(l):
    T('Pedestal',(0,0,.128),.421,.255,'ocean',b=.052)
    T('Aerial',(0,0,.694),.084,1.121,'steel')
    monitor(0,-.317,.245,.461,.221)
    if l==1:
        for i in range(4):
            B('Receiver',(0,0,.714+.224*i),(.8-.104*i,.104,.065),'milk')
        T('Cap',(0,0,1.479),.067,.232,'red')
    if l==2:
        P('Dish',(0,0,1.171),(.94,.248,.967),'milk',(-.601,0,0))
        P('Sensor',(0,-.077,1.24),(.71,.146,.728),'sky',(-.601,0,0))
        beam('Receiver',(0,0,1.217),(0,-.348,1.501),.035,'ink')
        P('Tip',(0,-.357,1.526),(.144,.122,.133),'red')
    if l==3:
        T('Spindle',(0,0,.902),.294,.164,'teal')
        B('Array',(0,0,1.313),(.902,.304,.701),'night',.063)
        for i in range(4):
            for j in range(3):
                B('Radiator',(-.297+.199*i,-.168,1.12+.193*j),(.169,.063,.151),'sky' if i!=3 else 'electric')
        T('Pilot',(.285,0,1.735),.071,.163,'red')

# ROOM ITEMS THAT OPEN WITH THE ROOM TIER (tier-2 and tier-3 rooms)
def tilt(c,a,u,v,off=0):
    # Point on a panel centred at c and tipped forward by a around X.
    return (c[0]+u,c[1]+v*cos(a)-off*sin(a),c[2]+v*sin(a)+off*cos(a))
def rotor_drone(x,y,z,s=1,body='white',trim='teal'):
    P('Drone body',(x,y,z),(.36*s,.36*s,.16*s),body)
    for i in range(4):
        a=pi/4+i*op;ex,ey=x+.27*s*cos(a),y+.27*s*sin(a)
        beam('Drone arm',(x,y,z),(ex,ey,z+.03*s),.02*s,'ink')
        T('Rotor',(ex,ey,z+.06*s),.12*s,.015,trim)
    B('Drone eye',(x,y-.17*s,z),(.12*s,.03,.05*s),'electric')
def display(l):
    if l==1:
        B('Shelf back',(0,.19,.66),(.84,.06,1.3),'oak',.02)
        for i in [-1,1]:B('Shelf side',(.4*i,0,.66),(.05,.44,1.3),'cedar',.015)
        for z in [.06,.5,.94]:B('Shelf board',(0,0,z),(.82,.42,.05),'honey',.012)
        parcel(-.19,-.02,.085,.3,'kraft');parcel(.16,-.02,.085,.27,'coral')
        P('Jar',(-.2,-.04,.66),(.18,.18,.27),'jade');P('Jar',(.02,-.04,.64),(.16,.16,.23),'gold');P('Jar',(.22,-.04,.65),(.15,.15,.25),'rose')
        T('Mini pot',(0,-.05,1.04),.12,.17,'coral',t='pot');P('Leaf',(0,-.05,1.2),(.24,.24,.22),'leaf')
    elif l==2:
        B('Plinth',(0,0,.21),(.84,.6,.42),'coral',.05)
        B('Kick',(0,-.31,.07),(.76,.02,.08),'gold',.005)
        B('Glass case',(0,0,.86),(.78,.54,.86),'window',.02)
        for x in [-1,1]:
            for y in [-1,1]:B('Brass post',(x*.38,y*.26,.86),(.04,.04,.88),'gold',.01)
        B('Lid',(0,0,1.32),(.84,.6,.07),'gold',.02);B('Case light',(0,0,1.275),(.62,.36,.02),'glow')
        T('Stand',(0,0,.47),.14,.08,'milk');parcel(0,0,.51,.34,'red');B('Price tag',(0,-.31,.33),(.32,.015,.12),'cream',.005)
    else:
        T('Pedestal',(0,0,.2),.43,.4,'hull',b=.07);T('Glow ring',(0,0,.41),.44,.035,'led')
        T('Projector lens',(0,0,.45),.2,.06,'void')
        T('Holo beam',(0,0,.86),.38,.76,'holo',t='cone')
        parcel(0,0,.72,.32,'teal');T('Halo',(0,0,1.25),.33,.03,'led');T('Halo',(0,0,1.36),.24,.025,'violet')
def kiosk(l):
    if l==1:
        T('Post foot',(0,0,.06),.3,.1,'ink')
        B('Drop box',(0,0,.62),(.6,.5,1.0),'red',.09)
        P('Dome',(0,0,1.12),(.6,.5,.34),'red')
        B('Slot',(0,-.255,.92),(.36,.02,.06),'night',.005);B('Slot lip',(0,-.262,.96),(.42,.02,.03),'gold',.005)
        B('Sign',(0,-.255,.6),(.34,.02,.22),'cream',.01);paw(0,-.27,.6,.08,'gold')
        B('Hatch',(0,-.255,.26),(.4,.02,.22),'brick',.01);handles(-.27,.26,c='gold')
    elif l==2:
        B('Locker bank',(0,.03,.8),(.86,.46,1.6),'teal',.05)
        for i in range(3):
            for j in range(4):
                x=(i-1)*.27;z=.24+j*.37
                if i==1 and j==2:continue
                B('Locker door',(x,-.205,z),(.24,.02,.33),'milk',.02);B('Door lamp',(x+.08,-.218,z+.12),(.04,.01,.04),'lime' if (i+j)%3 else 'red')
        monitor(0,-.215,1.01,.24,.28,'night','electric')
        B('Crown',(0,.03,1.63),(.9,.5,.07),'gold',.02)
    else:
        T('Base',(0,0,.07),.4,.14,'void');T('Base glow',(0,0,.15),.41,.03,'led')
        P('Body',(0,0,.62),(.6,.5,.98),'hull')
        B('Face',(0,-.2,.82),(.34,.12,.36),'void',.06);B('Face screen',(0,-.262,.82),(.28,.02,.27),'screen',.02)
        for x in [-.07,.07]:P('Eye',(x,-.272,.87),(.05,.02,.06),'white')
        B('Parcel tray',(0,-.24,.42),(.38,.18,.04),'hull2',.01);parcel(0,-.24,.44,.2,'violet')
        T('Antenna',(0,0,1.18),.015,.16,'hull2');P('Antenna tip',(0,0,1.27),(.07,.07,.07),'led')
        for i in [-1,1]:beam('Arm',(.28*i,0,.72),(.33*i,-.16,.52),.04,'hull2')
def belt(l):
    if l==1:
        for x in [-.6,.6]:
            for y in [-1,1]:beam('Trestle',(x+.12*y,y*.3,0),(x,y*.28,.62+.1*x),.035,'cedar')
        B('Chute',(0,0,.7),(1.84,.62,.06),'oak',.02,(0,-.11,0))
        for y in [-1,1]:B('Chute wall',(0,.31*y,.79),(1.84,.04,.18),'honey',.012,(0,-.11,0))
        parcel(-.45,0,.78,.3,'kraft');parcel(.25,0,.69,.26,'coral')
    elif l==2:
        for x in [-.72,.72]:
            for y in [-1,1]:B('Leg',(x,y*.3,.29),(.07,.07,.58),'steel',.01)
        rail(0,0,.6,1.84,.66)
        for y in [-1,1]:B('Side guard',(0,.36*y,.74),(1.84,.04,.12),'gold',.01)
        parcel(-.42,0,.7,.32,'kraft');parcel(.38,0,.7,.28,'blue')
        B('Motor',(.8,.0,.32),(.22,.3,.3),'teal',.04)
    else:
        B('Maglev bed',(0,0,.28),(1.86,.66,.56),'hull',.08)
        for y in [-1,1]:B('Bed glow',(0,.331*y,.42),(1.82,.01,.04),'led')
        B('Track',(0,0,.58),(1.8,.36,.04),'void',.01);B('Track glow',(0,0,.605),(1.74,.08,.012),'violet')
        for x,c in [(-.5,'kraft'),(.42,'teal')]:
            parcel(x,0,.78,.3,c);T('Lift field',(x,0,.69),.17,.02,'holo')
        for x in [-.12]:
            for y in [-1,1]:B('Gate post',(x,.3*y,.92),(.08,.08,.7),'hull2',.03)
            B('Gate',(x,0,1.29),(.12,.7,.1),'hull2',.03);B('Scan plane',(x,0,.95),(.02,.56,.62),'holo',.005)
def picker(l):
    if l==1:
        for x in [-.28,.28]:
            for y in [-.2,.2]:wheel(x,y,.08,.08)
        B('Cart deck',(0,0,.2),(.74,.5,.05),'oak',.015)
        for x in [-1,1]:
            for y in [-1,1]:B('Corner post',(x*.35,y*.23,.5),(.04,.04,.6),'cedar',.01)
        B('Cart shelf',(0,0,.62),(.74,.5,.04),'honey',.012)
        beam('Push bar',(-.35,.23,.8),(-.35,-.23,.8),.03,'ink')
        parcel(-.12,0,.225,.3,'kraft');parcel(.17,.02,.225,.24,'coral');parcel(0,0,.645,.26,'gold')
    elif l==2:
        B('AGV chassis',(0,0,.17),(.82,.62,.26),'gold',.07)
        B('Bumper',(0,-.31,.12),(.78,.04,.08),'ink',.02)
        for x in [-.3,.3]:wheel(x,-.27,.08,.07)
        T('Lidar',(0,.18,.36),.09,.12,'night');B('Lidar band',(0,.18,.37),(.19,.19,.03),'electric',.005)
        B('Lift deck',(0,0,.32),(.7,.52,.05),'night',.02);parcel(-.06,-.02,.345,.36,'kraft')
        B('Status strip',(0,-.312,.22),(.5,.01,.03),'lime')
    else:
        T('Turntable',(0,0,.09),.36,.18,'hull',b=.05);T('Turntable glow',(0,0,.19),.37,.02,'led')
        T('Shoulder',(0,0,.32),.17,.26,'void')
        beam('Upper arm',(0,0,.42),(.12,-.05,.96),.075,'hull')
        P('Elbow',(.12,-.05,.96),(.17,.17,.17),'void')
        beam('Forearm',(.12,-.05,.96),(-.15,-.18,1.12),.06,'hull')
        P('Wrist',(-.15,-.18,1.12),(.12,.12,.12),'led')
        for i in [-1,1]:beam('Gripper',(-.15,-.18,1.1),(-.2+.06*i,-.2,.98),.02,'hull2')
        parcel(-.2,-.2,.72,.24,'violet')
def labeler(l):
    if l==1:
        legs(.78,.62,.6,'oak');B('Table top',(0,0,.64),(.82,.64,.05),'honey',.015)
        roll(-.18,-.05,.79,.14,'cream')
        B('Label sheet',(.16,-.04,.672),(.3,.22,.01),'paper',.003)
        for i in range(3):B('Ink line',(.16,-.1+i*.05,.678),(.22,.012,.004),'slate',.001)
        beam('Pen',(.06,.14,.675),(.3,.1,.68),.014,'blue')
        parcel(.15,.16,.665,.2,'kraft')
    elif l==2:
        B('Stand',(0,0,.32),(.62,.5,.64),'slate',.04);B('Stand top',(0,0,.66),(.68,.56,.05),'ink',.015)
        B('Printer',(0,.05,.84),(.56,.42,.32),'cream',.06)
        B('Printer lid',(0,.08,1.02),(.52,.34,.06),'teal',.03)
        B('Label out',(0,-.2,.76),(.22,.12,.008),'paper',.002,(-.5,0,0))
        monitor(.17,-.17,.95,.16,.1,'ink','electric')
        roll(0,.12,1.08,.09,'white')
    else:
        B('Labeler body',(0,.12,.62),(.78,.36,1.24),'hull',.07)
        B('Belt',(0,-.18,.38),(.82,.3,.08),'void',.02);B('Belt glow',(0,-.333,.38),(.78,.01,.03),'led')
        B('Head',(0,-.06,.92),(.3,.36,.18),'hull2',.04)
        B('Scan light',(0,-.18,.52),(.24,.26,.01),'electric',.002)
        parcel(0,-.18,.42,.24,'kraft');B('Smart label',(.126,-.2,.53),(.01,.12,.07),'led',.002)
        monitor(.24,-.07,1.12,.22,.14,'void','screen')
def courier(l):
    if l==1:
        for x in [-.62,.55]:wheel(x,0,.27,.26)
        beam('Down tube',(-.62,0,.27),(-.1,0,.62),.03,'teal');beam('Top tube',(-.1,0,.62),(.4,0,.72),.03,'teal')
        beam('Chain stay',(-.62,0,.27),(.05,0,.27),.025,'teal');beam('Seat tube',(.05,0,.27),(-.05,0,.76),.03,'teal')
        P('Saddle',(-.05,0,.8),(.18,.1,.06),'ink');beam('Fork',(.55,0,.27),(.42,0,.86),.03,'ink')
        beam('Handlebar',(.42,-.18,.88),(.42,.18,.88),.025,'ink')
        B('Cargo box',(-.6,0,.67),(.46,.42,.32),'cedar',.03);B('Box lid',(-.6,0,.84),(.48,.44,.04),'oak',.01)
        parcel(-.6,0,.86,.24,'kraft')
    elif l==2:
        for x in [-.6,.62]:wheel(x,0,.17,.16)
        B('Deck',(0,0,.22),(1.2,.3,.08),'night',.03)
        beam('Stem',(.62,0,.2),(.5,0,1.0),.04,'coral')
        beam('Bar',(.5,-.24,1.02),(.5,.24,1.02),.03,'ink')
        P('Seat',(-.22,0,.6),(.34,.24,.1),'ink');B('Seat post',(-.22,0,.42),(.06,.06,.36),'steel',.01)
        B('Cargo pod',(-.62,0,.62),(.48,.46,.42),'coral',.07);B('Pod lid',(-.62,0,.84),(.5,.48,.04),'white',.02)
        B('Head lamp',(.56,-.04,.82),(.06,.12,.08),'glow',.01)
    else:
        B('Launch pad',(0,0,.06),(1.82,.82,.12),'hull',.05)
        B('Pad ring',(0,0,.125),(1.6,.62,.012),'led',.004);B('H',(-.5,0,.13),(.06,.36,.01),'white',.002)
        rotor_drone(.12,0,.68,1.5,'hull','led')
        parcel(.12,0,.3,.26,'violet');beam('Tether',(.12,0,.6),(.12,0,.52),.012,'hull2')
        T('Charger',(-.7,0,.3),.12,.36,'hull2');T('Charger glow',(-.7,0,.5),.13,.03,'led')
def solar(l):
    a=.62
    if l==1:
        for x in [-.4,.4]:
            beam('A-frame',(x,-.22,0),(x,.1,.62),.03,'oak');beam('A-frame',(x,.32,0),(x,.1,.62),.03,'oak')
        c=(0,0,.5);B('Panel',c,(1.1,.62,.04),'navy',.012,(a,0,0))
        for i in range(1,4):B('Cell line',tilt(c,a,-.55+i*.275,0,.025),(.012,.6,.01),'white',.002,(a,0,0))
        B('Cell line',tilt(c,a,0,0,.025),(1.08,.012,.01),'white',.002,(a,0,0))
        beam('Cable',(.4,.25,.2),(.8,.3,0),.02,'ink')
    elif l==2:
        for x in [-.75,0,.75]:B('Rack leg',(x,.15,.3),(.06,.06,.6),'steel',.01)
        for k,x in enumerate([-.45,.45]):
            c=(x,0,.62);B('Panel',c,(.84,.66,.04),'blue',.012,(a,0,0))
            for i in range(1,3):B('Cell line',tilt(c,a,-.42+i*.28,0,.025),(.012,.64,.01),'white',.002,(a,0,0))
            for j in range(1,3):B('Cell line',tilt(c,a,0,-.33+j*.22,.025),(.82,.012,.01),'white',.002,(a,0,0))
        B('Inverter',(.0,.3,.2),(.3,.14,.28),'aluminium',.03);B('Inverter lamp',(0,.228,.26),(.06,.01,.03),'lime')
    else:
        B('Base',(0,.1,.12),(1.84,.56,.24),'hull',.07);B('Base glow',(0,-.181,.14),(1.76,.01,.03),'led')
        for k,x in enumerate([-.46,.46]):
            T('Mast',(x,.12,.42),.05,.4,'hull2')
            c=(x,0,.72);B('Panel',c,(.86,.68,.04),'void',.012,(a,0,0))
            for i in range(3):
                for j in range(3):B('Quantum cell',tilt(c,a,-.28+i*.28,-.22+j*.22,.025),(.24,.18,.01),'violet' if (i+j)%2 else 'electric',.002,(a,0,0))
        P('Collector orb',(0,.18,.92),(.2,.2,.2),'glow');T('Orb ring',(0,.18,.92),.16,.02,'led')
def coil(l):
    if l==1:
        B('Transformer',(0,0,.36),(.62,.5,.72),'slate',.04)
        for i in range(6):B('Cooling fin',(-.25+i*.1,-.27,.36),(.04,.06,.6),'steel',.01)
        for x in [-.16,.16]:
            for k in range(4):T('Insulator',(x,0,.78+k*.08),.08-.008*k,.05,'cream')
            T('Terminal',(x,0,1.1),.03,.06,'brass')
        B('Warning',(0,-.252,.5),(.2,.01,.18),'gold',.005)
    elif l==2:
        T('Coil base',(0,0,.13),.36,.26,'ink',b=.04)
        T('Coil core',(0,0,.68),.13,.86,'cream')
        for k in range(10):T('Copper winding',(0,0,.32+k*.075),.145,.03,'brass')
        P('Toroid',(0,0,1.18),(.66,.66,.16),'aluminium');T('Top post',(0,0,1.08),.04,.12,'steel')
        for a in [.3,1.9,3.6]:beam('Spark',(.33*cos(a),.33*sin(a),1.18),(.45*cos(a+.3),.45*sin(a+.3),1.32),.012,'electric')
    else:
        T('Core base',(0,0,.14),.42,.28,'hull',b=.06);T('Base glow',(0,0,.29),.43,.03,'led')
        T('Containment',(0,0,.78),.3,.98,'holo')
        P('Plasma',(0,0,.78),(.3,.3,.56),'violet');P('Plasma heart',(0,0,.78),(.16,.16,.3),'glow')
        for z in [.36,.78,1.2]:T('Field ring',(0,0,z),.32,.035,'led')
        T('Core cap',(0,0,1.33),.36,.12,'hull',b=.04);T('Cap lens',(0,0,1.4),.12,.03,'violet')
def gameset(l):
    if l==1:
        legs(.76,.5,.76,'cedar');B('Table top',(0,0,.54),(.8,.8,.05),'oak',.015)
        for i in range(4):
            for j in range(4):B('Square',(-.27+i*.18,-.27+j*.18,.57),(.17,.17,.01),'cream' if (i+j)%2 else 'red',.002)
        for x,y,c in [(-.27,-.27,'night'),(.09,-.09,'night'),(-.09,.27,'white'),(.27,.09,'white')]:T('Piece',(x,y,.6),.06,.05,c)
        P('Dice',(.3,-.3,.62),(.06,.06,.06),'white')
    elif l==2:
        B('Cabinet',(0,.05,.78),(.62,.56,1.56),'night',.05)
        for i in [-1,1]:B('Side art',(.315*i,.05,.86),(.01,.5,1.2),'coral',.004)
        B('Screen bezel',(0,-.13,1.1),(.5,.2,.42),'ink',.03,(.35,0,0))
        B('Screen',(0,-.235,1.1),(.42,.02,.33),'screen',.01,(.35,0,0))
        B('Control desk',(0,-.24,.8),(.6,.3,.1),'coral',.03,(-.25,0,0))
        beam('Joystick',(-.14,-.27,.84),(-.14,-.27,.94),.015,'ink');P('Ball top',(-.14,-.27,.95),(.06,.06,.06),'red')
        for i in range(3):T('Button',(.06+i*.08,-.28,.86),.025,.02,['gold','sky','lime'][i])
        B('Marquee',(0,-.21,1.48),(.56,.04,.14),'glow',.01)
    else:
        T('Pod base',(0,0,.08),.42,.16,'void');T('Base glow',(0,0,.17),.43,.03,'led')
        P('Pod shell',(0,.08,.72),(.82,.7,1.18),'hull')
        P('Pod opening',(0,-.16,.72),(.6,.3,.86),'void')
        B('Seat',(0,-.02,.52),(.46,.4,.12),'violet',.05);B('Seat back',(0,.14,.78),(.44,.1,.44),'violet',.05)
        P('Headset',(0,-.04,1.0),(.2,.14,.08),'hull2');B('Visor',(0,-.11,1.0),(.16,.01,.04),'led')
        T('Pod halo',(0,.08,1.33),.26,.025,'led')
def tank(l):
    if l==1:
        T('Stand',(0,0,.32),.26,.64,'cedar',t='pot');T('Stand top',(0,0,.65),.3,.04,'oak')
        P('Bowl',(0,0,.9),(.62,.62,.52),'window');P('Water',(0,0,.86),(.56,.56,.4),'pool')
        for x,z,c in [(-.08,.9,'orange'),(.12,.82,'gold')]:P('Goldfish',(x,-.28,z),(.11,.04,.07),c);P('Tail',(x+.07,-.28,z),(.05,.03,.06),c)
        P('Pebbles',(0,0,.69),(.4,.4,.06),'sand')
    elif l==2:
        B('Cabinet',(0,0,.28),(.84,.6,.56),'teal',.05);handles(-.302,.3,c='gold')
        B('Tank glass',(0,0,.92),(.82,.58,.7),'window',.02);B('Tank water',(0,0,.89),(.76,.52,.6),'pool',.01)
        B('Hood',(0,0,1.3),(.86,.62,.08),'ink',.02);B('Tank light',(0,0,1.255),(.6,.3,.02),'glow')
        B('Gravel',(0,0,.62),(.76,.52,.06),'sand',.01)
        for x,c in [(-.25,'coral'),(.05,'rose'),(.27,'jade')]:P('Coral',(x,-.12,.74),(.14,.12,.2),c)
        for x,z,c in [(-.1,.98,'orange'),(.18,1.06,'gold'),(-.25,1.1,'sky')]:P('Fish',(x,-.282,z),(.1,.03,.06),c)
    else:
        T('Base',(0,0,.14),.42,.28,'hull',b=.06);T('Base glow',(0,0,.29),.43,.03,'led')
        T('Holo tank',(0,0,.84),.38,1.1,'holo');T('Holo water',(0,0,.82),.34,.98,'pool')
        for x,z,c in [(-.12,.62,'violet'),(.14,.86,'led'),(-.06,1.1,'orange'),(.16,1.2,'violet')]:P('Neon fish',(x,-.3,z),(.12,.03,.07),c)
        for z in [.32,1.36]:T('Tank ring',(0,0,z),.4,.04,'led')
        T('Tank cap',(0,0,1.44),.4,.1,'hull',b=.03)
def washbay(l):
    if l==1:
        P('Puddle',(0,-.02,.012),(1.6,.62,.02),'sky')
        T('Bucket',(-.55,0,.2),.2,.4,'azure',b=.02,t='pot');T('Suds',(-.55,0,.39),.17,.04,'white')
        for k in range(4):T('Hose coil',(.2,.1,.05+k*.06),.26-.01*k,.05,'jade',t='drum')
        beam('Hose',(.2,-.15,.2),(.62,-.2,.3),.025,'jade');B('Nozzle',(.66,-.2,.32),(.1,.05,.05),'gold',.01)
        B('Sponge',(-.15,-.2,.06),(.2,.13,.1),'gold',.03)
    elif l==2:
        P('Foam',(0,-.05,.012),(1.7,.66,.02),'white')
        for x in [-.5,-.12]:wheel(x,.26,.12,.12)
        B('Washer body',(-.32,0,.42),(.56,.48,.6),'gold',.07);B('Washer cap',(-.32,0,.74),(.5,.42,.06),'ink',.02)
        T('Motor',(-.32,-.05,.86),.13,.18,'red');beam('Handle',(-.6,.2,.6),(-.6,.2,1.0),.025,'ink')
        beam('Hose',(-.05,-.1,.4),(.5,-.15,.12),.03,'ink');beam('Lance',(.5,-.15,.12),(.86,-.12,.5),.025,'steel')
        B('Trigger',(.6,-.14,.24),(.08,.05,.1),'red',.01)
    else:
        P('Wash film',(0,0,.012),(1.8,.7,.02),'pool')
        for x in [-.82,.82]:B('Arch post',(x,0,.7),(.14,.6,1.4),'hull',.05);B('Post glow',(x,-.301,.7),(.04,.01,1.2),'led')
        B('Arch beam',(0,0,1.44),(1.78,.6,.14),'hull',.05);B('Beam glow',(0,-.301,1.44),(1.6,.01,.04),'led')
        for x in [-.45,.45]:
            T('Brush',(x,0,.72),.18,1.22,'blue');
            for k in range(5):T('Bristle ring',(x,0,.2+k*.26),.2,.05,'electric')
        for x in [-.6,-.2,.2,.6]:T('Spray',(x,0,1.33),.03,.08,'void')
def repairbot(l):
    if l==1:
        for x in [-.25,.25]:
            for y in [-.18,.18]:wheel(x,y,.07,.07)
        B('Tray',(0,0,.22),(.64,.46,.08),'red',.02);B('Tray',(0,0,.62),(.64,.46,.08),'red',.02)
        for x in [-1,1]:B('Side bar',(x*.3,0,.45),(.04,.42,.5),'ink',.01)
        beam('Wrench',(-.18,-.05,.68),(.12,.05,.68),.02,'steel');T('Wrench head',(.14,.05,.68),.05,.03,'steel')
        T('Oil can',(.18,-.08,.36),.07,.2,'gold');B('Rag',(-.15,.05,.27),(.2,.16,.03),'cream',.01)
    elif l==2:
        T('Base',(0,0,.06),.32,.12,'ink');B('Pedestal',(0,.05,.5),(.3,.26,.8),'slate',.04)
        monitor(0,-.06,1.06,.56,.38,'teal','electric')
        B('Keyboard',(0,-.2,.86),(.4,.18,.04),'ink',.01,(-.3,0,0))
        beam('Cable',(.15,-.05,.6),(.32,-.2,.15),.022,'gold');B('OBD plug',(.34,-.22,.12),(.08,.06,.1),'ink',.01)
    else:
        for y in [-.16,.16]:B('Tread',(0,y,.1),(.62,.12,.2),'void',.06)
        P('Bot body',(0,0,.5),(.56,.46,.58),'hull')
        P('Bot head',(0,-.02,.92),(.36,.32,.26),'hull2');B('Visor',(0,-.17,.93),(.26,.02,.07),'led',.01)
        T('Antenna',(0,0,1.1),.012,.14,'hull2');P('Antenna tip',(0,0,1.18),(.06,.06,.06),'violet')
        beam('Arm',(-.27,0,.6),(-.4,-.2,.4),.04,'hull2');beam('Arm',(.27,0,.6),(.42,-.18,.62),.04,'hull2')
        beam('Wrench',(.42,-.18,.62),(.44,-.3,.82),.02,'electric');B('Chest light',(0,-.23,.5),(.14,.01,.08),'violet',.005)
def icemaker(l):
    if l==1:
        B('Ice chest',(0,0,.28),(.78,.54,.56),'white',.07);B('Chest lid',(0,0,.6),(.8,.56,.08),'blue',.03)
        handles(-.28,.42,c='blue')
        for x,y,z in [(-.2,-.05,.68),(0,.05,.69),(.18,-.06,.68),(-.06,-.12,.75)]:B('Ice cube',(x,y,z),(.13,.13,.12),'ice',.03,(0,.3,.5))
    elif l==2:
        B('Ice machine',(0,.02,.66),(.7,.56,1.32),'aluminium',.05)
        B('Bin door',(0,-.265,.42),(.56,.02,.42),'slate',.02);B('Bin window',(0,-.276,.46),(.4,.01,.22),'ice',.005)
        B('Dispenser',(0,-.23,.98),(.36,.12,.28),'ink',.03);monitor(.2,-.28,1.18,.18,.1,'ink','electric')
        for x in [-.1,.08]:B('Ice cube',(x,-.28,.85),(.08,.06,.08),'ice',.02)
    else:
        T('Forge base',(0,0,.12),.42,.24,'hull',b=.06);T('Base glow',(0,0,.25),.43,.03,'led')
        for x,y,h,rot in [(0,0,.9,0),(-.18,.05,.6,.3),(.17,-.04,.68,-.25),(.04,.16,.5,.15)]:
            B('Ice crystal',(x,y,.26+h/2),(.16,.16,h),'ice',.03,(rot,rot*.6,.4));B('Crystal core',(x,y,.26+h/2),(.06,.06,h*.8),'led',.01,(rot,rot*.6,.4))
        T('Frost halo',(0,0,1.0),.3,.025,'led')
def chiller(l):
    if l==1:
        B('Cooler body',(0,0,.5),(.62,.5,1.0),'sky',.08);B('Water tank',(0,.0,.16),(.6,.48,.24),'blue',.05)
        T('Fan grille',(0,-.26,.66),.22,.02,'white',front);T('Fan hub',(0,-.275,.66),.06,.03,'ink',front)
        for i in range(6):beam('Grille wire',(-.2,-.272,.46+i*.08),(.2,-.272,.46+i*.08),.006,'ink')
        for x in [-.2,.2]:wheel(x,.0,.06,.06)
        P('Mist',(0,-.36,.95),(.3,.12,.16),'cloud')
    elif l==2:
        B('Chiller body',(0,0,.42),(.8,.6,.84),'ice',.05)
        T('Top fan',(0,0,.87),.32,.06,'night');T('Fan hub',(0,0,.91),.08,.04,'aluminium')
        for i in range(3):B('Fan blade',(0,0,.9),(.56,.08,.01),'steel',.005,(0,0,i*pi/3))
        for x in [-.2,.2]:beam('Pipe',(x,-.3,.3),(x,-.42,.06),.04,'blue')
        monitor(0,-.31,.6,.4,.18,'slate','electric')
    else:
        T('Tank',(0,0,.74),.3,1.26,'white',b=.08)
        for z in [.3,.7,1.1]:T('Frost ring',(0,0,z),.32,.06,'ice')
        T('Tank cap',(0,0,1.4),.2,.1,'hull');T('Valve wheel',(0,-.2,1.4),.1,.02,'electric',front)
        for x in [-1,1]:B('Cryo strip',(.22*x,-.21,.74),(.04,.02,.9),'led',.005,(0,0,.6*x))
        B('Base',(0,0,.06),(.82,.62,.12),'hull',.04);B('Base glow',(0,-.311,.06),(.74,.01,.03),'led')
        P('Vapor',(-.15,-.25,.24),(.3,.14,.12),'cloud');P('Vapor',(.18,-.22,.18),(.24,.12,.1),'cloud')
def xray(l):
    if l==1:
        legs(1.8,.66,.72,'oak');B('Table top',(0,0,.7),(1.84,.76,.06),'honey',.015)
        parcel(-.5,0,.73,.36,'kraft');B('Open flap',(-.5,-.2,.98),(.34,.02,.18),'kraft',.005,(.6,0,0))
        B('Checklist',(.2,-.1,.735),(.3,.22,.01),'paper',.003);beam('Pen',(.2,.08,.74),(.42,.02,.745),.012,'red')
        T('Magnifier',(.6,0,.75),.12,.02,'window');beam('Handle',(.6,-.12,.75),(.72,-.28,.75),.02,'ink')
    elif l==2:
        B('Belt base',(0,0,.3),(1.86,.62,.6),'slate',.05)
        B('Belt',(0,0,.62),(1.84,.5,.04),'night',.01)
        B('Tunnel',(.1,0,.92),(.9,.66,.66),'ice',.06);B('Tunnel mouth',(-.36,0,.84),(.02,.5,.42),'night',.005)
        for i in range(5):B('Lead curtain',(-.37,-.2+i*.1,.84),(.01,.08,.4),'slate',.002)
        monitor(.1,-.34,1.0,.42,.28,'ink','electric');parcel(-.7,0,.64,.3,'kraft')
    else:
        B('Scanner bed',(0,0,.26),(1.86,.62,.52),'hull',.07);B('Bed glow',(0,-.311,.36),(1.8,.01,.04),'led')
        B('Belt',(0,0,.54),(1.84,.46,.04),'void',.01)
        for y in [-1,1]:B('Gate post',(0,.3*y,.98),(.12,.1,.92),'hull',.04)
        B('Gate arch',(0,0,1.46),(.18,.72,.14),'hull',.04);B('Arch glow',(-.091,0,1.46),(.01,.6,.05),'led')
        B('Scan plane',(0,0,.96),(.02,.5,.8),'holo',.005)
        parcel(-.55,0,.56,.3,'kraft');parcel(.55,0,.56,.28,'teal');B('Cleared',(.55,-.15,.74),(.12,.01,.06),'lime',.002)
def forklift(l):
    if l==1:
        for k in (-1,1):B('Pallet board',(0,k*.14,.06),(.84,.18,.04),'oak',.01)
        for x in (-.32,0,.32):B('Pallet block',(x,0,.03),(.12,.46,.05),'wood',.01)
        D.crate(0,0,.08,.4)
        for y in [-.12,.12]:B('Fork',(.08,y,.1),(.66,.08,.04),'red',.01)
        B('Jack body',(.44,0,.2),(.16,.3,.28),'red',.03);beam('Tiller',(.46,0,.3),(.62,0,.92),.03,'ink')
        beam('Grip',(.62,-.14,.92),(.62,.14,.92),.03,'ink')
    elif l==2:
        for x in [-.22,.24]:
            for y in [-.24,.24]:wheel(x,y,.12,.11)
        B('Chassis',(.05,0,.3),(.62,.5,.34),'gold',.06);B('Counterweight',(.32,0,.38),(.18,.5,.3),'ink',.05)
        P('Seat',(.12,0,.56),(.24,.26,.1),'ink');beam('Steering',(-.08,0,.5),(-.02,0,.75),.02,'ink')
        for y in [-.18,.18]:B('Mast',(-.3,y,.66),(.06,.06,1.2),'steel',.01)
        B('Carriage',(-.34,0,.44),(.06,.44,.18),'ink',.01)
        for y in [-.12,.12]:B('Fork',(-.48,y,.36),(.3,.07,.03),'steel',.005)
        parcel(-.5,0,.38,.26,'kraft')
        for x in [-.02,.24]:B('Roof bar',(x,0,1.06),(.04,.5,.04),'gold',.01)
        for x,y in [(-.02,-.24),(-.02,.24),(.24,-.24),(.24,.24)]:B('Guard post',(x,y,.8),(.03,.03,.52),'gold',.005)
    else:
        for y in [-.18,.18]:B('Tread',(0,y,.1),(.66,.14,.2),'void',.06)
        B('Loader body',(.08,0,.42),(.46,.46,.46),'hull',.08);B('Body glow',(.08,-.231,.42),(.3,.01,.05),'led')
        P('Sensor head',(.16,0,.76),(.26,.24,.18),'hull2');B('Eyes',(.16,-.12,.77),(.16,.01,.04),'led')
        for y in [-.2,.2]:beam('Lift arm',(-.08,y,.5),(-.32,y,.62),.035,'hull2')
        B('Container',(-.32,0,.7),(.32,.4,.26),'teal',.03)
        for k in range(3):B('Rib',(-.32,-.201,.6+k*.09),(.3,.01,.02),'darkteal',.002)
def charger(l):
    if l==1:
        B('Dock',(0,0,.14),(.7,.5,.28),'night',.04)
        for x in [-.18,.18]:B('Battery',(x,0,.4),(.22,.3,.26),'gold',.03);B('Charge lamp',(x,-.151,.48),(.08,.01,.04),'lime')
        beam('Cord',(.3,.1,.1),(.4,.3,0),.02,'ink');B('Plug',(.42,.32,.04),(.08,.06,.06),'white',.01)
    elif l==2:
        for x in [-1,1]:B('Rack side',(.36*x,0,.5),(.05,.46,1.0),'steel',.01)
        for k in range(3):
            z=.18+k*.32;B('Rack shelf',(0,0,z),(.72,.46,.04),'slate',.01)
            for x in [-.17,.17]:B('Pack',(x,0,z+.1),(.24,.32,.16),'night',.02);B('Charge bar',(x,-.161,z+.1),(.16,.01,.04),'lime' if k else 'gold')
        B('Rack top',(0,0,1.02),(.76,.5,.05),'teal',.015)
    else:
        T('Pylon base',(0,0,.1),.38,.2,'hull',b=.05);T('Base glow',(0,0,.21),.39,.03,'led')
        T('Pylon',(0,0,.7),.08,1.0,'hull2')
        for z in [.42,.66,.9]:T('Induction coil',(0,0,z),.26,.045,'led')
        T('Pad',(0,0,1.21),.3,.04,'hull');rotor_drone(0,0,1.4,.9,'hull','violet')
def launcher(l):
    if l==1:
        legs(1.6,.6,.62,'cedar');B('Table top',(0,0,.62),(1.7,.66,.05),'oak',.015)
        rotor_drone(-.3,0,.73,1.2,'white','coral')
        for y in [-.22,.22]:beam('Catapult post',(.5,y,.64),(.55,y,.98),.025,'cedar')
        beam('Elastic',(.55,-.22,.96),(.55,.22,.96),.012,'red');B('Map',(.25,-.1,.65),(.3,.22,.01),'paper',.003)
    elif l==2:
        for x,h in [(-.7,.25),(.7,.75)]:B('Rail post',(x,0,h/2),(.08,.3,h),'steel',.01)
        B('Rail',(0,0,.55),(1.8,.18,.06),'aluminium',.01,(0,-.28,0))
        for y in [-1,1]:B('Rail lip',(0,.1*y,.6),(1.8,.03,.06),'gold',.005,(0,-.28,0))
        B('Carriage',(-.45,0,.5),(.3,.26,.08),'ink',.02,(0,-.28,0));rotor_drone(-.45,0,.66,1.1,'white','teal')
        B('Control box',(.6,.26,.18),(.24,.14,.3),'teal',.03)
    else:
        B('Launcher base',(0,0,.14),(1.84,.66,.28),'hull',.07);B('Base glow',(0,-.331,.18),(1.76,.01,.04),'led')
        T('Mag tube',(-.05,0,.66),.24,1.7,'hull',(0,-1.3,0),b=.05)
        for k in range(4):
            x=-.62+k*.38;T('Mag ring',(x,0,.4+(x+.62)*.29),.27,.05,'led',(0,-1.3,0))
        T('Muzzle',(.75,0,.86),.2,.04,'violet',(0,-1.3,0))
        rotor_drone(.78,0,1.12,1.0,'hull','violet');T('Mount',(0,.2,.36),.08,.16,'hull2')

# MODELS
models={
    'lounge_bar':coffee,'lounge_sofa':lounge,
    'garage_lift':lift,'garage_tools':tools,
    'cold_cryo':cryo,'cold_pack':coldpack,
    'cust_desk':customs,'cust_vault':vault,
    'drone_pad':helipad,'drone_radar':radar,
    'sort_table':packing,'sort_scanner':scanner,'sort_ac':cooling,
    'disp_board':board,'disp_ramp':ramp,'disp_dock':pump,
    'pwr_gen':generator,'pwr_panel':panel,'pwr_battery':storage,
    'counter':desk,'bench':bench,'airport_cart':baggage,
    'in_gate':checkout,'in_rack':plants,'in_scale':scale,
    # Items that open with the room tier
    'in_display':display,'in_kiosk':kiosk,'sort_belt':belt,'sort_robot':picker,
    'disp_label':labeler,'disp_bike':courier,'pwr_solar':solar,'pwr_coil':coil,
    'lounge_game':gameset,'lounge_tank':tank,'garage_wash':washbay,'garage_bot':repairbot,
    'cold_ice':icemaker,'cold_chiller':chiller,'cust_xray':xray,'cust_forklift':forklift,
    'drone_charger':charger,'drone_launcher':launcher,
}
wide=set('counter bench airport_cart in_gate in_rack sort_table disp_ramp disp_dock lounge_bar lounge_sofa garage_lift cold_cryo cust_desk pwr_gen drone_pad sort_belt disp_bike pwr_solar garage_wash cust_xray drone_launcher'.split())
def release_key(key,level):
    if key=='airport_cart':return key
    pref='st' if key in ['bench','counter'] else 'item'
    return f'{pref}-{key}-{level}'

def create(key,level):
    name=release_key(key,level)
    D.begin('inbound',1)
    scene=D.scene
    scene.name=name
    scene.cycles.samples=int(option('samples','24'))
    # Enable OpenImageDenoise and a subtle warm-brown Freestyle outline for crisp cozy props.
    scene.cycles.use_denoising=True
    scene.cycles.denoiser='OPENIMAGEDENOISE'
    scene.render.use_freestyle=True
    scene.render.line_thickness_mode='ABSOLUTE'
    scene.render.line_thickness=1.05
    vl=scene.view_layers[0]
    vl.use_freestyle=True
    ls=vl.freestyle_settings.linesets.new('PropInk')
    ls.select_silhouette=True
    ls.select_external_contour=True
    ls.select_border=True
    ls.select_crease=False
    ls.linestyle.color=(.18,.085,.038)
    ls.linestyle.thickness=1.05
    ls.linestyle.caps='ROUND'
    ls.linestyle.alpha=.68
    scene.render.resolution_x=scene.render.resolution_y=256
    scene.camera.data.ortho_scale=14.62*128/760
    scene.camera.data.name='Parcel Studio · 2×'
    scene.camera.location.z += .25*scene.camera.data.ortho_scale / cos(scene.camera.rotation_euler.x - pi/2) - 2.67
    D.layer('01 • '+name)
    models[key](level)
    turntable=bpy.data.objects.new('Pivot · quarter turns',None)
    turntable.empty_display_type='CIRCLE'
    turntable.empty_display_size=.36
    scene.collection.objects.link(turntable)
    pts=[]
    for part in D.group.objects:
        part.parent=turntable
        mat=part.rotation_euler.to_matrix()
        pts.extend(part.location + mat @ v.co for v in part.data.vertices)
    w=2 if key in wide else 1
    # Normalize the complete geometry, including handles. Never project an overhang into a neighbour.
    minz=min(p.z for p in pts)
    bound=min((w*.5-.024)/max(abs(p.x) for p in pts),.476/max(abs(p.y) for p in pts),1)
    for p in pts:
        h=82.68*(p.z-minz)+44.6*(abs(p.x)+abs(p.y))
        if h>0:bound=min(bound,185/h)
    turntable.scale=(bound,)*3
    turntable.location.z=-minz*bound
    turntable['cells']=w
    turntable['texture_key']=name
    scene.frame_start=1; scene.frame_end=4
    for i in range(4):
        turntable.rotation_euler.z=i*op
        turntable.keyframe_insert(data_path='rotation_euler',frame=i+1)
    scene.frame_set(1)
    bpy.context.view_layer.update()
    ori=world_to_camera_view(scene,scene.camera,Vector((0,0,0)))
    assert abs(ori.x-.5)<.0001 and abs(ori.y-.25)<.0001,tuple(ori)
    scene.render.filepath=f'//renders/{name}-0.png'
    print(f'PROP {name} {len(pts)} vertices; scale {bound:.3f}',flush=True)
    if '--no-render' not in ARGV:
        for i in range(4):
            scene.frame_set(i+1)
            scene.render.filepath=str(OUT/f'{name}-{i}.png')
            bpy.ops.render.render(write_still=True)
        scene.frame_set(1)
        scene.render.filepath=f'//renders/{name}-0.png'
    return scene

bpy.ops.wm.read_factory_settings(use_empty=True)
init=bpy.context.scene
made=[]
for key in option('only',','.join(models)).split(','):
    for lv in ([1] if key=='airport_cart' else [1,2,3]):
        made.append(create(key,lv))
if '--save' in ARGV:
    assert len(made)==127, 'A partial build must not replace the full Blender kit.'
    bpy.context.window.scene=bpy.data.scenes.get('st-counter-1') or made[0]
    bpy.data.scenes.remove(init)
    for area in bpy.context.screen.areas:
        if area.type=='VIEW_3D':
            area.spaces.active.region_3d.view_perspective='CAMERA'
            area.spaces.active.shading.color_type='MATERIAL'
            area.spaces.active.overlay.show_overlays=False
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'Parcel-Furniture.blend'),compress=True)
