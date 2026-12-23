"""3D-сцена ролика (Blender Cycles через пакет bpy). Полностью детерминирована: всё состояние — функция времени t.
python scene.py --out DIR [--start 0 --end 449 --step 1 --scale 75 --samples 16]   рендер кадров
python scene.py --out DIR --track-only      только track.json (положение кнопки для текста)"""
import bpy, sys, os, json, math, argparse
import numpy as np
from mathutils import Vector, Euler, Matrix, Quaternion
from skimage import measure
from bpy_extras.object_utils import world_to_camera_view

ap = argparse.ArgumentParser()
ap.add_argument('--out', required=True); ap.add_argument('--start', type=int, default=0); ap.add_argument('--end', type=int, default=449)
ap.add_argument('--step', type=int, default=1); ap.add_argument('--scale', type=int, default=75); ap.add_argument('--samples', type=int, default=16)
ap.add_argument('--frames', default=''); ap.add_argument('--track-only', action='store_true'); ap.add_argument('--save-blend', default='')
A = ap.parse_args()
HERE = os.path.dirname(os.path.abspath(__file__))
CFG = json.load(open(os.path.join(HERE, '..', 'config.json'), encoding='utf-8')); COL = CFG['colors']
FONT = CFG.get('font3d', '/usr/share/fonts/opentype/inter/InterDisplay-ExtraBold.otf')
FPS, N = 30, 450
os.makedirs(A.out, exist_ok=True)

# ---------- математика движения ----------
def clamp(x, a=0., b=1.): return max(a, min(b, x))
def prog(t, a, b): return clamp((t - a) / (b - a))
def smooth(x): return x * x * x * (x * (6 * x - 15) + 10)
def ss(t, a, b): return smooth(prog(t, a, b))
def lerp(a, b, k): return a + (b - a) * k
def outc(x): return 1 - (1 - x) ** 3
def ring(t, t0, amp, f=22, d=9):
    u = t - t0
    return amp * math.exp(-d * u) * math.sin(f * u) if u > 0 else 0.
def keys(t, ks):
    """гладкая кривая (PCHIP-подобная) через ключи [(t, val), ...]"""
    if t <= ks[0][0]: return np.array(ks[0][1], float)
    if t >= ks[-1][0]: return np.array(ks[-1][1], float)
    T = [k[0] for k in ks]; V = [np.array(k[1], float) for k in ks]
    def m(i):
        if i == 0 or i == len(ks) - 1: return V[0] * 0
        return (V[i + 1] - V[i - 1]) / (T[i + 1] - T[i - 1])
    i = max(j for j in range(len(T)) if T[j] <= t); h = T[i + 1] - T[i]; u = (t - T[i]) / h
    return (2*u**3-3*u**2+1)*V[i] + (u**3-2*u**2+u)*h*m(i) + (-2*u**3+3*u**2)*V[i+1] + (u**3-u**2)*h*m(i+1)

# ---------- сцена ----------
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene; coll = sc.collection
def lin(h):
    c = [int(h[i:i+2], 16) / 255 for i in (1, 3, 5)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c) + (1.,)
def mat(name, color, rough=.5, **kw):
    m = bpy.data.materials.new(name)
    if not m.node_tree: m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = lin(color) if isinstance(color, str) else color
    b.inputs['Roughness'].default_value = rough
    for k, v in kw.items(): b.inputs[k.replace('_', ' ')].default_value = v
    return m
def obj(name, data, m=None, parent=None):
    o = bpy.data.objects.new(name, data); coll.objects.link(o)
    if m: data.materials.append(m)
    if parent: o.parent = parent
    return o
def mesh(name, v, f, smooth_=True):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(map(float, x)) for x in v], [], [tuple(map(int, x)) for x in f]); me.update()
    if smooth_: me.shade_smooth()
    return me
def empty(name, parent=None):
    o = bpy.data.objects.new(name, None); coll.objects.link(o); o.parent = parent; return o
def lathe(name, prof, n=96):
    v = [(r*math.cos(2*math.pi*i/n), r*math.sin(2*math.pi*i/n), z) for r, z in prof for i in range(n)]
    f = [(j*n+i, j*n+(i+1)%n, (j+1)*n+(i+1)%n, (j+1)*n+i) for j in range(len(prof)-1) for i in range(n)]
    return mesh(name, v, f)
def rprof(r, h, b, z=0, k=8):
    """профиль скруглённого цилиндра"""
    p = [(1e-4, z)]
    p += [(r-b+b*math.sin(a), z+b-b*math.cos(a)) for a in np.linspace(0, math.pi/2, k)]
    p += [(r-b+b*math.cos(a), z+h-b+b*math.sin(a)) for a in np.linspace(0, math.pi/2, k)]
    return p + [(1e-4, z+h)]

