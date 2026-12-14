/* =========================================================
   vitrine3d.js — os produtos em 3D fora do hero
   Um único canvas fixo cobre a tela e desenha várias "janelinhas" 3D (uma por
   elemento com [data-modelo]): as prateleiras da geladeira e o palco do
   "Monte seu copão". Só desenha o que está visível (economiza bateria).
   Modelos: assets/no-grau-cena.glb (garrafas, latas, copo, gelo) e
            assets/vitrine.glb (vodkas, energéticos de 2 L, saco de gelo, cervejas, água).
   O copão é o mesmo do hero (copaoPronto, em copao3d.js).
   ========================================================= */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { carregarPecas, estudioDeFoto, materialLiquido, vidroGarrafa, copaoPronto, prepararGPU } from './copao3d.js?v=20';

const vidroPET = () => vidroGarrafa('#f4fbff');
// materiais da vitrine.glb trocados pelos do site (vidro com Fresnel, líquido com transmissão)
function corrigirVitrine(o) {
  const n = o.material.name;
  const fisico = p => new THREE.MeshPhysicalMaterial({ ior: 1.5, roughness: .05, clearcoat: 1, envMapIntensity: 2, ...p });
  const comMapa = (p) => Object.assign(new THREE.MeshPhysicalMaterial({ map: o.material.map, ...p }), { name: n });
  if (o.material.map) o.material.map.anisotropy = 8;
  if (n === 'PET') o.material = vidroPET();
  // garrafa de vodka: vidro liso e transparente (sem transmissão: assim o rótulo e o líquido de dentro aparecem nítidos)
  else if (n === 'Vidro_Garrafa') o.material = fisico({ color: '#ffffff', transparent: true, opacity: .22, roughness: .02, depthWrite: false, envMapIntensity: 2.4 });
  else if (n === 'Vodka') o.material = materialLiquido('#eef6ff', 3, { thickness: .2 });
  else if (n === 'Agua') o.material = materialLiquido('#cfe6ff', .45, { thickness: .3, roughness: .02, envMapIntensity: 1.8 });
  else if (n === 'Energetico_baly') o.material = materialLiquido('#6fc41c', .09, { thickness: .5 });
  else if (n === 'Energetico_no12') o.material = materialLiquido('#5a0c0c', .04, { thickness: .5 });
  else if (n === 'Energetico_extra') o.material = materialLiquido('#6a3a08', .05, { thickness: .5 });
  else if (n === 'Cerveja') o.material = materialLiquido('#c98a14', .05, { thickness: .3 });
  else if (n === 'Cerveja_clara') o.material = materialLiquido('#f2c238', .1, { thickness: .3 });
  else if (n === 'Vidro_ambar') o.material = fisico({ color: '#c06a12', transmission: .9, thickness: .5, attenuationColor: new THREE.Color('#5a2203'), attenuationDistance: .035 });
  else if (n === 'Vidro_verde') o.material = fisico({ color: '#3f9a4a', transmission: .85, thickness: .4, attenuationColor: new THREE.Color('#0c4a1a'), attenuationDistance: .03 });
  // saco de gelo: plástico brilhante e meio aveludado pelo gelo
  else if (n === 'Saco_estampa') o.material = comMapa({ roughness: .3, clearcoat: 1, clearcoatRoughness: .2, sheen: .4, sheenColor: new THREE.Color('#dff1ff'), envMapIntensity: 1.4 });
  // mangas de PET: plástico com verniz
  else if (/^Manga_/.test(n)) o.material = comMapa({ roughness: .25, clearcoat: .8, clearcoatRoughness: .12, envMapIntensity: 1.3 });
  else if (/^Lata_/.test(n) && o.material.map) { o.material.metalness = .55; o.material.roughness = .26; }
  else if (o.material.map) { o.material.metalness = 0; o.material.roughness = .4; }
}

/* ---------- o copão: o mesmo do hero, em metros ---------- */
function fazerCopao(pecas, mobile) {
  const c = copaoPronto(pecas.copo, { mobile });
  c.grupo.scale.setScalar(.1);
  const g = new THREE.Group(); g.add(c.grupo);
  return { grupo: g, definir: c.definir, animar: c.animar };
}

