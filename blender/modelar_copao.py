"""
Modela a cena do "Copão No Grau" no Blender e exporta em GLB para a web.

Objetos gerados (nomes usados pelo site):
  Whisky_jack, Whisky_redlabel, Whisky_whitehorse   -> garrafas (vidro + whisky + tampa + rótulo)
  Energetico_redbull, Energetico_monster            -> latas (metal + manga com rótulo)
  Copo                                              -> copo plástico de copão, ~700 ml
  Gelo                                              -> cubo de gelo (o site clona e colore por sabor)
Cada garrafa/lata leva a propriedade "boca" (altura da boca, em metros), exportada
como userData no glTF, para o site saber onde girar o objeto ao despejar.

Rótulos: fotos do Open Food Facts (licença CC BY-SA 3.0), recortadas em blender/rotulos/.
As marcas pertencem aos respectivos donos.

Como rodar (sem abrir a interface):
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" --background --python blender/modelar_copao.py

Saídas:
  assets/no-grau-cena.glb      -> usado pelo site
  blender/no-grau-cena.blend   -> arquivo editável
  blender/preview.png          -> render de conferência
Unidades em metros (tamanhos reais aproximados).
"""
import math
import os
import bmesh
import bpy

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ROTULOS = os.path.join(RAIZ, "blender", "rotulos")
SEGMENTOS = 64


# ---------------------------------------------------------------- utilidades
def material(nome, cor, metal=0.0, rugosidade=0.4, transmissao=0.0, alfa=1.0, imagem=None, repetir=False):
    m = bpy.data.materials.new(nome)
    nt = m.node_tree if m.node_tree else None
    if nt is None:
        m.use_nodes = True
        nt = m.node_tree
    p = nt.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value = (*cor, 1.0)
    p.inputs["Metallic"].default_value = metal
    p.inputs["Roughness"].default_value = rugosidade
    p.inputs["Transmission Weight"].default_value = transmissao
    p.inputs["Alpha"].default_value = alfa
    if imagem:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = bpy.data.images.load(os.path.join(ROTULOS, imagem))
        tex.extension = "REPEAT" if repetir else "EXTEND"
        nt.links.new(tex.outputs["Color"], p.inputs["Base Color"])
    if alfa < 1.0 or transmissao > 0:
        m.surface_render_method = "BLENDED"
    return m


def superelipse(theta, n):
    """Ponto unitário de uma superelipse: n=2 é círculo, n alto é quadrado arredondado."""
    c, s = math.cos(theta), math.sin(theta)
    e = 2.0 / n
    return (math.copysign(abs(c) ** e, c), math.copysign(abs(s) ** e, s))


def torno(nome, perfil, mat=None, segs=SEGMENTOS, ondulacao=None, inicio=math.pi / 4, voltas_uv=1.0):
    """
    Sólido de revolução a partir de um perfil [(raio, z, n_superelipse), ...].
    raio == 0 vira um ponto no eixo (tampa em leque).
    ondulacao(theta, z) -> fator do raio (nervuras do copo).
    UV: u = volta * voltas_uv, começando no ângulo `inicio`; v = posição no perfil (0..1).
    """
    me = bpy.data.meshes.new(nome)
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    aneis = []
    for (r, z, n) in perfil:
        if r == 0:
            aneis.append([bm.verts.new((0.0, 0.0, z))])
            continue
        anel = []
        for j in range(segs):
            t = 2 * math.pi * j / segs + inicio
            x, y = superelipse(t, n)
            k = ondulacao(t, z) if ondulacao else 1.0
            anel.append(bm.verts.new((x * r * k, y * r * k, z)))
        aneis.append(anel)

    total = len(aneis) - 1
    for i in range(total):
        a, b = aneis[i], aneis[i + 1]
        v0, v1 = i / total, (i + 1) / total
        for j in range(segs):
            u0, u1 = j / segs * voltas_uv, (j + 1) / segs * voltas_uv
            jn = (j + 1) % segs
            if len(a) == 1 and len(b) == 1:
                continue
            if len(a) == 1:
                f = bm.faces.new((a[0], b[j], b[jn]))
                uvs = [((u0 + u1) / 2, v0), (u0, v1), (u1, v1)]
            elif len(b) == 1:
                f = bm.faces.new((a[j], b[0], a[jn]))
                uvs = [(u0, v0), ((u0 + u1) / 2, v1), (u1, v0)]
            else:
                f = bm.faces.new((a[j], b[j], b[jn], a[jn]))
                uvs = [(u0, v0), (u0, v1), (u1, v1), (u1, v0)]
            for loop, coord in zip(f.loops, uvs):
                loop[uv].uv = coord

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    for poly in me.polygons:
        poly.use_smooth = True
    ob = bpy.data.objects.new(nome, me)
    bpy.context.collection.objects.link(ob)
    if mat:
        me.materials.append(mat)
    me.set_sharp_from_angle(angle=math.radians(50))
    return ob