M_wall = mat('wall', COL['wall'], .8); M_arch = mat('arch', COL['arch'], .75); M_pod = mat('podium', COL['podium'], .45, Coat_Weight=.2)
M_tooth = mat('tooth', COL['tooth'], .16, Subsurface_Weight=.35, Subsurface_Scale=.12, Subsurface_Radius=(1., .55, .35), Coat_Weight=.6, Coat_Roughness=.06)
M_dark = mat('dark', '#1C0D0E', .12, Coat_Weight=.5); M_white = mat('white', '#FFFFFF', .3, Emission_Strength=.6, Emission_Color=(1, 1, 1, 1))
M_btxt = mat('btxt', COL['blockText'], .5); M_steel = mat('steel', (.86, .80, .74, 1), .14, Metallic=1.); M_mirror = mat('mirror', (.96, .95, .93, 1), .01, Metallic=1.)
M_cream = mat('cream', COL['podium'], .35, Coat_Weight=.3); M_cheek = mat('cheek', '#EE9C84', .5)

# циклорама
prof = [(-14, 0), (3.2, 0)] + [(3.2 + 2*math.sin(a), 2 - 2*math.cos(a)) for a in np.linspace(0, math.pi/2, 20)] + [(5.2, 14)]
v = [(x, y, z) for y, z in prof for x in (-20, 20)]
obj('cyc', mesh('cyc', v, [(2*i, 2*i+1, 2*i+3, 2*i+2) for i in range(len(prof)-1)]), M_wall)
# арка на стене
def arch(name, w, h, y, d, m):
    pts = [(w, 0)] + [(w*math.cos(a), h + w*math.sin(a)) for a in np.linspace(0, math.pi, 64)] + [(-w, 0)]
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'; cu.extrude = d; cu.bevel_depth = .05; cu.bevel_resolution = 3
    sp = cu.splines.new('POLY'); sp.points.add(len(pts)-1); sp.use_cyclic_u = True
    for p, q in zip(sp.points, pts): p.co = (q[0], q[1], 0, 1)
    o = obj(name, cu, m); o.rotation_euler = (math.pi/2, 0, 0); o.location = (0, y, 0); return o
arch('arch', 2.35, 3.1, 4.9, .18, M_arch)
arch('arch2', 1.7, 2.95, 4.72, .1, M_wall)
obj('podium', lathe('podium', rprof(2.0, .15, .05)), M_pod)
obj('podium2', lathe('podium2', rprof(2.75, .06, .03)), M_arch)

# --- зуб: неявная поверхность ---
def smin(a, b, k): h = np.clip(.5+.5*(b-a)/k, 0, 1); return b*(1-h)+a*h-k*h*(1-h)
def tooth_sdf(x, y, z):
    qx, qy, qz = np.abs(x)-.27, np.abs(y)-.15, np.abs(z-1.0)-.10
    bulge = 1 + .10*np.clip((z-.85)/.4, -1, 1)
    d = np.sqrt(np.maximum(qx/bulge, 0)**2+np.maximum(qy/bulge, 0)**2+np.maximum(qz, 0)**2)+np.minimum(np.maximum(qx, np.maximum(qy, qz)), 0)-.34
    for sx in (-1, 1):
        for sy in (-1, 1):
            d = smin(d, np.sqrt((x-sx*.33)**2+((y-sy*.2)*1.05)**2+((z-1.25)*.95)**2)-.235, .13)
    for sx in (-1, 1):   # корни-ножки
        h = np.clip((.78-z)/.62, 0, 1); cx = sx*(.29+.05*h); r = .255-.10*h
        zz = np.where(z < .16, z-.16, np.where(z > .78, z-.78, 0))
        d = smin(d, np.sqrt((x-cx)**2+(y/1.35)**2+zz**2)-r, .11)
    return d
g = np.linspace(-1, 1, 121); gz = np.linspace(-.15, 1.85, 121)
X, Y, Z = np.meshgrid(g, g, gz, indexing='ij'); vol = tooth_sdf(X, Y, Z)
V, F, _, _ = measure.marching_cubes(vol, 0, spacing=(g[1]-g[0],)*2+(gz[1]-gz[0],)); V += [-1, -1, -.15]
FOOT = V[:, 2].min(); V[:, 2] -= FOOT; TOP = V[:, 2].max()
def face_y(x, z):
    ys = np.linspace(-1, 0, 2001); d = tooth_sdf(np.full_like(ys, x), ys, np.full_like(ys, z+FOOT)); return ys[np.argmax(d < 0)]
T = empty('tooth'); body = obj('toothbody', mesh('tooth', V, F[:, ::-1]), M_tooth, T)
md = body.modifiers.new('s', 'SMOOTH'); md.factor = .5; md.iterations = 6
EZ = .98
def ball(name, m, parent, s):
    n = 32; pr = [(max(1e-4, math.sin(a)), -math.cos(a)) for a in np.linspace(0, math.pi, 20)]
    o = obj(name, lathe(name, pr, n), m, parent); o.scale = s; return o
def tube(name, pts, r, m, parent):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 6; cu.use_fill_caps = True
    sp = cu.splines.new('NURBS'); sp.points.add(len(pts)-1); sp.use_endpoint_u = True; sp.order_u = 4
    for p, q in zip(sp.points, pts): p.co = (*q, 1)
    o = obj(name, cu, m, parent); return o
