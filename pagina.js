/* =========================================================
   pagina.js — scroll, interações e efeitos da landing No Grau
   Vocabulário de movimento (poucos, repetidos):
     1. "cai como gelo"  -> títulos caem letra a letra e quicam
     2. "despejar"       -> o hero 3D controlado pelo scroll
     3. "colar adesivo"  -> elementos que batem e grudam (adesivos, carteirinha)
     4. "gelar"          -> termômetro, cristais e rastro do cursor
   ========================================================= */
import { criarCena } from './copao3d.js?v=22';
import { criarVitrine } from './vitrine3d.js?v=19';

const { gsap, ScrollTrigger, Lenis } = window;
gsap.registerPlugin(ScrollTrigger);

const reduzido = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mobile = matchMedia('(max-width: 760px)').matches;
const ZAP = '5564999251291';   // WhatsApp da loja: todo botão de Zap manda pra cá
const linkZap = msg => `https://wa.me/${ZAP}?text=${encodeURIComponent(msg)}`;
let vitrine = null;            // produtos em 3D (geladeira e Monte seu copão), criado no fim
const svgIc = (id, cls = 'ic-mini') => `<svg class="${cls}" aria-hidden="true"><use href="#${id}" /></svg>`;
// CONFIRMAR com a loja: o Maps só informa que fecha às 3h. "abre" é um palpite.
const HORARIO = { abre: 10, fecha: 3 };

/* ---------- 1. Rolagem suave (Lenis) ligada ao ScrollTrigger ---------- */
let lenis = null;
if (!reduzido) {
  lenis = new Lenis({ lerp: 0.09 });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add(t => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
  // links internos (#monte etc.) também rolam suave
  document.querySelectorAll('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
    const alvo = document.querySelector(a.getAttribute('href'));
    if (alvo) { e.preventDefault(); lenis.scrollTo(alvo, { offset: 0 }); }
  }));
}

/* ---------- 2. Portão +18 ---------- */
const portao = document.getElementById('portao');
if (!sessionStorage.getItem('nograu18')) {
  portao.hidden = false;
  document.body.classList.add('travado');
  lenis?.stop();
  document.getElementById('portao-sim').focus();
}
document.getElementById('portao-sim').addEventListener('click', () => {
  sessionStorage.setItem('nograu18', '1');
  window.dispatchEvent(new Event('portao-liberado'));
  gsap.to(portao, { autoAlpha: 0, scale: 1.05, duration: .5, ease: 'power2.in', onComplete: () => { portao.hidden = true; } });
  document.body.classList.remove('travado');
  lenis?.start();
});
document.getElementById('portao-nao').addEventListener('click', () => {
  document.getElementById('portao-msg').textContent = 'Volta quando fizer 18! Enquanto isso, água bem gelada.';
});

/* ---------- 3. HERO: o copão montado pelo scroll ---------- */
async function montarHero() {
  let cena = null;
  try {
    cena = await criarCena(document.getElementById('copao'), { reduzido, mobile });
  } catch (erro) {
    console.warn('3D indisponível neste aparelho:', erro); // o texto do hero continua funcionando
  }
  const E = cena?.estado ?? {};
  const fora = { position: {}, rotation: {} };               // substituto quando não há 3D
  const garrafa = cena?.garrafa ?? fora, lata = cena?.lata ?? fora;
  const tampas = cena?.tampas ?? [];
  const gelos = cena?.gelos ?? [];

  // posições iniciais: garrafa à esquerda e lata à direita, fora da tela
  if (cena) {
    // no início, a garrafa e a lata escolhidas ficam em pé ao lado do copo, flutuando
    // afastadas do copo, para não tampar a vista dele
    const lado = mobile ? 1.25 : 2.15;
    garrafa.position.set(-lado, 2.45, -1.3); garrafa.rotation.set(0, .35, .06);
    lata.position.set(lado, 1.6, -.7); lata.rotation.set(0, -.4, -.06);
    if (!reduzido) {
      gsap.to(garrafa.rotation, { y: -.35, duration: 6, ease: 'sine.inOut', yoyo: true, repeat: -1 });
      gsap.to(lata.rotation, { y: .4, duration: 5.2, ease: 'sine.inOut', yoyo: true, repeat: -1 });
    }
  }

  ligarMarcas(cena);

  if (reduzido) {
    // sem animação: mostra o copão pronto
    Object.assign(E, { nivel: .92, mistura: 1, gelado: 1, suor: 1, bolhas: .6 });
    gelos.forEach(g => { g.userData.q = 1; });
    return;
  }

  // pausa o WebGL quando o hero sai da tela (economiza bateria)
  // e não desenha enquanto a tela da idade cobre tudo (só gastaria bateria e memória de vídeo)
  if (cena) {
    let heroNaTela = true, liberado = portao.hidden;
    const atualizar = () => { E.ativo = heroNaTela && liberado; };
    addEventListener('portao-liberado', () => { liberado = true; atualizar(); });
    new IntersectionObserver(([e]) => { heroNaTela = e.isIntersecting; atualizar(); }).observe(document.getElementById('hero'));
    atualizar();
  }

  const tl = gsap.timeline({
    defaults: { ease: 'power2.inOut' },
    scrollTrigger: {
      trigger: '#hero', start: 'top top', end: () => '+=' + innerHeight * 4.5,
      pin: true, scrub: 1, anticipatePin: 1,
    },
  });
  const passo = n => `.passo[data-passo="${n}"]`;
  const entra = (alvo, x) => ({ autoAlpha: 1, x: 0, duration: .5, startAt: { x } });

  tl.to('.hero__dica', { autoAlpha: 0, duration: .3 }, 0)
    .to('.marcas', { autoAlpha: 0, y: 30, duration: .5 }, .1)
    .to('.hero__titulo', { autoAlpha: 0, y: -80, scale: .94, duration: .9 }, .2)
    .to('.hero__fundo-texto', { xPercent: -8, duration: 12.4, ease: 'none' }, 0);

  // 01 — gelo: o barrão de coco cai primeiro no copo vazio (gravidade, sem quique de desenho)
  tl.to(passo(1), entra(passo(1), -40), .7);
  gelos.forEach(g => tl.to(g.userData, { q: 1, duration: .7, ease: 'power2.in' }, 1.0));
  tl.to(E, { suor: .35, duration: 1.2 }, 1.7)
    .to(passo(1), { autoAlpha: 0, x: -40, duration: .4 }, 2.3);

  // 02 — whisky: sai do lado do copo, perde a tampa, vira e despeja por cima do gelo
  tl.to(garrafa.position, { x: -.95, y: 2.5, z: 0, duration: 1.2 }, 2.2)
    .to(garrafa.rotation, { x: 0, y: 0, z: -1.15, duration: 1.2, overwrite: 'auto' }, 2.2)
    .to(garrafa.position, { x: -.28, y: 1.95, duration: .8, ease: 'power1.inOut' }, 3.5)
    .to(lata.position, { x: 7, y: 2.6, duration: 1 }, 2.0)
    .to(passo(2), entra(passo(2), 40), 2.8);
  // a tampa desenrosca no gargalo e sai voando girando (física no copao3d.js)
  tl.to(E, { tampa: 1, duration: 1.3, ease: 'none' }, 3.2);
  tl.to(garrafa.rotation, { z: -1.95, duration: .8, ease: 'power1.inOut' }, 3.5)
    .to(E, { fluxoWhisky: 1, duration: .3 }, 4.1)
    .to(E, { nivel: .36, duration: 1.8, ease: 'none' }, 4.2)
    .to(E, { fluxoWhisky: 0, duration: .3 }, 5.9)
    .to(garrafa.rotation, { z: -1.1, duration: .6 }, 6.1)
    .to(garrafa.position, { x: -16, y: 7, duration: .9, ease: 'power2.in' }, 6.2)
    .to(passo(2), { autoAlpha: 0, x: 40, duration: .4 }, 6.4);

  // 03 — energético: entra, "tsss", vira e despeja; a bebida clareia, borbulha e o gelo boia
  tl.to(lata.position, { x: .95, y: 2.4, z: 0, duration: 1.1 }, 6.5)
    .to(lata.rotation, { x: 0, y: 0, z: 1.0, duration: 1.1, overwrite: 'auto' }, 6.5)
    .to(lata.position, { x: .28, y: 1.95, duration: .7, ease: 'power1.inOut' }, 7.7)
    .to(passo(3), entra(passo(3), 40), 7.0)
    .call(() => cena?.estouro(), null, 7.6)
    .to(lata.rotation, { z: 1.95, duration: .7, ease: 'power1.inOut' }, 7.7)
    .to(E, { fluxoEnergia: 1, duration: .3 }, 8.2)
    .to(E, { nivel: .92, mistura: 1, gelado: 1, bolhas: 1, duration: 1.8, ease: 'none' }, 8.3)
    .to(E, { fluxoEnergia: 0, duration: .3 }, 10.0)
    .to(lata.rotation, { z: 1.0, duration: .6 }, 10.2)
    .to(lata.position, { x: 16, y: 7, duration: .9, ease: 'power2.in' }, 10.3)
    .to(passo(3), { autoAlpha: 0, x: 40, duration: .4 }, 10.5);

  // final: o copo sua e a câmera dá a volta
  tl.to(E, { suor: 1, duration: 1.2 }, 10.2)
    .to(E, { orbita: 1, duration: 2 }, 10.4)
    .to('.hero__final', { autoAlpha: 1, y: 0, startAt: { y: 40 }, duration: .7, ease: 'power3.out' }, 11.2);

  ScrollTrigger.refresh();
}

