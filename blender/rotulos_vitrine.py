"""
Desenha os rótulos da vitrine 3D com Pillow (fotos de loja usadas só como referência visual).
  Vodkas:      Kislla VDK 900 ml (impresso no vidro), Smirnoff Nº 21 998 ml (rótulo de papel)
  Energéticos: Baly Maçã Verde 2 L, Nº12 Energy Drink 2 L, Extra Power 2 L (mangas que cobrem a garrafa)
  Cervejas:    Brahma Chopp (latão 473 ml), Heineken e Corona (long neck)
  Outros:      saco de gelo 5 kg (estampa inteira), água mineral (genérica)
Mangas de volta inteira: a frente da garrafa fica no meio da imagem (u = 0,5).
Rodar:  python blender/rotulos_vitrine.py   -> grava em blender/rotulos/
"""
import math
import os
import random
from PIL import Image, ImageDraw, ImageFilter, ImageFont

PASTA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "rotulos")
F = "C:/Windows/Fonts/"
BRANCO = (255, 255, 255)


def fonte(nome, tam):
    return ImageFont.truetype(F + nome, int(tam))


def centro(d, xy, texto, f, cor, **kw):
    d.text(xy, texto, font=f, fill=cor, anchor="mm", **kw)


def caber(d, texto, nome, larg, alt, maximo=600):
    """Maior fonte em que o texto cabe na caixa larg x alt."""
    tam = maximo
    while tam > 8:
        f = fonte(nome, tam)
        x0, y0, x1, y1 = d.textbbox((0, 0), texto, font=f)
        if x1 - x0 <= larg and y1 - y0 <= alt:
            return f
        tam -= 4
    return fonte(nome, 8)


def texto_girado(im, xy, texto, f, cor, angulo=90, **kw):
    """Texto girado (lido de baixo para cima com angulo=90), centrado em xy."""
    tmp = Image.new("RGBA", (1, 1))
    x0, y0, x1, y1 = ImageDraw.Draw(tmp).textbbox((0, 0), texto, font=f, stroke_width=kw.get("stroke_width", 0))
    pad = 20
    camada = Image.new("RGBA", (x1 - x0 + pad * 2, y1 - y0 + pad * 2), (0, 0, 0, 0))
    ImageDraw.Draw(camada).text((pad - x0, pad - y0), texto, font=f, fill=cor, **kw)
    camada = camada.rotate(angulo, expand=True, resample=Image.BICUBIC)
    im.alpha_composite(camada, (int(xy[0] - camada.width / 2), int(xy[1] - camada.height / 2)))


def degrade_v(im, cores):
    """Degradê vertical por pontos [(t, (r,g,b)), ...]."""
    d = ImageDraw.Draw(im)
    W, H = im.size
    for y in range(H):
        t = y / (H - 1)
        for (t0, c0), (t1, c1) in zip(cores, cores[1:]):
            if t0 <= t <= t1:
                k = (t - t0) / max(t1 - t0, 1e-6)
                d.line((0, y, W, y), fill=tuple(int(a + (b - a) * k) for a, b in zip(c0, c1)))
                break


def brilho_h(im, centro_u=.5, largura=.18, forca=60):
    """Faixa de luz vertical (reflexo do plástico/lata), somada à imagem."""
    W, H = im.size
    luz = Image.new("L", (W, 1))
    for x in range(W):
        luz.putpixel((x, 0), int(forca * math.exp(-((x / W - centro_u) / largura) ** 2)))
    luz = luz.resize((W, H))
    branco = Image.new(im.mode, im.size, (255, 255, 255) if im.mode == "RGB" else (255, 255, 255, 255))
    return Image.composite(branco, im, luz)


def coroa(d, cx, cy, s, cor, contorno, larg=4):
    """Coroa de 5 pontas com bolinhas."""
    pts = [(-1, .45), (-1.08, -.35), (-.55, .05), (-.3, -.62), (0, -.05), (.3, -.62), (.55, .05), (1.08, -.35), (1, .45)]
    d.polygon([(cx + x * s, cy + y * s) for x, y in pts], fill=cor, outline=contorno, width=larg)
    d.rectangle((cx - s, cy + .45 * s, cx + s, cy + .72 * s), fill=cor, outline=contorno, width=larg)
    for x, y in ((-1.08, -.35), (-.3, -.62), (.3, -.62), (1.08, -.35)):
        r = .13 * s
        d.ellipse((cx + x * s - r, cy + y * s - r * 1.6, cx + x * s + r, cy + y * s + r * .4), fill=cor, outline=contorno, width=larg)
    for k in range(-2, 3):
        d.ellipse((cx + k * .35 * s - .07 * s, cy + .52 * s, cx + k * .35 * s + .07 * s, cy + .66 * s), fill=contorno)


def maca(d, cx, cy, r, cor, larg=6):
    """Maçã só no contorno (como nas mangas do Baly)."""
    d.arc((cx - r, cy - r * .85, cx + r * .1, cy + r), 80, 280, fill=cor, width=larg)
    d.arc((cx - r * .1, cy - r * .85, cx + r, cy + r), 260, 100, fill=cor, width=larg)
    d.arc((cx - r * .45, cy + r * .7, cx + r * .45, cy + r * 1.1), 200, 340, fill=cor, width=larg)
    d.line((cx, cy - r * .6, cx + r * .12, cy - r * 1.1), fill=cor, width=larg)
    d.chord((cx + r * .1, cy - r * 1.25, cx + r * .7, cy - r * .85), 0, 360, outline=cor, width=max(2, larg - 2))


