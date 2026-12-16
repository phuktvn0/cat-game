"""Fluffy 2D-style Cel-Shaded Chibi Cat Crew in Blender EEVEE.
Uses ShaderToRGB + 2-tone ColorRamp + Standard color management + Freestyle ink outline
so 3D Blender cats look luminous, fluffy, and cohesive with the 2D customer cats.
Usage:
  blender -b -t 4 --python-exit-code 1 -P art/blender/build_crew.py -- <output_dir>
  blender -b -t 4 --python-exit-code 1 -P art/blender/build_crew.py -- <output_dir> --shop-white
"""
import bpy
import numpy as np
from mathutils import Vector
from pathlib import Path
import sys

out = Path(sys.argv[sys.argv.index('--') + 1]).resolve()
out.mkdir(parents=True, exist_ok=True)


# Convert sRGB 0..1 tuple to linear RGB for Blender shader nodes.
def srgb_to_lin(col):
    return tuple(((c + 0.055) / 1.055) ** 2.4 if c > 0.04045 else c / 12.92 for c in col)


# Create a crisp 2-tone anime/2D Cel-Shaded material in Cycles CPU (Normal dot LightDir -> ColorRamp -> Emission).
def cel_mat(name, lit_srgb, shadow_srgb=None, cutoff=0.52, softness=0.14):
    if shadow_srgb is None:
        shadow_srgb = tuple(max(0.0, c * 0.80) for c in lit_srgb)
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nodes = m.node_tree.nodes
    links = m.node_tree.links
    nodes.clear()

    n_out = nodes.new('ShaderNodeOutputMaterial')
    n_geom = nodes.new('ShaderNodeNewGeometry')
    n_dot = nodes.new('ShaderNodeVectorMath')
    n_dot.operation = 'DOT_PRODUCT'
    # Normalized top-front-left key light vector for cheerful 2D illustration shading.
    n_dot.inputs[1].default_value = (-0.36, -0.74, 0.57)

    n_map = nodes.new('ShaderNodeMapRange')
    n_map.inputs['From Min'].default_value = -1.0
    n_map.inputs['From Max'].default_value = 1.0
    n_map.inputs['To Min'].default_value = 0.0
    n_map.inputs['To Max'].default_value = 1.0

    n_ramp = nodes.new('ShaderNodeValToRGB')
    n_ramp.color_ramp.interpolation = 'LINEAR'
    e0, e1 = n_ramp.color_ramp.elements[0], n_ramp.color_ramp.elements[1]
    e0.position = max(0.0, cutoff - softness * 0.5)
    e0.color = (*srgb_to_lin(shadow_srgb), 1.0)
    e1.position = min(1.0, cutoff + softness * 0.5)
    e1.color = (*srgb_to_lin(lit_srgb), 1.0)

    n_emit = nodes.new('ShaderNodeEmission')
    n_emit.inputs['Strength'].default_value = 1.0

    links.new(n_geom.outputs['Normal'], n_dot.inputs[0])
    links.new(n_dot.outputs['Value'], n_map.inputs['Value'])
    links.new(n_map.outputs['Result'], n_ramp.inputs['Fac'])
    links.new(n_ramp.outputs['Color'], n_emit.inputs['Color'])
    links.new(n_emit.outputs['Emission'], n_out.inputs['Surface'])
    m.diffuse_color = (*srgb_to_lin(lit_srgb), 1.0)
    return m


# Create a flat unshaded 2D emission material (for eye sparkles, pupils, delicate ink lines).
def flat_mat(name, srgb):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nodes = m.node_tree.nodes
    links = m.node_tree.links
    nodes.clear()
    n_out = nodes.new('ShaderNodeOutputMaterial')
    n_emit = nodes.new('ShaderNodeEmission')
    n_emit.inputs['Color'].default_value = (*srgb_to_lin(srgb), 1.0)
    n_emit.inputs['Strength'].default_value = 1.0
    links.new(n_emit.outputs['Emission'], n_out.inputs['Surface'])
    m.diffuse_color = (*srgb_to_lin(srgb), 1.0)
    return m


# Create a smooth sphere/ellipsoid mesh.
def egg(name, loc, scale, mat, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=18, location=loc)
    o = bpy.context.object
    o.name = name
    o.scale = scale
    o.rotation_euler = rot
    o.data.materials.append(mat)
    for f in o.data.polygons:
        f.use_smooth = True
    return o