eyes = []; lids = []
for sx in (-1, 1):
    ex = sx*.235; y0 = face_y(ex, EZ)
    e = empty('eye', T); e.location = (ex, y0, EZ)
    ball('iris', M_dark, e, (.078, .035, .108)); h = ball('hl', M_white, e, (.024, .012, .03)); h.location = (-.022, -.033, .042)
    h2 = ball('hl2', M_white, e, (.011, .008, .014)); h2.location = (.028, -.031, -.04)
    eyes.append(e)
    l = empty('lid', T); l.location = (ex, 0, EZ)
    tube('lidc', [(.095*u, face_y(ex+.095*u, EZ+.06*(1-u*u))-.002, .06*(1-u*u)-.02) for u in np.linspace(-1, 1, 13)], .021, M_dark, l); lids.append(l)
    # румянец: тонкая накладка, повторяющая поверхность
    cv, cf, R_, S_ = [], [], 10, 40
    for a in range(R_+1):
        for b_ in range(S_):
            rr = a/R_; px = sx*.385+.082*rr*math.cos(2*math.pi*b_/S_); pz = EZ-.165+.050*rr*math.sin(2*math.pi*b_/S_)
            cv.append((px, face_y(px, pz)-.007*(1-rr**4)+.004*rr**4, pz))
    for a in range(R_):
        for b_ in range(S_): cf.append((a*S_+b_, a*S_+(b_+1)%S_, (a+1)*S_+(b_+1)%S_, (a+1)*S_+b_))
    obj('cheek', mesh('cheek', cv, cf), M_cheek, T)
MZ = EZ-.20
mouth = empty('mouth', T); mouth.location = (0, 0, MZ)
tube('mouthc', [(.10*u, face_y(.10*u, MZ)-.004, .085*(1-math.sqrt(1-(.93*u)**2))-.03) for u in np.linspace(-1, 1, 13)], .018, M_dark, mouth)

# --- блоки со скруглением, меняющие пропорции через shape key ---
def rbox_dirs(n=7):
    vs, fs, idx = [], [], {}
    # сетка куба n сегментов на скругление, вершины хранят (знак угла, нормаль)
    lin_ = [(-1, a) for a in np.linspace(-1, 0, n)] + [(1, a) for a in np.linspace(0, 1, n)]
    m = len(lin_)
    for ax in range(3):
        for side in (-1, 1):
            base = len(vs)
            for i in range(m):
                for j in range(m):
                    s = [0]*3; nrm = [0.]*3; u, w = (ax+1) % 3, (ax+2) % 3
                    s[ax] = side; nrm[ax] = 1.*side; s[u], nrm[u] = lin_[i][0], math.tan(lin_[i][1]*math.pi/4); s[w], nrm[w] = lin_[j][0], math.tan(lin_[j][1]*math.pi/4)
                    nn = np.array(nrm); vs.append((np.array(s, float), nn/np.linalg.norm(nn)))
            for i in range(m-1):
                for j in range(m-1):
                    q = (base+i*m+j, base+(i+1)*m+j, base+(i+1)*m+j+1, base+i*m+j+1); fs.append(q if side > 0 else q[::-1])
    return vs, fs
RV, RF = rbox_dirs()
def rbox(dim, r): h = np.array(dim)/2; r = min(r, h.min()*.98); return [s*(h-r)+r*n for s, n in RV]
class Block: pass
def text3d(body_, size, m, parent):
    cu = bpy.data.curves.new('t', 'FONT'); cu.body = body_; cu.font = bpy.data.fonts.load(FONT, check_existing=True); cu.size = size
    cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; cu.extrude = .012; cu.bevel_depth = .004; cu.bevel_resolution = 1
    o = obj('txt', cu, m, parent); o.rotation_euler = (math.pi/2, 0, 0); return o
BH, BD = .47, .86
def mkblock(word, color, dimB, w=None):
    b = Block(); b.root = empty('blk'); bpy.context.view_layer.update()
    if word:
        b.txt = text3d(word, .36, M_btxt, b.root); bpy.context.view_layer.update()
        bb = [Vector(c) for c in b.txt.bound_box]; tw = max(c.x for c in bb)-min(c.x for c in bb); w = tw+.42
        b.txt.location = (0, -BD/2-.002, .022)
    b.dim = (w, BD, BH); me = mesh('blk', rbox(b.dim, .10), RF); b.body = obj('blkb', me, mat('blk', color, .38, Coat_Weight=.25, Coat_Roughness=.25), b.root)
    b.body.shape_key_add(name='Basis'); k = b.body.shape_key_add(name='chair'); b.key = k
    if dimB:
        for d, p in zip(k.data, rbox(dimB, .15)): d.co = p
    return b
#            сиденье               подножка             спинка            подголовник
order = {'seat': 0, 'leg': 1, 'back': 2, 'head': 3}
DIMB = [(1.62, 1.30, .36), (1.40, .95, .28), (1.55, .34, 1.45), (.95, .30, .46)]
blocks = [mkblock(w, c, d) for w, c, d in zip(CFG['excuses'], COL['blocks'], DIMB)]
CTAW, CTAH = 2.42, .50
cta = mkblock('', COL['accent'], None, w=CTAW)
for v_, p in zip(cta.body.data.vertices, rbox((CTAW, .7, CTAH), .15)): v_.co = p
for d_, p in zip(cta.body.data.shape_keys.key_blocks[0].data, rbox((CTAW, .7, CTAH), .15)): d_.co = p
for d_, p in zip(cta.key.data, rbox((CTAW, .7, CTAH), .15)): d_.co = p