# ------------------------------------------------------------ Kislla VDK 900 ml: impresso direto no vidro (PNG transparente)
# Cobre 2,4 rad da volta (frente) e vai de z = 7,0 cm a 21,2 cm na garrafa.
def kislla():
    W, H = 700, 1000
    VERM, VERM_E = (206, 20, 34, 255), (150, 10, 20, 255)
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    cx = W / 2
    # faixa vermelha em arco com KISLLA (contorno branco grosso, pontas recortadas)
    faixa = Image.new("RGBA", (W, 260), (0, 0, 0, 0))
    fd = ImageDraw.Draw(faixa)
    fd.polygon([(14, 40), (W - 14, 40), (W - 50, 120), (W - 14, 200), (14, 200), (50, 120)], fill=BRANCO)
    fd.polygon([(34, 54), (W - 34, 54), (W - 68, 120), (W - 34, 186), (34, 186), (68, 120)], fill=VERM)
    f = caber(fd, "KISLLA", "timesbd.ttf", W - 170, 128)
    centro(fd, (cx, 122), "KISLLA", f, BRANCO, stroke_width=2, stroke_fill=VERM_E)
    arco = Image.new("RGBA", faixa.size, (0, 0, 0, 0))
    for x in range(W):
        dy = int(40 * (1 - ((x - cx) / cx) ** 2))
        arco.paste(faixa.crop((x, 0, x + 1, 260)), (x, 44 - dy))
    im.alpha_composite(arco, (0, 0))
    # coroa prateada (contorno cinza, preenchimento branco-prata)
    coroa(d, cx, 262, 92, (236, 238, 242, 255), (120, 124, 134, 255), 5)
    # placa VDK
    d.rounded_rectangle((cx - 104, 300, cx + 104, 392), 10, fill=VERM, outline=BRANCO, width=7)
    centro(d, (cx, 347), "VDK", caber(d, "VDK", "timesbd.ttf", 170, 70), BRANCO)
    # duas linhas manuscritas cinza-escuro
    cinza = (70, 72, 80, 255)
    centro(d, (cx, 455), "Kislla Vdk", caber(d, "Kislla Vdk", "segoescb.ttf", 300, 62), cinza)
    centro(d, (cx, 520), "Traditional Label", caber(d, "Traditional Label", "segoesc.ttf", 360, 56), cinza)
    # emblema: círculo branco "ORIGINAL VDK" com asas brancas e a placa vermelha ornamentada
    ey = 660
    for lado in (-1, 1):  # asas (folhagem branca)
        for k in range(7):
            a = math.radians(105 + k * 20)
            x = cx + lado * (78 + math.sin(a) * 52)
            y = ey + 10 - math.cos(a) * 70
            d.ellipse((x - 26, y - 9, x + 26, y + 9), fill=(250, 250, 252, 255))
    d.ellipse((cx - 64, ey - 64, cx + 64, ey + 64), fill=BRANCO, outline=VERM, width=10)
    d.ellipse((cx - 44, ey - 44, cx + 44, ey + 44), fill=VERM)
    centro(d, (cx, ey - 8), "VDK", fonte("timesbd.ttf", 34), BRANCO)
    centro(d, (cx, ey + 24), "ORIGINAL", fonte("arialbd.ttf", 14), BRANCO)
    d.rounded_rectangle((cx - 80, ey + 70, cx + 80, ey + 250), 22, fill=VERM)
    for k in range(4):  # arabescos brancos
        yy = ey + 100 + k * 34
        d.arc((cx - 60, yy - 16, cx - 4, yy + 16), 180, 360 if k % 2 else 180, fill=BRANCO, width=5)
        d.arc((cx + 4, yy - 16, cx + 60, yy + 16), 0 if k % 2 else 180, 180 if k % 2 else 360, fill=BRANCO, width=5)
    d.rectangle((cx - 110, ey + 268, cx + 110, ey + 306), fill=VERM)
    centro(d, (cx, ey + 287), "COCKTAIL ALCOÓLICO", fonte("arialbd.ttf", 20), BRANCO)
    # 900 ml (vertical, à direita) e textinhos legais (à esquerda)
    texto_girado(im, (cx + 150, ey + 150), "900 ml", fonte("arialbd.ttf", 30), cinza, angulo=90)
    for k, linha in enumerate(("INDÚSTRIA", "BRASILEIRA", "GRAD. 30%", "VOL.")):
        d.text((cx - 196, ey + 80 + k * 26), linha, font=fonte("arialbd.ttf", 18), fill=cinza)
    im.save(os.path.join(PASTA, "kislla_rotulo.png"))

    # tampa vermelha alta: KISLLA em arco + VDK, filete branco embaixo (2 vezes na volta)
    t = Image.new("RGB", (1024, 340), VERM[:3])
    td = ImageDraw.Draw(t)
    for x in range(0, 1024, 6):
        td.line((x, 0, x, 340), fill=(188, 14, 28), width=2)
    td.rectangle((0, 300, 1024, 312), fill=BRANCO)
    for xc in (256, 768):
        centro(td, (xc, 120), "KISLLA", caber(td, "KISLLA", "timesbd.ttf", 230, 80), BRANCO)
        centro(td, (xc, 205), "VDK", fonte("timesbd.ttf", 56), BRANCO)
    t.save(os.path.join(PASTA, "kislla_tampa.jpg"), quality=90)