# Create a softly beveled box mesh.
def block(name, loc, dims, mat, bevel=0.04, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.object
    o.name = name
    o.dimensions = dims
    o.rotation_euler = rot
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.data.materials.append(mat)
    b = o.modifiers.new('SoftBevel', 'BEVEL')
    b.width = min(bevel, min(dims) * 0.45)
    b.segments = 4
    for f in o.data.polygons:
        f.use_smooth = True
    return o


# Create a smooth 3D bezier curve tube.
def strand(name, points, thick, mat):
    c = bpy.data.curves.new(name, 'CURVE')
    c.dimensions = '3D'
    c.resolution_u = 14
    c.bevel_depth = thick
    c.bevel_resolution = 5
    sp = c.splines.new('BEZIER')
    sp.bezier_points.add(len(points) - 1)
    for b, p in zip(sp.bezier_points, points):
        b.co = p
        b.handle_left_type = b.handle_right_type = 'AUTO'
    o = bpy.data.objects.new(name, c)
    bpy.context.collection.objects.link(o)
    c.materials.append(mat)
    return o


# Sculpt a soft pointed triangular cat ear with pink inner ear pad.
def cat_ear(side, z, coat_mat, inner_mat):
    bpy.ops.mesh.primitive_cone_add(
        vertices=24, radius1=0.25, radius2=0.045, depth=0.48,
        location=(side * 0.44, -0.02, z + 0.17)
    )
    o = bpy.context.object
    o.name = f'Ear_{side}'
    o.scale = (1.0, 0.56, 1.0)
    o.rotation_euler = (0.06, side * -0.34, side * -0.10)
    o.data.materials.append(coat_mat)
    sub = o.modifiers.new('Smooth', 'SUBSURF')
    sub.levels = 2
    sub.render_levels = 2
    for f in o.data.polygons:
        f.use_smooth = True

    bpy.ops.mesh.primitive_cone_add(
        vertices=18, radius1=0.145, radius2=0.028, depth=0.32,
        location=(side * 0.435, -0.115, z + 0.14)
    )
    inner = bpy.context.object
    inner.name = f'EarInner_{side}'
    inner.scale = (1.0, 0.40, 1.0)
    inner.rotation_euler = (0.06, side * -0.34, side * -0.10)
    inner.data.materials.append(inner_mat)
    sub2 = inner.modifiers.new('SmoothInner', 'SUBSURF')
    sub2.levels = 2
    sub2.render_levels = 2
    for f in inner.data.polygons:
        f.use_smooth = True


# Build a lush, fluffy squirrel-like cat tail using overlapping soft fur puffs.
def fluffy_tail(coat_mat, tip_mat):
    puffs = [
        ((0.26, 0.24, 0.36), (0.14, 0.14, 0.14), coat_mat),
        ((0.44, 0.28, 0.46), (0.17, 0.16, 0.17), coat_mat),
        ((0.60, 0.27, 0.62), (0.20, 0.19, 0.20), coat_mat),
        ((0.70, 0.22, 0.82), (0.22, 0.20, 0.22), coat_mat),
        ((0.71, 0.18, 1.03), (0.22, 0.20, 0.21), tip_mat),
        ((0.64, 0.16, 1.18), (0.16, 0.15, 0.16), tip_mat),
    ]
    for i, (loc, scl, mat) in enumerate(puffs):
        egg(f'TailPuff_{i}', loc, scl, mat)


# Draw a crisp miniature paw-print badge (1 main pad + 3 toe beans).
def paw_badge(prefix, cx, cy, cz, scale, pad_mat, bg_mat=None):
    if bg_mat is not None:
        egg(f'{prefix}_bg', (cx, cy + 0.008, cz), (scale * 1.48, scale * 0.28, scale * 1.48), bg_mat)
    egg(f'{prefix}_main', (cx, cy, cz - scale * 0.22), (scale * 0.50, scale * 0.20, scale * 0.40), pad_mat)
    for dx, dz in ((-0.52, 0.30), (0.0, 0.48), (0.52, 0.30)):
        egg(f'{prefix}_toe', (cx + dx * scale, cy - 0.005, cz + dz * scale), (scale * 0.22, scale * 0.18, scale * 0.24), pad_mat)


# Configure crisp warm-brown 2D ink outline via Freestyle (silhouette only, no messy inner lines).
def setup_outline(sc):
    sc.render.use_freestyle = True
    sc.render.line_thickness_mode = 'ABSOLUTE'
    sc.render.line_thickness = 2.1
    vl = sc.view_layers[0]
    vl.use_freestyle = True
    fs = vl.freestyle_settings
    ls = fs.linesets.new('ToonInk')
    ls.select_silhouette = False
    ls.select_border = True
    ls.select_external_contour = True
    ls.select_crease = False
    ls.select_edge_mark = False
    ls.linestyle.color = srgb_to_lin((0.28, 0.17, 0.11))
    ls.linestyle.thickness = 2.1
    ls.linestyle.caps = 'ROUND'
    ls.linestyle.alpha = 0.94


# Crop alpha tightly and fit cleanly into target_size with bottom foot alignment.
def auto_crop_and_pad(png_path, target_w, target_h):
    img = bpy.data.images.load(str(png_path))
    w, h = img.size[0], img.size[1]
    px = np.array(img.pixels[:], dtype=np.float32).reshape((h, w, 4))
    bpy.data.images.remove(img)

    # Find tight alpha bounding box (in Blender bottom-up row coordinates).
    mask = px[:, :, 3] > 0.04
    ys, xs = np.where(mask)
    if len(xs) == 0:
        return
    y0, y1 = int(ys.min()), int(ys.max()) + 1
    x0, x1 = int(xs.min()), int(xs.max()) + 1
    crop = px[y0:y1, x0:x1, :]
    ch, cw = crop.shape[0], crop.shape[1]

    # Fit into target canvas with 4px margin at 2x resolution, anchored near bottom feet.
    pad = 4
    scale = min((target_w - pad * 2) / cw, (target_h - pad * 2) / ch)
    nw = max(1, int(round(cw * scale)))
    nh = max(1, int(round(ch * scale)))

    # Bilinear resize via numpy grid sampling.
    gy = np.linspace(0, ch - 1, nh)
    gx = np.linspace(0, cw - 1, nw)
    y_lo = np.floor(gy).astype(int)
    x_lo = np.floor(gx).astype(int)
    y_hi = np.minimum(y_lo + 1, ch - 1)
    x_hi = np.minimum(x_lo + 1, cw - 1)
    wy = (gy - y_lo)[:, None, None]
    wx = (gx - x_lo)[None, :, None]
    resized = (
        crop[y_lo][:, x_lo] * (1 - wy) * (1 - wx)
        + crop[y_lo][:, x_hi] * (1 - wy) * wx
        + crop[y_hi][:, x_lo] * wy * (1 - wx)
        + crop[y_hi][:, x_hi] * wy * wx
    )

    canvas = np.zeros((target_h, target_w, 4), dtype=np.float32)
    ox = (target_w - nw) // 2
    oy = pad  # Bottom-anchored in Blender's bottom-up pixel buffer.
    canvas[oy:oy + nh, ox:ox + nw, :] = resized

    out_img = bpy.data.images.new('cropped', width=target_w, height=target_h, alpha=True)
    out_img.pixels[:] = canvas.ravel().tolist()
    out_img.filepath_raw = str(png_path)
    out_img.file_format = 'PNG'
    out_img.save()
    bpy.data.images.remove(out_img)


# Specs: (key, (w, h), fur_lit, fur_shd, iris_lit, cap_col, overall_col, scarf_col, job)
specs = [
    ('cat-carry', (131, 190), (0.96, 0.72, 0.44), (0.85, 0.56, 0.30), (0.36, 0.74, 0.34), (0.98, 0.58, 0.22), (0.30, 0.58, 0.86), (0.96, 0.38, 0.34), 'parcel'),
    ('cat-gift',  (140, 190), (0.99, 0.90, 0.72), (0.90, 0.78, 0.58), (0.28, 0.62, 0.96), (0.98, 0.56, 0.62), (0.32, 0.72, 0.72), (0.99, 0.80, 0.28), 'gift'),
    ('cat-cart',  (150, 190), (0.80, 0.83, 0.89), (0.65, 0.69, 0.77), (0.96, 0.68, 0.22), (0.98, 0.72, 0.24), (0.34, 0.56, 0.78), (0.96, 0.42, 0.36), 'cart'),
    ('cat-scan',  (143, 190), (0.99, 0.84, 0.60), (0.88, 0.68, 0.44), (0.30, 0.72, 0.54), (0.30, 0.76, 0.68), (0.32, 0.56, 0.84), (0.96, 0.40, 0.34), 'scan'),
]
if '--shop-white' in sys.argv[sys.argv.index('--') + 2:]:
    specs = [
        # Luminous pure snow-white Persian-inspired shop cat with bright sapphire blue eyes!
        ('shop-white-idle',  (131, 190), (1.00, 0.995, 0.99), (0.91, 0.89, 0.94), (0.24, 0.58, 0.96), (0.99, 0.66, 0.26), (0.32, 0.60, 0.88), (0.98, 0.42, 0.40), 'scan'),
        ('shop-white-carry', (131, 190), (1.00, 0.995, 0.99), (0.91, 0.89, 0.94), (0.24, 0.58, 0.96), (0.99, 0.66, 0.26), (0.32, 0.60, 0.88), (0.98, 0.42, 0.40), 'parcel'),
    ]

for key, dims, fur_lit, fur_shd, iris_col, cap_col, overall_col, scarf_col, job in specs:
    white = key.startswith('shop-white-')
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene

    # Clean 2-tone Cel-Shaded materials
    coat = cel_mat('01_fur', fur_lit, fur_shd, cutoff=0.50, softness=0.18)
    cream = cel_mat('02_cream', (1.0, 0.995, 0.985) if white else (1.0, 0.95, 0.84), (0.92, 0.90, 0.95) if white else (0.91, 0.83, 0.69), cutoff=0.48, softness=0.18)
    tabby = cel_mat('01b_tabby', tuple(max(0.15, c * 0.72) for c in fur_lit), tuple(max(0.1, c * 0.56) for c in fur_lit))
    pink = cel_mat('03_pink', (1.0, 0.70, 0.74), (0.92, 0.56, 0.62))
    blush = flat_mat('03b_blush', (1.0, 0.74, 0.76))
    eye_pupil = flat_mat('04_pupil', (0.10, 0.08, 0.14))
    iris_main = flat_mat('04b_iris', iris_col)
    iris_light = flat_mat('04c_iris_hi', tuple(min(1.0, c * 1.32 + 0.12) for c in iris_col))
    shine = flat_mat('04d_shine', (1.0, 1.0, 1.0))
    ink = flat_mat('05_ink', (0.28, 0.17, 0.12))
    shirt = cel_mat('06_shirt', (1.0, 0.98, 0.92), (0.92, 0.88, 0.80))
    overall = cel_mat('07_overall', overall_col, tuple(c * 0.78 for c in overall_col))
    cap_mat = cel_mat('08_cap', cap_col, tuple(c * 0.82 for c in cap_col))
    scarf = cel_mat('09_scarf', scarf_col, tuple(c * 0.80 for c in scarf_col))
    gold = cel_mat('10_gold', (1.0, 0.84, 0.34), (0.88, 0.66, 0.18))
    kraft = cel_mat('11_kraft', (0.86, 0.64, 0.40), (0.72, 0.50, 0.28))
    tape = cel_mat('12_tape', (0.98, 0.88, 0.64), (0.88, 0.76, 0.50))
    hardware = cel_mat('13_hardware', (0.34, 0.66, 0.68), (0.22, 0.48, 0.52))
    ribbon = cel_mat('14_ribbon', (0.98, 0.44, 0.46), (0.84, 0.30, 0.34))
    glass = flat_mat('15_glass', (0.64, 0.98, 0.88))

    # --- CUTE CHIBI BODY & OVERALLS ---
    egg('Shirt_torso', (0, 0, 0.86), (0.36, 0.29, 0.36), shirt)
    egg('Overall_body', (0, -0.01, 0.66), (0.39, 0.32, 0.39), overall)
    # Cozy neckerchief with soft front bow
    egg('Scarf_ring', (0, -0.02, 1.06), (0.35, 0.29, 0.10), scarf)
    egg('Scarf_knot', (0, -0.31, 1.01), (0.088, 0.068, 0.082), scarf)
    egg('Scarf_tail_L', (-0.065, -0.33, 0.91), (0.050, 0.036, 0.11), scarf, rot=(-0.2, 0.28, 0))
    egg('Scarf_tail_R', (0.072, -0.33, 0.90), (0.050, 0.036, 0.10), scarf, rot=(-0.2, -0.32, 0))

    # Overalls bib, straps, golden buttons & front paw pocket
    block('Bib_front', (0, -0.285, 0.82), (0.32, 0.06, 0.22), overall, 0.028)
    block('Bib_pocket', (0, -0.322, 0.73), (0.21, 0.05, 0.135), overall, 0.024)
    paw_badge('Pocket_paw', 0, -0.352, 0.735, 0.048, gold)
    for side in (-1, 1):
        x = 0.19 * side
        egg(f'Leg_{side}', (x, 0.01, 0.33), (0.165, 0.19, 0.26), overall)
        egg(f'Cuff_{side}', (x, -0.02, 0.20), (0.175, 0.20, 0.07), shirt)
        egg(f'Paw_{side}', (x, -0.095, 0.12), (0.175, 0.24, 0.12), cream)
        strap = block(f'Strap_{side}', (side * 0.145, -0.245, 0.95), (0.068, 0.048, 0.19), overall, 0.02)
        strap.rotation_euler[1] = side * -0.18
        egg(f'Btn_{side}', (side * 0.138, -0.322, 0.90), (0.036, 0.022, 0.036), gold)

    # Lush fluffy squirrel-like cat tail (matching the Persian 2D customer!)
    fluffy_tail(coat, cream)

    # --- ADORABLE FLUFFY PERSIAN-STYLE CHIBI HEAD ---
    egg('Head_main', (0, -0.02, 1.54), (0.61, 0.51, 0.52), coat)
    # Fluffy cheek fur tufts on both sides (gives that soft hand-drawn fluffy silhouette!)
    for side in (-1, 1):
        egg(f'FluffTop_{side}', (side * 0.54, -0.10, 1.47), (0.16, 0.13, 0.13), coat, rot=(0, side * 0.35, 0))
        egg(f'FluffMid_{side}', (side * 0.56, -0.14, 1.36), (0.17, 0.14, 0.12), coat, rot=(0, side * 0.18, 0))
        egg(f'FluffLow_{side}', (side * 0.45, -0.22, 1.26), (0.18, 0.14, 0.12), cream)
        egg(f'Cheek_{side}', (side * 0.22, -0.34, 1.37), (0.28, 0.20, 0.20), cream)
        # Soft rosy blush oval directly under the outer eye
        egg(f'Blush_{side}', (side * 0.36, -0.495, 1.39), (0.095, 0.032, 0.048), blush)

    # Tabby forehead stripes for non-white cats (placed neatly below the cap visor)
    if not white:
        for dx, dz in ((-0.09, 1.74), (0, 1.76), (0.09, 1.74)):
            egg(f'Stripe_{dx}', (dx, -0.44, dz), (0.026, 0.032, 0.068), tabby, rot=(0.25, 0, 0))

    # Cute pointed triangular cat ears
    for side in (-1, 1):
        cat_ear(side, 1.83, coat, pink)

    # --- SPARKLING JEWEL-LIKE ANIME CAT EYES (NO angry eyebrows!) ---
    for side in (-1, 1):
        ex = side * 0.22
        # Bright crystal iris base
        egg(f'EyeIris_{side}', (ex, -0.472, 1.545), (0.145, 0.082, 0.158), iris_main)
        # Lighter luminous lower-iris crescent
        egg(f'EyeIrisHi_{side}', (ex, -0.525, 1.482), (0.096, 0.040, 0.068), iris_light)
        # Deep glossy pupil in upper-center
        egg(f'EyePupil_{side}', (ex, -0.530, 1.560), (0.092, 0.044, 0.105), eye_pupil)
        # Twin crisp white anime catchlights
        egg(f'SparkleBig_{side}', (ex - 0.044, -0.562, 1.608), (0.046, 0.022, 0.050), shine)
        egg(f'SparkleTiny_{side}', (ex + 0.046, -0.556, 1.495), (0.022, 0.016, 0.022), shine)
        # Delicate sweet upper eyelash hugging the rounded top of the eye (joyful & friendly!)
        strand(
            f'Lash_{side}',
            [(ex - side * 0.11, -0.520, 1.662), (ex, -0.538, 1.698), (ex + side * 0.125, -0.495, 1.648)],
            0.007,
            ink,
        )

    # Tiny pink heart-button nose + delicate happy ":3" mouth + pink tongue peek
    egg('Nose', (0, -0.568, 1.448), (0.044, 0.032, 0.030), pink)
    egg('Tongue', (0, -0.560, 1.380), (0.032, 0.022, 0.032), pink)
    for side in (-1, 1):
        strand(
            f'Smile_{side}',
            [(0, -0.568, 1.425), (side * 0.042, -0.570, 1.392), (side * 0.088, -0.555, 1.408)],
            0.006,
            ink,
        )

    # --- CUTE MINI COURIER CAP WITH PAW BADGE (perched neatly between the ears) ---
    egg('Cap_dome', (0, -0.04, 1.94), (0.33, 0.34, 0.22), cap_mat)
    egg('Cap_btn', (0, -0.04, 2.16), (0.05, 0.05, 0.032), gold)
    egg('Cap_visor', (0, -0.33, 1.88), (0.28, 0.19, 0.052), cap_mat, rot=(0.22, 0, 0))
    paw_badge('Cap_paw', 0, -0.375, 2.02, 0.058, cap_mat, cream)

    # --- POSE & JOB PROPS ---
    if job in ('parcel', 'gift'):
        for side in (-1, 1):
            egg(f'Sleeve_{side}', (side * 0.34, -0.21, 0.84), (0.13, 0.155, 0.21), shirt, rot=(-0.65, 0, 0))
            egg(f'PawHold_{side}', (side * 0.23, -0.57, 0.77), (0.125, 0.12, 0.12), cream)
        box_mat = kraft if job == 'parcel' else ribbon
        block('Parcel' if job == 'parcel' else 'Gift', (0, -0.59, 0.86), (0.47, 0.39, 0.35), box_mat, 0.038)
        if job == 'parcel':
            block('Tape_top', (0, -0.59, 1.04), (0.092, 0.395, 0.020), tape, 0.008)
            block('Tape_front', (0, -0.79, 0.935), (0.092, 0.020, 0.17), tape, 0.008)
            block('Label', (0.125, -0.795, 0.875), (0.135, 0.015, 0.105), shine, 0.006)
            block('Barcode1', (0.125, -0.804, 0.89), (0.085, 0.008, 0.016), ink, 0.002)
            block('Barcode2', (0.125, -0.804, 0.855), (0.068, 0.008, 0.014), ink, 0.002)
            paw_badge('Box_paw', -0.125, -0.798, 0.84, 0.046, scarf)
        else:
            block('Ribbon_X', (0, -0.59, 0.86), (0.49, 0.088, 0.37), gold, 0.012)
            block('Ribbon_Y', (0, -0.59, 0.86), (0.088, 0.41, 0.37), gold, 0.012)
            for side in (-1, 1):
                egg(f'BowLoop_{side}', (side * 0.12, -0.59, 1.08), (0.14, 0.065, 0.058), gold, rot=(0, side * 0.35, 0))
            egg('BowCenter', (0, -0.59, 1.07), (0.062, 0.062, 0.052), gold)
    elif job == 'cart':
        for side in (-1, 1):
            egg(f'Sleeve_{side}', (side * 0.32, -0.19, 0.83), (0.125, 0.155, 0.195), shirt, rot=(-0.6, 0, 0))
            egg(f'PawCart_{side}', (side * 0.25, -0.49, 0.82), (0.135, 0.145, 0.11), cream)
            strand(f'CartHandle_{side}', [(side * 0.27, -0.57, 0.20), (side * 0.27, -0.35, 0.73), (side * 0.27, -0.46, 0.84)], 0.035, hardware)
            for y in (-0.93, -0.49):
                egg(f'Wheel_{side}_{y}', (side * 0.29, y, 0.12), (0.092, 0.112, 0.112), ink)
                egg(f'Hub_{side}_{y}', (side * 0.32, y, 0.12), (0.044, 0.058, 0.058), gold)
        strand('HandleBar', [(-0.27, -0.46, 0.835), (0, -0.46, 0.835), (0.27, -0.46, 0.835)], 0.038, hardware)
        block('CartDeck', (0, -0.71, 0.24), (0.66, 0.70, 0.105), hardware, 0.028)
        block('Freight', (0, -0.77, 0.455), (0.50, 0.48, 0.34), kraft, 0.036)
        block('Tape', (0, -0.77, 0.63), (0.082, 0.485, 0.018), tape, 0.006)
        paw_badge('Cart_paw', 0, -1.02, 0.45, 0.058, scarf)
    else:
        # Friendly waving paw with cute pink toe beans!
        egg('Wave_sleeve', (0.37, -0.08, 1.00), (0.13, 0.13, 0.21), shirt, rot=(0, 0.56, 0))
        egg('Wave_paw', (0.52, -0.14, 1.23), (0.15, 0.11, 0.15), cream)
        egg('Wave_mainpad', (0.52, -0.242, 1.19), (0.055, 0.024, 0.045), pink)
        for dx, dz in ((-0.052, 0.062), (0, 0.088), (0.052, 0.062)):
            egg(f'Wave_toe_{dx}', (0.52 + dx, -0.245, 1.23 + dz), (0.025, 0.020, 0.026), pink)
        # Cute handheld barcode scanner with bright mint LCD screen
        egg('Scan_sleeve', (-0.33, -0.21, 0.85), (0.125, 0.145, 0.20), shirt, rot=(-0.6, 0, 0))
        egg('Scan_paw', (-0.34, -0.49, 0.84), (0.13, 0.12, 0.125), cream)
        block('Scanner_body', (-0.36, -0.52, 0.94), (0.21, 0.145, 0.25), hardware, 0.04)
        block('Scanner_screen', (-0.36, -0.60, 0.99), (0.14, 0.02, 0.09), glass, 0.01)
        block('Scanner_btn', (-0.36, -0.60, 0.90), (0.072, 0.02, 0.032), gold, 0.006)

    # --- CAMERA, SINGLE DIRECTIONAL SUN (FOR CRISP CEL-SHADING) & EEVEE RENDER ---
    def aim(o, focus):
        o.rotation_euler = (Vector(focus) - o.location).to_track_quat('-Z', 'Y').to_euler()

    # 3/4 cozy isometric camera angle matching the 2D customers!
    bpy.ops.object.camera_add(location=(3.4, -9.0, 3.35))
    sc.camera = bpy.context.object
    aim(sc.camera, (0.05, -0.10, 1.12))
    sc.camera.data.type = 'ORTHO'
    sc.camera.data.ortho_scale = 2.75

    bpy.ops.object.light_add(type='SUN', location=(-3.0, -6.0, 7.0))
    sun = bpy.context.object
    sun.name = 'CelSun'
    sun.data.energy = 2.6
    sun.data.angle = 0.2
    aim(sun, (0, 0, 1.0))

    sc.world = bpy.data.worlds.new('CelWorld')
    sc.world.use_nodes = True
    sc.world.node_tree.nodes['Background'].inputs[0].default_value = (1.0, 1.0, 1.0, 1.0)
    sc.world.node_tree.nodes['Background'].inputs[1].default_value = 0.25

    sc.render.engine = 'CYCLES'
    sc.cycles.samples = 16
    sc.cycles.use_denoising = False
    sc.render.film_transparent = True
    sc.view_settings.view_transform = 'Standard'
    sc.view_settings.look = 'None'

    # Render at generous square-ish headroom, then auto-crop tightly into exact 2x sprite canvas.
    tw, th = dims[0] * 2, dims[1] * 2
    sc.render.resolution_x, sc.render.resolution_y = tw + 80, th + 80
    sc.render.resolution_percentage = 100
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA'
    png_out = out / f'{key}.png'
    sc.render.filepath = str(png_out)

    setup_outline(sc)

    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(compress=True, filepath=str(out / f'{key}.blend'))
    bpy.ops.render.render(write_still=True)

    # Tightly crop alpha and align feet cleanly at bottom of exact 2x canvas.
    auto_crop_and_pad(png_out, tw, th)
