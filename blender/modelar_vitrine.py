"""
Modela os itens da vitrine 3D (geladeira e "Monte seu copão") e exporta assets/vitrine.glb.

Objetos (nomes usados pelo site, origem no centro da base, unidades em metros):
  Vodka_kislla, Vodka_smirnoff                       -> vodkas do combo
  Energetico_baly, Energetico_no12, Energetico_extra -> PET de 2 L com manga
  Saco_gelo                                          -> saco de 5 kg estufado de gelo
  Cerveja_brahma (lata), Cerveja_heineken, Cerveja_corona (long neck)
  Agua_500                                           -> garrafinha cheia de água
Rótulos: blender/rotulos_vitrine.py (rode antes).

Rodar:  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" --background --python blender/modelar_vitrine.py
"""
import math
import os
import random
import bmesh
import bpy
from mathutils import Vector, noise

# reaproveita as utilidades (material, torno, juntar...) do script principal
_aqui = os.path.dirname(os.path.abspath(__file__))
_codigo = open(os.path.join(_aqui, "modelar_copao.py"), encoding="utf-8").read()
exec(_codigo[:_codigo.index("# ---------------------------------------------------------------- cena e materiais comuns")])

bpy.ops.wm.read_factory_settings(use_empty=True)


# ---------------------------------------------------------------- utilidades
def material_alfa(nome, imagem, rugosidade=.35, metal=0.0):
    """Rótulo impresso direto no vidro: a transparência vem da própria imagem PNG."""
    m = material(nome, (1, 1, 1), metal=metal, rugosidade=rugosidade, imagem=imagem)
    nt = m.node_tree
    tex = [n for n in nt.nodes if n.type == "TEX_IMAGE"][0]
    nt.links.new(tex.outputs["Alpha"], nt.nodes["Principled BSDF"].inputs["Alpha"])
    m.surface_render_method = "BLENDED"
    return m


def raio_em(perfil):
    """Função raio(z) a partir de um perfil [(r, z, n), ...] (só a parte em que z sobe)."""
    pts = [(r, z) for (r, z, *_) in perfil if r > 0]
    def f(z):
        for (r0, z0), (r1, z1) in zip(pts, pts[1:]):
            if z0 <= z <= z1 and z1 > z0:
                return r0 + (r1 - r0) * (z - z0) / (z1 - z0)
        return pts[0][0] if z < pts[0][1] else pts[-1][0]
    return f