# ------------------------------------------------------------ Smirnoff Nº 21: rótulo de papel vermelho + gola + tampa
def smirnoff():
    """Rótulos da Smirnoff Nº21 998 ml num PNG só (o vidro aparece nos vãos):
    faixa vermelha SMIRNOFF, rótulo branco com coroa e escudo Nº21, e o rotulinho de baixo 1864.
    Cobre z = 3,0 a 18,2 cm da garrafa (108,6 px por cm)."""
    W, H = 1000, 1650
    VERM, VERM_E, OURO, OURO_E = (200, 22, 34, 255), (140, 10, 22, 255), (214, 170, 80, 255), (150, 110, 40, 255)
    PRETO, CINZA = (30, 30, 34, 255), (205, 205, 210, 255)
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    cx = W / 2
    # rótulo branco do meio (atrás da faixa), com arabescos cinza bem claros
    papel = Image.new("RGBA", (W, 790))
    degrade_v(papel, [(0, (238, 238, 240)), (.5, (250, 250, 251)), (1, (236, 236, 238))])
    pd = ImageDraw.Draw(papel)
    rnd = random.Random(21)
    for _ in range(26):
        x, y, r = rnd.uniform(0, W), rnd.uniform(0, 790), rnd.uniform(40, 130)
        pd.arc((x - r, y - r, x + r, y + r), rnd.uniform(0, 360), rnd.uniform(0, 360) + 200, fill=(222, 222, 226), width=3)
    for x in (110, W - 110):                       # medalhões "S" das laterais
        pd.ellipse((x - 70, 300, x + 70, 440), outline=(220, 220, 224), width=4)
        centro(pd, (x, 368), "S", fonte("georgiaz.ttf", 96), (220, 220, 224))
    im.alpha_composite(papel, (0, 270))
    # faixa vermelha com SMIRNOFF branco e filetes dourados
    d.rectangle((0, 40, W, 280), fill=OURO)
    d.rectangle((0, 52, W, 268), fill=VERM)
    d.rectangle((0, 62, W, 258), outline=(240, 214, 150, 255), width=3)
    fS = caber(d, "SMIRNOFF", "timesbd.ttf", 720, 140)
    centro(d, (cx + 4, 166), "SMIRNOFF", fS, VERM_E)
    centro(d, (cx, 162), "SMIRNOFF", fS, BRANCO)
    centro(d, (cx + 385, 226), "TM", fonte("arialbd.ttf", 16), BRANCO)
    # coroa dourada detalhada
    cy = 395
    d.rounded_rectangle((cx - 95, cy + 30, cx + 95, cy + 66), 10, fill=OURO, outline=OURO_E, width=3)
    for k in range(-3, 4):
        d.ellipse((cx + k * 25 - 8, cy + 40, cx + k * 25 + 8, cy + 56), fill=VERM if k % 2 else (40, 80, 160, 255))
    d.chord((cx - 92, cy - 70, cx + 92, cy + 90), 180, 360, fill=OURO, outline=OURO_E, width=3)
    for k in range(-3, 4):
        d.line((cx + k * 26, cy + 30, cx + k * 14, cy - 60), fill=OURO_E, width=3)
    d.ellipse((cx - 16, cy - 100, cx + 16, cy - 68), fill=OURO, outline=OURO_E, width=3)
    d.line((cx, cy - 118, cx, cy - 92), fill=OURO_E, width=5); d.line((cx - 10, cy - 108, cx + 10, cy - 108), fill=OURO_E, width=5)
    # brasõezinhos em linha
    for k, x in enumerate((cx - 190, cx - 120, cx + 120, cx + 190)):
        d.polygon([(x - 18, 500), (x + 18, 500), (x + 18, 525), (x, 548), (x - 18, 525)], fill=(250, 250, 250, 255), outline=PRETO, width=2)
        d.line((x, 506, x, 540), fill=VERM if k % 2 else PRETO, width=4)
    # escudo branco com borda vermelha
    def escudo(m, cor, **kw):
        d.polygon([(cx - 190 + m, 520 + m), (cx + 190 - m, 520 + m), (cx + 190 - m, 800), (cx + 130 - m * .7, 900 - m * .4),
                   (cx, 975 - m * 1.2), (cx - 130 + m * .7, 900 - m * .4), (cx - 190 + m, 800)], fill=cor, **kw)
    escudo(0, VERM); escudo(16, (252, 252, 252, 255)); escudo(26, None, outline=OURO, width=3)
    # fita vermelha "EXCLUSIVE QUALITY" atravessando o topo do escudo
    d.polygon([(cx - 220, 560), (cx + 220, 560), (cx + 200, 610), (cx - 200, 610)], fill=VERM, outline=OURO, width=3)
    centro(d, (cx, 585), "EXCLUSIVE QUALITY", fonte("timesbd.ttf", 26), BRANCO)
    centro(d, (cx, 652), "RECIPE", fonte("timesbd.ttf", 26), PRETO)
    centro(d, (cx, 722), "Nº21", fonte("timesbd.ttf", 100), PRETO)
    centro(d, (cx, 808), "VODKA", fonte("timesbd.ttf", 54), PRETO)
    for k, t in enumerate(("STE PIERRE", "SMIRNOFF", "FLS")):
        centro(d, (cx, 860 + k * 22), t, fonte("timesbd.ttf", 18), (90, 90, 96, 255))
    # assinatura cursiva
    texto_girado(im, (cx + 285, 960), "Smirnoff", fonte("segoesc.ttf", 70), PRETO, angulo=22)
    d = ImageDraw.Draw(im)
    # rotulinho de baixo: 1864 | DEZ VEZES FILTRADA ...
    y0, y1 = 1300, 1545
    d.rectangle((150, y0, W - 150, y1), fill=(250, 250, 250, 255), outline=PRETO, width=3)
    d.rectangle((158, y0 + 8, W - 158, y1 - 8), outline=OURO, width=2)
    d.line((350, y0 + 8, 350, y1 - 8), fill=PRETO, width=2); d.line((W - 300, y0 + 8, W - 300, y1 - 8), fill=PRETO, width=2)
    centro(d, (255, y0 + 50), "DESDE", fonte("arialbd.ttf", 22), (120, 120, 126, 255))
    centro(d, (255, y0 + 140), "1864", fonte("timesbd.ttf", 78), VERM)
    centro(d, (cx + 25, y0 + 50), "DEZ VEZES FILTRADA", fonte("arialbd.ttf", 30), PRETO)
    d.line((360, y0 + 85, W - 310, y0 + 85), fill=PRETO, width=2)
    centro(d, (cx + 25, y0 + 128), "INCRIVELMENTE PURA", fonte("arialbd.ttf", 26), (120, 120, 126, 255))
    d.line((360, y0 + 165, W - 310, y0 + 165), fill=PRETO, width=2)
    centro(d, (cx + 25, y0 + 202), "A VODKA Nº1 DO MUNDO", fonte("arialbd.ttf", 23), VERM)
    centro(d, (W - 225, y0 + 90), "Grad. Alc.", fonte("arialbd.ttf", 18), PRETO)
    centro(d, (W - 225, y0 + 115), "37,5% Vol.", fonte("arialbd.ttf", 18), PRETO)
    centro(d, (W - 225, y0 + 165), "998ml", fonte("arialbd.ttf", 34), PRETO)
    im.save(os.path.join(PASTA, "smirnoff_rotulo.png"))

    # tampa: vermelha, faixa de enfeites dourados e anel branco "VODKA Nº21" embaixo (volta inteira)
    t = Image.new("RGB", (1024, 420))
    degrade_v(t, [(0, (210, 30, 38)), (1, (178, 18, 30))])
    t = brilho_h(t, .5, .08, 40)
    td = ImageDraw.Draw(t)
    td.rectangle((0, 150, 1024, 300), fill=(170, 16, 28))
    for x in range(0, 1024, 64):                    # enfeites: losangos e coroinhas
        td.polygon([(x + 32, 160), (x + 60, 225), (x + 32, 290), (x + 4, 225)], outline=(226, 184, 96), width=4)
        td.ellipse((x + 22, 215, x + 42, 235), fill=(226, 184, 96))
        td.arc((x - 10, 120, x + 74, 200), 200, 340, fill=(226, 184, 96), width=3)
    td.line((0, 150, 1024, 150), fill=(226, 184, 96), width=5); td.line((0, 300, 1024, 300), fill=(226, 184, 96), width=5)
    td.rectangle((0, 318, 1024, 420), fill=(246, 244, 240))
    td.line((0, 318, 1024, 318), fill=(226, 184, 96), width=6)
    for xc in (171, 512, 853):
        centro(td, (xc, 370), "VODKA Nº21", fonte("timesbd.ttf", 44), (190, 24, 36))
    t.save(os.path.join(PASTA, "smirnoff_tampa.jpg"), quality=92)