/* ---------- 3b. Marcas: o seletor do hero e o "Monte seu copão" andam juntos ---------- */
const NOMES = {
  jack: "Jack Daniel's", redlabel: 'Red Label', whitehorse: 'White Horse',
  redbull: 'Red Bull', monster: 'Monster',
};
function ligarMarcas(cena) {
  const aplicar = (tipo, id, origem) => {
    cena?.escolherMarca(tipo, id);
    document.querySelectorAll(`[data-nome="${tipo}"]`).forEach(el => { el.textContent = NOMES[id]; });
    // espelha a escolha no outro seletor
    const hero = document.querySelector(`#marcas-hero input[name="h-${tipo}"][value="${id}"]`);
    if (hero && origem !== 'hero') hero.checked = true;
    const nomeForm = tipo === 'whisky' ? 'base' : 'energia';
    const monte = document.querySelector(`#escolhas input[name="${nomeForm}"][data-marca="${id}"]`);
    if (monte && origem !== 'monte' && !monte.checked) { monte.checked = true; atualizarCopao(); }
  };
  document.getElementById('marcas-hero').addEventListener('change', e => {
    const tipo = e.target.name.replace('h-', '');
    aplicar(tipo, e.target.value, 'hero');
    // pulinho na garrafa/lata trocada, pra mostrar que mudou
    if (cena && !reduzido) {
      const alvo = tipo === 'whisky' ? cena.garrafa : cena.lata;
      gsap.fromTo(alvo.scale, { x: .94, y: .94, z: .94 }, { x: 1, y: 1, z: 1, duration: .5, ease: 'power3.out' });
    }
  });
  document.getElementById('escolhas').addEventListener('change', e => {
    const marca = e.target.dataset.marca;
    if (marca) aplicar(e.target.name === 'base' ? 'whisky' : 'energetico', marca, 'monte');
  });
}

/* ---------- 4. Termômetro: 28 °C no topo, −2 °C no fim da página ---------- */
const termo = document.getElementById('termometro');
const termoLiq = document.getElementById('termo-liquido');
const termoVal = document.getElementById('termo-valor');
let termoGraus = null;
ScrollTrigger.create({
  start: 0, end: 'max',
  onUpdate: s => {
    const graus = Math.round(28 - 30 * s.progress);
    if (graus !== termoGraus) { termoGraus = graus; termoVal.textContent = `${graus}°`; } // só mexe no texto quando o número muda (evita refazer o layout a cada quadro)
    termoLiq.style.transform = `scaleY(${1 - s.progress * .85})`;
    termo.classList.toggle('nograu', graus <= 0);
  },
});

/* ---------- 5. Títulos "caem como gelo": letra por letra, quicando ---------- */
function quebrarEmLetras(el) {
  el.setAttribute('aria-label', el.textContent.replace(/\s+/g, ' ').trim());
  const percorrer = no => {
    [...no.childNodes].forEach(filho => {
      if (filho.nodeType === 3) {
        const frag = document.createDocumentFragment();
        filho.textContent.split(/(\s+)/).forEach(parte => {
          if (!parte) return;
          if (/^\s+$/.test(parte)) { frag.append(' '); return; }
          const palavra = document.createElement('span');
          palavra.className = 'palavra'; palavra.setAttribute('aria-hidden', 'true');
          [...parte].forEach(ch => { const l = document.createElement('span'); l.className = 'letra'; l.textContent = ch; palavra.append(l); });
          frag.append(palavra);
        });
        filho.replaceWith(frag);
      } else if (filho.nodeType === 1) percorrer(filho);
    });
  };
  percorrer(el);
  return el.querySelectorAll('.letra');
}
if (!reduzido) {
  document.querySelectorAll('.cai').forEach(titulo => {
    const letras = quebrarEmLetras(titulo);
    gsap.from(letras, {
      y: -140, rotation: () => gsap.utils.random(-50, 50), opacity: 0,
      duration: 1, ease: 'bounce.out', stagger: { each: .025, from: 'random' },
      scrollTrigger: { trigger: titulo, start: 'top 85%' },
    });
  });
}

/* ---------- 6. Faixas entortam com a velocidade do scroll ---------- */
if (lenis) {
  const entortar = gsap.quickTo('.faixas', 'skewY', { duration: .5, ease: 'power3' });
  lenis.on('scroll', ({ velocity }) => entortar(gsap.utils.clamp(-6, 6, velocity * -.15)));
}