# --- основание кресла ---
colm = obj('col', lathe('col', rprof(.17, 1., .03)), M_steel); cbase = obj('cbase', lathe('cbase', rprof(.62, .09, .04)), M_cream)
# --- лампа ---
L = empty('lamp')
obj('dome', lathe('dome', [(1e-4, .30), (.12, .30), (.15, .27), (.17, .22), (.34, .16), (.47, .04), (.50, -.06), (.49, -.09), (.46, -.08), (.44, -.02), (1e-4, -.02)]), M_cream, L)
M_glow = mat('glow', '#FFF0D8', .5, Emission_Color=(1., .74, .42, 1), Emission_Strength=0.); GLOW = M_glow.node_tree.nodes['Principled BSDF'].inputs['Emission Strength']
obj('disc', lathe('disc', [(1e-4, -.045), (.40, -.045), (.43, -.03)]), M_glow, L)
tube('arm', [(0, 0, .28), (0, 0, .6), (.05, .05, .9), (.5, .3, 1.3), (1.6, .6, 2.0), (3.4, .9, 3.2), (5, 1, 4.4)], .035, M_steel, L)
def light(name, typ, energy, color, loc, target, **kw):
    d = bpy.data.lights.new(name, typ); d.energy = energy; d.color = color
    for k, v_ in kw.items(): setattr(d, k, v_)
    o = obj(name, d); o.location = loc; o.rotation_euler = (Vector(target)-Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); return o
spot = light('spot', 'SPOT', 0, (1, .80, .56), (0, 0, -.1), (0, 0, -3), spot_size=1.25, spot_blend=.9, shadow_soft_size=.35); spot.parent = L
# --- зеркальце ---
MI = empty('mirror'); MI.scale = (.92,)*3
cap = [(max(1e-4, .40*u), -.035*u*u) for u in np.linspace(0, 1, 24)]
obj('mglass', lathe('mglass', cap), M_mirror, MI)
obj('mrim', lathe('mrim', [(.40, -.035), (.405, -.015), (.425, -.01), (.445, -.025), (.45, -.06), (.42, -.10), (1e-4, -.13)]), M_steel, MI)
tube('mh', [(0, -.44, -.06), (0, -.62, -.08), (0, -.85, -.2), (0, -1.3, -.42), (0, -2.6, -.95), (0, -3.6, -1.35)], .036, M_steel, MI)
tube('mh2', [(0, -1.75, -.605), (0, -2.0, -.705), (0, -2.8, -1.03), (0, -3.6, -1.35)], .062, mat('grip', COL['accent'], .35, Coat_Weight=.4), MI)

# --- свет ---
key = light('key', 'AREA', 300, (1, .9, .78), (-4.2, -4.5, 6.2), (0, 0, 1.2), shape='DISK', size=3.2)
rim = light('rim', 'AREA', 200, (1, .72, .5), (4.2, 2.6, 4.6), (0, 0, 1.4), shape='DISK', size=2.0)
fill = light('fill', 'AREA', 60, (1, .82, .78), (4.5, -6, 2.5), (0, 0, 1.2), shape='DISK', size=5)
SD = Vector((-.62, -.62, .62)).normalized()
sun = light('sun', 'SUN', 3, (1, .78, .52), SD*12, (0, 0, 0), angle=math.radians(1.6))
# окно-гобо: тень переплёта на стене
gob = empty('gobo'); M_blk = mat('gob', '#000000', 1.)
def gquad(x0, x1, y0, y1):
    o = obj('g', mesh('g', [(x0, y0, 0), (x1, y0, 0), (x1, y1, 0), (x0, y1, 0)], [(0, 1, 2, 3)]), M_blk, gob)
    for a in ('visible_camera', 'visible_diffuse', 'visible_glossy', 'visible_transmission'): setattr(o, a, False)
B = 16; W, H_ = 1.7, 2.5
for q in [(-B, -W, -B, B), (W, B, -B, B), (-W, W, H_, B), (-W, W, -B, -H_), (-.09, .09, -H_, H_), (-W, W, .75, .93), (-W, W, -.95, -.77)]: gquad(*q)
gob.rotation_euler = (-SD).to_track_quat('-Z', 'Y').to_euler()
world = bpy.data.worlds.new('w'); sc.world = world
if not world.node_tree: world.use_nodes = True
WB = world.node_tree.nodes['Background'].inputs; WB[0].default_value = (1., .82, .70, 1)