# ------------------------------------------------------------ Baly Maçã Verde 2 L: manga verde de volta inteira
# Altura da manga: z = 1,2 cm a 29,6 cm (passa pelo ombro). Largura = uma volta (33,6 cm).
def baly():
    W, H = 1400, 1200
    im = Image.new("RGB", (W, H))
    degrade_v(im, [(0, (96, 170, 40)), (.12, (130, 200, 52)), (.45, (122, 192, 44)), (.85, (88, 160, 30)), (1, (64, 130, 22))])
    im = brilho_h(im, .5, .16, 70)
    im = brilho_h(im, 0.0, .1, 30)
    d = ImageDraw.Draw(im)
    claro = (196, 236, 150)
    # maçãs em traço claro: uma enorme atrás do logo (lado direito) e várias no pé da garrafa
    maca(d, 830, 420, 210, claro, 7)
    for (x, y, r) in ((560, 1080, 80), (760, 1060, 95), (940, 1090, 70), (260, 1050, 85), (1180, 1060, 90), (60, 1080, 60), (1360, 1090, 60)):
        maca(d, x, y, r, claro, 6)
    for (x, y, r) in ((180, 300, 110), (1250, 300, 110)):  # costas
        maca(d, x, y, r, claro, 6)
    verde_e = (36, 92, 18)
    cx = W / 2
    # BALY branco com sombra verde
    f = caber(d, "BALY", "ariblk.ttf", 470, 230)
    centro(d, (cx + 6, 356), "BALY", f, verde_e)
    centro(d, (cx, 350), "BALY", f, BRANCO)
    centro(d, (cx + 118, 466), "BRASIL", fonte("arialbd.ttf", 26), BRANCO)
    centro(d, (cx, 520), "ENERGY  DRINK", fonte("arialbd.ttf", 40), BRANCO)
    centro(d, (cx, 650), "Maçã Verde", caber(d, "Maçã Verde", "segoescb.ttf", 330, 110), (30, 80, 16))
    for k in range(4):
        d.line((cx - 120, 745 + k * 16, cx + 120, 745 + k * 16), fill=(220, 245, 200), width=4)
    centro(d, (cx - 110, 860), "2L", fonte("arialbd.ttf", 56), BRANCO)
    # costas: logo menor e tabela
    for xc in (60, W - 60):
        centro(d, (xc, 520), "BALY", fonte("ariblk.ttf", 80), BRANCO)
    d.rectangle((W - 330, 620, W - 140, 900), outline=BRANCO, width=3)
    d.rectangle((140, 620, 330, 900), outline=BRANCO, width=3)
    for k in range(8):
        d.line((W - 320, 650 + k * 30, W - 150, 650 + k * 30), fill=(225, 245, 210), width=3)
        d.line((150, 650 + k * 30, 320, 650 + k * 30), fill=(225, 245, 210), width=3)
    im.save(os.path.join(PASTA, "baly.jpg"), quality=92)


