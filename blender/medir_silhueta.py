"""
Mede a silhueta de uma garrafa numa foto de frente: para cada linha, a meia-largura
a partir do eixo central. Gera <id>_perfil.json e uma imagem de conferência.
Uso: python medir_silhueta.py
"""
import json, sys
from PIL import Image, ImageDraw, ImageFilter

FOTOS = {
    # id: (arquivo, limiar de diferença do fundo, modo do fundo)
    'jack': ('fotos-rotulos/cand/jd12full.jpg', 30, 'branco'),
    'redlabel': ('fotos-rotulos/cand/rlwiki.jpg', 34, 'bordas'),
}

def medir(id_, arq, limiar, modo):
    im = Image.open(arq).convert('RGB')
    im = im.filter(ImageFilter.GaussianBlur(1.2))
    w, h = im.size
    px = im.load()
    linhas = []
    for y in range(h):
        if modo == 'branco':
            fundo = (255, 255, 255)
        else:  # média de 4% das bordas esquerda e direita naquela linha
            amostras = [px[x, y] for x in list(range(0, int(w * .04))) + list(range(int(w * .96), w))]
            fundo = tuple(sum(c[i] for c in amostras) / len(amostras) for i in range(3))
        dif = lambda c: max(abs(c[i] - fundo[i]) for i in range(3))
        esq = next((x for x in range(w) if dif(px[x, y]) > limiar), None)
        dir_ = next((x for x in range(w - 1, -1, -1) if dif(px[x, y]) > limiar), None)
        linhas.append((esq, dir_))
    return im, linhas

for id_, (arq, limiar, modo) in FOTOS.items():
    im, linhas = medir(id_, arq, limiar, modo)
    w, h = im.size
    validas = [(y, e, d) for y, (e, d) in enumerate(linhas) if e is not None and d - e > w * .02]
    topo, base = validas[0][0], validas[-1][0]
    cx = sorted(e + d for _, e, d in validas)[len(validas) // 2] / 2  # eixo central (mediana)
    perfil = [(y, max(cx - e, d - cx)) for y, e, d in validas]
    json.dump({'arquivo': arq, 'w': w, 'h': h, 'cx': cx, 'topo': topo, 'base': base, 'perfil': perfil},
              open(f'rotulos/{id_}_perfil.json', 'w'))
    ver = Image.open(arq).convert('RGB'); d = ImageDraw.Draw(ver)
    for y, r in perfil[::3]:
        d.point([(cx - r, y), (cx + r, y)], fill=(0, 255, 0))
    d.line([(cx, 0), (cx, h)], fill=(255, 0, 255))
    ver.thumbnail((700, 700)); ver.save(f'fotos-rotulos/_sil_{id_}.png')
    print(id_, 'topo', topo, 'base', base, 'cx', cx, 'larg max', max(r for _, r in perfil) * 2)