/* ---------- utilitários de cena ---------- */
function enquadrar(camera, objeto, folga = 1.18) {
  const caixa = new THREE.Box3().setFromObject(objeto);
  const tam = caixa.getSize(new THREE.Vector3()), centro = caixa.getCenter(new THREE.Vector3());
  const dist = Math.max(tam.y / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), tam.x / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / camera.aspect) * folga + tam.z / 2;
  camera.position.set(centro.x, centro.y + tam.y * .05, centro.z + dist);
  camera.lookAt(centro.x, centro.y, centro.z);
}
function lado(...objs) { // põe os objetos lado a lado, apoiados no chão
  const g = new THREE.Group();
  let x = 0;
  const larguras = objs.map(o => new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()).x);
  const total = larguras.reduce((a, b) => a + b, 0) + (objs.length - 1) * .012;
  objs.forEach((o, i) => { o.position.set(-total / 2 + x + larguras[i] / 2, 0, 0); x += larguras[i] + .012; g.add(o); });
  g.userData.cadaUm = true;   // cada produto gira no próprio lugar (o grupo inteiro girando escondia um atrás do outro)
  return g;
}

// no celular: vidro e líquido sem "transmissão" (o efeito de refração custa uma passada extra
// de desenho por produto). Vira transparente simples, quase igual nesse tamanho, e bem mais leve.
// Muda o material no lugar (o copão continua mudando a cor dele) e guarda os líquidos para recolorir.
const liquidosLeves = [];
function materialLeve(m) {
  if (!m.transmission || m.userData.leve) return;
  m.userData.leve = true;
  const tingido = m.attenuationColor && Number.isFinite(m.attenuationDistance);
  const dist = m.attenuationDistance, t0 = m.transmission;
  m.transmission = 0; m.transparent = true; m.depthWrite = false;
  if (tingido) {
    // líquido: a cor vinha da "atenuação" (luz atravessando); agora vem direto da cor do material
    const c = m.attenuationColor, claro = c.r * .3 + c.g * .59 + c.b * .11 > .7; // água e vodka: cor quase branca
    m.userData.tinta = claro ? .35 : 1;
    m.opacity = claro ? .5 : dist > 1 ? .72 : .88;
    // água e vodka: um brilho azul-gelo próprio, senão no fundo escuro da geladeira viram cinza
    if (claro) { m.emissive.set('#3d6f99'); m.emissiveIntensity = .55; }
    liquidosLeves.push(m);
  } else m.opacity = Math.min(m.opacity ?? 1, .3 + (1 - t0) * .7); // vidro colorido (âmbar, verde)
  m.needsUpdate = true;
}
const branco = new THREE.Color('#ffffff');
function recolorirLiquidos() {
  for (const m of liquidosLeves) m.color.copy(branco).lerp(m.attenuationColor, m.userData.tinta);
}