# ------------------------------------------------------------ Nº12 Energy Drink 2 L: manga preta, logo vertical vermelho e branco
def no12():
    W, H = 1400, 1200
    im = Image.new("RGB", (W, H), (14, 12, 14))
    degrade_v(im, [(0, (26, 20, 22)), (.5, (12, 10, 12)), (1, (30, 18, 18))])
    im = brilho_h(im, .44, .05, 70)
    im = brilho_h(im, .56, .12, 25).convert("RGBA")
    d = ImageDraw.Draw(im)
    VERM = (226, 30, 36, 255)
    for xc in (W / 2, 0, W):
        # faixa vermelha diagonal atrás do logo
        d.polygon([(xc - 130, 1050), (xc - 70, 1050), (xc + 40, 180), (xc - 20, 180)], fill=(150, 16, 22, 255))
        texto_girado(im, (xc + 10, 640), "NO", fonte("ariblk.ttf", 210), BRANCO, angulo=90)
        texto_girado(im, (xc + 10, 330), "12", fonte("ariblk.ttf", 230), VERM, angulo=90, stroke_width=4, stroke_fill=BRANCO)
        texto_girado(im, (xc + 150, 540), "Energy Drink", fonte("segoescb.ttf", 90), (210, 210, 214, 255), angulo=90)
    centro(d, (W / 2 - 180, 1020), "2L", fonte("arialbd.ttf", 56), BRANCO)
    centro(d, (W / 2 + 260, 980), "PARA TODA HORA!", fonte("arialbd.ttf", 30), (220, 220, 224, 255))
    im.convert("RGB").save(os.path.join(PASTA, "no12.jpg"), quality=92)


# ------------------------------------------------------------ Extra Power 2 L: manga preta com o X laranja pincelado
def extrapower():
    W, H = 1400, 1200
    im = Image.new("RGB", (W, H), (16, 16, 18))
    degrade_v(im, [(0, (28, 28, 30)), (.5, (12, 12, 14)), (1, (24, 22, 22))])
    im = brilho_h(im, .42, .06, 60)
    im = brilho_h(im, .58, .1, 20).convert("RGBA")
    LAR = (247, 128, 30, 255)
    random.seed(7)
    for xc in (W / 2, 0, W):
        # X laranja de pincel: muitas pinceladas tortas e transparentes nas bordas
        pincel = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        pd = ImageDraw.Draw(pincel)
        for (x0, y0, x1, y1, g) in ((xc - 260, 420, xc + 220, 1080, 120), (xc + 230, 380, xc - 210, 1100, 150)):
            for k in range(26):
                jit = lambda: random.uniform(-g * .45, g * .45)
                pd.line((x0 + jit(), y0 + jit(), x1 + jit(), y1 + jit()), fill=(247, 128 + random.randint(-20, 20), 30, random.randint(120, 255)), width=random.randint(14, 34))
        pincel = pincel.filter(ImageFilter.GaussianBlur(1.2))
        im.alpha_composite(pincel)
        texto_girado(im, (xc - 40, 640), "EXTRA", fonte("ariblk.ttf", 190), BRANCO, angulo=90, stroke_width=5, stroke_fill=(16, 16, 18, 255))
        texto_girado(im, (xc + 150, 680), "POWER", fonte("ariblk.ttf", 150), BRANCO, angulo=90, stroke_width=5, stroke_fill=(16, 16, 18, 255))
    d = ImageDraw.Draw(im)
    centro(d, (W / 2, 200), "TAURINA + CAFEÍNA", fonte("arialbd.ttf", 34), (230, 230, 230, 255))
    centro(d, (W / 2 + 230, 1040), "2L", fonte("arialbd.ttf", 56), LAR)
    im.convert("RGB").save(os.path.join(PASTA, "extrapower.jpg"), quality=92)