def faixa(nome, raio, z0, z1, angulo, mat, cols=72, rows=24, folga=.0005):
    """Rótulo/manga colado na garrafa seguindo o perfil (raio(z)), centrado na frente (-Y).
    angulo = 2*pi faz a volta inteira (manga). UV: u na volta, v na altura."""
    me = bpy.data.meshes.new(nome)
    bm = bmesh.new(); uv = bm.loops.layers.uv.new("UVMap")
    volta = angulo >= 2 * math.pi - 1e-6
    grade = []
    for i in range(rows + 1):
        z = z0 + (z1 - z0) * i / rows
        r = raio(z) + folga
        grade.append([bm.verts.new((math.sin(a) * r, -math.cos(a) * r, z))
                      for a in [-angulo / 2 + angulo * j / cols for j in range(cols + 1)]])
    for i in range(rows):
        for j in range(cols):
            f = bm.faces.new((grade[i][j], grade[i][j + 1], grade[i + 1][j + 1], grade[i + 1][j]))
            for loop, (a, b) in zip(f.loops, [(j, i), (j + 1, i), (j + 1, i + 1), (j, i + 1)]):
                loop[uv].uv = (a / cols, b / rows)
    if volta:  # costura: junta a primeira e a última coluna
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bm.to_mesh(me); bm.free()
    me.update()
    if me.polygons[(cols // 2)].normal.y > 0:
        me.flip_normals()
    for p in me.polygons: p.use_smooth = True
    ob = bpy.data.objects.new(nome, me); bpy.context.collection.objects.link(ob)
    me.materials.append(mat)
    return ob


def tampa(nome, raio, z0, z1, mat, serrilhado=0.0, mat_topo=None):
    rosca = (lambda t, z: 1 + serrilhado * math.cos(t * 60)) if serrilhado else None
    lado = torno(nome + "_lado", [(raio, z0, 2), (raio, z1 - .001, 2), (raio * .985, z1, 2)], mat, inicio=math.pi, ondulacao=rosca)
    topo = torno(nome + "_topo", [(raio * .985, z1, 2), (raio * .92, z1 + .0012, 2), (0, z1 + .0014, 2)], mat_topo or mat)
    return [lado, topo]


def liquido(nome, perfil_interno, mat, segs=64, ondulacao=None):
    return torno(nome, perfil_interno, mat, segs=segs, ondulacao=ondulacao)


M_VIDRO = material("Vidro_Garrafa", (0.9, 0.93, 0.92), rugosidade=0.04, transmissao=1.0, alfa=0.3)
M_VODKA = material("Vodka", (0.92, 0.95, 0.97), rugosidade=0.05, transmissao=0.95, alfa=0.5)
M_PET = material("PET", (0.92, 0.96, 0.95), rugosidade=0.08, transmissao=1.0, alfa=0.25)


def fundo_grosso(nome, R, altura):
    """Vidro maciço do pé da garrafa (deixa o fundo esbranquiçado e pesado, como na foto)."""
    return torno(nome, [(0, .0025, 2), (R * .93, .0025, 2), (R * .95, altura * .7, 2), (R * .8, altura, 2), (0, altura * 1.08, 2)], M_VIDRO, segs=64)


# ---------------------------------------------------------------- Kislla VDK 900 ml (fotos de loja como referência)
def kislla():
    R = .0415
    perfil = [(0, 0, 2), (R - .007, 0, 2), (R - .0015, .003, 2), (R, .01, 2), (R, .021, 2), (R * .955, .031, 2), (R, .043, 2),
              (R, .196, 2), (R * .975, .204, 2), (.037, .212, 2), (.031, .219, 2), (.025, .225, 2), (.0205, .231, 2),
              (.0188, .238, 2), (.0185, .262, 2), (.0196, .2635, 2), (0, .2635, 2)]
    vidro = torno("vidro_kislla", perfil, M_VIDRO, segs=72)
    fundo = fundo_grosso("fundo_kislla", R, .022)
    vodka = liquido("vodka_kislla", [(0, .024, 2), (R * .93, .024, 2), (R * .93, .194, 2), (.034, .21, 2), (.025, .221, 2), (.0172, .232, 2), (0, .232, 2)], M_VODKA)
    m_tampa = material("Tampa_kislla", (1, 1, 1), rugosidade=.35, imagem="kislla_tampa.jpg", repetir=True)
    m_topo = material("Tampa_kislla_topo", (0.8, 0.08, 0.12), rugosidade=.35)
    pecas = tampa("tampa_kislla", .0179, .2605, .300, m_tampa, serrilhado=.008, mat_topo=m_topo)
    rot = faixa("rotulo_kislla", raio_em(perfil), .07, .212, 2.4, material_alfa("Rotulo_kislla", "kislla_rotulo.png"), cols=60, rows=40)
    ob = juntar("Vodka_kislla", [vidro, fundo, vodka, rot] + pecas)
    ob["boca"] = .300
    return ob


# ---------------------------------------------------------------- Smirnoff Nº 21 998 ml
def smirnoff():
    R = .040
    perfil = [(0, 0, 2), (R - .006, 0, 2), (R - .001, .004, 2), (R, .01, 2), (R, .185, 2), (R * .97, .198, 2), (.034, .21, 2),
              (.027, .222, 2), (.021, .234, 2), (.0182, .245, 2), (.0178, .283, 2), (.0192, .2845, 2), (0, .2845, 2)]
    vidro = torno("vidro_smirnoff", perfil, M_VIDRO, segs=72)
    fundo = fundo_grosso("fundo_smirnoff", R, .016)
    vodka = liquido("vodka_smirnoff", [(0, .018, 2), (R * .93, .018, 2), (R * .93, .183, 2), (.033, .205, 2), (.024, .222, 2), (.0165, .24, 2), (0, .24, 2)], M_VODKA)
    m_rot = material_alfa("Rotulo_smirnoff", "smirnoff_rotulo.png", rugosidade=.4)
    rot = faixa("rotulo_smirnoff", raio_em(perfil), .03, .182, 2.3, m_rot, cols=56, rows=12)
    m_tampa = material("Tampa_smirnoff", (1, 1, 1), metal=.6, rugosidade=.3, imagem="smirnoff_tampa.jpg", repetir=True)
    m_topo = material("Tampa_smirnoff_topo", (0.7, 0.06, 0.12), metal=.6, rugosidade=.3)
    pecas = tampa("tampa_smirnoff", .0188, .27, .318, m_tampa, serrilhado=.006, mat_topo=m_topo)
    ob = juntar("Vodka_smirnoff", [vidro, fundo, vodka, rot] + pecas)
    ob["boca"] = .318
    return ob


# ---------------------------------------------------------------- energético PET 2 L com manga de volta inteira
def pet2l(nome_obj, sufixo, textura, cor_tampa, cor_liquido, tampa_metal=0.0):
    R = .0535
    def gomos(t, z):  # pé petaloide de garrafa PET (5 gomos)
        return 1 - .07 * max(0, 1 - z / .03) * (1 + math.cos(t * 5)) / 2
    perfil = [(0, .006, 2), (R * .45, 0, 2), (R * .85, .006, 2), (R, .03, 2), (R, .236, 2), (R * .975, .25, 2), (.046, .263, 2),
              (.037, .276, 2), (.027, .288, 2), (.019, .298, 2), (.0148, .305, 2), (.0145, .312, 2), (.0185, .313, 2),
              (.0185, .316, 2), (.0145, .317, 2), (.0145, .322, 2), (0, .322, 2)]
    pet = torno("pet_" + sufixo, perfil, M_PET, segs=72, ondulacao=gomos)
    m_liq = material("Energetico_" + sufixo, cor_liquido, rugosidade=.05, transmissao=.85, alfa=.85)
    liq = liquido("liquido_" + sufixo, [(0, .008, 2), (R * .93, .008, 2), (R * .93, .24, 2), (.042, .262, 2), (.03, .279, 2), (.02, .291, 2), (0, .291, 2)], m_liq, ondulacao=gomos)
    m_manga = material("Manga_" + sufixo, (1, 1, 1), rugosidade=.22, imagem=textura, repetir=True)
    manga = faixa("manga_" + sufixo, raio_em(perfil[3:12]), .024, .296, 2 * math.pi, m_manga, cols=96, rows=40, folga=.0007)
    m_tampa = material("Tampa_" + sufixo, cor_tampa, metal=tampa_metal, rugosidade=.4)
    pecas = tampa("tampa_" + sufixo, .0162, .318, .338, m_tampa, serrilhado=.025)
    ob = juntar(nome_obj, [pet, liq, manga] + pecas)
    ob["boca"] = .338
    return ob


# ---------------------------------------------------------------- saco de gelo 5 kg: travesseiro estufado, lotado de cubos
def saco_gelo():
    W, H, T = .24, .33, .058          # largura, altura e meia espessura no meio
    NX, NZ = 44, 60
    m_saco = material("Saco_estampa", (1, 1, 1), rugosidade=.3, imagem="gelo_saco.jpg")
    me = bpy.data.meshes.new("Saco_gelo")
    bm = bmesh.new(); uvl = bm.loops.layers.uv.new("UVMap")

    def espessura(u, v):
        """0 nas bordas soldadas, cheio no meio. Laterais e fundo bem cheios (o gelo assenta embaixo)."""
        lado = max(0.0, 1 - abs(u) ** 6) ** .45
        base = max(0.0, 1 - abs(v) ** (7 if v < 0 else 2.6)) ** .45
        return lado * base * (1.12 - .22 * (v + 1) / 2)

    def calombo(x, y, z):
        """Cubos de gelo marcando o plástico: bolotas (ruído celular)."""
        try:
            dist = noise.voronoi(Vector((x * 30, y * 30, z * 30)))[0][0]
            return max(0.0, .62 - dist)
        except Exception:
            return .25 + .25 * noise.noise(Vector((x * 30, y * 30, z * 30)))

    vs = {}
    for lado in (-1, 1):
        for i in range(NX + 1):
            for k in range(NZ + 1):
                u, v = -1 + 2 * i / NX, -1 + 2 * k / NZ
                borda = i in (0, NX) or k in (0, NZ)
                if borda and (i, k, 1) in vs:
                    vs[(i, k, lado)] = vs[(i, k, 1)]; continue
                if borda and (i, k, -1) in vs:
                    vs[(i, k, lado)] = vs[(i, k, -1)]; continue
                x, z = u * W / 2, (v + 1) / 2 * H
                e = espessura(u, v)
                y = lado * (T * e + .004 * calombo(x, lado, z) * e ** .6)
                # o saco "abre" um pouco nas pontas de cima (franzido da solda)
                xx = x * (1 + .04 * (1 - e) * (v > .6))
                vs[(i, k, lado)] = bm.verts.new((xx, y, z))
    for lado in (-1, 1):
        for i in range(NX):
            for k in range(NZ):
                q = [vs[(i, k, lado)], vs[(i + 1, k, lado)], vs[(i + 1, k + 1, lado)], vs[(i, k + 1, lado)]]
                if lado > 0: q.reverse()
                try:
                    f = bm.faces.new(q)
                except ValueError:
                    continue
                for loop in f.loops:
                    co = loop.vert.co
                    uu = co.x / (W * 1.04) + .5
                    loop[uvl].uv = (1 - uu if lado < 0 else uu, co.z / H)   # frente e costas lidas do jeito certo no site
    bm.normal_update()
    bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = True
    ob = bpy.data.objects.new("Saco_gelo", me); bpy.context.collection.objects.link(ob)
    me.materials.append(m_saco)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.select_all(action="DESELECT"); ob.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode="OBJECT")
    return ob


# ---------------------------------------------------------------- lata de 350 ml (Brahma)
def lata(nome_obj, sufixo, textura, k=1.0):
    """k = 1: lata de 350 ml (12,3 cm); k = 1,37: latão de 473 ml (16,8 cm)."""
    R = .033
    perfil = [(0, .006, 2), (R * .72, .0, 2), (R * .9, .002, 2), (R, .012, 2), (R, .108 * k, 2), (R * .9, .108 * k + .01, 2), (R * .84, .108 * k + .0135, 2),
              (R * .85, .108 * k + .0148, 2), (R * .8, .108 * k + .0152, 2), (R * .78, .108 * k + .0125, 2), (0, .108 * k + .0125, 2)]
    M_METAL = material("Lata_Metal", (0.8, 0.8, 0.82), metal=1.0, rugosidade=0.25)
    metal = torno("metal_" + sufixo, perfil, M_METAL, segs=64)
    m_rot = material("Lata_" + sufixo, (1, 1, 1), metal=.5, rugosidade=.28, imagem=textura, repetir=True)
    corpo = faixa("pintura_" + sufixo, raio_em(perfil[2:7]), .013, .108 * k + .006, 2 * math.pi, m_rot, cols=72, rows=8, folga=.0003)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, .009, .108 * k + .0132))
    anel = bpy.context.active_object; anel.scale = (.012, .022, .0012)
    bpy.ops.object.transform_apply(scale=True); anel.data.materials.append(M_METAL)
    ob = juntar(nome_obj, [metal, corpo, anel])
    ob["boca"] = .108 * k + .0152
    return ob


