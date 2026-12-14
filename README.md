# No Grau · landing page

Landing page da distribuidora de bebidas geladas No Grau (Setor Universitário, Rio Verde/GO).

- **3D:** Three.js (cena e produtos modelados no Blender, em `assets/*.glb`).
- **Animação:** GSAP + ScrollTrigger e rolagem suave com Lenis.
- **Pedidos:** tudo vai pelo WhatsApp.

O site é estático, sem build: as bibliotecas vêm por CDN com versão fixa (veja o `importmap` no `index.html`).

## Rodar no computador

```bash
python -m http.server 5173
```

Depois abra http://localhost:5173.

## Deploy na Vercel

1. Em vercel.com, clique em **Add New → Project** e importe este repositório.
2. Em **Framework Preset**, escolha **Other**. Deixe **Build Command** vazio e **Output Directory** como `.` (a raiz).
3. Clique em **Deploy**. Cada push na `main` publica de novo sozinho.

O `vercel.json` cuida do cache: HTML, CSS e JS sempre na versão nova, e os modelos 3D guardados por 1 hora. O `.vercelignore` deixa de fora a pasta `blender/` (scripts de modelagem), que não vai para o ar.

## Estrutura

| Arquivo | O que é |
| --- | --- |
| `index.html` | Página e textos |
| `estilo.css` | Visual e responsividade |
| `pagina.js` | Animações, carrossel da equipe, combo, associado, WhatsApp |
| `copao3d.js` | Cena 3D do hero (o copão sendo montado) |
| `vitrine3d.js` | Produtos 3D da geladeira e do "Monte seu copão" |
| `assets/` | Modelos `.glb` e imagens |
| `blender/` | Scripts que geram os modelos e rótulos (`modelar_*.py`, `rotulos_vitrine.py`) |

## Créditos

Os modelos 3D de terceiros (Sketchfab) estão creditados no rodapé do site. As marcas de bebidas pertencem aos seus donos.