# ------------------------------------------------------------ Brahma Chopp latão 473 ml (volta inteira, frente em u = 0,5)
def espiga(d, x, y, ang, comp, cor, escura):
    """Espiga de trigo: caule + grãos em pares ao longo dele (ang em graus, 0 = pra cima)."""
    a = math.radians(ang)
    dx, dy = math.sin(a), -math.cos(a)
    d.line((x, y, x + dx * comp, y + dy * comp), fill=escura, width=5)
    for k in range(7):
        t = .3 + k * .1
        px, py = x + dx * comp * t, y + dy * comp * t
        for lado in (-1, 1):
            b = a + lado * .55
            gx, gy = px + math.sin(b) * 16, py - math.cos(b) * 16
            d.ellipse((gx - 9, gy - 15, gx + 9, gy + 15), fill=cor, outline=escura, width=2)
    tx, ty = x + dx * comp * 1.02, y + dy * comp * 1.02
    d.ellipse((tx - 9, ty - 15, tx + 9, ty + 15), fill=cor, outline=escura, width=2)


def lupulo(d, cx, cy, s, cor, escura):
    """Flor de lúpulo: cone de escamas sobrepostas."""
    for fila in range(5):
        n = 2 + (fila % 2)
        for k in range(n):
            x = cx + (k - (n - 1) / 2) * s * .55
            y = cy - s * 1.1 + fila * s * .5
            larg = s * (.42 - abs(fila - 2) * .05)
            d.pieslice((x - larg, y - s * .45, x + larg, y + s * .45), 0, 180, fill=cor, outline=escura, width=3)
    d.polygon([(cx - s * .25, cy + s * 1.35), (cx + s * .25, cy + s * 1.35), (cx, cy + s * 1.7)], fill=escura)


def caneca(im, cx, cy, ang, OURO, BR, ESC):
    """Caneca de chopp branca com cerveja dourada e espuma, girada."""
    c = Image.new("RGBA", (260, 300), (0, 0, 0, 0))
    d = ImageDraw.Draw(c)
    d.rounded_rectangle((50, 70, 200, 280), 18, fill=BR, outline=ESC, width=4)          # copo
    d.rectangle((60, 130, 190, 270), fill=OURO)                                          # chopp
    for x in (85, 125, 165):
        d.line((x, 140, x, 262), fill=(250, 214, 120, 255), width=6)                     # reflexos
    d.rounded_rectangle((190, 120, 245, 230), 26, outline=BR, width=16)                  # alça
    for x, r in ((70, 34), (110, 42), (150, 38), (186, 30)):
        d.ellipse((x - r, 80 - r, x + r, 80 + r), fill=BR)                               # espuma
    d.ellipse((120, 10, 175, 60), fill=BR); d.ellipse((150, 0, 190, 40), fill=BR)        # respingo
    c = c.rotate(ang, expand=True, resample=Image.BICUBIC)
    im.alpha_composite(c, (int(cx - c.width / 2), int(cy - c.height / 2)))


def brahma():
    W, H = 1500, 1000
    im = Image.new("RGB", (W, H))
    degrade_v(im, [(0, (178, 22, 26)), (.5, (206, 38, 34)), (1, (168, 20, 24))])
    im = brilho_h(im, .5, .09, 36).convert("RGBA")
    d = ImageDraw.Draw(im)
    OURO = (226, 176, 72, 255); OURO_E = (150, 100, 30, 255); BR = (250, 248, 240, 255); VERM = (150, 14, 20, 255)
    xc = W / 2
    # faixa dourada do topo com "CERVEJARIA BRAHMA DESDE 1888" dando a volta
    degrade = Image.new("RGBA", (W, 92))
    degrade_v(degrade, [(0, (180, 128, 40)), (.5, (238, 196, 100)), (1, (196, 144, 52))])
    im.alpha_composite(degrade, (0, 0))
    d.line((0, 92, W, 92), fill=BR, width=5)
    f = fonte("bahnschrift.ttf", 30)
    for k in range(3):
        centro(d, (W * (k + .5) / 3, 50), "CERVEJARIA BRAHMA DESDE 1888  •", f, (120, 20, 20, 255))
    # BRAHMA enorme, branco, condensado (passa da frente, como na lata)
    fB = caber(d, "BRAHMA", "impact.ttf", 1050, 250)
    centro(d, (xc + 6, 250), "BRAHMA", fB, (120, 10, 14, 255))
    centro(d, (xc, 244), "BRAHMA", fB, BR)
    # linha dourada com "Chopp" em letra cursiva no meio
    d.line((0, 430, xc - 150, 430), fill=OURO, width=4); d.line((xc + 150, 430, W, 430), fill=OURO, width=4)
    centro(d, (xc + 3, 428), "Chopp", fonte("segoescb.ttf", 84), (120, 10, 14, 255))
    centro(d, (xc, 424), "Chopp", fonte("segoescb.ttf", 84), BR)
    # trigo e lúpulo dourados dos dois lados + duas canecas brindando
    for lado in (-1, 1):
        espiga(d, xc + lado * 170, 690, lado * 35, 200, OURO, OURO_E)
        espiga(d, xc + lado * 150, 700, lado * 55, 170, OURO, OURO_E)
        lupulo(d, xc + lado * 255, 640, 62, OURO, OURO_E)
    caneca(im, xc - 62, 650, 12, OURO, BR, OURO_E)
    caneca(im, xc + 62, 650, -12, OURO, BR, OURO_E)
    d = ImageDraw.Draw(im)
    # faixa dourada atrás do selo
    # selo "SABOR ORIGINAL · 1 · DE BRAHMA"
    sy = 800
    d.ellipse((xc - 98, sy - 98, xc + 98, sy + 98), fill=(196, 34, 32, 255), outline=OURO, width=6)
    d.ellipse((xc - 58, sy - 58, xc + 58, sy + 58), outline=OURO, width=4)
    centro(d, (xc, sy + 2), "1", fonte("georgiab.ttf", 70), OURO)
    fs = fonte("bahnschrift.ttf", 22)
    for texto, a0, a1, cima in (("SABOR ORIGINAL", 200, 340, True), ("DE BRAHMA", 130, 50, False)):
        n = len(texto)
        for k, ch in enumerate(texto):
            a = math.radians(a0 + (a1 - a0) * (k + .5) / n)
            x, y = xc + math.cos(a) * 78, sy + math.sin(a) * 78
            rot = -math.degrees(a) - 90 if cima else -math.degrees(a) + 90
            texto_girado(im, (x, y), ch, fs, OURO, angulo=rot)
    d = ImageDraw.Draw(im)
    centro(d, (xc, 955), "473ml", fonte("bahnschrift.ttf", 46), OURO)
    # gotinhas de condensação
    rnd = random.Random(7)
    gotas = Image.new("RGBA", (W, H), (0, 0, 0, 0)); g = ImageDraw.Draw(gotas)
    for _ in range(900):
        x, y, r = rnd.uniform(0, W), rnd.uniform(100, H), rnd.choice((2, 3, 3, 4, 5, 7))
        g.ellipse((x - r, y - r * 1.2, x + r, y + r * 1.2), fill=(255, 255, 255, 70))
        g.ellipse((x - r * .4, y - r * .9, x + r * .2, y - r * .3), fill=(255, 255, 255, 170))
    im.alpha_composite(gotas)
    im.convert("RGB").save(os.path.join(PASTA, "brahma.jpg"), quality=92)