# ---------------------------------------------------------------- long neck (Heineken verde, Corona transparente)
def longneck(nome_obj, sufixo, m_vidro, m_liq, rotulo, gola=None, cor_tampa=(0.85, 0.7, 0.3), R=.0305, alto=.219):
    k = alto / .219
    perfil = [(0, 0, 2), (R - .004, 0, 2), (R, .005, 2), (R, .118 * k, 2), (R * .96, .13 * k, 2), (.025, .145 * k, 2), (.018, .165 * k, 2),
              (.0135, .185 * k, 2), (.0125, .212 * k, 2), (.0138, .214 * k, 2), (.0138, alto, 2), (0, alto, 2)]
    vidro = torno("vidro_" + sufixo, perfil, m_vidro, segs=64)
    liq = liquido("cerveja_" + sufixo, [(0, .004, 2), (R * .92, .004, 2), (R * .92, .117 * k, 2), (.023, .145 * k, 2), (.016, .165 * k, 2), (.0115, .18 * k, 2), (0, .18 * k, 2)], m_liq)
    pecas = [vidro, liq]
    img, ang, z0, z1, alfa = rotulo
    m_rot = material_alfa("Rotulo_" + sufixo, img) if alfa else material("Rotulo_" + sufixo, (1, 1, 1), rugosidade=.45, imagem=img)
    pecas.append(faixa("rotulo_" + sufixo, raio_em(perfil), z0, z1, ang, m_rot, cols=48, rows=4))
    if gola:
        m_g = material("Gola_" + sufixo, (1, 1, 1), metal=.3, rugosidade=.35, imagem=gola, repetir=True)
        pecas.append(faixa("gola_" + sufixo, raio_em(perfil), .16 * k, .2 * k, 2 * math.pi, m_g, cols=64, rows=8))
    m_cap = material("Tampinha_" + sufixo, cor_tampa, metal=1, rugosidade=.3)
    pecas += tampa("tampinha_" + sufixo, .0148, alto - .003, alto + .0055, m_cap, serrilhado=.05)
    ob = juntar(nome_obj, pecas)
    ob["boca"] = alto + .0055
    return ob