def quad_rotulo(nome, cantos3d, cantos_uv, mat):
    """
    Quadrilátero de rótulo na frente da garrafa (virado para -Y).
    cantos3d: [(x, z) inf-esq, inf-dir, sup-dir, sup-esq]; cantos_uv no mesmo sentido (0..1, v de baixo para cima).
    Permite rótulos inclinados, como a faixa do Red Label.
    """
    y = cantos3d[0][2]
    me = bpy.data.meshes.new(nome)
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    vs = [bm.verts.new((x, y, z)) for (x, z, _) in cantos3d]
    f = bm.faces.new(vs)
    for loop, c in zip(f.loops, cantos_uv):
        loop[uv].uv = c
    bm.to_mesh(me)
    bm.free()
    if me.polygons[0].normal.y > 0:
        me.flip_normals()
    ob = bpy.data.objects.new(nome, me)
    bpy.context.collection.objects.link(ob)
    me.materials.append(mat)
    return ob


def juntar(nome, objetos):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objetos:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objetos[0]
    bpy.ops.object.join()
    ob = bpy.context.active_object
    ob.name = nome
    ob.data.name = nome
    return ob


# ---------------------------------------------------------------- cena e materiais comuns
bpy.ops.wm.read_factory_settings(use_empty=True)
M_VIDRO = material("Vidro_Garrafa", (0.85, 0.9, 0.88), rugosidade=0.05, transmissao=1.0, alfa=0.35)
M_WHISKY = material("Whisky", (0.62, 0.28, 0.04), rugosidade=0.1, transmissao=0.6, alfa=0.9)
M_LATA = material("Lata_Metal", (0.8, 0.8, 0.82), metal=1.0, rugosidade=0.25)
M_COPO = material("Copo_Plastico", (0.95, 0.97, 1.0), rugosidade=0.12, transmissao=1.0, alfa=0.25)
M_GELO = material("Gelo", (0.85, 0.95, 1.0), rugosidade=0.08, transmissao=0.9, alfa=0.7)


# ---------------------------------------------------------------- garrafas de whisky
def garrafa(id_, larg, corpo, ombro, gargalo_r, gargalo_h, n, tampa_cor, tampa_metal, rotulo, x):
    r = larg / 2
    topo = corpo + ombro + gargalo_h
    perfil = [
        (0, 0, n), (r - .005, 0, n), (r, .006, n), (r, corpo, n),
        (r * .93, corpo + ombro * .3, max(n - 1, 2)), (r * .68, corpo + ombro * .65, max(n - 2, 2)),
        (gargalo_r * 1.35, corpo + ombro * .9, 2), (gargalo_r, corpo + ombro, 2),
        (gargalo_r, topo - .006, 2), (gargalo_r + .0015, topo - .004, 2), (gargalo_r + .0015, topo, 2), (0, topo, 2),
    ]
    vidro = torno(f"vidro_{id_}", perfil, M_VIDRO)
    ri = r * .92
    liquido = torno(f"whisky_{id_}", [(0, .006, n), (ri, .006, n), (ri, corpo * .9, n), (0, corpo * .9, n)], M_WHISKY)
    m_tampa = material(f"Tampa_{id_}", tampa_cor, metal=tampa_metal, rugosidade=.35)
    tr = gargalo_r + .0025
    tampa = torno(f"tampa_{id_}", [(0, topo - .03, 2), (tr, topo - .03, 2), (tr, topo + .012, 2), (tr - .001, topo + .015, 2), (0, topo + .015, 2)], m_tampa)
    m_rot = material(f"Rotulo_{id_}", (1, 1, 1), rugosidade=.45, imagem=f"{id_}.jpg")
    yf = -(r + .0008)
    cantos3d = [(x0, z0, yf) for (x0, z0) in rotulo["cantos"]]
    quad = quad_rotulo(f"rotulo_{id_}", cantos3d, rotulo["uv"], m_rot)
    ob = juntar(f"Whisky_{id_}", [vidro, liquido, tampa, quad])
    ob["boca"] = topo
    ob.location = (x, .25, 0)
    return ob


