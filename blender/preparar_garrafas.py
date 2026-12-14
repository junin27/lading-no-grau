"""
A partir das silhuetas medidas (rotulos/<id>_perfil.json), recorta a foto em volta da garrafa
e gera um perfil suavizado e normalizado para o Blender: rotulos/<id>_foto.jpg + <id>_modelo.json
Coordenadas do modelo: t = 0 (fundo) .. 1 (topo); r = meia-largura / altura total.
"""
import json
from PIL import Image

CONFIG = {
    # id: fração (a partir do topo) onde termina a tampa
    'jack': {'tampa': .107},
    'redlabel': {'tampa': .13},
}
for id_, cfg in CONFIG.items():
    d = json.load(open(f'rotulos/{id_}_perfil.json'))
    topo, base, cx = d['topo'], d['base'], d['cx']
    H = base - topo
    perfil = {y: r for y, r in d['perfil']}
    # suaviza com mediana numa janela de ±6 linhas
    ys = list(range(topo, base + 1))
    raio = []
    for y in ys:
        jan = sorted(perfil[k] for k in range(y - 6, y + 7) if k in perfil)
        raio.append(jan[len(jan) // 2] if jan else 0)
    rmax = sorted(raio)[int(len(raio) * .9)]
    # corpo reto: tira a leve conicidade causada pela perspectiva da foto
    raio = [rmax if r > rmax * .93 else r for r in raio]
    # amostra ~90 anéis (mais densos no ombro e gargalo, onde a forma muda)
    pontos = []
    ultimo = None
    for i, y in enumerate(ys):
        t = 1 - (y - topo) / H
        r = raio[i] / H
        if ultimo is None or abs(r - ultimo[1]) > .002 or (ultimo[0] - t) > .025 or i == len(ys) - 1:
            pontos.append((round(t, 4), round(r, 5)))
            ultimo = (t, r)
    pontos.reverse()  # do fundo para o topo
    # recorte da foto
    pad = 6
    caixa = (int(cx - rmax - pad), topo, int(cx + rmax + pad), base + 1)
    im = Image.open(d['arquivo']).convert('RGB').crop(caixa)
    W0, H0 = im.size
    alvo_h = 1600
    im = im.resize((int(W0 * alvo_h / H0), alvo_h), Image.LANCZOS)
    im.save(f'rotulos/{id_}_foto.jpg', quality=88)
    json.dump({'pontos': pontos, 'tampa': cfg['tampa'], 'rmax': rmax / H,
               # projeção: u = 0.5 + x_norm * escala_u  (x_norm = x / altura)
               'escala_u': H / W0, 'aspecto': W0 / H0}, open(f'rotulos/{id_}_modelo.json', 'w'))
    print(id_, len(pontos), 'anéis', 'largura/altura', round(2 * rmax / H, 3), 'foto', im.size)