# задняя стена, видимая только в отражениях
bw = obj('back', mesh('back', [(-20, -13, 0), (20, -13, 0), (20, -13, 14), (-20, -13, 14)], [(0, 1, 2, 3)]), M_arch)
for a_ in ('visible_camera', 'visible_diffuse', 'visible_shadow', 'visible_transmission'): setattr(bw, a_, False)
bm = mat('backm', COL['wall'], 1., Emission_Strength=.45, Emission_Color=lin(COL['wall'])); bw.data.materials[0] = bm
cam_d = bpy.data.cameras.new('cam'); cam = obj('cam', cam_d); sc.camera = cam
cam_d.sensor_fit = 'VERTICAL'; cam_d.sensor_height = 36; cam_d.lens = 65; cam_d.dof.use_dof = True

# ---------- хореография ----------
POD = .15; HIT = [.25, 1.0, 1.5, 2.0]; BURST = 3.0
JUMP2, SIT = 5.0, 5.5
ARR = [5.25, 6.25, 5.75, 6.0]             # защёлкивание частей кресла
CTA_T = 12.0
SEATZ = .86
def tooth_state(t):
    s = 1.
    for i, h in enumerate(HIT):
        if t > h: s -= .032*outc(prog(t, h, h+.12)); s -= ring(t, h, .11, 24, 8)
    s = lerp(s, 1., ss(t, 3.0, 3.12))
    crouch = ss(t, 2.35, 2.92)*(1-prog(t, 2.95, 3.03)); s -= .17*crouch
    s += .16*math.exp(-((t-3.1)/.10)**2)
    x = .012*math.sin(t*95)*ss(t, 2.3, 2.9)*(1 if t < 3.0 else 0)
    z = POD; rz = 0.; rx = 0.; y = 0.
    if 3.0 < t < 4.5:
        u = (t-3.0)/1.5; u = u+.12*math.sin(2*math.pi*u); z += 1.05*4*u*(1-u); rz = 2*math.pi*ss(t, 3.0, 3.72); rx = -.10*math.sin(math.pi*u)
    s -= ring(t, 4.5, .20, 20, 8)
    s -= .15*ss(t, 4.78, 4.95)*(1-prog(t, 4.97, 5.04)) + (-.12*math.exp(-((t-5.1)/.08)**2))
    if t >= 5.0:
        u = prog(t, JUMP2, SIT); z = lerp(POD, SEATZ+.17, u)+1.0*4*u*(1-u); y = lerp(0, .12, u)
    s -= ring(t, SIT, .20, 19, 7)
    z -= drop(t)
    # откидывание вместе с креслом
    rec = ss(t, 6.45, 7.3)*(1-.55*ss(t, 11.2, 12.0)); rx -= .20*rec; y += .16*rec
    s += .012*math.sin(2*math.pi*(t-7)/2.2)*ss(t, 7.2, 8)          # дыхание
    s -= ring(t, CTA_T, .05, 22, 8)+ring(t, 13.95, .07, 20, 7)
    rz += .18*math.sin((t-9)*1.5)*ss(t, 9, 9.6)*(1-ss(t, 10.8, 11.4))
    rz += lerp(0, .45, ss(t, 7.6, 8.8))*(1-ss(t, 11.0, 11.9))
    # лицо
    openk = 1. - .30*ss(t, 2.3, 2.8)*(1-prog(t, 3.0, 3.06))
    for b in (.72, 4.75, 12.9): openk *= 1-.93*math.exp(-((t-b)/.045)**2)
    for h in HIT: openk *= 1-.75*math.exp(-((t-h-.03)/.05)**2)
    happy = ss(t, 6.85, 7.0)*(1-ss(t, 9.15, 9.3)) + ss(t, 10.35, 10.5)*(1-ss(t, 11.75, 11.9)) + ss(t, 13.9, 14.02)
    big = 1+.16*ss(t, 3.0, 3.1)*(1-ss(t, 4.4, 5.0))
    m = keys(t, [(0, [.35]), (.25, [-.4]), (2.2, [-1.]), (2.95, [-1.15]), (3.08, [1.1]), (4.6, [.9]), (6.4, [.8]), (7.2, [1.05]), (15, [1.15])])[0]
    gx = keys(t, [(0, [.0]), (.2, [.0]), (.8, [-.03]), (.95, [-.035]), (1.2, [.03]), (1.5, [.035]), (1.8, [-.03]), (2.1, [-.02]), (2.6, [0]), (4.6, [0]), (4.8, [-.035]), (5.05, [.03]), (5.5, [0]), (9.3, [0]), (9.6, [.035]), (10.3, [.035]), (11.8, [0]), (15, [0])])[0]
    gz = keys(t, [(0, [.02]), (.4, [.045]), (2.2, [.05]), (2.7, [-.01]), (3.1, [.02]), (4.7, [0]), (11.7, [0]), (12.1, [-.03]), (12.8, [0]), (15, [0])])[0]
    return dict(x=x, y=y, z=z, rx=rx, rz=rz, s=s, open=openk*big, happy=clamp(happy), mouth=m, gx=gx, gz=gz)