# ---------------------------------------------------------------- água 500 ml (cheia)
def agua():
    R = .0325
    aneis = lambda t, z: 1 - .03 * (.12 < z < .16) * (math.sin(z * 900) > .4)
    perfil = [(0, .004, 2), (R * .5, 0, 2), (R * .92, .004, 2), (R, .015, 2), (R, .16, 2), (R * .9, .175, 2), (.022, .19, 2),
              (.014, .2, 2), (.0135, .206, 2), (.017, .207, 2), (.017, .209, 2), (0, .209, 2)]
    pet = torno("pet_agua", perfil, M_PET, segs=64, ondulacao=aneis)
    m_agua = material("Agua", (0.85, 0.93, 1.0), rugosidade=.03, transmissao=1, alfa=.6)
    agua_ = liquido("agua_dentro", [(0, .006, 2), (R * .5, .003, 2), (R * .9, .006, 2), (R * .95, .016, 2), (R * .95, .159, 2), (R * .86, .173, 2), (.02, .184, 2), (.0185, .1865, 2), (0, .1868, 2)], m_agua, ondulacao=aneis)
    m_rot = material("Rotulo_agua", (1, 1, 1), rugosidade=.3, imagem="agua.jpg", repetir=True)
    rot = faixa("rotulo_agua", raio_em(perfil), .06, .105, 2 * math.pi, m_rot, cols=64, rows=4)
    m_tampa = material("Tampa_agua", (0.1, 0.45, 0.9), rugosidade=.4)
    pecas = tampa("tampa_agua", .0155, .209, .225, m_tampa, serrilhado=.03)
    return juntar("Agua_500", [pet, agua_, rot] + pecas)