# ------------------------------------------------------------ Heineken long neck: rótulo verde da frente + gola com estrela
def estrela(d, cx, cy, r, cor):
    pts = []
    for k in range(10):
        a = -math.pi / 2 + k * math.pi / 5
        rr = r if k % 2 == 0 else r * .42
        pts.append((cx + math.cos(a) * rr, cy + math.sin(a) * rr))
    d.polygon(pts, fill=cor)


def heineken():
    W, H = 760, 620
    VERDE, VERDE_E, PRATA = (0, 122, 62), (0, 80, 40), (220, 224, 226)
    im = Image.new("RGB", (W, H), VERDE)
    degrade_v(im, [(0, (0, 100, 50)), (.5, (0, 130, 66)), (1, (0, 96, 48))])
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((12, 12, W - 12, H - 12), 60, outline=PRATA, width=10)
    d.rounded_rectangle((34, 34, W - 34, H - 34), 46, outline=(180, 190, 186), width=3)
    estrela(d, W / 2, 150, 62, (226, 28, 36))
    centro(d, (W / 2, 280), "PREMIUM QUALITY", fonte("arialbd.ttf", 34), PRATA)
    d.rectangle((60, 330, W - 60, 450), fill=(250, 250, 250))
    centro(d, (W / 2, 390), "Heineken", caber(d, "Heineken", "arialbd.ttf", W - 170, 96), VERDE_E)
    centro(d, (W / 2, 510), "LAGER BEER", fonte("arialbd.ttf", 40), PRATA)
    im.save(os.path.join(PASTA, "heineken_rotulo.jpg"), quality=92)

    g = Image.new("RGB", (1024, 240), VERDE)
    gd = ImageDraw.Draw(g)
    gd.rectangle((0, 8, 1024, 16), fill=PRATA); gd.rectangle((0, 224, 1024, 232), fill=PRATA)
    for xc in (256, 768):
        estrela(gd, xc - 150, 120, 40, (226, 28, 36))
        centro(gd, (xc + 40, 120), "Heineken", fonte("arialbd.ttf", 66), BRANCO)
    g.save(os.path.join(PASTA, "heineken_gola.jpg"), quality=90)


# ------------------------------------------------------------ Corona Extra: rótulo pintado no vidro (PNG transparente)
def corona():
    W, H = 640, 560
    AZUL, OURO = (24, 56, 140, 255), (238, 190, 60, 255)
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    coroa(d, W / 2, 90, 70, OURO, (150, 110, 30, 255), 4)
    f = caber(d, "Corona", "georgiab.ttf", W - 60, 150)
    centro(d, (W / 2, 250), "Corona", f, BRANCO, stroke_width=10, stroke_fill=BRANCO)
    centro(d, (W / 2, 250), "Corona", f, AZUL)
    d.polygon([(70, 340), (W - 70, 340), (W - 100, 380), (W - 70, 420), (70, 420), (100, 380)], fill=AZUL)
    centro(d, (W / 2, 380), "EXTRA", fonte("timesbd.ttf", 62), BRANCO)
    centro(d, (W / 2, 470), "LA CERVEZA MAS FINA", fonte("timesbd.ttf", 34), BRANCO, stroke_width=2, stroke_fill=AZUL)
    im.save(os.path.join(PASTA, "corona_rotulo.png"))