export async function criarVitrine({ reduzido = false, mobile = false } = {}) {
  // O WebGL desenha num canvas fora da página; cada produto é copiado para um canvas
  // DENTRO do próprio elemento. Assim o 3D rola junto com a página (no celular a rolagem
  // do dedo é feita fora do JavaScript, e um canvas fixo ficava "atrasado" e pulava).
  const renderer = new THREE.WebGLRenderer({ antialias: !mobile, alpha: true, powerPreference: 'high-performance' });
  const pr = Math.min(devicePixelRatio, mobile ? 2 : 1.8); // janelas pequenas: dá para ter nitidez boa no celular
  renderer.setPixelRatio(pr);
  renderer.debug.checkShaderErrors = false; // não para a página esperando o shader compilar para conferir erro
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.setScissorTest(true);
  renderer.setClearColor(0x000000, 0);
  let bufL = 0, bufA = 0; // tamanho do canvas de desenho (cresce até caber a maior janela)
  const ambiente = new THREE.PMREMGenerator(renderer).fromScene(estudioDeFoto(), .01).texture;

  const draco = new DRACOLoader().setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
  const [pecas, vit] = await Promise.all([carregarPecas(), new GLTFLoader().setDRACOLoader(draco).loadAsync('./assets/vitrine.glb?v=6')]);
  vit.scene.traverse(o => { if (o.isMesh) corrigirVitrine(o); });
  const doGLB = nome => { const o = vit.scene.getObjectByName(nome).clone(); o.position.set(0, 0, 0); return o; };
  const garrafa = id => { const o = pecas.whiskies[id].clone(); o.position.set(0, 0, 0); return o; };
  const lata = id => { const o = pecas.energeticos[id].clone(); o.position.set(0, 0, 0); return o; };

  // cada "janela" tem cena e câmera próprias
  const janelas = [];
  function novaJanela(el, conteudo, { giro = .5, folga = 1.18, fov = 30 } = {}) {
    const cena = new THREE.Scene();
    cena.environment = ambiente;
    // mesma luz do hero: quente pela frente-esquerda, contraluz fria atrás
    const luz = new THREE.DirectionalLight('#ffe2b8', 2.1); luz.position.set(-3, 5, 4);
    const contra = new THREE.DirectionalLight('#cfe8ff', 2.4); contra.position.set(3, 3, -4);
    cena.add(luz, contra, new THREE.HemisphereLight('#ffffff', '#000000', .35));
    const pivo = new THREE.Group(); pivo.add(conteudo); cena.add(pivo);
    const camera = new THREE.PerspectiveCamera(fov, 1, .01, 10);
    const tela = document.createElement('canvas');
    tela.className = 'tela3d'; tela.setAttribute('aria-hidden', 'true');
    el.prepend(tela);
    const j = { el, cena, camera, pivo, conteudo, giro, folga, mostra: 0, alvo: 1, extra: null, tela, ctx: tela.getContext('2d'), naTela: false, limpa: true };
    // só trabalha quando o elemento está perto da tela (sem medir a página a cada quadro)
    new IntersectionObserver(([e]) => { j.naTela = e.isIntersecting; }, { rootMargin: '120px 0px' }).observe(el);
    janelas.push(j);
    return j;
  }

  /* ---- geladeira: um produto (ou dupla) girando em cada prateleira ---- */
  const copaoGeladeira = fazerCopao(pecas, mobile);
  const MODELOS = {
    cerveja: () => lado(doGLB('Cerveja_brahma'), doGLB('Cerveja_heineken'), doGLB('Cerveja_corona')),
    destilado: () => lado(doGLB('Vodka_kislla'), doGLB('Vodka_smirnoff'), garrafa('jack')),
    energetico: () => lado(lata('redbull'), doGLB('Energetico_baly'), doGLB('Energetico_extra'), lata('monster')),
    gelo: () => { const o = doGLB('Saco_gelo'); o.userData.balancar = true; return o; },
    agua: () => lado(doGLB('Agua_500'), doGLB('Agua_500')),
    copao: () => copaoGeladeira.grupo,
  };
  const portaEsq = document.querySelector('.porta--esq');
  document.querySelectorAll('.prateleiras [data-modelo]').forEach((el, i) => {
    const j = novaJanela(el, MODELOS[el.dataset.modelo](), { giro: .45 + (i % 3) * .08, folga: 1.16 });
    j.fase = i;
    // só aparece quando a porta da geladeira já abriu bastante (senão "atravessaria" o vidro)
    j.visivel = () => !portaEsq || reduzido || Math.abs(gsap.getProperty(portaEsq, 'rotationY')) > 70;
    if (el.dataset.modelo === 'copao') j.extra = copaoGeladeira;
    // passar o mouse dá um giro rápido
    el.closest('.item').addEventListener('pointerenter', () => { j.turbo = 1; });
  });

  /* ---- "Monte seu copão": clássico (garrafa + copão + lata) ou combo (vodka + energético 2 L + gelo) ---- */
  const palco = document.querySelector('#monte [data-modelo="palco"]');
  let monte = null;
  if (palco) {
    const copao = fazerCopao(pecas, mobile);
    const garrafas = { jack: garrafa('jack'), redlabel: garrafa('redlabel'), whitehorse: garrafa('whitehorse') };
    const latas = { redbull: lata('redbull'), monster: lata('monster') };
    const classico = new THREE.Group();
    const posGarrafa = new THREE.Group(); posGarrafa.position.set(-.115, 0, -.03);
    const posLata = new THREE.Group(); posLata.position.set(.105, 0, -.02);
    Object.values(garrafas).forEach(o => { o.rotation.y = .35; posGarrafa.add(o); });
    Object.values(latas).forEach(o => { o.rotation.y = -.4; posLata.add(o); });
    copao.grupo.scale.setScalar(1.25);
    classico.add(posGarrafa, copao.grupo, posLata);
    const combo = new THREE.Group();
    // o combo troca a vodka e o energético conforme a escolha
    const vodkas = { kislla: doGLB('Vodka_kislla'), smirnoff: doGLB('Vodka_smirnoff') };
    const energias = { baly: doGLB('Energetico_baly'), no12: doGLB('Energetico_no12'), extra: doGLB('Energetico_extra') };
    const saco = doGLB('Saco_gelo');
    Object.values(vodkas).forEach(o => { o.position.set(-.16, 0, .03); o.rotation.y = .3; combo.add(o); });
    Object.values(energias).forEach(o => { o.position.set(-.01, 0, .07); o.rotation.y = -.1; combo.add(o); });
    saco.position.set(.17, 0, -.05); saco.rotation.y = -.5;
    combo.add(saco);
    const pulo = o => { o.userData.pulo = 1; };
    const conteudo = new THREE.Group(); conteudo.add(classico, combo);
    const j = novaJanela(palco, conteudo, { giro: 0, fov: 28 });
    j.extra = copao;
    j.enquadra = classico;
    combo.visible = false;
    let entrada = 1;
    j.balanco = (t, dt) => {
      conteudo.rotation.y = Math.sin(t * .45) * .35;
      // produto trocado no combo entra quicando
      [...Object.values(vodkas), ...Object.values(energias)].forEach(o => {
        const p = o.userData.pulo || 0;
        if (p <= 0) { o.position.y = 0; return; }
        o.userData.pulo = Math.max(0, p - dt * 1.6);
        o.position.y = Math.abs(Math.sin((1 - p) * Math.PI * 2.5)) * p * .06;
      });
    };
    monte = {
      definirCopao({ whisky, energetico, corBase, corEnergia, corGelo, nivel }) {
        Object.entries(garrafas).forEach(([id, o]) => { o.visible = id === whisky; });
        Object.entries(latas).forEach(([id, o]) => { o.visible = id === energetico; });
        copao.definir({ corBase, corEnergia, corGelo, nivel });
      },
      definirCombo({ vodka, energetico }) {
        Object.entries(vodkas).forEach(([id, o]) => { if (id === vodka && !o.visible) pulo(o); o.visible = id === vodka; });
        Object.entries(energias).forEach(([id, o]) => { if (id === energetico && !o.visible) pulo(o); o.visible = id === energetico; });
      },
      definirModo(modo) {
        classico.visible = modo === 'classico'; combo.visible = modo === 'combo';
        j.enquadra = modo === 'combo' ? combo : classico;
        j.mostra = 0; entrada = 1; // os produtos "caem" de novo no palco
      },
    };
  }

  if (mobile) janelas.forEach(j => j.cena.traverse(o => {
    if (o.isMesh) (Array.isArray(o.material) ? o.material : [o.material]).forEach(materialLeve);
  }));

  /* ---- prepara os shaders antes de a pessoa chegar na geladeira ----
     (sem isso, a primeira vez que cada produto aparecia a tela congelava ~1 s no celular) */
  renderer.setSize(64, 64, false);
  for (const j of janelas) {
    await prepararGPU(renderer, j.cena, j.camera); // shaders e texturas, até do que está escondido (combo, outras garrafas)
    await new Promise(r => setTimeout(r, 0)); // devolve a vez para a página entre uma cena e outra
  }

  /* ---- laço de desenho ---- */
  let antes = performance.now(), t = 0, ultimoDesenho = 0;
  function desenhar(agoraRaf) {
    requestAnimationFrame(desenhar);
    // no celular os produtos giram a 30 quadros/s: metade do trabalho, e o giro lento continua liso
    if (mobile && agoraRaf - ultimoDesenho < 30) return;
    ultimoDesenho = agoraRaf;
    const agora = performance.now(), dt = Math.min((agora - antes) / 1000, .05); antes = agora; t += dt;
    for (const j of janelas) {
      if (!j.naTela) continue;
      const w = j.el.clientWidth, h = j.el.clientHeight;
      if (!w || !h) continue;
      const pode = !j.visivel || j.visivel();
      j.mostra += ((pode ? 1 : 0) - j.mostra) * (1 - Math.exp(-dt * (pode ? 3.5 : 12)));
      if (j.mostra < .01) {
        if (!j.limpa) { j.ctx.clearRect(0, 0, j.tela.width, j.tela.height); j.limpa = true; }
        continue;
      }
      // o canvas do produto acompanha o tamanho do elemento
      const tw = Math.round(w * pr), th = Math.round(h * pr);
      if (j.tela.width !== tw || j.tela.height !== th) { j.tela.width = tw; j.tela.height = th; }
      if (w > bufL || h > bufA) { bufL = Math.max(bufL, w); bufA = Math.max(bufA, h); renderer.setSize(bufL, bufA, false); }
      const r = { width: w, height: h };
      // entra "caindo" com um quique, gira devagar e balança como se estivesse na prateleira
      const pop = reduzido ? 1 : Math.min(1, j.mostra * 1.05);
      const back = 1 + 2.2 * Math.pow(pop - 1, 3) + 1.2 * Math.pow(pop - 1, 2);
      j.pivo.scale.setScalar(Math.max(.001, back));
      j.pivo.position.y = (1 - pop) * .08;
      if (!reduzido) {
        j.turbo = Math.max(0, (j.turbo || 0) - dt * 1.2);
        if (j.balanco) j.balanco(t, dt);
        else if (j.conteudo.userData.cadaUm) j.conteudo.children.forEach((o, k) => { o.rotation.y += dt * (j.giro + j.turbo * 7) * (k % 2 ? -1 : 1); });
        else if (j.conteudo.userData.balancar) { j.vai = (j.vai || 0) + dt * (.8 + j.turbo * 6); j.conteudo.rotation.y = Math.sin(j.vai) * .45; }
        else j.conteudo.rotation.y += dt * (j.giro + j.turbo * 7);
        j.conteudo.position.y = Math.sin(t * 1.6 + (j.fase || 0)) * .004;
      }
      j.extra?.animar(dt);
      if (mobile) recolorirLiquidos();
      j.camera.aspect = r.width / r.height;
      j.camera.updateProjectionMatrix();
      if (!j.enquadrado || j.enquadrado !== (j.enquadra || j.conteudo) || j.aspecto !== j.camera.aspect) {
        const alvo = j.enquadra || j.conteudo;
        const guarda = j.conteudo.rotation.y; j.conteudo.rotation.y = 0;
        const giros = j.conteudo.children.map(o => o.rotation.y); if (j.conteudo.userData.cadaUm) j.conteudo.children.forEach(o => { o.rotation.y = 0; });
        const sc = j.pivo.scale.x; j.pivo.scale.setScalar(1);
        enquadrar(j.camera, alvo, j.folga);
        j.conteudo.rotation.y = guarda; j.pivo.scale.setScalar(sc);
        if (j.conteudo.userData.cadaUm) j.conteudo.children.forEach((o, k) => { o.rotation.y = giros[k]; });
        j.enquadrado = alvo; j.aspecto = j.camera.aspect;
      }
      // desenha no canto de baixo do canvas de trabalho e copia para o canvas do elemento
      renderer.setViewport(0, 0, w, h);
      renderer.setScissor(0, 0, w, h);
      renderer.clear();
      renderer.render(j.cena, j.camera);
      const fonte = renderer.domElement;
      j.ctx.clearRect(0, 0, tw, th);
      j.ctx.drawImage(fonte, 0, fonte.height - th, tw, th, 0, 0, tw, th);
      j.limpa = false;
    }
  }
  requestAnimationFrame(desenhar);
  document.documentElement.classList.add('tem-vitrine3d');
  return { monte };
}