M_VERDE = material("Vidro_verde", (0.1, 0.45, 0.15), rugosidade=.05, transmissao=.8, alfa=.85)
M_CERVEJA = material("Cerveja", (0.85, 0.6, 0.1), rugosidade=.05, transmissao=.8, alfa=.85)
M_CERVEJA_CLARA = material("Cerveja_clara", (0.95, 0.8, 0.25), rugosidade=.05, transmissao=.8, alfa=.85)

itens = [
    kislla(), smirnoff(),
    pet2l("Energetico_baly", "baly", "baly.jpg", (0.55, 0.57, 0.58), (0.55, 0.85, 0.2)),
    pet2l("Energetico_no12", "no12", "no12.jpg", (0.8, 0.06, 0.08), (0.3, 0.05, 0.05)),
    pet2l("Energetico_extra", "extra", "extrapower.jpg", (0.96, 0.45, 0.08), (0.35, 0.2, 0.05)),
    saco_gelo(),
    lata("Cerveja_brahma", "brahma", "brahma.jpg", k=1.37),
    longneck("Cerveja_heineken", "heineken", M_VERDE, M_CERVEJA, ("heineken_rotulo.jpg", 2.2, .03, .085, False), gola="heineken_gola.jpg", cor_tampa=(0.1, 0.45, 0.2)),
    longneck("Cerveja_corona", "corona", M_VIDRO, M_CERVEJA_CLARA, ("corona_rotulo.png", 2.2, .032, .09, True), cor_tampa=(0.9, 0.75, 0.3), R=.029, alto=.232),
    agua(),
]

glb = os.path.join(RAIZ, "assets", "vitrine.glb")
bpy.ops.export_scene.gltf(filepath=glb, export_format="GLB", export_apply=True, export_yup=True,
                          export_extras=True, export_image_format="WEBP",
                          export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7)

# ---------------------------------------------------------------- render de conferência
x = -.62
for ob in itens:
    larg = ob.dimensions.x
    ob.location = (x + larg / 2, 0, 0); x += larg + .03
bpy.ops.object.camera_add(location=(0, -1.75, .17), rotation=(math.radians(88), 0, 0))
cam = bpy.context.active_object; cam.data.lens = 40
bpy.context.scene.camera = cam
alvo = bpy.data.objects.new("alvo", None); bpy.context.collection.objects.link(alvo); alvo.location = (0, 0, .15)
for loc, energia in (((-.8, -.9, .8), 140), ((.9, -.6, .5), 90), ((0, .8, .6), 90)):
    bpy.ops.object.light_add(type="AREA", location=loc)
    luz = bpy.context.active_object; luz.data.energy, luz.data.size = energia, .8
    mira = luz.constraints.new("TRACK_TO"); mira.target = alvo
mundo = bpy.data.worlds.new("Fundo"); mundo.use_nodes = True
mundo.node_tree.nodes["Background"].inputs[0].default_value = (0.03, 0.04, 0.05, 1)
bpy.context.scene.world = mundo
cena = bpy.context.scene
cena.render.engine = "CYCLES"; cena.cycles.samples = 32; cena.cycles.device = "CPU"
cena.render.resolution_x, cena.render.resolution_y = 1800, 600
cena.render.filepath = os.path.join(RAIZ, "blender", "preview_vitrine.png")
bpy.ops.render.render(write_still=True)
print("OK", glb)
