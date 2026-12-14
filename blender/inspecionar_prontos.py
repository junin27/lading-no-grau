"""Importa cada modelo pronto, mede e renderiza uma prancha de conferência (modelos-prontos/_inspecao.png)."""
import bpy, os, math, json
from mathutils import Vector
PASTA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "modelos-prontos")
ARQS = {
    "jack_checkdzn": "jack_checkdzn.glb", "jack_smakologg": "jack_smakologg.glb",
    "redlabel": "redlabel_zip/source/RED_LABEL.glb", "whitehorse": "whitehorse_blacker.glb",
    "redbull": "redbull_naufal.glb", "monster": "monster_zip/source/baatli.glb",
}
bpy.ops.wm.read_factory_settings(use_empty=True)
info = {}
x = 0.0
for nome, arq in ARQS.items():
    antes = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(PASTA, arq))
    novos = [o for o in bpy.data.objects if o not in antes]
    malhas = [o for o in novos if o.type == "MESH"]
    bpy.context.view_layer.update()
    pts = [o.matrix_world @ Vector(c) for o in malhas for c in o.bound_box]
    mn = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    mx = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in malhas)
    mats = sorted({s.material.name for o in malhas for s in o.material_slots if s.material})
    dim = mx - mn
    info[nome] = {"dim": [round(v, 4) for v in dim], "tris": tris, "malhas": [o.name for o in malhas], "mats": mats}
    # normaliza para 0.3 de altura (eixo Z do Blender) e enfileira para a prancha
    raiz = bpy.data.objects.new("raiz_" + nome, None); bpy.context.collection.objects.link(raiz)
    for o in novos:
        if o.parent is None: o.parent = raiz
    s = 0.3 / max(dim.z, 1e-6)
    raiz.scale = (s, s, s)
    raiz.location = (x - (mn.x + mx.x) / 2 * s, -(mn.y + mx.y) / 2 * s, -mn.z * s)
    x += 0.22
print(json.dumps(info, indent=1, ensure_ascii=False))
# câmera e luzes fixas; cada modelo é mostrado sozinho, em 4 ângulos
bpy.ops.object.camera_add(location=(0, -1.25, .15), rotation=(math.radians(90), 0, 0))
cam = bpy.context.active_object; cam.data.lens = 50; bpy.context.scene.camera = cam
for loc in ((-1, -2, 1.5), (2, -2, 1), (0.5, 2, 1)):
    bpy.ops.object.light_add(type="SUN", location=loc); l = bpy.context.active_object; l.data.energy = 2.5
    l.rotation_euler = (Vector((0, 0, .15)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
w = bpy.data.worlds.new("w"); w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (.25, .25, .27, 1); w.node_tree.nodes["Background"].inputs[1].default_value = .6
sc = bpy.context.scene; sc.world = w
sc.render.engine = "BLENDER_EEVEE"; sc.render.resolution_x, sc.render.resolution_y = 260, 360
raizes = [o for o in bpy.data.objects if o.name.startswith("raiz_")]
guardado = {r.name: r.location.x for r in raizes}
os.makedirs(os.path.join(PASTA, "_angulos"), exist_ok=True)
for r in raizes:
    for o in raizes: o.location.x = guardado[o.name] - guardado[r.name] + (0 if o is r else 50)
    for k in range(4):
        r.rotation_euler = (0, 0, math.radians(90 * k))
        sc.render.filepath = os.path.join(PASTA, "_angulos", f"{r.name[5:]}_{k}.png")
        bpy.ops.render.render(write_still=True)