/* ---------- 7. Adesivos: batem no quadro e podem ser arrastados ---------- */
const adesivos = document.querySelectorAll('.adesivo');
if (!reduzido) {
  gsap.from(adesivos, {
    scale: 1.8, opacity: 0, rotation: () => gsap.utils.random(-30, 30),
    duration: .6, ease: 'back.out(2.2)', stagger: .09,
    scrollTrigger: { trigger: '#quadro', start: 'top 75%' },
  });
}
let zTopo = 10;
adesivos.forEach(ad => {
  let inicio = null, espera = null, toque0 = null;
  const pegar = (x, y) => {
    inicio = { x: x - (gsap.getProperty(ad, 'x') || 0), y: y - (gsap.getProperty(ad, 'y') || 0) };
    ad.style.zIndex = ++zTopo;
    gsap.to(ad, { scale: 1.1, duration: .2 });
  };
  const mover = (x, y) => gsap.set(ad, { x: x - inicio.x, y: y - inicio.y });
  const soltar = () => {
    clearTimeout(espera); espera = null;
    if (!inicio) return;
    inicio = null;
    ad.classList.remove('pegou');
    gsap.to(ad, { scale: 1, duration: .5, ease: 'elastic.out(1, .4)' }); // gruda de novo
  };
  // mouse e caneta: pega na hora
  ad.addEventListener('pointerdown', e => {
    if (e.pointerType === 'touch') return;
    ad.setPointerCapture(e.pointerId);
    pegar(e.clientX, e.clientY);
  });
  ad.addEventListener('pointermove', e => { if (e.pointerType !== 'touch' && inicio) mover(e.clientX, e.clientY); });
  ad.addEventListener('pointerup', e => { if (e.pointerType !== 'touch') soltar(); });
  ad.addEventListener('pointercancel', e => { if (e.pointerType !== 'touch') soltar(); });
  // dedo: precisa SEGURAR um instante para pegar o adesivo; deslizar direto rola a página normalmente
  ad.addEventListener('touchstart', e => {
    const t = e.touches[0]; toque0 = { x: t.clientX, y: t.clientY };
    espera = setTimeout(() => { espera = null; pegar(toque0.x, toque0.y); ad.classList.add('pegou'); navigator.vibrate?.(12); }, 280);
  }, { passive: true });
  ad.addEventListener('touchmove', e => {
    const t = e.touches[0];
    if (inicio) { e.preventDefault(); mover(t.clientX, t.clientY); return; } // segurando: arrasta e a página não rola
    if (espera && Math.hypot(t.clientX - toque0.x, t.clientY - toque0.y) > 8) { clearTimeout(espera); espera = null; } // deslizou: é rolagem
  }, { passive: false });
  ad.addEventListener('touchend', soltar);
  ad.addEventListener('touchcancel', soltar);
  ad.addEventListener('contextmenu', e => e.preventDefault()); // segurar não abre o menu do celular
});

/* ---------- 8. Carteirinha: inclina com o mouse e vira no clique ---------- */
const cartao = document.getElementById('cartao');
let virado = false;
const giroY = gsap.quickTo(cartao, 'rotationY', { duration: .6, ease: 'power3' });
const giroX = gsap.quickTo(cartao, 'rotationX', { duration: .6, ease: 'power3' });
const palco = cartao.parentElement;
if (!reduzido) {
  palco.addEventListener('pointermove', e => {
    const r = palco.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
    giroY((virado ? 180 : 0) + x * 24);
    giroX(-y * 18);
    cartao.style.setProperty('--bx', `${(x + .5) * 100}%`);
    cartao.style.setProperty('--by', `${(y + .5) * 100}%`);
  });
  palco.addEventListener('pointerleave', () => { giroY(virado ? 180 : 0); giroX(0); });
  gsap.from(cartao, { y: 120, rotation: -14, opacity: 0, duration: 1, ease: 'back.out(1.6)', scrollTrigger: { trigger: cartao, start: 'top 85%' } });
}
cartao.addEventListener('click', () => {
  virado = !virado;
  gsap.to(cartao, { rotationY: virado ? 180 : 0, duration: reduzido ? 0 : .8, ease: 'back.out(1.4)' });
});

/* ---------- 9. Monte seu copão (2D) ---------- */
const form = document.getElementById('escolhas');
const ALTO = 250, CAPACIDADE = 228;          // fundo do copo e altura útil no SVG
const bolhas2d = document.getElementById('bolhas2d');
for (let i = 0; i < 14; i++) {                // bolhinhas subindo
  const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  c.setAttribute('cx', 62 + Math.random() * 76); c.setAttribute('cy', 244); c.setAttribute('r', 1.5 + Math.random() * 2.5);
  c.setAttribute('class', 'bolha'); c.style.animationDelay = `${Math.random() * 3}s`; c.style.animationDuration = `${2.2 + Math.random() * 2}s`;
  bolhas2d.append(c);
}
const gelos2d = document.getElementById('gelos2d');
const cubos = [0, 1, 2].map(i => {
  const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  r.setAttribute('x', 60 + i * 30); r.setAttribute('y', -60); r.setAttribute('width', 30); r.setAttribute('height', 30); r.setAttribute('rx', 7);
  r.setAttribute('stroke', 'rgba(255,255,255,.6)'); r.setAttribute('stroke-width', 2); r.setAttribute('opacity', .9);
  gelos2d.append(r);
  return { r, x: 60 + i * 30, giro: [-14, 10, -4][i], dy: [6, 16, 2][i] };
});
let geloAnterior = null;

function atualizarCopao() {
  const escolhido = nome => form.querySelector(`input[name="${nome}"]:checked`);
  const base = escolhido('base'), energia = escolhido('energia'), gelo = escolhido('gelo'), tam = escolhido('tamanho');
  const encher = parseFloat(tam.dataset.fill);
  const topoY = ALTO - CAPACIDADE * encher;
  const temBase = !!base.dataset.cor;
  const baseY = temBase ? ALTO - CAPACIDADE * encher * .38 : ALTO;
  const dur = reduzido ? 0 : .9;

  gsap.to('#camada-base', { attr: { y: baseY, height: ALTO - baseY }, fill: base.dataset.cor || '#000', duration: dur, ease: 'power2.out' });
  gsap.to('#camada-energia', { attr: { y: topoY, height: baseY - topoY + 2 }, fill: energia.dataset.cor, duration: dur, ease: 'power2.out' });
  gsap.to('#onda-1', { fill: energia.dataset.cor, duration: dur });
  gsap.to('#ondas', { attr: { transform: `translate(0 ${topoY})` }, duration: dur, ease: 'power2.out' });

  // gelos: se o sabor mudou, caem de novo quicando
  const novoGelo = gelo.value !== geloAnterior;
  cubos.forEach((c, i) => {
    c.r.setAttribute('fill', gelo.dataset.cor);
    const y = topoY - 12 + c.dy;
    if (novoGelo && !reduzido) {
      gsap.fromTo(c.r, { attr: { x: c.x, y: -60 }, rotation: c.giro * 3, svgOrigin: `${c.x + 15} ${y + 15}` },
        { attr: { y }, rotation: c.giro, duration: 1, ease: 'bounce.out', delay: i * .12 });
    } else {
      gsap.to(c.r, { attr: { x: c.x, y }, rotation: c.giro, svgOrigin: `${c.x + 15} ${y + 15}`, duration: dur, ease: 'power2.out' });
    }
  });
  geloAnterior = gelo.value;

  const receita = temBase
    ? `${base.value} + energético ${energia.value} + gelo de ${gelo.value}`
    : `energético ${energia.value} + gelo de ${gelo.value} (sem álcool)`;
  document.getElementById('resumo-copao').innerHTML = `<strong>Copão ${tam.value}</strong>: ${receita}`;
  const junto = document.getElementById('pedir-junto')?.checked;
  const msg = `Olá! Gostaria de pedir um copão de ${tam.value} no No Grau: ${receita}.` + (junto ? ' Também quero pedir outros produtos da geladeira junto.' : '');
  document.getElementById('pedir-copao').href = linkZap(msg);
  // a vitrine 3D acompanha as escolhas (garrafa, lata, cores e quanto enche)
  vitrine?.monte?.definirCopao({
    whisky: base.dataset.marca || null, energetico: energia.dataset.marca,
    corBase: base.dataset.cor || null, corEnergia: energia.dataset.cor, corGelo: gelo.dataset.cor, nivel: encher,
  });
}
form.addEventListener('change', atualizarCopao);
document.getElementById('pedir-junto').addEventListener('change', atualizarCopao);
atualizarCopao();

/* ---------- 10. Números contando ---------- */
document.querySelectorAll('.conta').forEach(el => {
  const alvo = parseFloat(el.dataset.alvo), casas = +(el.dataset.casas || 0);
  const obj = { v: reduzido ? alvo : 0 };
  const escrever = () => { el.textContent = obj.v.toFixed(casas).replace('.', ','); };
  escrever();
  if (!reduzido) gsap.to(obj, { v: alvo, duration: 1.6, ease: 'power3.out', onUpdate: escrever, scrollTrigger: { trigger: el, start: 'top 85%' } });
});