# ------------------------------------------------------------ saco de gelo 5 kg (estampa da frente, opaca)
def cubo_iso(d, cx, cy, s, ang=0.0):
    """Cubo de gelo desenhado (3 faces azuladas + arestas brancas)."""
    ca, sa = math.cos(ang), math.sin(ang)
    def p(x, y):
        return (cx + (x * ca - y * sa) * s, cy + (x * sa + y * ca) * s)
    topo = [p(0, -1), p(.9, -.5), p(0, 0), p(-.9, -.5)]
    esq = [p(-.9, -.5), p(0, 0), p(0, 1), p(-.9, .5)]
    dir_ = [p(0, 0), p(.9, -.5), p(.9, .5), p(0, 1)]
    d.polygon(topo, fill=(230, 244, 252, 235))
    d.polygon(esq, fill=(150, 200, 236, 225))
    d.polygon(dir_, fill=(186, 222, 246, 230))
    for face in (topo, esq, dir_):
        d.line(face + [face[0]], fill=(255, 255, 255, 255), width=max(2, int(s * .06)))
    d.line((p(-.6, -.45), p(-.1, -.75)), fill=(255, 255, 255, 255), width=max(2, int(s * .05)))


def saco_gelo():
    W, H = 1000, 1300
    im = Image.new("RGBA", (W, H), (228, 238, 246, 255))
    d = ImageDraw.Draw(im)
    random.seed(11)
    # fundo: o gelo de verdade aparecendo pelo plástico (cubos claros sobrepostos)
    for _ in range(170):
        cubo_iso(d, random.uniform(-40, W + 40), random.uniform(-40, H * .8), random.uniform(34, 64), random.uniform(-.6, .6))
    im = im.filter(ImageFilter.GaussianBlur(2.2))
    veu = Image.new("RGBA", (W, H), (236, 244, 250, 90))
    im.alpha_composite(veu)
    d = ImageDraw.Draw(im)
    AZUL, AZUL_E = (0, 118, 206, 255), (0, 74, 160, 255)
    # parte de baixo azul com onda branca
    onda = [(x, 960 + 28 * math.sin(x / 70)) for x in range(0, W + 10, 10)]
    d.polygon(onda + [(W, H), (0, H)], fill=(30, 140, 220, 255))
    d.line(onda, fill=(255, 255, 255, 255), width=10)
    onda2 = [(x, 1060 + 18 * math.sin(x / 55 + 1)) for x in range(0, W + 10, 10)]
    d.polygon(onda2 + [(W, H), (0, H)], fill=(10, 104, 196, 255))
    # marca no topo (a loja) e o GELO gigante
    centro(d, (W / 2, 180), "NO GRAU", caber(d, "NO GRAU", "ariblk.ttf", 560, 90), AZUL_E)
    fg = caber(d, "GE", "ariblk.ttf", 600, 330)
    for txt, y in (("GE", 420), ("LO", 700)):
        centro(d, (W / 2 + 130, y + 8), txt, fg, (0, 60, 130, 255), stroke_width=12, stroke_fill=(255, 255, 255, 255))
        centro(d, (W / 2 + 120, y), txt, fg, AZUL, stroke_width=12, stroke_fill=(255, 255, 255, 255))
    # cubos grandes desenhados caindo pela esquerda + respingo
    for (x, y, s, a) in ((230, 400, 120, -.3), (180, 640, 105, .35), (300, 850, 90, -.1)):
        cubo_iso(d, x, y, s, a)
    for _ in range(40):
        x, y, r = random.uniform(80, 520), random.uniform(860, 1000), random.uniform(5, 18)
        d.ellipse((x - r, y - r, x + r, y + r), fill=(255, 255, 255, 230))
    # selo 5 kg, "Em cubos" e água potável
    d.ellipse((W - 330, 860, W - 110, 1080), fill=BRANCO, outline=(0, 90, 180, 255), width=8)
    centro(d, (W - 220, 970), "5kg", fonte("ariblk.ttf", 92), AZUL_E)
    centro(d, (W - 230, 1170), "Em cubos", fonte("arialbd.ttf", 52), BRANCO)
    d.polygon([(130, 1110), (160, 1170), (100, 1170)], fill=BRANCO)
    d.ellipse((98, 1146, 162, 1206), fill=BRANCO)
    d.text((190, 1128), "100%", font=fonte("arialbd.ttf", 44), fill=BRANCO)
    d.text((190, 1178), "Água Potável", font=fonte("arialbd.ttf", 32), fill=BRANCO)
    # costuras (solda do plástico) em cima e embaixo
    for y0 in (0, H - 46):
        d.rectangle((0, y0, W, y0 + 46), fill=(240, 246, 250, 255))
        for x in range(0, W, 14):
            d.line((x, y0 + 8, x, y0 + 38), fill=(205, 220, 232, 255), width=3)
    im.convert("RGB").save(os.path.join(PASTA, "gelo_saco.jpg"), quality=92)


# ------------------------------------------------------------ água mineral genérica
def agua():
    W, H = 1000, 300
    im = Image.new("RGB", (W, H))
    degrade_v(im, [(0, (20, 110, 220)), (1, (60, 170, 200))])
    d = ImageDraw.Draw(im)
    for k in range(5):
        d.arc((-200 + k * 260, 170, 140 + k * 260, 420), 200, 340, fill=BRANCO, width=10)
    for xc in (W * .25, W * .75):
        centro(d, (xc, 95), "ÁGUA MINERAL", fonte("arialbd.ttf", 50), BRANCO)
        centro(d, (xc, 165), "natural · sem gás · 500 ml", fonte("arialbd.ttf", 30), (220, 240, 255))
    im.save(os.path.join(PASTA, "agua.jpg"), quality=90)


if __name__ == "__main__":
    kislla(); smirnoff(); baly(); no12(); extrapower(); brahma(); heineken(); corona(); saco_gelo(); agua()
    print("rótulos ok")