TOWER_W = [0.05, -0.10, 0.10, -0.06]; YAW = [.06, -.09, .05, -.10]
def tower_pose(i, t):
    st = tooth_state(min(t, 3.0)); tt = min(t, 3.0); z = st['z']+(TOP-.05)*st['s']+BH*(i+.5)
    sw = .035*math.sin(tt*5.2+.4)*ss(tt, .9, 2.0)+.11*math.sin((tt-2.0)*7.5)*ss(tt, 2.05, 2.9)
    hh = BH*(i+.5)+.3
    x = TOWER_W[i]+st['x']*1.5+sw*hh; ry = sw*.9
    side = -1 if i % 2 == 0 else 1
    rot = [0, ry, YAW[i]]
    for j, h in enumerate(HIT):          # волна от удара по башне
        if j > i and tt > h: z -= ring(tt, h+.02*(j-i), .03, 30, 10)
    u = prog(tt, HIT[i]-.34, HIT[i]); k = 1-u
    x += side*4.2*k**1.15; z += .42*k; rot[1] += side*.30*k; rot[2] += side*.5*k
    q = tt-HIT[i]
    if q > 0: x += -side*.10*math.exp(-9*q)*math.cos(17*q)*min(1, q*30); rot[1] += ring(tt, HIT[i], -side*.07, 26, 8)
    return Vector((x, .02, z)), Euler(rot)
HANG = [((-1.12, -1.3, 1.02), (.5, .55, .55)), ((1.25, -.7, 1.18), (-.35, -.5, -.6)), ((-.85, 1.0, 2.62), (.35, -.35, .4)), ((1.28, 1.35, 2.50), (-.4, .42, -.35))]
def recl(t): return ss(t, 6.45, 7.3)*(1-.55*ss(t, 11.2, 12.0))
def drop(t): return .40*ss(t, 11.0, 11.9)      # кресло опускается к финалу
def chair_pose(i, t):
    r = recl(t); bob = ring(t, SIT, -.07, 19, 7); z0 = SEATZ+bob-drop(t)
    if i == 0: return Vector((0, .02, z0)), Euler((-.10*r, 0, 0))
    if i == 1: return Vector((0, -.98-.02*r, z0-.20+.12*r)), Euler((.50-.34*r, 0, 0))
    a = .20+.22*r; piv = Vector((0, .68, z0+.05)); d = Vector((0, math.sin(a), math.cos(a)))
    if i == 2: return piv+d*.80, Euler((-a, 0, 0))
    return piv+d*1.80+Vector((0, -.04, 0)), Euler((-a, 0, 0))
def block_pose(i, t):
    if t <= BURST: p, e = tower_pose(i, t); return p, e.to_quaternion(), 0.
    p0, e0 = tower_pose(i, BURST); u = t-BURST; f = 1-math.exp(-5.5*u); hp, hr = HANG[i]
    ph = p0.lerp(Vector(hp), f)+Vector((0, 0, .5*f*(1-f)*2-.05*u)); 
    ph += Vector((hp[0], hp[1], 0)).normalized()*.07*u
    eh = Euler((hr[0]*f*(1+.35*u), hr[1]*f*(1+.30*u), e0.z+hr[2]*f*(1+.35*u)))
    a = ARR[i]-(.42 if i == 0 else .72); k = prog(t, a, ARR[i]); k = k**2.2*(1+0*(k)) if k < 1 else 1.
    if k <= 0: return ph, eh.to_quaternion(), 0.
    pc, ec = chair_pose(i, t); m = smooth(prog(t, a, ARR[i]-.06))
    # подлёт по дуге, затем короткая отдача
    out = Vector(((-1 if i % 2 == 0 else 1)*1.5, .5 if i in (2, 3) else -.7, .55))
    p = ph.lerp(pc, k)+out*4*k*(1-k)*.45
    q = eh.to_quaternion().slerp(ec.to_quaternion() @ Euler((0, 0, 0)).to_quaternion(), m)
    spin = Quaternion((0, 0, 1), 2*math.pi*(1-m)*(-1 if i % 2 else 1)) if m > 0 else Quaternion()
    q = q @ spin
    if t > ARR[i]: p += {0: Vector((0, 0, 1)), 1: Vector((0, 1, .2)), 2: Vector((0, 1, 0)), 3: Vector((0, 0, -1))}[i]*ring(t, ARR[i], .05, 30, 10)
    return p, q, m