/* ---------- 11. Aberto agora? (horário de Rio Verde) ---------- */
function atualizarStatus() {
  const partes = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
  const pega = t => +partes.find(p => p.type === t).value;
  const h = pega('hour'), m = pega('minute'), s = pega('second');
  const agora = h * 3600 + m * 60 + s, abre = HORARIO.abre * 3600, fecha = HORARIO.fecha * 3600;
  const aberto = agora >= abre || agora < fecha;
  // cronômetro: quanto falta pra fechar (se aberto) ou pra abrir (se fechado), em h:mm:ss
  const falta = (((aberto ? fecha : abre) - agora) + 86400) % 86400;
  const dois = n => String(n).padStart(2, '0');
  const crono = `${Math.floor(falta / 3600)}:${dois(Math.floor(falta / 60) % 60)}:${dois(falta % 60)}`;
  const fh = Math.floor(falta / 3600), fm = Math.floor(falta / 60) % 60;
  document.getElementById('relogio').textContent = `${dois(h)}:${dois(m)} em Rio Verde`;
  document.getElementById('ponto-status').classList.toggle('ponto--fechado', !aberto);
  document.getElementById('texto-status').innerHTML = aberto
    ? `Aberto<span class="st-extra"> agora · até ${HORARIO.fecha}h</span> · <b class="crono">faltam ${crono}</b>`
    : `Fechado<span class="st-extra"> · abre às ${HORARIO.abre}h</span> · <b class="crono">abre em ${crono}</b>`;
  document.getElementById('status-longo').textContent = aberto
    ? (h < HORARIO.fecha ? `A madrugada é nossa: faltam ${fh}h${dois(fm)}` : `Aberto, faltam ${fh}h${dois(fm)} pra fechar`)
    : `Fechado agora, abre às ${HORARIO.abre}h`;
}
atualizarStatus();
setInterval(atualizarStatus, 1000);

/* ---------- 12. "Pssst": som de lata abrindo nos botões do Zap ---------- */
let audio = null;
function pssst() {
  if (reduzido) return;
  try {
    audio ??= new AudioContext();
    const dur = .45, buf = audio.createBuffer(1, audio.sampleRate * dur, audio.sampleRate);
    const dadosSom = buf.getChannelData(0);
    for (let i = 0; i < dadosSom.length; i++) dadosSom[i] = Math.random() * 2 - 1; // ruído branco = gás
    const fonte = audio.createBufferSource(); fonte.buffer = buf;
    const filtro = audio.createBiquadFilter(); filtro.type = 'bandpass'; filtro.frequency.value = 3200; filtro.Q.value = .7;
    const vol = audio.createGain();
    vol.gain.setValueAtTime(0, audio.currentTime);
    vol.gain.linearRampToValueAtTime(.35, audio.currentTime + .015);
    vol.gain.exponentialRampToValueAtTime(.001, audio.currentTime + dur);
    fonte.connect(filtro).connect(vol).connect(audio.destination);
    fonte.start();
  } catch { /* sem som, sem problema */ }
}
document.querySelectorAll('[data-zap]').forEach(a => a.addEventListener('click', pssst));

/* ---------- 13. Rastro de gelo no cursor (só mouse) ---------- */
if (!reduzido && matchMedia('(pointer: fine)').matches) {
  const tela = document.getElementById('rastro');
  const ctx = tela.getContext('2d');
  const cristais = [];
  const ajustar = () => { tela.width = innerWidth * devicePixelRatio; tela.height = innerHeight * devicePixelRatio; ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0); };
  ajustar(); addEventListener('resize', ajustar);
  let ultimo = 0;
  addEventListener('pointermove', e => {
    const agora = performance.now();
    if (agora - ultimo < 24) return; ultimo = agora;
    cristais.push({ x: e.clientX, y: e.clientY, vida: 1, giro: Math.random() * 6, tam: 3 + Math.random() * 5, vy: .2 + Math.random() * .5 });
  });
  let sujo = false;
  const desenhar = () => {
    requestAnimationFrame(desenhar);
    if (!cristais.length && !sujo) return; // parado: não redesenha a tela inteira à toa
    sujo = cristais.length > 0;
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    for (let i = cristais.length - 1; i >= 0; i--) {
      const c = cristais[i];
      c.vida -= .022; c.y += c.vy; c.giro += .03;
      if (c.vida <= 0) { cristais.splice(i, 1); continue; }
      ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.giro);
      ctx.strokeStyle = `rgba(191, 244, 255, ${c.vida * .9})`; ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let k = 0; k < 3; k++) { ctx.rotate(Math.PI / 3); ctx.moveTo(-c.tam, 0); ctx.lineTo(c.tam, 0); } // floquinho de 6 pontas
      ctx.stroke(); ctx.restore();
    }
  };
  desenhar();
}

/* ---------- 14. Barra de progresso: o chope enche conforme a página desce ---------- */
const progresso = document.getElementById('progresso');
ScrollTrigger.create({ start: 0, end: 'max', onUpdate: st => { progresso.style.transform = `scaleX(${st.progress})`; } });

/* ---------- 15. Geladeira: começa fechada e apagada; com o scroll ela trava na tela, dá um tranco,
   o neon acende, as portas abrem soltando névoa e cristais de gelo e as luzes das prateleiras acendem ---------- */