# ---------------------------------------------------------------- garrafas fiéis à foto
import json


def garrafa_foto(id_, altura, n_corpo, x):
    """
    Garrafa reconstruída da foto real de frente:
      - a silhueta medida na foto vira o perfil (blender/rotulos/<id>_modelo.json)
      - o corte é quadrado arredondado no corpo (superelipse n_corpo) e redondo no gargalo
      - a própria foto é projetada de frente (projeção planar): rótulo, gargalo, tampa e
        o whisky aparecem exatamente como na garrafa real
    A tampa vira um objeto separado no mesmo material, para o site poder tirá-la.
    """
    cfg = json.load(open(os.path.join(ROTULOS, f"{id_}_modelo.json")))
    pontos = cfg["pontos"]                       # [(t, r)], t: 0 fundo .. 1 topo, r em "alturas"
    rmax = cfg["rmax"]
    r_gargalo = min(r for t, r in pontos if t > .6)
    m_foto = material(f"Foto_{id_}", (1, 1, 1), rugosidade=.18, imagem=f"{id_}_foto.jpg")
    m_tampa = material(f"Tampa_{id_}", (1, 1, 1), rugosidade=.3, imagem=f"{id_}_foto.jpg")
    corte_tampa = 1 - cfg["tampa"]

    def n_do_anel(r):
        k = max(0.0, min(1.0, (r - r_gargalo * 1.2) / max(rmax - r_gargalo * 1.2, 1e-6)))
        return 2 + (n_corpo - 2) * k ** 1.4

    def malha(nome, aneis_tr, mat, fecha_baixo, fecha_cima):
        me = bpy.data.meshes.new(nome)
        bm = bmesh.new()
        uv = bm.loops.layers.uv.new("UVMap")
        segs = SEGMENTOS
        aneis = []
        for (t, r) in aneis_tr:
            n = n_do_anel(r)
            anel = []
            for j in range(segs):
                th = 2 * math.pi * j / segs
                px, py = superelipse(th, n)
                anel.append(bm.verts.new((px * r * altura, py * r * altura, t * altura)))
            aneis.append(anel)
        def uv_de(v):
            # projeção de frente: x -> coluna da foto, z -> linha da foto
            # 0.92: puxa a amostra um pouco para dentro, para a lateral não pegar o fundo da foto
            return (0.5 + (v.co.x / altura) * cfg["escala_u"] * .92, v.co.z / altura)
        def face(vs):
            f = bm.faces.new(vs)
            for loop in f.loops:
                loop[uv].uv = uv_de(loop.vert)
            return f
        for a, b in zip(aneis, aneis[1:]):
            for j in range(segs):
                jn = (j + 1) % segs
                face((a[j], a[jn], b[jn], b[j]))
        for (anel, fechar, z) in ((aneis[0], fecha_baixo, aneis_tr[0][0]), (aneis[-1], fecha_cima, aneis_tr[-1][0])):
            if fechar:
                c = bm.verts.new((0, 0, z * altura))
                for j in range(segs):
                    face((c, anel[j], anel[(j + 1) % segs]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(me)
        bm.free()
        for poly in me.polygons:
            poly.use_smooth = True
        me.set_sharp_from_angle(angle=math.radians(55))
        ob = bpy.data.objects.new(nome, me)
        bpy.context.collection.objects.link(ob)
        me.materials.append(mat)
        return ob

    corpo = [(t, r) for t, r in pontos if t <= corte_tampa]
    tampa = [(t, r) for t, r in pontos if t >= corte_tampa - .004]
    # o fundo e o topo começam com raio pequeno; garante fechamento limpo
    ob_corpo = malha(f"vidro_{id_}", corpo, m_foto, True, True)
    ob_tampa = malha(f"tampa_{id_}", tampa, m_tampa, True, True)
    ob = juntar(f"Whisky_{id_}", [ob_corpo, ob_tampa])
    ob["boca"] = corte_tampa * altura
    ob.location = (x, .25, 0)
    return ob



# ---------------------------------------------------------------- modelos prontos (Sketchfab)
from mathutils import Matrix, Vector
PRONTOS = os.path.join(RAIZ, "blender", "modelos-prontos")
CONFERIR_TAMPA = os.environ.get("CONFERIR_TAMPA") == "1"


def importar_pronto(nome, arquivo, altura, giro, x, corte=None, max_tris=20000):
    """
    Importa um modelo pronto e deixa no padrão da cena:
      - tudo vira um objeto só, em pé, com a base no chão e a frente virada para a câmera (-Y)
      - tamanho real (altura em metros)
      - malhas pesadas são simplificadas (max_tris) para não travar o celular
      - corte: fração da altura onde começa a tampa; as faces acima dela ganham
        materiais "Tampa_..." para o site poder tirar a tampa antes de despejar
    """
    antes = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(PRONTOS, arquivo))
    novos = [o for o in bpy.data.objects if o not in antes]
    bpy.context.view_layer.update()
    malhas = []
    for o in novos:
        if o.type == "MESH":
            o.data = o.data.copy()
            o.data.transform(o.matrix_world)
            malhas.append(o)
    for o in novos:
        if o.type != "MESH":
            bpy.data.objects.remove(o)
    for o in malhas:
        o.parent = None
        o.matrix_world = Matrix.Identity(4)
    ob = juntar(nome, malhas) if len(malhas) > 1 else malhas[0]
    ob.name = ob.data.name = nome
    # glTF importa com Y para cima já convertido para Z; só gira a frente para -Y
    ob.data.transform(Matrix.Rotation(math.radians(giro), 4, "Z"))
    vs = [v.co for v in ob.data.vertices]
    mn = Vector((min(v.x for v in vs), min(v.y for v in vs), min(v.z for v in vs)))
    mx = Vector((max(v.x for v in vs), max(v.y for v in vs), max(v.z for v in vs)))
    k = altura / (mx.z - mn.z)
    ob.data.transform(Matrix.Scale(k, 4) @ Matrix.Translation((-(mn.x + mx.x) / 2, -(mn.y + mx.y) / 2, -mn.z)))
    # simplifica
    tris = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    if tris > max_tris:
        bpy.context.view_layer.objects.active = ob
        dec = ob.modifiers.new("simplificar", "DECIMATE")
        dec.ratio = max_tris / tris
        bpy.ops.object.modifier_apply(modifier=dec.name)
    # nomes de material únicos por modelo (evita colisão com os materiais que o site substitui)
    for i, slot in enumerate(ob.material_slots):
        if slot.material:
            mat = slot.material.copy()
            mat.name = f"{nome}_{slot.material.name}"
            ob.material_slots[i].material = mat
    # tampa
    if corte is not None:
        z_corte = corte * altura
        mapa = {}
        for p in ob.data.polygons:
            if p.center.z > z_corte:
                if p.material_index not in mapa:
                    base = ob.material_slots[p.material_index].material if ob.material_slots else None
                    mt = base.copy() if base else bpy.data.materials.new("t")
                    mt.name = f"Tampa_{nome}_{len(mapa)}"
                    if CONFERIR_TAMPA and mt.use_nodes:
                        b = mt.node_tree.nodes.get("Principled BSDF")
                        if b:
                            for l in list(b.inputs["Base Color"].links):
                                mt.node_tree.links.remove(l)
                            b.inputs["Base Color"].default_value = (1, 0, 1, 1)
                    ob.data.materials.append(mt)
                    mapa[p.material_index] = len(ob.data.materials) - 1
                p.material_index = mapa[p.material_index]
        ob["boca"] = z_corte
    else:
        ob["boca"] = altura
    ob.location = (x, .25, 0)
    return ob



# ---------------------------------------------------------------- White Horse modelado (garrafa atual de 1 L)
def garrafa_whitehorse(x):
    """
    Garrafa redonda de 1 L: corpo cilíndrico, ombro caído comprido, gargalo alto e
    tampa de rosca dourada com o nome em vermelho. Medidas tiradas da foto oficial
    (altura 29 cm, corpo de 10,5 cm). Rótulo dourado e tampa: blender/rotulos/whitehorse_*.
    """
    R = .0525
    perfil = [
        (0, 0, 2), (R - .006, 0, 2), (R - .0015, .002, 2), (R, .009, 2), (R, .124, 2),
        (R * .985, .133, 2), (.048, .145, 2), (.0405, .162, 2), (.0326, .18, 2), (.0262, .197, 2),
        (.0222, .212, 2), (.0206, .226, 2), (.0203, .277, 2), (.0209, .279, 2), (.0209, .283, 2), (0, .283, 2),
    ]
    z_boca = .283
    vidro = torno("vidro_whitehorse", perfil, M_VIDRO, segs=72)
    liquido = torno("whisky_whitehorse", [(0, .006, 2), (R * .93, .006, 2), (R * .93, .126, 2), (.0455, .142, 2), (.038, .158, 2), (.0305, .176, 2), (.0245, .193, 2), (.0205, .208, 2), (.0186, .222, 2), (0, .222, 2)], M_WHISKY, segs=72)

    # tampa de rosca dourada (metal) com o nome; a frente (-Y) mostra a foto
    m_tampa = material("Tampa_whitehorse", (1, 1, 1), metal=.75, rugosidade=.32, imagem="whitehorse_tampa_ouro.jpg")
    tr, z0, z1 = .0216, .246, .29
    me = bpy.data.meshes.new("tampa_whitehorse")
    bm = bmesh.new(); uv = bm.loops.layers.uv.new("UVMap")
    segs, aneis_z = 64, [z0, z0 + .0015, z1 - .0015, z1]
    raios = [tr - .0006, tr, tr, tr - .0014]
    aneis = []
    for z, rr in zip(aneis_z, raios):
        anel = []
        for j in range(segs):
            a = 2 * math.pi * j / segs
            anel.append(bm.verts.new((math.sin(a) * rr, -math.cos(a) * rr, z)))
        aneis.append(anel)
    def u_de(a):  # a=0 é a frente; ~200° da volta mostram a foto, o resto estica a borda dourada
        aa = (a + math.pi) % (2 * math.pi) - math.pi
        return min(1, max(0, .5 + aa / (math.pi * 1.1)))
    for i in range(3):
        for j in range(segs):
            jn = (j + 1) % segs
            f = bm.faces.new((aneis[i][j], aneis[i][jn], aneis[i + 1][jn], aneis[i + 1][j]))
            a0, a1 = 2 * math.pi * j / segs, 2 * math.pi * (j + 1) / segs - (1e-6 if jn == 0 else 0)
            v0, v1 = (aneis_z[i] - z0) / (z1 - z0), (aneis_z[i + 1] - z0) / (z1 - z0)
            for loop, c in zip(f.loops, [(u_de(a0), v0), (u_de(a1), v0), (u_de(a1), v1), (u_de(a0), v1)]):
                loop[uv].uv = c
    centro = bm.verts.new((0, 0, z1))
    for j in range(segs):
        f = bm.faces.new((aneis[3][j], aneis[3][(j + 1) % segs], centro))
        for loop in f.loops: loop[uv].uv = (.04, .5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    for poly in me.polygons: poly.use_smooth = True
    tampa = bpy.data.objects.new("tampa_whitehorse", me); bpy.context.collection.objects.link(tampa)
    me.materials.append(m_tampa)

    # rótulo dourado enrolado no corpo redondo (cobre ~116° da frente)
    m_rot = material("Rotulo_whitehorse", (1, 1, 1), rugosidade=.5, imagem="whitehorse_rotulo1l.jpg")
    zb, zt = .027, .126
    meio_ang = (zt - zb) * 1100 / 1020 / 2 / R
    cols, rows = 40, 6
    me = bpy.data.meshes.new("rotulo_whitehorse")
    bm = bmesh.new(); uv = bm.loops.layers.uv.new("UVMap")
    grade = []
    for i in range(rows + 1):
        z = zb + (zt - zb) * i / rows
        linha = []
        for j in range(cols + 1):
            a = -meio_ang + 2 * meio_ang * j / cols
            rr = R + .0006
            linha.append(bm.verts.new((math.sin(a) * rr, -math.cos(a) * rr, z)))
        grade.append(linha)
    for i in range(rows):
        for j in range(cols):
            f = bm.faces.new((grade[i][j], grade[i][j + 1], grade[i + 1][j + 1], grade[i + 1][j]))
            for loop, (a, b) in zip(f.loops, [(j, i), (j + 1, i), (j + 1, i + 1), (j, i + 1)]):
                loop[uv].uv = (a / cols, b / rows)
    bm.to_mesh(me); bm.free()
    if me.polygons[cols // 2].normal.y > 0: me.flip_normals()
    rot = bpy.data.objects.new("rotulo_whitehorse", me); bpy.context.collection.objects.link(rot)
    me.materials.append(m_rot)

    ob = juntar("Whisky_whitehorse", [vidro, liquido, tampa, rot])
    ob["boca"] = z_boca
    ob.location = (x, .25, 0)
    return ob


# Garrafas e latas reais (Sketchfab, CC BY / Free Standard; créditos no rodapé do site)
importar_pronto("Whisky_jack", "jack_smakologg.glb", .265, 0, -.36, corte=.905)
importar_pronto("Whisky_redlabel", "redlabel_zip/source/RED_LABEL.glb", .29, 180, -.24, corte=.9)
garrafa_whitehorse(-.12)
importar_pronto("Energetico_redbull", "redbull_naufal.glb", .134, 0, .14)
importar_pronto("Energetico_monster", "monster_zip/source/baatli.glb", .168, 180, .24)

# mapas de metal/rugosidade dos modelos prontos viram valores fixos: o exportador
# não consegue recombiná-los em WebP e eles quase não mudam o visual
for mt in bpy.data.materials:
    if mt.use_nodes:
        b = mt.node_tree.nodes.get("Principled BSDF")
        if b:
            for entrada in ("Metallic", "Roughness"):
                for l in list(b.inputs[entrada].links):
                    mt.node_tree.links.remove(l)

# imagens em tons de cinza (1 canal) não salvam em WebP: copia para RGB
for img in list(bpy.data.images):
    if img.depth == 8 and img.size[0] > 0:
        rgb = bpy.data.images.new(img.name + "_rgb", img.size[0], img.size[1], alpha=False)
        rgb.pixels.foreach_set(list(img.pixels))
        rgb.pack()
        img.user_remap(rgb)

# texturas no máximo 1024 px: o site carrega rápido no 4G
for img in bpy.data.images:
    if img.size[0] > 1024 or img.size[1] > 1024:
        f = 1024 / max(img.size)
        img.scale(max(1, int(img.size[0] * f)), max(1, int(img.size[1] * f)))


# ---------------------------------------------------------------- latas de energético
def lata(id_, r, h, x):
    perfil = [
        (0, .006, 2), (r * .73, 0, 2), (r * .91, .003, 2), (r, .012, 2),
        (r, h - .018, 2), (r * .86, h - .007, 2), (r * .86, h - .003, 2), (r * .89, h, 2),
        (r * .82, h, 2), (r * .79, h - .005, 2), (0, h - .005, 2),
    ]
    corpo = torno(f"lata_{id_}", perfil, M_LATA)
    m_rot = material(f"Rotulo_{id_}", (1, 1, 1), metal=.45, rugosidade=.3, imagem=f"{id_}.jpg", repetir=True)
    # a foto cobre meia volta; voltas_uv=2 repete atrás. início em 180° deixa o centro da foto na frente (-Y)
    manga = torno(f"manga_{id_}", [(r + .0002, .013, 2), (r + .0002, h - .019, 2)], m_rot, inicio=math.pi, voltas_uv=2)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0.0, r * .2, h - .0035))
    anel = bpy.context.active_object
    anel.scale = (r * .36, r * .66, .0012)
    bpy.ops.object.transform_apply(scale=True)
    bev = anel.modifiers.new("bevel", "BEVEL")
    bev.width, bev.segments = .0005, 2
    bpy.ops.object.modifier_apply(modifier=bev.name)
    anel.data.materials.append(M_LATA)
    ob = juntar(f"Energetico_{id_}", [corpo, manga, anel])
    ob["boca"] = h
    ob.location = (x, .25, 0)
    return ob




# ---------------------------------------------------------------- copo plástico (copão)
def nervuras(theta, z):
    # 24 nervuras verticais na parte de baixo, como nos copos descartáveis de 700 ml
    if z > 0.07:
        return 1.0
    return 1.0 + 0.012 * (1 - z / 0.07) * math.cos(theta * 24)


perfil_copo = [
    (0.000, 0.000, 2), (0.031, 0.000, 2), (0.0325, 0.004, 2), (0.046, 0.150, 2),
    (0.0478, 0.151, 2), (0.0478, 0.154, 2), (0.0455, 0.155, 2),  # borda enrolada
    (0.0445, 0.150, 2), (0.0310, 0.004, 2), (0.000, 0.004, 2),   # parede interna
]
copo = torno("Copo", perfil_copo, M_COPO, ondulacao=nervuras)


# ---------------------------------------------------------------- gelo
bpy.ops.mesh.primitive_cube_add(size=0.022, location=(0.08, -0.05, 0.011))
gelo = bpy.context.active_object
gelo.name = "Gelo"
bev = gelo.modifiers.new("bevel", "BEVEL")
bev.width, bev.segments = 0.0035, 3
bpy.ops.object.modifier_apply(modifier=bev.name)
bpy.ops.object.shade_smooth()
gelo.data.materials.append(M_GELO)


if os.environ.get("LISTAR") == "1":
    for im in bpy.data.images:
        us = [m.name for m in bpy.data.materials if m.use_nodes and any(n.type == "TEX_IMAGE" and n.image == im for n in m.node_tree.nodes)]
        print("IMG", im.name, tuple(im.size), im.depth, im.is_float, im.file_format, im.packed_file is not None, us[:3])

# ---------------------------------------------------------------- exportar
os.makedirs(os.path.join(RAIZ, "assets"), exist_ok=True)
glb = os.path.join(RAIZ, "assets", "no-grau-cena.glb")
bpy.ops.export_scene.gltf(filepath=glb, export_format="GLB", export_apply=True, export_yup=True,
                          export_extras=True, export_image_format="WEBP",
                          export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7)

# ---------------------------------------------------------------- render de conferência (não vai para o GLB)
bpy.ops.object.camera_add(location=(0, -0.95, 0.24), rotation=(math.radians(84), 0, 0))
cam = bpy.context.active_object
cam.data.lens = 42
bpy.context.scene.camera = cam
for loc, energia, cor in (((-0.5, -0.5, 0.6), 70, (1, 0.8, 0.5)), ((0.55, -0.35, 0.4), 50, (0.7, 0.9, 1)), ((0, 0.6, 0.5), 50, (1, 1, 1))):
    bpy.ops.object.light_add(type="AREA", location=loc)
    luz = bpy.context.active_object
    luz.data.energy, luz.data.color, luz.data.size = energia, cor, 0.5
    mira = luz.constraints.new("TRACK_TO")
    mira.target = copo
mundo = bpy.data.worlds.new("Fundo")
mundo.use_nodes = True
mundo.node_tree.nodes["Background"].inputs[0].default_value = (0.02, 0.018, 0.015, 1)
bpy.context.scene.world = mundo
cena = bpy.context.scene
cena.render.engine = "CYCLES"
cena.cycles.samples = 48
cena.cycles.device = "CPU"
cena.render.resolution_x, cena.render.resolution_y = 1400, 640
cena.render.filepath = os.path.join(RAIZ, "blender", "preview.png")
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(RAIZ, "blender", "no-grau-cena.blend"))
bpy.ops.render.render(write_still=True)
print("OK", glb)