AZ = lambda az, d, z: None
def cam_state(t):
    # цель (x,y,z), азимут, подъём (рад), высота кадра в юнитах, крен
    k = keys(t, [
        (-.4, [0, 0, 1.42, -.12, .06, 3.95, .00]),
        (.9,  [0, 0, 1.62, -.05, .06, 4.60, .008]),
        (2.0, [0, 0, 2.04, .07, .05, 6.20, -.008]),
        (2.95,[0, 0, 2.08, .13, .07, 6.05, -.02]),
        (3.35,[0, 0, 2.02, .06, .00, 5.75, .025]),
        (4.6, [0, 0, 1.95, -.30, .03, 5.20, .015]),
        (5.6, [0, 0, 2.00, -.52, .14, 5.70, -.01]),
        (7.2, [0, 0, 2.18, -.60, .16, 5.70, -.012]),
        (8.6, [.15, 0, 2.10, -.46, .10, 4.90, .0]),
        (9.9, [.42, -.2, 2.06, -.14, .05, 3.95, .015]),
        (10.9,[.40, -.2, 2.08, -.02, .05, 3.70, .005]),
        (11.9,[0.06, -.3, 0.92, .05, .12, 6.75, 0]),
        (12.6,[0.06, -.3, 0.90, .035, .12, 6.62, .0]),
        (15.0,[0.06, -.3, 0.90, -.035, .11, 6.40, .0])])
    tx, ty, tz, az, el, H, roll = k
    sh = 0
    for h, a in [(HIT[0], .030), (HIT[1], .025), (HIT[2], .03), (HIT[3], .045), (3.0, .05), (SIT, .03), (CTA_T, .05)]: sh += ring(t, h, a, 34, 10)
    hand = np.array([math.sin(t*1.1)*.02, 0, math.sin(t*1.63+1)*.015])
    d = H/(36/65); tg = Vector((tx+hand[0], ty, tz+hand[2]-sh))
    pos = tg+Vector((d*math.sin(az)*math.cos(el), -d*math.cos(az)*math.cos(el), d*math.sin(el)))
    return pos, tg, roll, d
def mirror_state(t, campos):
    M0 = keys(t, [(8.3, [3.6, -2.6, 1.0]), (9.35, [1.06, -.72, 2.02]), (10.0, [1.00, -.76, 2.12]), (10.8, [.99, -.80, 2.08]), (11.25, [.7, -3.2, 1.9]), (11.7, [-3.4, -5.4, 2.4])])
    M = Vector(M0); face = Vector((0.0, .12, 1.88)); n = ((campos-M).normalized()*1.0+(face-M).normalized()*1.0).normalized()
    z = n; up = Vector((-.45, 0, 1)); x = up.cross(z).normalized(); y = z.cross(x)
    return M, Matrix((x, y, z)).transposed().to_quaternion()
def kf(o, path, f, idx=-1): o.keyframe_insert(path, frame=f, index=idx)

for o in list(coll.objects): o.rotation_mode = 'QUATERNION' if o.name.startswith(('blk', 'mirror', 'cam')) else 'XYZ'
prevq = {}
def setq(o, q, f):
    q = q.copy(); q.normalize()
    if o.name in prevq and prevq[o.name].dot(q) < 0: q.negate()
    prevq[o.name] = q.copy(); o.rotation_quaternion = q; kf(o, 'rotation_quaternion', f)
def setl(o, p, f): o.location = p; kf(o, 'location', f)
def sets(o, s, f): o.scale = s; kf(o, 'scale', f)
eye0 = [e.location.copy() for e in eyes]; track = []
for f in range(-1, N+1):
    t = f/FPS; st = tooth_state(t)
    T.location = (st['x'], st['y'], st['z']); T.rotation_euler = (st['rx'], 0, st['rz']); q = 1/math.sqrt(st['s']); T.scale = (q, q, st['s'])
    for p in ('location', 'rotation_euler', 'scale'): kf(T, p, f)
    hp = st['happy']
    for e, l, e0 in zip(eyes, lids, eye0):
        setl(e, (e0.x+st['gx'], face_y(e0.x+st['gx'], EZ+st['gz']), EZ+st['gz']), f)
        ko = max(.001, st['open']*(1-hp)); sets(e, (max(.001, min(1.12, .4+ko)*(1 if ko > .03 else 0)), 1 if ko > .03 else .001, ko), f)
        sets(l, (max(.001, hp),)*1+(1 if hp > .05 else .001, max(.001, hp)), f)
    m = st['mouth']; m = m if abs(m) > .22 else math.copysign(.22, m); sets(mouth, (.85+.25*max(0, m), 1, m), f)
    for i, b in enumerate(blocks):
        p, q, mm = block_pose(i, t); setl(b.root, p, f); setq(b.root, q, f)
        b.key.value = ss(mm, .15, .85); b.key.keyframe_insert('value', frame=f)
        kt = 1-ss(mm, .02, .30); sets(b.txt, (max(.001, kt),)*3, f)
    # CTA-блок
    u = prog(t, CTA_T-.42, CTA_T); k = 1-u*u
    cz = .06+CTAH/2+ring(t, CTA_T, .10, 20, 9)*(1 if t > CTA_T else 0); 
    setl(cta.root, (0, -2.25-1.2*k, cz+4.2*k if t > 11.4 else 20), f); setq(cta.root, Euler((-.5*k+ring(t, CTA_T, .05, 22, 8), .22*k, .10*k)).to_quaternion(), f)
    # кресло: колонна
    c = ss(t, 4.95, 5.25); zc = (chair_pose(0, t)[0].z-.14-POD)*max(.001, c)
    setl(colm, (0, .02, POD+.03 if c > 0 else -3), f); sets(colm, (1, 1, max(.001, zc-.03)), f)
    cb = outc(prog(t, 4.85, 5.15)); setl(cbase, (0, .02, POD if cb > 0 else -3), f); sets(cbase, (max(.001, cb),)*2+(max(.01, cb),), f)
    # лампа
    ls = ss(t, 6.2, 7.35); up = ss(t, 10.9, 11.9)
    lp = Vector((lerp(2.1, .98, ls), lerp(.4, -.5, ls), lerp(6.8, 4.2, ls)+.30*ss(t, 8.5, 9.6)+.03*math.sin((t-7.3)*4)*math.exp(-1.2*max(0, t-7.3))*(t > 7.3))).lerp(Vector((2.6, .6, 6.8)), up)
    setl(L, lp, f); L.rotation_euler = (lerp(0, -.22, ls), lerp(-.7, .42, ls), 0); kf(L, 'rotation_euler', f)
    on = clamp(ss(t, 7.45, 7.6)*(1+ring(t, 7.5, .5, 40, 14))); GLOW.default_value = 5*on; GLOW.keyframe_insert('default_value', frame=f)
    spot.data.energy = 330*on*(1-up); spot.data.keyframe_insert('energy', frame=f)
    # свет: приглушённые сумерки -> тёплое утро
    day = ss(t, 2.98, 3.7); D = lambda a, b: lerp(a, b, day)
    for o, e in ((key, D(350, 400)), (rim, D(260, 330)), (fill, D(45, 70))): o.data.energy = e; o.data.keyframe_insert('energy', frame=f)
    key.data.color = (1, D(.80, .90), D(.74, .78)); key.data.keyframe_insert('color', frame=f)
    sun.data.energy = D(.0, 4.6)*(1-.2*on); sun.data.keyframe_insert('energy', frame=f)
    WB[1].default_value = D(.13, .32); WB[1].keyframe_insert('default_value', frame=f)
    setl(gob, SD*7+Vector((.55+.05*t, 1.2, 1.35+.02*t)), f)
    # камера
    pos, tg, roll, d = cam_state(t); setl(cam, pos, f); cq = (tg-pos).to_track_quat('-Z', 'Y') @ Quaternion((0, 0, 1), roll); setq(cam, cq, f)
    face = Vector((0, -.4, st['z']+.9)); fd = (face-pos).dot((tg-pos).normalized())
    fcta = (Vector((0, -2.0, .8))-pos).dot((tg-pos).normalized()); fd = lerp(fd, lerp(fd, fcta, .55), ss(t, 11.5, 12.1))
    cam_d.dof.focus_distance = fd; cam_d.dof.keyframe_insert('focus_distance', frame=f)
    cam_d.dof.aperture_fstop = keys(t, [(0, [.42]), (2.8, [.42]), (3.3, [.24]), (5, [.26]), (8.6, [.30]), (9.8, [.42]), (11, [.42]), (12, [.50]), (15, [.50])])[0]; cam_d.dof.keyframe_insert('aperture_fstop', frame=f)
    mp, mq = mirror_state(t, pos); setl(MI, mp if 8.3 < t < 11.72 else (30, 0, 0), f); setq(MI, mq, f)