const corpoGel = document.querySelector('.geladeira__corpo');
// cristais de gelo que voam pra fora quando a porta abre
const cristais = document.querySelector('.geladeira__cristais');
for (let i = 0; i < (mobile ? 12 : 26); i++) cristais.insertAdjacentHTML('beforeend', `<svg aria-hidden="true"><use href="#ic-faisca" /></svg>`);
// no PC a geladeira inteira precisa caber na altura da tela enquanto fica travada: diminui só se precisar
const caixaGel = document.querySelector('.geladeira__caixa');
// trava na tela só em tela larga E alta o bastante; celular deitado e telas baixas abrem rolando
const geladeiraTrava = innerWidth > 760 && innerHeight >= 600;
function encaixarGeladeira() {
  // a margem negativa (na caixa, não no palco que o GSAP trava) devolve o espaço que o scale tirou
  caixaGel.style.transform = ''; caixaGel.style.marginBottom = '';
  if (!geladeiraTrava) return;
  const h = caixaGel.offsetHeight, k = Math.min(1, (innerHeight - 100) / h);
  caixaGel.style.transform = `scale(${k})`;
  caixaGel.style.marginBottom = `${-h * (1 - k)}px`;
}
encaixarGeladeira();
// quando os produtos 3D carregam a geladeira cresce: refaz as medidas da trava
let alturaGel = caixaGel.offsetHeight;
new ResizeObserver(() => { const h = caixaGel.offsetHeight; if (Math.abs(h - alturaGel) > 4) { alturaGel = h; ScrollTrigger.refresh(); } }).observe(caixaGel);
ScrollTrigger.addEventListener('refreshInit', encaixarGeladeira);
if (!reduzido) {
  corpoGel.classList.add('fechada');
  const tlGel = gsap.timeline({
    // no PC ela trava na tela enquanto abre; no celular e em tela baixa abre enquanto passa
    scrollTrigger: geladeiraTrava
      ? { trigger: '.geladeira__palco', start: 'center 54%', end: '+=900', pin: true, scrub: 1, refreshPriority: -1,
          onUpdate: st => corpoGel.classList.toggle('fechada', st.progress < .08) }
      // celular / tela baixa: a abertura toca sozinha (1,5 s) quando a geladeira aparece, em vez de
      // acompanhar o dedo: acender luz por luz a cada quadro de rolagem travava celular fraco
      : { trigger: '.geladeira__corpo', start: 'top 70%', toggleActions: 'play none none none',
          onEnter: () => corpoGel.classList.remove('fechada') },
  });
  if (!geladeiraTrava) tlGel.timeScale(.5);
  tlGel
    // tranco: a geladeira treme e o adesivo pula
    .to(corpoGel, { keyframes: { x: [0, -6, 6, -4, 4, -2, 0] }, duration: .12, ease: 'none' }, 0)
    .to('.porta__adesivo', { scale: 1.25, rotate: 6, duration: .06 }, 0)
    .to('.porta__adesivo', { opacity: 0, scale: .5, duration: .08 }, .07)
    // letreiro neon pisca até acender
    .fromTo('.geladeira__letreiro', { '--aceso': 0 }, { keyframes: { '--aceso': [0, 1, .1, 1, .3, 1] }, duration: .14, ease: 'none' }, .04)
    // portas abrem
    .to('.porta--esq', { rotationY: -112, ease: 'power3.inOut', duration: .4 }, .12)
    .to('.porta--dir', { rotationY: 112, ease: 'power3.inOut', duration: .4 }, .14)
    .to('.porta__geada', { opacity: .2, duration: .3 }, .12)
    // rajada de ar gelado saindo pela fresta
    .fromTo('.geladeira__rajada i', { scale: .2, opacity: 0 }, { scale: 1.8, opacity: .85, stagger: .03, duration: .22, ease: 'power2.out' }, .16)
    .to('.geladeira__rajada i', { opacity: 0, scale: 2.4, stagger: .03, duration: .2 }, .38)
    .fromTo('.geladeira__cristais svg', { x: 0, y: 0, opacity: 0, scale: .3, rotate: 0 },
      { x: () => gsap.utils.random(-480, 480), y: () => gsap.utils.random(-260, 200), rotate: () => gsap.utils.random(-260, 260),
        opacity: 1, scale: () => gsap.utils.random(.6, 1.6), stagger: { each: .004, from: 'random' }, duration: .3, ease: 'power2.out' }, .18)
    .to('.geladeira__cristais svg', { opacity: 0, duration: .12, stagger: { each: .003, from: 'random' } }, .46)
    // luzes de dentro: piscam e acendem, fileira por fileira
    .to('.geladeira__escuro', { keyframes: { opacity: [.88, .3, .7, .15, .45, 0] }, duration: .2, ease: 'none' }, .3)
    .fromTo('.prateleiras .item', { '--led': 0 }, { keyframes: { '--led': [0, 1, .2, 1] }, stagger: .03, duration: .12, ease: 'none' }, .32)
    .to('.geladeira__nevoa', { opacity: 1, ease: 'none', duration: .3 }, .3)
    .from('.prateleiras .item > b, .prateleiras .item > span', { y: 24, opacity: 0, stagger: .015, ease: 'back.out(2)', duration: .2 }, .4)
    .to({}, { duration: .3 });   // fica um tempinho aberta antes de soltar o scroll
} else {
  document.querySelectorAll('.porta, .geladeira__escuro').forEach(p => { p.style.display = 'none'; });
}

/* ---------- 16. Confete de estrelinhas e gelo (comemorações) ---------- */
function confete(x, y, qtd = 40) {
  if (reduzido) return;
  const cores = ['#F5A417', '#FFF6E0', '#8BE9FF', '#B6FF3B', '#FF4D6D'];
  for (let i = 0; i < qtd; i++) {
    const c = document.createElement('i');
    c.className = 'confete';
    c.style.left = `${x}px`; c.style.top = `${y}px`;
    c.style.background = cores[i % cores.length];
    if (i % 3 === 0) c.style.borderRadius = '50%';
    document.body.append(c);
    const ang = Math.random() * Math.PI * 2, forca = 120 + Math.random() * 220;
    gsap.to(c, {
      x: Math.cos(ang) * forca, y: Math.sin(ang) * forca - 120, rotation: gsap.utils.random(-540, 540),
      duration: 1.1 + Math.random() * .6, ease: 'power2.out', onComplete: () => c.remove(),
    });
    gsap.to(c, { opacity: 0, delay: .7, duration: .6 });
    gsap.to(c, { y: '+=180', delay: .45, duration: 1, ease: 'power2.in' });
  }
}

/* ---------- 17. Carteirinha: nome e curso ao vivo + QR decorativo ---------- */
const qr = document.getElementById('qr');
{
  // padrão fixo que "parece" um QR code (enfeite, não lê nada)
  let semente = 42;
  const aleatorio = () => (semente = (semente * 16807) % 2147483647) / 2147483647;
  const olho = (x, y) => `<rect x="${x}" y="${y}" width="7" height="7" fill="#000"/><rect x="${x + 1}" y="${y + 1}" width="5" height="5" fill="#fff"/><rect x="${x + 2}" y="${y + 2}" width="3" height="3" fill="#000"/>`;
  let quadrados = '';
  for (let y = 0; y < 21; y++) for (let x = 0; x < 21; x++) {
    const noOlho = (x < 8 && y < 8) || (x > 12 && y < 8) || (x < 8 && y > 12);
    if (!noOlho && aleatorio() > .52) quadrados += `<rect x="${x}" y="${y}" width="1" height="1" fill="#000"/>`;
  }
  qr.innerHTML = quadrados + olho(0, 0) + olho(14, 0) + olho(0, 14);
}
const ligarCampo = (entrada, saida, padrao, formatar = v => v) => {
  const el = document.getElementById(entrada), alvo = document.getElementById(saida);
  el.addEventListener('input', () => {
    alvo.textContent = formatar(el.value.trim()) || padrao;
    if (!reduzido) gsap.fromTo(alvo, { scale: 1.08, color: '#F5A417' }, { scale: 1, color: '#fff', duration: .5, transformOrigin: 'left center' });
  });
};
ligarCampo('cart-atletica', 'cart-atletica-saida', 'CERBERUS', v => v.toUpperCase());
ligarCampo('cart-cursos', 'cart-cursos-saida', 'A.A.E.U · ENGENHARIAS', v => v.toUpperCase());
// quem pede a associação é a atlética: a mensagem leva o nome dela; sem nome, pede pra preencher antes
document.getElementById('quero-associado').addEventListener('click', e => {
  const campo = document.getElementById('cart-atletica');
  const atletica = campo.value.trim();
  const cursos = document.getElementById('cart-cursos').value.trim();
  if (!atletica) {
    e.preventDefault(); e.stopImmediatePropagation();
    campo.placeholder = 'Digita o nome da atlética primeiro';
    campo.classList.remove('tremer'); void campo.offsetWidth; campo.classList.add('tremer');
    campo.focus();
    return;
  }
  e.currentTarget.href = linkZap(`Olá! Somos da atlética ${atletica}${cursos ? ` (${cursos})` : ''} e gostaríamos de solicitar a associação da nossa atlética no No Grau, com desconto para os nossos membros.`);
}, true);
cartao.addEventListener('click', e => { if (virado) confete(e.clientX, e.clientY, 26); });

/* ---------- 18. Avaliação dos funcionários ---------- */
// Sem servidor, as avaliações ficam salvas neste aparelho (localStorage) e aparecem no mural.
// Para a loja receber de verdade, ligue ENVIAR_PARA a um endpoint (Google Forms, Supabase, planilha...).
const ENVIAR_PARA = '';
const CHAVE_AV = 'nograu-avaliacoes';
// 1 estrela = pior, 5 = melhor
const FRASES = ['', 'Esquentou a cerveja', 'Tá morna...', 'Gelada, de boa', 'Trincando!', 'No grau!'];
const formAv = document.getElementById('avaliacao');
const fraseNota = document.getElementById('nota-frase');
const msgAv = document.getElementById('av-msg');
const autor = document.getElementById('av-autor');
const comentario = document.getElementById('av-comentario');
const lerAvaliacoes = () => { try { return JSON.parse(localStorage.getItem(CHAVE_AV)) || []; } catch { return []; } };
const estrelasTexto = n => Array.from({ length: 5 }, (_, i) => `<svg class="est-ic${i < n ? ' cheia' : ''}" aria-hidden="true"><use href="#ic-estrela${i < n ? '-cheia' : ''}" /></svg>`).join('') + `<span class="sr-only">${n} de 5 estrelas</span>`;
const escapar = t => t.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function desenharMural(novo = false) {
  const lista = lerAvaliacoes();
  const ul = document.getElementById('mural-lista');
  document.getElementById('mural-vazio').hidden = lista.length > 0;
  const media = lista.length ? lista.reduce((s, a) => s + a.nota, 0) / lista.length : 0;
  document.getElementById('mural-media').textContent = lista.length ? media.toFixed(1).replace('.', ',') : '–';
  document.getElementById('mural-estrelas').innerHTML = lista.length ? estrelasTexto(Math.round(media)) : '';
  document.getElementById('mural-total').textContent = lista.length ? `${lista.length} avaliaç${lista.length > 1 ? 'ões' : 'ão'} da galera` : 'nenhuma avaliação ainda';
  ul.innerHTML = lista.slice().reverse().map(a => `
    <li>
      <div class="quem"><span><b>${a.autor ? escapar(a.autor) : 'Anônimo ' + svgIc('ic-mascara')}</b> · ${new Date(a.quando).toLocaleDateString('pt-BR')}</span><span class="est">${estrelasTexto(a.nota)}</span></div>
      <span class="para">${escapar(a.setor)}${a.funcionario ? ' · ' + escapar(a.funcionario) : ''}</span>
      ${a.comentario ? `<p>${escapar(a.comentario)}</p>` : ''}
    </li>`).join('');
  if (novo && !reduzido && ul.firstElementChild) gsap.from(ul.firstElementChild, { y: -30, scale: .9, opacity: 0, duration: .7, ease: 'back.out(2)' });
}
desenharMural();

formAv.addEventListener('change', e => {
  if (e.target.name === 'nota') {
    const n = +e.target.value;
    fraseNota.textContent = FRASES[n];
    if (!reduzido) {
      gsap.fromTo(fraseNota, { y: 10, opacity: 0, rotation: -4 }, { y: 0, opacity: 1, rotation: 0, duration: .45, ease: 'back.out(3)' });
      const lbl = formAv.querySelector(`label[for="n${n}"]`);
      gsap.fromTo(lbl, { rotation: -25, scale: 1.5 }, { rotation: 0, scale: 1.12, duration: .6, ease: 'elastic.out(1, .4)' });
      if (n === 5) { const r = lbl.getBoundingClientRect(); confete(r.left + r.width / 2, r.top + r.height / 2, 30); }
    }
  }
  if (e.target.name === 'ident') {
    autor.hidden = e.target.value !== 'nome';
    if (!autor.hidden) autor.focus();
  }
});
comentario.addEventListener('input', () => { document.getElementById('av-contador').textContent = `${comentario.value.length}/400`; });

formAv.addEventListener('submit', async e => {
  e.preventDefault();
  const nota = +(formAv.querySelector('input[name="nota"]:checked')?.value || 0);
  const identificado = formAv.querySelector('input[name="ident"]:checked').value === 'nome';
  msgAv.classList.remove('erro');
  const falhar = (texto, campo) => {
    msgAv.textContent = texto; msgAv.classList.add('erro');
    if (campo) { campo.classList.remove('tremer'); void campo.offsetWidth; campo.classList.add('tremer'); campo.focus(); }
  };
  if (!nota) { falhar('Escolhe de 1 a 5 estrelas primeiro.', null); if (!reduzido) gsap.fromTo('#estrelas', { x: -8 }, { x: 0, duration: .5, ease: 'elastic.out(1, .3)' }); return; }
  if (identificado && !autor.value.trim()) { falhar('Coloca seu nome ou marca "Anônimo".', autor); return; }

  const avaliacao = {
    nota,
    setor: formAv.querySelector('input[name="setor"]:checked').value,
    funcionario: document.getElementById('av-funcionario').value.trim(),
    comentario: comentario.value.trim(),
    autor: identificado ? autor.value.trim() : '',
    quando: new Date().toISOString(),
  };
  if (ENVIAR_PARA) {
    try { await fetch(ENVIAR_PARA, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(avaliacao) }); }
    catch { /* se falhar, ao menos fica no mural deste aparelho */ }
  }
  localStorage.setItem(CHAVE_AV, JSON.stringify([...lerAvaliacoes(), avaliacao].slice(-50)));
  desenharMural(true);
  desenharEquipe();
  msgAv.innerHTML = (identificado ? `Valeu, ${escapar(avaliacao.autor)}! Avaliação enviada.` : 'Valeu! Avaliação anônima enviada.') + ' ' + svgIc('ic-brinde');
  const btn = formAv.querySelector('button[type="submit"]').getBoundingClientRect();
  confete(btn.left + btn.width / 2, btn.top, 50);
  formAv.reset(); autor.hidden = true; fraseNota.textContent = 'Toca nas estrelas';
  document.getElementById('av-contador').textContent = '0/400';
});

/* ---------- 19. Botões magnéticos: puxam de leve na direção do mouse ---------- */
if (!reduzido && matchMedia('(pointer: fine)').matches) {
  document.querySelectorAll('.btn, .zap-flutuante').forEach(b => {
    const mx = gsap.quickTo(b, 'x', { duration: .4, ease: 'power3' }), my = gsap.quickTo(b, 'y', { duration: .4, ease: 'power3' });
    b.addEventListener('pointermove', e => { const r = b.getBoundingClientRect(); mx((e.clientX - r.left - r.width / 2) * .25); my((e.clientY - r.top - r.height / 2) * .35); });
    b.addEventListener('pointerleave', () => { mx(0); my(0); });
  });
}

/* ---------- 20. Adesivos e itens entram em cascata; o mural respira ---------- */
if (!reduzido) {
  gsap.from('.beneficios li', { x: -40, opacity: 0, stagger: .1, duration: .6, ease: 'back.out(2)', scrollTrigger: { trigger: '.beneficios', start: 'top 85%' } });
  gsap.from('.avaliacao', { y: 60, opacity: 0, duration: .9, ease: 'power3.out', scrollTrigger: { trigger: '.avaliacao', start: 'top 85%' } });
  gsap.from('.mural', { y: 60, opacity: 0, duration: .9, delay: .15, ease: 'power3.out', scrollTrigger: { trigger: '.mural', start: 'top 90%' } });
}

/* ---------- 21. Todo botão de Zap leva a mensagem do próprio botão (data-msg) ---------- */
document.querySelectorAll('a[data-zap][data-msg]').forEach(a => { a.href = linkZap(a.dataset.msg); });