# позиция кнопки в кадре для наложения текста
sc.render.fps = FPS; sc.frame_start = 0; sc.frame_end = N-1; r = sc.render
r.resolution_x, r.resolution_y, r.resolution_percentage = 1080, 1920, A.scale
if A.track_only or not A.frames and A.start == 0:
    for f in range(N):
        sc.frame_set(f); bpy.context.view_layer.update(); mw = cta.root.matrix_world
        cs = [world_to_camera_view(sc, cam, mw @ Vector((sx*CTAW/2, -.351, sz*CTAH/2))) for sx, sz in ((-1, 1), (1, 1), (1, -1), (-1, -1))]
        track.append([[round(c.x*1080, 2), round((1-c.y)*1920, 2)] for c in cs])
    json.dump(track, open(os.path.join(A.out, 'track.json'), 'w'))
    if A.track_only: sys.exit()
r.engine = 'CYCLES'; c = sc.cycles; c.device = 'CPU'; c.samples = A.samples; c.use_adaptive_sampling = True; c.adaptive_threshold = .03
c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.denoising_quality = 'BALANCED'; c.max_bounces = 5; c.diffuse_bounces = 2; c.glossy_bounces = 3; c.transmission_bounces = 0
c.sample_clamp_indirect = 3; c.sample_clamp_direct = 12; c.caustics_reflective = False; c.caustics_refractive = False; c.seed = 7
r.use_persistent_data = True; r.use_motion_blur = True; r.motion_blur_shutter = .5
sc.view_settings.view_transform = 'AgX'
for lk in ('AgX - Medium High Contrast', 'Medium High Contrast', 'AgX - Punchy'):
    try: sc.view_settings.look = lk; break
    except TypeError: pass
sc.view_settings.exposure = CFG.get('exposure', .0)
r.image_settings.file_format = 'PNG'; r.image_settings.compression = 15
if A.save_blend: bpy.ops.wm.save_as_mainfile(filepath=A.save_blend)
frames = [int(x) for x in A.frames.split(',')] if A.frames else range(A.start, A.end+1, A.step)
import time
for f in frames:
    fn = os.path.join(A.out, f'{f:04d}.png')
    if os.path.exists(fn): continue
    t0 = time.time(); sc.frame_set(f); r.filepath = fn; bpy.ops.render.render(write_still=True); print('FRAME', f, round(time.time()-t0, 2), flush=True)