/* ---------- 22. Monte seu copão: clássico (montado do seu jeito) ou combo pronto ---------- */
const formMonte = document.getElementById('escolhas');
const combo = document.getElementById('combo');
const soClassico = ['pedir-copao', 'resumo-copao', 'junto-rotulo'].map(id => document.getElementById(id));
function definirModo(modo) {
  const ehCombo = modo === 'combo';
  formMonte.hidden = ehCombo; combo.hidden = !ehCombo;
  soClassico.forEach(el => { el.hidden = ehCombo; });
  vitrine?.monte?.definirModo(modo);
  if (!reduzido) {
    gsap.from(ehCombo ? combo : formMonte, { x: ehCombo ? 40 : -40, opacity: 0, duration: .55, ease: 'back.out(1.8)' });
    if (ehCombo) gsap.from('.combo__itens li', { y: 24, opacity: 0, stagger: .1, duration: .5, ease: 'back.out(2)', delay: .1 });
  }
}
document.querySelectorAll('input[name="modo"]').forEach(r => r.addEventListener('change', () => definirModo(r.value)));
// combo: escolhe a vodka e o energético de 2 L; título, lista, mensagem do Zap e 3D acompanham
function atualizarCombo() {
  const vodka = document.querySelector('input[name="c-vodka"]:checked');
  const energia = document.querySelector('input[name="c-energia"]:checked');
  document.getElementById('combo-titulo').textContent = `${vodka.dataset.curto} + ${energia.dataset.curto} + gelo`;
  document.getElementById('combo-vodka').textContent = vodka.value.replace(/ \d+ ml$/, '');
  document.getElementById('combo-vodka-ml').textContent = `garrafa de ${vodka.value.match(/\d+ ml$/)[0]}`;
  document.getElementById('combo-energia').textContent = energia.value.replace(/ 2 L$/, '');
  document.getElementById('pedir-combo').href = linkZap(`Olá! Gostaria de pedir o combo do No Grau: 1 ${vodka.value}, 1 ${energia.value} e 1 saco de gelo 5 kg.`);
  vitrine?.monte?.definirCombo({ vodka: vodka.dataset.id, energetico: energia.dataset.id });
}
document.getElementById('combo-escolhas').addEventListener('change', e => {
  atualizarCombo();
  if (!reduzido) gsap.fromTo('#combo-titulo', { scale: 1.12, color: '#F5A417' }, { scale: 1, color: '', duration: .5, ease: 'back.out(2)' });
});
atualizarCombo();

/* ---------- 23. Vitrine 3D: produtos girando na geladeira e no palco do copão ---------- */
function ligarVitrine() {
  criarVitrine({ reduzido, mobile }).then(v => {
    vitrine = v;
    ScrollTrigger.refresh();   // as prateleiras 3D mudam a altura da geladeira: recalcula onde ela trava
    atualizarCopao();
    atualizarCombo();
    definirModo(document.querySelector('input[name="modo"]:checked').value);
  }).catch(erro => console.warn('Vitrine 3D indisponível:', erro));
}
if (!mobile) ligarVitrine();
else {
  // celular: montar o copão do topo E a geladeira de uma vez, ainda na tela da idade, estourava a
  // memória de celular mais simples (a aba fechava). A geladeira só é montada depois de passar
  // da idade e quando a pessoa chega a umas 2 telas dela.
  const perto = new IntersectionObserver(es => {
    if (!es.some(e => e.isIntersecting) || !portao.hidden) return;
    perto.disconnect(); ligarVitrine();
  }, { rootMargin: '250% 0px' });
  const vigiarGeladeira = () => ['geladeira', 'monte'].forEach(id => perto.observe(document.getElementById(id)));
  if (portao.hidden) vigiarGeladeira();
  else document.getElementById('portao-sim').addEventListener('click', () => setTimeout(vigiarGeladeira, 700));
}

/* ---------- 24. Equipe: funcionário destaque + leque de cartas ---------- */
// TROCAR pelos funcionários de verdade: nome, função, setor (igual aos chips), foto (ex.: 'assets/equipe/carlos.webp')
// e nota (média das avaliações recebidas). O destaque é quem tiver a maior média.
// Sem foto (ou se a foto não carregar), aparece um avatar desenhado com as cores abaixo.
const FUNCIONARIOS = [
  { nome: 'Juca', funcao: 'Balcão', setor: 'Balcão', foto: 'assets/equipe/juca.webp', nota: 5, frase: 'Rubro-negro de coração e o copão mais trincando do Setor Universitário.',
    pele: '#9A6444', cabelo: '#1a120c', camisa: '#D3141E', listras: true, oculos: true },
  { nome: 'Carlos', funcao: 'Balcão', setor: 'Balcão', nota: 4.8, pele: '#C98B5E', cabelo: '#1d140e', camisa: '#F5A417' },
  { nome: 'Ana', funcao: 'Caixa', setor: 'Caixa', nota: 4.7, pele: '#E8B48C', cabelo: '#5a2e12', camisa: '#FF4D6D', longo: true },
  { nome: 'Pedro', funcao: 'Entregador', setor: 'Entrega', nota: 4.6, pele: '#8C5A3C', cabelo: '#0e0b09', camisa: '#2BD46A', bone: true },
  { nome: 'Bia', funcao: 'Atendimento no Zap', setor: 'Atendimento no Zap', nota: 4.8, pele: '#F1C7A3', cabelo: '#C47A2C', camisa: '#8BE9FF', longo: true },
  { nome: 'Léo', funcao: 'Balcão', setor: 'Balcão', nota: 4.5, pele: '#B07650', cabelo: '#2a1a10', camisa: '#B6FF3B' },
  { nome: 'Duda', funcao: 'Entregadora', setor: 'Entrega', nota: 4.7, pele: '#6E4630', cabelo: '#120c08', camisa: '#F5A417', longo: true, bone: true },
];
let idAvatar = 0;
const desenhoAvatar = f => {
  const id = 'av' + (idAvatar++);
  const camisa = f.listras ? `url(#${id})` : f.camisa;
  return `<svg viewBox="0 0 120 150" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs><pattern id="${id}" width="10" height="10" patternUnits="userSpaceOnUse"><rect width="10" height="5" fill="#D3141E"/><rect y="5" width="10" height="5" fill="#111"/></pattern></defs>
      ${f.longo ? `<path d="M30 68c0-26 12-38 30-38s30 12 30 38v40H30z" fill="${f.cabelo}"/>` : ''}
      <path d="M8 150c2-34 22-48 52-48s50 14 52 48z" fill="${camisa}"/>
      <path d="M50 88h20v16c-4 4-16 4-20 0z" fill="${f.pele}"/>
      <ellipse cx="60" cy="66" rx="22" ry="25" fill="${f.pele}"/>
      <path d="M38 60c0-18 10-26 22-26s22 8 22 26c-6-8-14-11-22-11s-16 3-22 11z" fill="${f.cabelo}"/>
      ${f.bone ? `<path d="M36 54c2-16 12-22 24-22s22 6 24 22z" fill="#0B0B0C"/><path d="M80 52h16c0 4-4 6-16 5z" fill="#0B0B0C"/><text x="60" y="50" text-anchor="middle" font-family="Anton" font-size="9" fill="#F5A417">NO GRAU</text>` : ''}
      ${f.oculos ? `<path d="M41 63h15l-2 7h-11zM64 63h15l-2 7h-11z" fill="#0b0b0c"/><path d="M56 64h8" stroke="#0b0b0c" stroke-width="2"/>` : `<circle cx="51" cy="68" r="2.6" fill="#1b1410"/><circle cx="69" cy="68" r="2.6" fill="#1b1410"/>`}
      <path d="M52 78q8 7 16 0" fill="none" stroke="#1b1410" stroke-width="2.6" stroke-linecap="round"/>
    </svg>`;
};
// foto de verdade quando existir; se não carregar, troca pelo desenho
const retrato = f => f.foto
  ? `<img src="${f.foto}" alt="" loading="lazy" onerror="this.replaceWith(document.createRange().createContextualFragment(this.dataset.reserva))" data-reserva="${escapar(desenhoAvatar(f))}">`
  : desenhoAvatar(f);
function mediaDe(f, lista) {
  const notas = lista.filter(a => a.funcionario && a.funcionario.toLowerCase() === f.nome.toLowerCase()).map(a => a.nota);
  const todas = f.nota ? [f.nota, ...notas] : notas;
  return { media: todas.length ? todas.reduce((a, b) => a + b, 0) / todas.length : 0, n: notas.length };
}
const leque = document.getElementById('equipe');
const pontos = document.getElementById('equipe-pontos');
let atual = 0;
function desenharEquipe() {
  const lista = lerAvaliacoes();
  const medias = FUNCIONARIOS.map(f => mediaDe(f, lista));
  const topo = medias.reduce((m, x, i) => x.media > medias[m].media ? i : m, 0);
  const d = FUNCIONARIOS[topo];
  // destaque: o mais bem avaliado
  document.getElementById('destaque').innerHTML = `
    <div class="destaque__foto">${retrato(d)}<span class="destaque__coroa">${svgIc('ic-coroa', '')}</span></div>
    <div class="destaque__texto">
      <span class="etiqueta etiqueta--neon">${svgIc('ic-coroa')} funcionário destaque</span>
      <h3>${escapar(d.nome)}</h3>
      <p class="destaque__funcao">${escapar(d.funcao)} · o mais bem avaliado da galera</p>
      <p class="destaque__nota"><span class="mural__estrelas">${estrelasTexto(Math.round(medias[topo].media))}</span><b>${medias[topo].media.toFixed(1).replace('.', ',')}</b></p>
      ${d.frase ? `<p class="destaque__frase">“${escapar(d.frase)}”</p>` : ''}
      <button class="btn pessoa__btn destaque__btn" type="button" data-i="${topo}">${svgIc('ic-estrela')}Avaliar o ${escapar(d.nome)}</button>
    </div>`;
  leque.innerHTML = FUNCIONARIOS.map((f, i) => `
    <li class="carta${i === topo ? ' carta--top' : ''}" style="--cor:${f.camisa}" data-i="${i}">
      <div class="carta__foto">${retrato(f)}</div>
      ${i === topo ? `<span class="carta__selo">${svgIc('ic-coroa')} destaque</span>` : ''}
      <div class="carta__info">
        <b>${escapar(f.nome)}</b><small>${escapar(f.funcao)}</small>
        <span class="pessoa__nota">${estrelasTexto(Math.round(medias[i].media))}<i>${medias[i].media.toFixed(1).replace('.', ',')}</i></span>
        <button class="pessoa__btn" type="button" data-i="${i}" tabindex="-1">${svgIc('ic-estrela')}Avaliar ${escapar(f.nome)}</button>
      </div>
    </li>`).join('');
  pontos.innerHTML = FUNCIONARIOS.map((_, i) => `<i data-i="${i}"></i>`).join('');
  posicionarLeque();
}
// leque: a carta da vez fica de frente e as outras abrem em arco atrás dela
function posicionarLeque() {
  const n = FUNCIONARIOS.length, passo = innerWidth < 700 ? 54 : 128;
  leque.querySelectorAll('.carta').forEach(c => {
    let d = +c.dataset.i - atual;
    if (d > n / 2) d -= n; if (d < -n / 2) d += n;
    const a = Math.abs(d);
    c.style.transform = `translateX(${d * passo}px) translateY(${a ** 1.5 * 16}px) rotate(${d * 7}deg) scale(${1 - a * .07})`;
    c.style.zIndex = 50 - a;
    c.style.opacity = a > 3 ? 0 : 1;
    c.classList.toggle('carta--frente', d === 0);
    c.querySelector('.pessoa__btn').tabIndex = d === 0 ? 0 : -1;
  });
  pontos.querySelectorAll('i').forEach((p, i) => p.classList.toggle('ativo', i === atual));
}
const girarLeque = dir => { atual = (atual + dir + FUNCIONARIOS.length) % FUNCIONARIOS.length; posicionarLeque(); };
desenharEquipe();
addEventListener('resize', posicionarLeque);
// "Avaliar fulano": preenche o formulário e rola até as estrelas
function avaliar(i) {
  const f = FUNCIONARIOS[i];
  document.getElementById('av-funcionario').value = f.nome;
  const chip = [...formAv.querySelectorAll('input[name="setor"]')].find(r => r.value === f.setor);
  if (chip) chip.checked = true;
  const alvo = document.getElementById('estrelas');
  if (lenis) lenis.scrollTo(alvo, { offset: -220 }); else alvo.scrollIntoView({ block: 'center' });
  if (!reduzido) gsap.fromTo('#av-funcionario', { boxShadow: '0 0 0 0 rgba(245,164,23,.9)' }, { boxShadow: '0 0 0 14px rgba(245,164,23,0)', duration: 1, repeat: 1 });
  setTimeout(() => formAv.querySelector('input[name="nota"]')?.focus({ preventScroll: true }), 700);
}
document.getElementById('destaque').addEventListener('click', e => { const b = e.target.closest('.pessoa__btn'); if (b) avaliar(+b.dataset.i); });
let pausaLeque = 0, arrastou = false;
leque.addEventListener('click', e => {
  if (arrastou) return;
  const b = e.target.closest('.pessoa__btn');
  if (b && b.closest('.carta--frente')) return avaliar(+b.dataset.i);
  const c = e.target.closest('.carta');  // clicar numa carta de trás traz ela pra frente
  if (c) { pausaLeque = Date.now() + 8000; atual = +c.dataset.i; posicionarLeque(); }
});
pontos.addEventListener('click', e => { const p = e.target.closest('i'); if (p) { pausaLeque = Date.now() + 8000; atual = +p.dataset.i; posicionarLeque(); } });
document.querySelectorAll('.leque .equipe__seta').forEach(b => b.addEventListener('click', () => { pausaLeque = Date.now() + 8000; girarLeque(+b.dataset.dir); }));
// arrastar para o lado também gira o leque
let xIni = null;
leque.addEventListener('pointerdown', e => { xIni = e.clientX; arrastou = false; pausaLeque = Date.now() + 8000; });
addEventListener('pointerup', e => {
  if (xIni === null) return;
  const dx = e.clientX - xIni; xIni = null;
  if (Math.abs(dx) > 40) { arrastou = true; girarLeque(dx < 0 ? 1 : -1); setTimeout(() => { arrastou = false; }, 50); }
});
leque.addEventListener('keydown', e => { if (e.key === 'ArrowRight') girarLeque(1); if (e.key === 'ArrowLeft') girarLeque(-1); });
if (!reduzido) setInterval(() => {
  const r = leque.getBoundingClientRect();
  if (Date.now() > pausaLeque && r.bottom > 0 && r.top < innerHeight && !leque.matches(':hover')) girarLeque(1);
}, 3400);

montarHero();

/* ---------- 23. No celular o botão do Zap se recolhe ao rolar para baixo (não cobre o texto) ---------- */
if (mobile) {
  const zapFix = document.querySelector('.zap-flutuante');
  let ultimoY = scrollY;
  addEventListener('scroll', () => {
    const y = scrollY, dy = y - ultimoY;
    if (Math.abs(dy) < 6) return; // ignora tremidinhas do dedo
    zapFix.classList.toggle('recolhido', dy > 0 && y > 300); // descendo: esconde; subindo ou no topo: mostra
    ultimoY = y;
  }, { passive: true });
}

/* ---------- 24. Topo fixo: ganha fundo escuro assim que a página sai do começo ---------- */
{
  const topoFixo = document.querySelector('.topo');
  const marcar = () => topoFixo.classList.toggle('rolou', scrollY > 24);
  marcar(); addEventListener('scroll', marcar, { passive: true });
}

/* ---------- 25. Pausa as animações CSS das seções que estão fora da tela (economiza bateria e quadros) ---------- */
{
  const vigia = new IntersectionObserver(es => es.forEach(e => e.target.classList.toggle('fora', !e.isIntersecting)), { rootMargin: '200px 0px' });
  document.querySelectorAll('main > section, .rodape').forEach(s => vigia.observe(s));
}
