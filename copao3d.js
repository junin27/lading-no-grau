/* =========================================================
   copao3d.js — a cena 3D do hero
   Carrega os modelos feitos no Blender (assets/no-grau-cena.glb)
   e expõe um "estado" que o scroll anima: nível do líquido,
   jatos, bolhas, suor do copo e órbita da câmera.
   ========================================================= */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const ESCALA = 10;                       // o Blender exporta em metros; aqui 1 unidade = 10 cm
const FUNDO = 0.07;                      // fundo interno do copo
const TOPO = 1.44;                       // nível máximo do líquido
const raioInterno = y => 0.31 + (y - 0.04) * (0.135 / 1.46) - 0.014;
const raioExterno = y => 0.325 + (y - 0.04) * (0.135 / 1.46);
const alturaDoNivel = n => FUNDO + n * (TOPO - FUNDO);

const COR = {
  whisky: new THREE.Color('#B4580C'),
  misto: new THREE.Color('#B8690E'),
  gelado: new THREE.Color('#D2961E'),   // dourado claro, como o copão com energético na foto
  jatoWhisky: new THREE.Color('#D27412'),
  jatoEnergia: new THREE.Color('#E2C23A'),
};
// gelo de sabor do hero: um barrão só, de coco (leitoso), que vai primeiro no copo
const COR_GELO = '#EEE9DE';
const MEIA_ALTURA_GELO = .48;

/* ---------- texturas desenhadas em canvas ---------- */
// texturas de "luz": desenhadas sobre fundo preto e somadas à cena (blending aditivo),
// assim nunca escurecem o que está atrás
function fundoPreto(g, w, h) { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); }
function bolinha() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.3, 'rgba(255,255,255,.55)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

// bolhinhas de gás grudadas na parede do copo (anéis claros com brilho no canto)
function texturaBolhas() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  fundoPreto(g, 512, 512);
  for (let i = 0; i < 1400; i++) {
    const x = Math.random() * 512, y = Math.random() * 512;
    const r = .6 + Math.random() ** 3 * 4.5;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2);
    g.fillStyle = 'rgba(255,248,225,.05)'; g.fill();
    g.lineWidth = .8; g.strokeStyle = 'rgba(255,255,255,.75)'; g.stroke();
    g.beginPath(); g.arc(x - r * .35, y - r * .35, r * .3, 0, Math.PI * 2);
    g.fillStyle = 'rgba(255,255,255,.95)'; g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// fita de líquido: faixas que "correm" ao longo do tubo (canal alfa)
function texturaFita() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 16;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 512, 0);
  gr.addColorStop(0, '#000'); gr.addColorStop(.08, '#fff'); gr.addColorStop(.55, '#fff');
  gr.addColorStop(.62, '#000'); gr.addColorStop(.7, '#fff'); gr.addColorStop(.82, '#fff'); gr.addColorStop(.9, '#000');
  g.fillStyle = gr; g.fillRect(0, 0, 512, 16);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// embaçado do copo gelado: névoa irregular com microgotas
function texturaEmbacado() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  fundoPreto(g, 512, 512);
  for (let i = 0; i < 260; i++) {
    const x = Math.random() * 512, y = Math.random() * 512, r = 20 + Math.random() * 70;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(255,255,255,.16)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // rastros de gota escorrendo (limpam a névoa)
  for (let i = 0; i < 22; i++) {
    const x = Math.random() * 512, y0 = Math.random() * 300;
    g.lineWidth = 2 + Math.random() * 3; g.strokeStyle = '#000';
    g.beginPath(); g.moveTo(x, y0); g.lineTo(x + (Math.random() - .5) * 8, y0 + 80 + Math.random() * 200); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// névoa gelada: fiapos irregulares (vários borrões ao longo de curvas), sem borda redonda
function texturaNevoa() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  fundoPreto(g, 256, 256);
  for (let f = 0; f < 7; f++) {
    let x = 128 + (Math.random() - .5) * 90, y = 128 + (Math.random() - .5) * 90, a = Math.random() * 6.3;
    for (let k = 0; k < 26; k++) {
      a += (Math.random() - .5) * .8; x += Math.cos(a) * 5; y += Math.sin(a) * 5;
      const d = Math.hypot(x - 128, y - 128) / 128, r = 10 + Math.random() * 22;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      const al = .07 * Math.max(0, 1 - d);
      gr.addColorStop(0, `rgba(255,255,255,${al})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }
  return new THREE.CanvasTexture(c);
}

// ruído fino para o gelo parecer "fosco" de congelador
function texturaGeada() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  const img = g.createImageData(256, 256);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 150 + Math.random() * 105;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  // riscos de cristal
  g.strokeStyle = 'rgba(255,255,255,.5)';
  for (let i = 0; i < 40; i++) { g.beginPath(); g.moveTo(Math.random() * 256, Math.random() * 256); g.lineTo(Math.random() * 256, Math.random() * 256); g.stroke(); }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/* ---------- estúdio de foto de produto, usado só para gerar os reflexos ----------
   Sala escura com softboxes (painéis de luz): é o que faz vidro e plástico
   ganharem aqueles reflexos compridos de foto publicitária. */
function estudioDeFoto() {
  const s = new THREE.Scene();
  s.background = new THREE.Color('#050506');
  const painel = (w, h, x, y, z, cor, forca) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(cor).multiplyScalar(forca), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 1, 0); s.add(m);
  };
  painel(5, 5, 0, 9, 0, '#ffffff', 2.2);      // softbox de cima
  painel(1.4, 7, -6, 2, 2.5, '#ffd9a6', 5);   // tira quente à esquerda
  painel(1.4, 7, 6, 2, 1.5, '#d6ecff', 5);    // tira fria à direita
  painel(9, 1.6, 0, 1.5, -7, '#ffffff', 1.2); // contraluz no fundo
  painel(4, 3, 0, 2, 8, '#fff4e6', .5);       // rebatedor na frente
  return s;
}

// líquido de verdade: a cor vem da luz atravessando a bebida (atenuação), não de tinta
function materialLiquido(cor, distancia, extra = {}) {
  return new THREE.MeshPhysicalMaterial({
    color: '#ffffff', transmission: 1, thickness: .6, ior: 1.34, roughness: .03, metalness: 0,
    attenuationColor: new THREE.Color(cor), attenuationDistance: distancia, specularIntensity: 1,
    envMapIntensity: 1.2, ...extra,
  });
}

/* ---------- marcas (os ids batem com os nomes dos objetos no GLB) ---------- */
export const MARCAS = {
  whisky: { jack: "Jack Daniel's", redlabel: 'Red Label', whitehorse: 'White Horse' },
  energetico: { redbull: 'Red Bull', monster: 'Monster' },
};
const COR_JATO_ENERGIA = { redbull: '#E2C23A', monster: '#C2CF3A' };

/* ---------- materiais da cena (substituem os do Blender; rótulos e tampas vêm do GLB) ---------- */
function materiais() {
  return {
    Copo_Plastico: new THREE.MeshPhysicalMaterial({ color: '#ffffff', transparent: true, opacity: .13, roughness: .02, metalness: 0, clearcoat: 1, clearcoatRoughness: .01, specularIntensity: 1, ior: 1.57, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.9 }),
    Vidro_Garrafa: vidroGarrafa(),
    Whisky: whiskyNaGarrafa('#F4AC36', '#D27C16', .28),   // White Horse: dourado vivo
    Lata_Metal: new THREE.MeshStandardMaterial({ color: '#d9d9de', metalness: 1, roughness: .22 }),
  };
}

/* ---------- garrafas: vidro transparente de verdade e whisky âmbar que a luz atravessa ---------- */
// o vidro é só reflexo e brilho (transparente comum), para deixar ver o whisky (transmissão) por dentro
function vidroGarrafa(cor = '#fff4de') {
  const m = new THREE.MeshPhysicalMaterial({ color: cor, metalness: 0, roughness: .02, transparent: true, opacity: .07,
    clearcoat: 1, clearcoatRoughness: .01, specularIntensity: 1, ior: 1.5, depthWrite: false, envMapIntensity: 3.2 });
  // altura onde começa o whisky (medida ao carregar) e a cor dele: o fundo grosso de vidro
  // abaixo do líquido fica âmbar, porque reflete e refrata o whisky que está em cima
  m.userData.fundo = { value: -1 };
  m.userData.corFundo = { value: new THREE.Color('#8a4510') };
  // vidro de verdade: quase invisível de frente e espelhado nas bordas (efeito Fresnel),
  // é isso que desenha o contorno e as quinas brilhantes da garrafa
  m.onBeforeCompile = sh => {
    sh.uniforms.fundoWhisky = m.userData.fundo;
    sh.uniforms.corFundo = m.userData.corFundo;
    sh.vertexShader = 'varying vec3 vPosVidro;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vPosVidro = position;');
    sh.fragmentShader = 'uniform float fundoWhisky;\nuniform vec3 corFundo;\nvarying vec3 vPosVidro;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `
      float fresVidro = pow(1.0 - abs(dot(normalize(-vViewPosition), normal)), 2.5);
      float naBase = fundoWhisky > 0.0 ? 1.0 - smoothstep(fundoWhisky + .006, fundoWhisky + .016, vPosVidro.y) : 0.0;
      outgoingLight = mix(outgoingLight, corFundo * (.5 + .5 * fresVidro) + outgoingLight * .18, naBase);
      diffuseColor.a = mix(mix(diffuseColor.a, .78, fresVidro), .92, naBase);
      outgoingLight += vec3(.55, .5, .42) * pow(fresVidro, 2.0) * .35;
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'vidro-fresnel';
  return m;
}
// whisky dentro da garrafa: a luz atravessa (transmissão) e ganha volume: no centro, onde o
// líquido é "fino" para o olho, fica claro e dourado; nas laterais, onde a luz atravessa mais
// whisky, escurece para âmbar-avermelhado, como numa garrafa de verdade contra a luz
function whiskyNaGarrafa(cor, profundo, distancia) {
  const m = new THREE.MeshPhysicalMaterial({ color: cor, metalness: 0, roughness: .04, transmission: .82, thickness: .6, ior: 1.36,
    attenuationColor: new THREE.Color(profundo), attenuationDistance: distancia * 1.4, clearcoat: 1, clearcoatRoughness: .02,
    emissive: new THREE.Color(cor), emissiveIntensity: .12, specularIntensity: 1, envMapIntensity: 2.2 });
  // raio do corpo da garrafa (medido ao carregar), para saber o quanto cada ponto está perto da quina
  m.userData.raio = { value: .045 };
  m.onBeforeCompile = sh => {
    sh.uniforms.raioGarrafa = m.userData.raio;
    sh.vertexShader = 'varying vec3 vPosLocal;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vPosLocal = position;');
    sh.fragmentShader = 'uniform float raioGarrafa;\nvarying vec3 vPosLocal;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `
      // perto das quinas e das laterais a luz atravessa mais whisky: fica âmbar-avermelhado escuro;
      // no meio da garrafa fica dourado claro. Embaixo, um pouco mais denso.
      float olhar = abs(dot(normalize(-vViewPosition), normal));
      float lateral = smoothstep(.3, 1.08, length(vPosLocal.xz) / raioGarrafa);
      float borda = clamp(pow(1.0 - olhar, 1.4) * .7 + lateral * .75, 0.0, 1.0);
      float fundo = 1.0 - smoothstep(0.0, raioGarrafa * 1.2, vPosLocal.y);
      outgoingLight *= mix(vec3(1.22, 1.12, .96), vec3(.38, .17, .05), borda) * (1.0 - fundo * .25);
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'whisky-volume';
  return m;
}
// os modelos do Sketchfab vieram com vidro, líquido e papel marcados como metal (por isso ficavam escuros)
function corrigirMaterialGarrafa(mat) {
  const n = mat.name;
  if (n === 'Whisky_jack_glass') return whiskyNaGarrafa('#A9561A', '#4E1F06', .12);       // Jack: âmbar escuro-acastanhado, com luz passando
  if (n === 'Tampa_Whisky_jack_0') return new THREE.MeshPhysicalMaterial({ name: n, color: '#121212', roughness: .45, clearcoat: .4, transparent: true }); // tampa preta de plástico
  if (n === 'Whisky_redlabel_GLASS1') return vidroGarrafa();
  if (n === 'Whisky_redlabel_LIQUID') return whiskyNaGarrafa('#F2A23A', '#A9500C', .2);     // Red Label: dourado-âmbar claro
  if (/^(Whisky_|Tampa_Whisky_)/.test(n) && /ETIQUETA|ROTULO|LOGO/i.test(n) || /etiqueta/.test(n)) {
    mat.metalness = /LOGO/.test(n) ? .5 : 0;                                              // papel não é metal (o logo tem dourado)
    mat.roughness = /LOGO/.test(n) ? .3 : .6;
  }
  return mat;
}

/* ---------- peças de reserva, caso o GLB não carregue ---------- */
function pecasDeReserva() {
  const m = materiais();
  const copo = new THREE.Mesh(new THREE.CylinderGeometry(.046, .032, .155, 48, 1, true).translate(0, .0775, 0), m.Copo_Plastico);
  const whiskies = {}, energeticos = {};
  for (const id in MARCAS.whisky) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.BoxGeometry(.085, .19, .085).translate(0, .095, 0), m.Vidro_Garrafa));
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(.015, .015, .07, 24).translate(0, .22, 0), m.Vidro_Garrafa));
    const tampa = new THREE.Mesh(new THREE.CylinderGeometry(.017, .017, .04, 24).translate(0, .255, 0), new THREE.MeshStandardMaterial({ color: '#222', transparent: true }));
    g.add(tampa);
    g.userData = { boca: .255, tampa, tampas: [tampa] };
    whiskies[id] = g;
  }
  for (const id in MARCAS.energetico) {
    const h = id === 'redbull' ? .134 : .168;
    const g = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, h, 32).translate(0, h / 2, 0), m.Lata_Metal);
    g.userData = { boca: h };
    energeticos[id] = g;
  }
  const gelo = new THREE.Mesh(new THREE.BoxGeometry(.022, .022, .022), m.Copo_Plastico);
  return { copo, whiskies, energeticos, gelo };
}

// um decodificador Draco só para o site todo, com 1 processo auxiliar (cada um carrega o
// decodificador inteiro na memória; antes eram 3 decodificadores com até 4 processos cada)
let dracoUnico = null;
export function draco() {
  if (!dracoUnico) dracoUnico = new DRACOLoader().setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/').setWorkerLimit(1);
  return dracoUnico;
}
// o GLB do copão é baixado e decodificado UMA vez (texturas e malhas na memória uma vez só);
// o topo e a geladeira recebem cada um uma cópia com materiais próprios (as texturas são compartilhadas)
let glbCopao = null;
function clonarComMateriais(cena) {
  const c = cena.clone(true);
  c.traverse(o => { if (o.isMesh) o.material = Array.isArray(o.material) ? o.material.map(m => m.clone()) : o.material.clone(); });
  return c;
}
async function carregarPecas() {
  try {
    // a geometria vem comprimida (Draco): o decodificador é baixado do CDN do Google
    glbCopao ??= new GLTFLoader().setDRACOLoader(draco()).loadAsync('./assets/no-grau-cena.glb');
    const gltf = { scene: clonarComMateriais((await glbCopao).scene) };
    const m = materiais();
    gltf.scene.traverse(o => {
      if (!o.isMesh) return;
      const nome = o.material.name;
      if (m[nome]) {
        o.material = m[nome];
        if (o.material.userData.raio) { o.geometry.computeBoundingBox(); const bb = o.geometry.boundingBox; o.material.userData.raio.value = Math.max(bb.max.x, -bb.min.x, bb.max.z, -bb.min.z); }
        return;
      }
      if (/^(Whisky_|Tampa_Whisky_)/.test(nome)) o.material = corrigirMaterialGarrafa(o.material);
      if (o.material.userData.raio) {
        o.geometry.computeBoundingBox();
        const bb = o.geometry.boundingBox;
        o.material.userData.raio.value = Math.max(bb.max.x, -bb.min.x, bb.max.z, -bb.min.z);
      }
      else if (nome.startsWith('Tampa_')) o.material.transparent = true;          // a tampa some ao abrir
      else if (nome.startsWith('Rotulo_') && o.material.map) o.material.map.anisotropy = 8; // rótulo nítido de lado
    });
    // fundo das garrafas: o vidro abaixo do whisky ganha a cor do whisky
    for (const id in MARCAS.whisky) {
      const g = gltf.scene.getObjectByName('Whisky_' + id);
      let liq = null, vidros = [];
      g?.traverse(f => {
        if (!f.isMesh) return;
        if (f.material.userData.raio) liq = f;
        if (f.material.userData.fundo) vidros.push(f);
      });
      if (!liq) continue;
      liq.geometry.computeBoundingBox();
      for (const v of vidros) {
        v.material.userData.fundo.value = liq.geometry.boundingBox.min.y + .001;
        v.material.userData.corFundo.value.copy(liq.material.attenuationColor).lerp(liq.material.color, .25);
      }
    }
    const pega = nome => { const o = gltf.scene.getObjectByName(nome); o.position.set(0, 0, 0); return o; };
    const whiskies = {}, energeticos = {};
    for (const id in MARCAS.whisky) {
      const o = pega('Whisky_' + id);
      o.userData.tampas = [];
      o.traverse(f => { if (f.isMesh && f.material.name.startsWith('Tampa_')) o.userData.tampas.push(f); });
      whiskies[id] = o;
    }
    for (const id in MARCAS.energetico) energeticos[id] = pega('Energetico_' + id);
    return { copo: pega('Copo'), whiskies, energeticos, gelo: pega('Gelo') };
  } catch (erro) {
    console.warn('GLB não carregou, usando peças simples:', erro);
    return pecasDeReserva();
  }
}

// no celular: vidro e líquido sem "transmissão" (o efeito de refração custa uma passada extra
// de desenho por produto). Vira transparente simples, quase igual nesse tamanho, e bem mais leve.
// Muda o material no lugar (o copão continua mudando a cor dele) e guarda os líquidos para recolorir.
const liquidosLeves = [];
export function materialLeve(m) {
  if (!m.transmission || m.userData.leve) return;
  m.userData.leve = true;
  const tingido = m.attenuationColor && Number.isFinite(m.attenuationDistance);
  const dist = m.attenuationDistance, t0 = m.transmission;
  m.transmission = 0; m.transparent = true; m.depthWrite = false;
  if (tingido) {
    // líquido: a cor vinha da "atenuação" (luz atravessando); agora vem direto da cor do material
    const c = m.attenuationColor;
    // água e vodka: cor quase branca e sem saturação (energético amarelo-claro NÃO entra aqui)
    const claro = c.r * .3 + c.g * .59 + c.b * .11 > .7 && Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b) < .2;
    m.userData.tinta = claro ? .35 : 1;
    m.opacity = claro ? .5 : dist > 1 ? .72 : .88;
    // água e vodka: um brilho azul-gelo próprio, senão no fundo escuro da geladeira viram cinza
    if (claro) { m.emissive.set('#3d6f99'); m.emissiveIntensity = .55; }
    liquidosLeves.push(m);
  } else m.opacity = Math.min(m.opacity ?? 1, .3 + (1 - t0) * .7); // vidro colorido (âmbar, verde)
  m.needsUpdate = true;
}
const branco = new THREE.Color('#ffffff');
export function recolorirLiquidos() {
  for (const m of liquidosLeves) m.color.copy(branco).lerp(m.attenuationColor, m.userData.tinta);
}

/* =========================================================
   criarCena(canvas) -> { estado, garrafa, lata, tampa, gelos, estouro, ... }
   ========================================================= */
/* ---------- prepara a placa de vídeo antes de cada coisa aparecer ----------
   Compila os shaders de TUDO (até o que está escondido: tampa voando, gotas, gelo) e envia as texturas.
   Sem isso, cada objeto que aparecia pela primeira vez travava a tela por um instante no celular. */
export function prepararGPU(renderer, cena, camera) {
  const vis = [];
  cena.traverse(o => {
    vis.push([o, o.visible]); o.visible = true;
    const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    for (const m of mats) for (const v of Object.values(m)) if (v && v.isTexture) { try { renderer.initTexture(v); } catch { /* segue */ } }
  });
  // compileAsync cria os programas agora (síncrono) e só espera o "link" em segundo plano
  const pronto = renderer.compileAsync ? renderer.compileAsync(cena, camera) : (renderer.compile(cena, camera), Promise.resolve());
  // um desenho de ensaio, escondido num alvo minúsculo: cria as variações que o compile não cobre
  // (a passada de "transmissão" do vidro e do líquido usa shaders próprios)
  try {
    const rt = new THREE.WebGLRenderTarget(16, 16);
    renderer.setRenderTarget(rt); renderer.render(cena, camera); renderer.setRenderTarget(null); rt.dispose();
  } catch { /* segue */ }
  vis.forEach(([o, v]) => { o.visible = v; });
  return pronto.catch(() => {});
}

export async function criarCena(canvas, { reduzido = false, mobile = false } = {}) {
  // as fontes precisam estar carregadas antes de desenhar os rótulos
  await Promise.all([
    document.fonts.load('118px "Kaushan Script"'),
    document.fonts.load('62px Anton'),
    document.fonts.load('600 26px "Bricolage Grotesque"'),
  ]).catch(() => {});

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.5 : 1.8));
  renderer.debug.checkShaderErrors = false;          // não para a página esperando o shader compilar para conferir erro
  renderer.toneMapping = THREE.NeutralToneMapping;   // cores de foto, sem o "estourado" de desenho
  renderer.toneMappingExposure = 1.05;

  const cena = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  cena.environment = pmrem.fromScene(estudioDeFoto(), 0.01).texture; // reflexos de estúdio fotográfico

  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);

  // luz quente (âmbar) de um lado, fria (gelo) do outro: o contraste "gelada"
  // luz principal quente pela frente-esquerda, contraluz fria atrás (recorta o copo do fundo)
  const principal = new THREE.DirectionalLight('#ffe2b8', 2.4); principal.position.set(-3, 5, 4);
  const contraluz = new THREE.DirectionalLight('#cfe8ff', 3); contraluz.position.set(3, 3, -4);
  const preenchimento = new THREE.HemisphereLight('#ffffff', '#000000', .3);
  cena.add(principal, contraluz, preenchimento);

  const pecas = await carregarPecas();

  /* ----- copo (gira devagar) com tudo que fica dentro dele ----- */
  const grupoCopo = new THREE.Group();
  cena.add(grupoCopo);
  pecas.copo.scale.setScalar(ESCALA);
  pecas.copo.renderOrder = 3;
  grupoCopo.add(pecas.copo);

  // balcão escuro e brilhante sob o copo, sumindo nas bordas, com sombra de contato
  const fade = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    gr.addColorStop(0, '#fff'); gr.addColorStop(.55, '#888'); gr.addColorStop(1, '#000');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    return new THREE.CanvasTexture(c);
  })();
  const balcao = new THREE.Mesh(new THREE.CircleGeometry(3.2, 64).rotateX(-Math.PI / 2),
    new THREE.MeshPhysicalMaterial({ color: '#060504', roughness: .55, metalness: 0, clearcoat: .35, clearcoatRoughness: .35, envMapIntensity: .12, alphaMap: fade, transparent: true, depthWrite: false }));
  balcao.position.y = -.002;
  grupoCopo.add(balcao);
  const sombra = new THREE.Mesh(new THREE.CircleGeometry(.75, 48).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#000', alphaMap: fade, transparent: true, opacity: .85, depthWrite: false }));
  sombra.position.y = .001;
  grupoCopo.add(sombra);

  // borda enrolada do copo de combo: um anel branquinho que pega luz
  const borda = new THREE.Mesh(
    new THREE.TorusGeometry(.468, .016, 12, 72).rotateX(Math.PI / 2).translate(0, 1.535, 0),
    new THREE.MeshPhysicalMaterial({ color: '#ffffff', transparent: true, opacity: .9, roughness: .04, clearcoat: 1, envMapIntensity: 2.6, depthWrite: false }));
  borda.renderOrder = 4;
  grupoCopo.add(borda);

  // líquido: sólido de revolução refeito quando o nível muda
  // líquido: translúcido e com brilho próprio, como bebida contra a luz
  const matLiquido = materialLiquido(COR.whisky, .35, { side: THREE.DoubleSide, thickness: .3 });
  const liquido = new THREE.Mesh(new THREE.BufferGeometry(), matLiquido);
  liquido.renderOrder = 2;            // depois do gelo: o gelo submerso fica "tingido" pela bebida
  grupoCopo.add(liquido);

  // bolhinhas grudadas na parede (aparecem quando entra o energético)
  const texBolhas = texturaBolhas();
  const matParede = new THREE.MeshBasicMaterial({ map: texBolhas, transparent: true, blending: THREE.AdditiveBlending, opacity: 0, depthWrite: false, side: THREE.FrontSide, toneMapped: false });
  const paredeBolhas = new THREE.Mesh(new THREE.BufferGeometry(), matParede);
  paredeBolhas.renderOrder = 2.5;
  grupoCopo.add(paredeBolhas);

  // anel claro de gás na superfície, encostado no copo
  const espuma = new THREE.Mesh(new THREE.RingGeometry(.9, 1, 64).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#fff4d2', transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
  espuma.renderOrder = 2.6;
  grupoCopo.add(espuma);

  let nivelDesenhado = -1;
  let rede = 0;                         // força do redemoinho (0 a 1)
  const AGUA = new THREE.Color('#eaf6ff');
  const ANEIS = 14;
  let supBase = 0, supRaio = 1;
  // ondas: o jato batendo gera anéis que se espalham; o gelo/gás dão um tremor leve
  const ondaLocal = new THREE.Vector3();
  function ondular(t, forcaJato, gas) {
    const pos = liquido.geometry.attributes.position;
    const arr = pos.array, nPts = ANEIS + 3;
    for (let i = 0; i < pos.count; i++) {
      const j = i % nPts;
      if (j < 2) continue;                      // fundo e parede de baixo ficam parados
      const x = arr[i * 3], z = arr[i * 3 + 2];
      const rc = Math.hypot(x, z) / supRaio;    // 0 no centro, 1 na parede
      const borda = 1 - rc ** 6;                // na parede a água "gruda" (menisco)
      const d = Math.hypot(x - ondaLocal.x, z - ondaLocal.z);
      let y = supBase + (1 - borda) * .006;
      y += forcaJato * .014 * Math.sin(d * 60 - t * 26) * Math.exp(-d * 6) * borda;
      y += gas * .0025 * Math.sin(x * 70 + t * 9) * Math.sin(z * 64 - t * 7) * borda;
      arr[i * 3 + 1] = y;
    }
    pos.needsUpdate = true;
    liquido.geometry.computeVertexNormals();
  }
  function refazLiquido(n) {
    const h = alturaDoNivel(Math.max(n, 0.002));
    // parede + tampa de cima com vários anéis (para a superfície poder ondular)
    const R = raioInterno(h);
    const pts = [new THREE.Vector2(0, FUNDO), new THREE.Vector2(raioInterno(FUNDO), FUNDO), new THREE.Vector2(R, h)];
    for (let k = 1; k <= ANEIS; k++) pts.push(new THREE.Vector2(R * (1 - k / ANEIS) + (k === ANEIS ? 0 : 0), h));
    liquido.geometry.dispose();
    liquido.geometry = new THREE.LatheGeometry(pts, mobile ? 40 : 64);
    supBase = h; supRaio = R;
    const parede = [new THREE.Vector2(raioInterno(FUNDO) - .004, FUNDO + .01), new THREE.Vector2(raioInterno(h) - .004, h - .01)];
    paredeBolhas.geometry.dispose();
    paredeBolhas.geometry = new THREE.LatheGeometry(parede, 48);
    texBolhas.repeat.set(14, Math.max(h, .05) * 6.5);   // bolhas sempre do mesmo tamanho, qualquer que seja o nível
    espuma.position.y = h + .003;
    espuma.scale.setScalar(raioInterno(h) - .002);
    nivelDesenhado = n;
  }

  // gelo de sabor: um barrão gigante (3,8 x 3,8 x 9,6 cm) que vai primeiro no copo vazio.
  // Leitoso e fosco, com uma película molhada que brilha; é opaco, então aparece através da bebida.
  const geada = texturaGeada();
  const gelo = new THREE.Mesh(new RoundedBoxGeometry(.38, MEIA_ALTURA_GELO * 2, .38, 4, .06),
    new THREE.MeshPhysicalMaterial({
      color: COR_GELO, roughness: .5, roughnessMap: geada, bumpMap: geada, bumpScale: .35,
      clearcoat: .55, clearcoatRoughness: .12, specularIntensity: .7, envMapIntensity: .9,
    }));
  gelo.renderOrder = 1;
  gelo.userData = { q: 0, pouso: -1 };
  gelo.visible = false;
  grupoCopo.add(gelo);
  const gelos = [gelo];

  // suor do copo: gotinhas na parede externa
  const N_GOTAS = mobile ? 110 : 220;
  const gotas = new THREE.InstancedMesh(
    new THREE.SphereGeometry(.009, 10, 8).scale(1, 1.35, .45),
    new THREE.MeshPhysicalMaterial({ color: '#ffffff', transmission: 1, thickness: .03, ior: 1.33, roughness: 0, metalness: 0, envMapIntensity: 1.2 }),
    N_GOTAS);
  const gotasBase = [];
  for (let i = 0; i < N_GOTAS; i++) {
    const y = .18 + Math.random() * 1.2, a = Math.random() * Math.PI * 2, r = raioExterno(y) + .006;
    gotasBase.push({ p: new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), s: .35 + Math.random() ** 2 * 1.3, a });
  }
  grupoCopo.add(gotas);

  // bolhas de gás: nascem em pontos fixos (no gelo, no fundo e na parede), sobem em fileira,
  // aceleram e crescem um pouco, como num refrigerante de verdade. São opacas e minúsculas:
  // assim aparecem refratadas através da bebida.
  const N_BOLHAS = mobile ? 120 : 260;
  const N_PONTOS = 22;
  const pontos = [];
  for (let k = 0; k < N_PONTOS; k++) {
    const a = Math.random() * Math.PI * 2;
    if (k < 9) pontos.push({ gelo: true, a, y: (Math.random() - .5) * .8 });              // faces do gelo
    else if (k < 15) pontos.push({ r: Math.random() * .8, a, y: FUNDO + .01 });           // fundo
    else pontos.push({ r: .96, a, yRel: Math.random() });                                  // parede
  }
  const bolhas = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6),
    new THREE.MeshPhysicalMaterial({ color: '#fffaf0', roughness: .08, metalness: 0, clearcoat: 1, envMapIntensity: 2.4 }), N_BOLHAS);
  bolhas.frustumCulled = false;
  const bolha = Array.from({ length: N_BOLHAS }, (_, i) => ({ k: i % N_PONTOS, y: -9, v: 0, x: 0, z: 0, atraso: Math.random() * 2 }));
  grupoCopo.add(bolhas);

  /* ----- copo gelado: camada embaçada por fora ----- */
  const texEmbacado = texturaEmbacado();
  texEmbacado.repeat.set(3, 1);
  const embacado = new THREE.Mesh(
    new THREE.LatheGeometry([new THREE.Vector2(raioExterno(.06) + .006, .06), new THREE.Vector2(raioExterno(1.48) + .006, 1.48)], 64),
    new THREE.MeshBasicMaterial({ map: texEmbacado, transparent: true, blending: THREE.AdditiveBlending, opacity: 0, depthWrite: false, side: THREE.FrontSide, toneMapped: false }));
  embacado.renderOrder = 5;
  grupoCopo.add(embacado);

  /* ----- redemoinho gelado em volta do copo: névoa, filetes de bebida e pedras de gelo ----- */
  // névoa: partículas com tamanho, transparência e giro próprios (shader), somadas à cena
  const N_NEVOA = reduzido ? 0 : (mobile ? 70 : 150);
  const nevPos = new Float32Array(N_NEVOA * 3), nevTam = new Float32Array(N_NEVOA), nevAlfa = new Float32Array(N_NEVOA), nevGiro = new Float32Array(N_NEVOA);
  const nevoa = Array.from({ length: N_NEVOA }, () => ({ vida: Math.random(), ritmo: .12 + Math.random() * .1 }));
  const geoNevoa = new THREE.BufferGeometry();
  geoNevoa.setAttribute('position', new THREE.BufferAttribute(nevPos, 3));
  geoNevoa.setAttribute('aTam', new THREE.BufferAttribute(nevTam, 1));
  geoNevoa.setAttribute('aAlfa', new THREE.BufferAttribute(nevAlfa, 1));
  geoNevoa.setAttribute('aGiro', new THREE.BufferAttribute(nevGiro, 1));
  const matNevoa = new THREE.ShaderMaterial({
    uniforms: { mapa: { value: texturaNevoa() }, cor: { value: new THREE.Color('#dcefff') }, opac: { value: 0 }, escala: { value: 400 } },
    vertexShader: `attribute float aTam; attribute float aAlfa; attribute float aGiro;
      uniform float escala; varying float vAlfa; varying float vGiro;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = aTam * escala / -mv.z;
        vAlfa = aAlfa; vGiro = aGiro;
      }`,
    fragmentShader: `uniform sampler2D mapa; uniform vec3 cor; uniform float opac;
      varying float vAlfa; varying float vGiro;
      void main() {
        vec2 p = gl_PointCoord - 0.5;
        float c = cos(vGiro), s = sin(vGiro);
        p = mat2(c, -s, s, c) * p + 0.5;
        float a = texture2D(mapa, p).r * vAlfa * opac;
        gl_FragColor = vec4(cor, a);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const pontosNevoa = new THREE.Points(geoNevoa, matNevoa);
  pontosNevoa.frustumCulled = false;
  pontosNevoa.renderOrder = 6;
  cena.add(pontosNevoa);
  function nasceNevoa(n) {
    // metade transborda da borda do copo, metade sai do balcão em volta (ar gelado pesado)
    n.ang = Math.random() * Math.PI * 2;
    n.borda = Math.random() < .55;
    n.raio = n.borda ? raioExterno(1.45) + .02 : raioExterno(.1) + .05 + Math.random() * .2;
    n.y = n.borda ? 1.5 + Math.random() * .05 : .03 + Math.random() * .12;
    n.tam = .35 + Math.random() * .55; n.giro = Math.random() * 6.3; n.giroV = (Math.random() - .5) * .6;
    n.semente = Math.random() * 100;
  }
  nevoa.forEach(nasceNevoa);

  // filetes de bebida voando em espiral (tubo de líquido de verdade, afinando nas pontas)
  function criarTubo(material, seg, lados) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((seg + 1) * (lados + 1) * 3), 3));
    const idx = [];
    for (let a = 0; a < seg; a++) for (let l = 0; l < lados; l++) {
      const i0 = a * (lados + 1) + l, i1 = i0 + lados + 1;
      idx.push(i0, i1, i0 + 1, i1, i1 + 1, i0 + 1);
    }
    g.setIndex(idx);
    const m = new THREE.Mesh(g, material);
    m.frustumCulled = false;
    m.userData = { seg, lados };
    return m;
  }
  const tA = new THREE.Vector3(), tB = new THREE.Vector3(), tT = new THREE.Vector3(), tN = new THREE.Vector3(), tBn = new THREE.Vector3(), cima = new THREE.Vector3(0, 1, 0);
  function moldarTubo(tubo, ponto, raio) {
    const { seg, lados } = tubo.userData;
    const pos = tubo.geometry.attributes.position.array;
    for (let a = 0; a <= seg; a++) {
      const u = a / seg;
      ponto(Math.min(u + .004, 1), tB); ponto(Math.max(u - .004, 0), tA);
      tT.subVectors(tB, tA).normalize();
      tN.crossVectors(tT, cima).normalize(); tBn.crossVectors(tN, tT);
      ponto(u, tA);
      const r = raio(u);
      for (let l = 0; l <= lados; l++) {
        const th = l / lados * Math.PI * 2, c = Math.cos(th) * r, sn = Math.sin(th) * r;
        const o = (a * (lados + 1) + l) * 3;
        pos[o] = tA.x + tN.x * c + tBn.x * sn;
        pos[o + 1] = tA.y + tN.y * c + tBn.y * sn;
        pos[o + 2] = tA.z + tN.z * c + tBn.z * sn;
      }
    }
    tubo.geometry.attributes.position.needsUpdate = true;
    tubo.geometry.computeVertexNormals();
  }
  const grupoRedemoinho = new THREE.Group();
  cena.add(grupoRedemoinho);
  const filetes = [
    { cor: COR.jatoWhisky, R: .8, y: 1.0, vel: .85, fase: 0, arco: 3.2, grossura: .065, ondaY: .22 },
    { cor: new THREE.Color('#D9B23A'), R: .95, y: .55, vel: .7, fase: Math.PI, arco: 2.6, grossura: .05, ondaY: .18 },
  ].map(f => {
    f.tubo = criarTubo(materialLiquido(f.cor, .22, { thickness: .12 }), mobile ? 40 : 72, mobile ? 8 : 12);
    grupoRedemoinho.add(f.tubo);
    return f;
  });

  // pedras de gelo moído girando junto: facetadas, transparentes, com película de água
  const geoPedra = (() => {
    const g = new THREE.IcosahedronGeometry(1, 2);
    const p = g.attributes.position, v3 = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v3.fromBufferAttribute(p, i);
      // deformação que depende só da posição: vértices repetidos andam juntos (sem rachar)
      // puxa a esfera para um cubo de cantos gastos (cubo de gelo lascado), com lascas irregulares
      const m = Math.max(Math.abs(v3.x), Math.abs(v3.y), Math.abs(v3.z));
      v3.multiplyScalar(Math.pow(1 / m, .75));
      const k = 1 + .1 * Math.sin(v3.x * 5.1 + v3.y * 3.7) * Math.cos(v3.z * 4.3 - v3.x * 2.2) + .05 * Math.sin(v3.y * 9.7 + v3.z * 7.9);
      p.setXYZ(i, v3.x * k, v3.y * k * .9, v3.z * k * 1.1);
    }
    g.computeVertexNormals();
    return g;
  })();
  const matPedra = new THREE.MeshPhysicalMaterial({
    color: '#ffffff', transmission: 1, thickness: .5, ior: 1.31, roughness: .08, roughnessMap: geada,
    attenuationColor: new THREE.Color('#d8efff'), attenuationDistance: .9,
    clearcoat: 1, clearcoatRoughness: .03, specularIntensity: 1, envMapIntensity: 1.1,
  });
  const N_PEDRAS = reduzido ? 0 : (mobile ? 5 : 8);
  const pedras = Array.from({ length: N_PEDRAS }, (_, i) => {
    const m = new THREE.Mesh(geoPedra, matPedra);
    m.userData = { ang: i / N_PEDRAS * Math.PI * 2 + Math.random() * .4, R: .85 + Math.random() * .3, y: .3 + Math.random() * 1.2,
      vel: .55 + Math.random() * .35, tam: .06 + Math.random() * .035, rx: Math.random() * 3, ry: Math.random() * 3, fase: Math.random() * 6 };
    grupoRedemoinho.add(m);
    return m;
  });

  /* ----- garrafa e lata presas num "pivô" na boca, para virar e despejar ----- */
  const garrafa = new THREE.Group();
  const lata = new THREE.Group();
  for (const [grupo, pivo] of [[pecas.whiskies, garrafa], [pecas.energeticos, lata]]) {
    for (const o of Object.values(grupo)) {
      o.scale.setScalar(ESCALA);
      o.position.y = -o.userData.boca * ESCALA;   // a boca fica exatamente no pivô
      o.visible = false;
      pivo.add(o);
    }
  }
  // tampas: todas as peças da tampa de cada garrafa vão para um grupo centrado nela,
  // para desenroscar no gargalo e depois voar girando como uma peça só
  const capas = {};
  {
    const caixa = new THREE.Box3(), b = new THREE.Box3(), inv = new THREE.Matrix4(), mm = new THREE.Matrix4();
    for (const [id, o] of Object.entries(pecas.whiskies)) {
      const partes = o.userData.tampas || [];
      if (!partes.length) continue;
      o.updateMatrixWorld(true);
      inv.copy(o.matrixWorld).invert();
      caixa.makeEmpty();
      for (const p of partes) {
        p.geometry.computeBoundingBox();
        b.copy(p.geometry.boundingBox).applyMatrix4(mm.multiplyMatrices(inv, p.matrixWorld));
        caixa.union(b);
      }
      const centro = caixa.getCenter(new THREE.Vector3());
      const grupo = new THREE.Group();
      grupo.position.copy(centro);
      o.add(grupo); grupo.updateMatrixWorld(true);
      for (const p of partes) grupo.attach(p);
      const mats = [...new Set(partes.map(p => p.material))];
      mats.forEach(m => { m.transparent = true; });
      capas[id] = { grupo, pai: o, pos: centro, alt: caixa.max.y - caixa.min.y, mats, solta: false,
        p0: new THREE.Vector3(), q0: new THREE.Quaternion(), vel: new THREE.Vector3(), eixo: new THREE.Vector3() };
    }
  }
  const tampas = [];
  cena.add(garrafa, lata);

  // jatos de líquido: caem em parábola (gravidade) e afinam conforme aceleram
  const SEG_J = mobile ? 20 : 30, LADOS_J = mobile ? 7 : 10;
  function criarJato(material) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((SEG_J + 1) * (LADOS_J + 1) * 3), 3));
    const idx = [];
    for (let a = 0; a < SEG_J; a++) for (let l = 0; l < LADOS_J; l++) {
      const i0 = a * (LADOS_J + 1) + l, i1 = i0 + LADOS_J + 1;
      idx.push(i0, i1, i0 + 1, i1, i1 + 1, i0 + 1);
    }
    g.setIndex(idx);
    const m = new THREE.Mesh(g, material);
    m.frustumCulled = false;
    return m;
  }
  const jP = new THREE.Vector3(), jT = new THREE.Vector3(), jN = new THREE.Vector3(), jB = new THREE.Vector3(), jC = new THREE.Vector3();
  const jCima = new THREE.Vector3(0, 1, 0), jLado = new THREE.Vector3(1, 0, 0);
  // filete: sai da boca na direção do gargalo (curva de Bézier) e cai até onde bate;
  // comp < 1 = o filete ainda está descendo (acabou de começar a sair)
  function moldarJato(jato, p0, p1, raio, t, pulso, dir, comp = 1) {
    const pos = jato.geometry.attributes.position.array;
    const queda = Math.max(p0.y - p1.y, .01);
    jC.copy(p0).addScaledVector(dir, p0.distanceTo(p1) * .3);
    if (jC.y < p1.y + .15) jC.y = p1.y + .15;
    for (let a = 0; a <= SEG_J; a++) {
      const u = Math.min(a / SEG_J, comp), iu = 1 - u;
      jP.set(0, 0, 0).addScaledVector(p0, iu * iu).addScaledVector(jC, 2 * u * iu).addScaledVector(p1, u * u);
      jT.subVectors(jC, p0).multiplyScalar(2 * iu).addScaledVector(jB.subVectors(p1, jC), 2 * u).normalize();
      jN.crossVectors(jT, Math.abs(jT.y) > .95 ? jLado : jCima).normalize();
      jB.crossVectors(jT, jN).normalize();
      // continuidade: quanto mais rápido cai, mais fino fica; "glub-glub" ondula o filete
      let r = raio / Math.pow(1 + 5 * queda * u * u, .25);
      r *= 1 + Math.sin(u * 24 - t * 34) * .1 * pulso + Math.sin(u * 61 - t * 52) * .04;
      r *= 1 + .45 * Math.max(0, 1 - u * 7);                 // na boca nasce da largura da abertura
      if (comp < 1) r *= .25 + .75 * Math.min(1, (comp - u) / .07); // ponta arredondada descendo
      for (let l = 0; l <= LADOS_J; l++) {
        const th = l / LADOS_J * Math.PI * 2, c = Math.cos(th) * r, sn = Math.sin(th) * r;
        const o = (a * (LADOS_J + 1) + l) * 3;
        pos[o] = jP.x + jN.x * c + jB.x * sn;
        pos[o + 1] = jP.y + jN.y * c + jB.y * sn;
        pos[o + 2] = jP.z + jN.z * c + jB.z * sn;
      }
    }
    jato.geometry.attributes.position.needsUpdate = true;
    jato.geometry.computeVertexNormals();
  }
  const jatoW = criarJato(materialLiquido(COR.whisky, .12, { thickness: .08 }));
  const jatoE = criarJato(materialLiquido(COR.jatoEnergia, .25, { thickness: .08 }));
  cena.add(jatoW, jatoE);

  /* ----- troca de marca: mostra só a garrafa/lata escolhida ----- */
  const escolha = {};
  function escolherMarca(tipo, id) {
    const grupo = tipo === 'whisky' ? pecas.whiskies : pecas.energeticos;
    if (!grupo[id]) return;
    for (const [k, o] of Object.entries(grupo)) o.visible = k === id;
    escolha[tipo] = id;
    if (tipo === 'energetico') {
      jatoE.material.attenuationColor.set(COR_JATO_ENERGIA[id]);
    }
  }
  escolherMarca('whisky', 'jack');
  escolherMarca('energetico', 'redbull');

  /* ----- respingos: gotinhas de verdade (esferas brilhantes esticadas pela velocidade) ----- */
  const N_RESP = mobile ? 160 : 300;
  const respPos = new Float32Array(N_RESP * 3).fill(-100);
  const respVel = new Float32Array(N_RESP * 3);
  const respVida = new Float32Array(N_RESP);
  const respTam = new Float32Array(N_RESP);
  let proxResp = 0;
  const respingos = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8),
    new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: .04, clearcoat: 1, specularIntensity: 1, envMapIntensity: 1.8 }), N_RESP);
  respingos.frustumCulled = false;
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < N_RESP; i++) { respingos.setMatrixAt(i, zero); respingos.setColorAt(i, COR.whisky); }
  cena.add(respingos);
  function respingo(x, y, z, qtd, cor, forca = 1, tam = 1) {
    for (let k = 0; k < qtd; k++) {
      const i = proxResp; proxResp = (proxResp + 1) % N_RESP;
      respPos.set([x + (Math.random() - .5) * .04, y, z + (Math.random() - .5) * .04], i * 3);
      const a = Math.random() * Math.PI * 2, v = (.2 + Math.random() * .7) * forca;
      respVel.set([Math.cos(a) * v * .6, (.6 + Math.random() * 1.3) * forca, Math.sin(a) * v * .6], i * 3);
      respTam[i] = (.004 + Math.random() ** 2 * .012) * tam;
      respingos.setColorAt(i, cor);
      respVida[i] = 1;
    }
    respingos.instanceColor.needsUpdate = true;
  }
  function gota(p, vel, cor, tam = 1) {
    const i = proxResp; proxResp = (proxResp + 1) % N_RESP;
    respPos.set([p.x, p.y, p.z], i * 3);
    respVel.set([vel.x, vel.y, vel.z], i * 3);
    respTam[i] = (.006 + Math.random() * .008) * tam;
    respingos.setColorAt(i, cor);
    respingos.instanceColor.needsUpdate = true;
    respVida[i] = 1;
  }

  /* ----- fundo: luzes de bar desfocadas (bokeh), bem discretas ----- */
  const N_BOKEH = reduzido ? 0 : 30;
  const bokehPos = new Float32Array(N_BOKEH * 3);
  for (let i = 0; i < N_BOKEH; i++) bokehPos.set([(Math.random() - .5) * 14, Math.random() * 7 - 2, -3 - Math.random() * 5], i * 3);
  const geoBokeh = new THREE.BufferGeometry();
  geoBokeh.setAttribute('position', new THREE.BufferAttribute(bokehPos, 3));
  const bokeh = new THREE.Points(geoBokeh, new THREE.PointsMaterial({ map: bolinha(), size: .7, color: '#ffc97a', transparent: true, opacity: .07, depthWrite: false, blending: THREE.AdditiveBlending }));
  cena.add(bokeh);

  /* ----- estado que o scroll anima ----- */
  const estado = { tampa: 0, nivel: 0, mistura: 0, gelado: 0, fluxoWhisky: 0, fluxoEnergia: 0, bolhas: 0, suor: 0, orbita: 0, ativo: true };

  /* ----- enquadramento: no celular a câmera se afasta, e a garrafa pode sair pela borda ----- */
  let distancia = 7;
  const mouse = { x: 0, y: 0, ax: 0, ay: 0 };
  function redimensionar() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const meiaLargura = camera.aspect < 1 ? 1.25 : 3.1;
    distancia = Math.max(2.3 / t, meiaLargura / (t * camera.aspect));
    matNevoa.uniforms.escala.value = h * renderer.getPixelRatio() / (2 * t);
  }
  redimensionar();
  addEventListener('resize', redimensionar);
  addEventListener('pointermove', e => { mouse.x = e.clientX / innerWidth - .5; mouse.y = e.clientY / innerHeight - .5; });

  /* ----- "tsss": espirro de gás quando a lata abre ----- */
  const v = new THREE.Vector3();
  function estouro() {
    lata.getWorldPosition(v);
    respingo(v.x, v.y + .02, v.z, 30, new THREE.Color('#e9e2c4'), .45, .5);
  }

  /* ----- laço de animação ----- */
  const relogio = new THREE.Timer();
  const corAtual = new THREE.Color();
  const tmpCor = new THREE.Color();
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), w = new THREE.Vector3();
  const eixoY = new THREE.Vector3(0, 1, 0), pFita = new THREE.Vector3(), pFim = new THREE.Vector3(), dirV = new THREE.Vector3(), vGota = new THREE.Vector3();

  // tampa: desenrosca (gira e sobe a rosca) e depois sai voando girando, com gravidade.
  // tudo depende só de estado.tampa (0..1), então o scroll para trás devolve a tampa ao lugar
  const qGiro = new THREE.Quaternion(), qTmp = new THREE.Quaternion(), eixoG = new THREE.Vector3();
  function atualizarTampas() {
    for (const [id, c] of Object.entries(capas)) {
      const k = id === escolha.whisky ? estado.tampa : 0, g = c.grupo;
      if (k <= .3) {
        if (c.solta) { c.pai.add(g); g.scale.set(1, 1, 1); c.solta = false; }
        const u = k / .3;
        g.position.copy(c.pos); g.position.y += u * c.alt * .5;
        g.quaternion.setFromAxisAngle(eixoY, -u * Math.PI * 3);
        c.mats.forEach(m => { m.opacity = 1; });
        continue;
      }
      if (!c.solta) {
        g.position.copy(c.pos); g.position.y += c.alt * .5;
        g.quaternion.setFromAxisAngle(eixoY, -Math.PI * 3);
        g.updateMatrixWorld(true);
        cena.attach(g);
        c.p0.copy(g.position); c.q0.copy(g.quaternion);
        c.pai.getWorldQuaternion(qTmp); eixoG.set(0, 1, 0).applyQuaternion(qTmp);
        c.vel.copy(eixoG).multiplyScalar(1.5).add(pFita.set(-2.1, 2.6, .7));
        c.eixo.set(.4, .2, .9).normalize();
        c.solta = true;
      }
      const tau = (k - .3) / .7 * 1.3;                   // segundos de voo
      g.position.copy(c.p0).addScaledVector(c.vel, tau);
      g.position.y -= .5 * 12 * tau * tau;
      qGiro.setFromAxisAngle(c.eixo, tau * 12);
      g.quaternion.copy(c.q0).premultiply(qGiro);
      const some = 1 - THREE.MathUtils.smoothstep(tau, .8, 1.25);
      c.mats.forEach(m => { m.opacity = some; });
      g.visible = some > .01;
    }
  }

  function quadro() {
    requestAnimationFrame(quadro);
    if (!estado.ativo) return;
    relogio.update();
    const dt = Math.min(relogio.getDelta(), .05);
    const t = relogio.getElapsed();

    // líquido
    if (Math.abs(estado.nivel - nivelDesenhado) > .001) refazLiquido(estado.nivel);
    liquido.visible = estado.nivel > .01;
    corAtual.copy(COR.whisky).lerp(COR.misto, estado.mistura).lerp(COR.gelado, estado.gelado * .45);
    matLiquido.attenuationColor.copy(corAtual);
    // whisky puro é denso; com energético e gelo a bebida fica clara e deixa ver o gelo
    matLiquido.attenuationDistance = .75 + estado.mistura * .5 + estado.gelado * .5;   // whisky âmbar contra a luz, não preto
    matLiquido.color.set('#ffffff').lerp(corAtual, .1);
    matLiquido.emissive.set('#000000');          // bebida não brilha sozinha: a cor vem da luz atravessando
    const agitacao = Math.max(estado.fluxoWhisky, estado.fluxoEnergia);
    const sup = alturaDoNivel(estado.nivel);

    // garrafa e lata que já saíram de cena não aparecem na órbita final da câmera
    garrafa.visible = Math.abs(garrafa.position.x) < 8;
    lata.visible = Math.abs(lata.position.x) < 8;

    // copo gira devagar
    if (!reduzido) grupoCopo.rotation.y += dt * .07;   // vitrine girando bem devagar

    // jatos: parábola da boca até onde bate (no gelo, se ele estiver embaixo, ou na bebida)
    let jatoAtivo = 0;
    gelo.getWorldPosition(w);
    const topoGelo = gelo.visible ? w.y + MEIA_ALTURA_GELO : -9;
    for (const [jato, pivo, fluxo, cor, glub, rBoca] of [[jatoW, garrafa, estado.fluxoWhisky, COR.jatoWhisky, 1, .11], [jatoE, lata, estado.fluxoEnergia, jatoE.material.attenuationColor, .35, .17]]) {
      const ud = jato.userData;
      // boca: o líquido sai pela beirada de baixo da abertura, na direção do gargalo
      pivo.getWorldPosition(v);
      pivo.getWorldQuaternion(q);
      dirV.set(0, 1, 0).applyQuaternion(q);
      pFita.set(0, -1, 0).addScaledVector(dirV, dirV.y);          // "para baixo" perpendicular ao gargalo
      if (pFita.lengthSq() > 1e-4) pFita.normalize();
      v.addScaledVector(pFita, rBoca).addScaledVector(dirV, .015);
      jato.visible = fluxo > .01;
      if (!jato.visible) {
        if (ud.on) { ud.on = false; ud.fim = t; }
        // a garrafa ainda pinga um pouquinho depois de voltar
        if (ud.fim !== undefined && t - ud.fim < 1.1 && dirV.y < .3 && Math.random() < dt * 6)
          gota(v, vGota.copy(dirV).multiplyScalar(.15).setY(-.2), cor, .9);
        continue;
      }
      if (!ud.on) { ud.on = true; ud.ini = t; }
      const comp = Math.min(1, (t - ud.ini) / .32);
      const fim = pFim.set(v.x * .3, sup, v.z * .3);
      const noGelo = Math.abs(fim.x - w.x) < .2 && Math.abs(fim.z - w.z) < .2 && topoGelo > sup;
      if (noGelo) fim.y = topoGelo;
      // glub-glub: a vazão pulsa como garrafa de verdade
      const pulso = 1 + Math.sin(t * 13) * .25 * glub;
      moldarJato(jato, v, fim, .034 * Math.sqrt(fluxo) * pulso, t, glub, dirV, comp);
      if (comp >= 1 && Math.random() < fluxo * .9) respingo(fim.x, fim.y, fim.z, noGelo ? 3 : 1, tmpCor.copy(cor), noGelo ? .9 : .5);
      // vazão fraca (começo e fim): gotas escapam pela beirada
      if (fluxo < .4 && Math.random() < dt * 8) gota(v, vGota.copy(dirV).multiplyScalar(.25).setY(-.3), cor, .8);
      jatoAtivo = Math.max(jatoAtivo, fluxo * comp);
      ondaLocal.copy(fim); grupoCopo.worldToLocal(ondaLocal);
    }
    atualizarTampas();
    if (liquido.visible) ondular(t, jatoAtivo, estado.bolhas);

    // gelo: cai com gravidade no copo vazio, bate no fundo (o copo balança), e boia quando a bebida sobe
    {
      const d = gelo.userData;
      gelo.visible = d.q > .001;
      let balanco = 0;
      if (gelo.visible) {
        const apoiado = FUNDO + MEIA_ALTURA_GELO + .01;
        const boiando = liquido.visible ? sup + MEIA_ALTURA_GELO - MEIA_ALTURA_GELO * 2 * .88 : 0; // ~88% afundado
        const alvo = Math.max(apoiado, boiando);
        d.y = d.y === undefined ? alvo : d.y + (alvo - d.y) * Math.min(1, dt * 3);
        if (d.q >= .999 && d.pouso < 0) {
          d.pouso = t;
          // "toc": lasquinhas de gelo e gotas de água pulam do fundo
          if (!reduzido && d.y < FUNDO + MEIA_ALTURA_GELO + .05) respingo(gelo.position.x, FUNDO + .06, gelo.position.z, 16, tmpCor.set('#eef6ff'), .55, .7);
        }
        if (d.q < .999) d.pouso = -1;
        const dtp = d.pouso >= 0 ? t - d.pouso : 9;
        const quique = Math.exp(-dtp * 8) * Math.abs(Math.sin(dtp * 20)) * .03;   // assenta com um "toc"
        balanco = Math.exp(-dtp * 3.2) * Math.sin(dtp * 13) * .085;   // o copo de plástico leve balança com a pancada
        const boia = boiando > apoiado ? Math.sin(t * 1.4) * .006 : 0;
        gelo.position.set(.03, 3.8 + (d.y - 3.8) * d.q + quique + boia, -.02);
        gelo.rotation.set(.04 + (1 - d.q) * .35, .6 + (1 - d.q) * .8, .06 + balanco * 2);
      }
      grupoCopo.rotation.z = balanco;
      grupoCopo.rotation.x = balanco * .45;
      grupoCopo.position.y = Math.abs(balanco) * .3;          // inclina apoiado na borda do fundo
      // o plástico fino amassa e volta na hora da pancada
      const dtpc = gelo.visible && gelo.userData.pouso >= 0 ? t - gelo.userData.pouso : 9;
      const amassa = Math.exp(-dtpc * 16) * Math.sin(dtpc * 34) * .035;
      grupoCopo.scale.set(1 + amassa * .5, 1 - amassa, 1 + amassa * .5);
    }

    // bolhas de gás: só com energético, só dentro da bebida
    bolhas.visible = estado.bolhas > .01 && liquido.visible;
    if (bolhas.visible) {
      const gx = gelo.position.x, gy = gelo.position.y, gz = gelo.position.z;
      for (let i = 0; i < N_BOLHAS; i++) {
        const b = bolha[i], p = pontos[b.k];
        if (b.y > sup - .012 || b.y < -1) {
          if ((b.atraso -= dt) > 0) { m4.copy(zero); bolhas.setMatrixAt(i, m4); continue; }
          b.atraso = Math.random() * .6 / estado.bolhas;
          if (p.gelo) {
            b.x = gx + Math.cos(p.a) * .2; b.z = gz + Math.sin(p.a) * .2; b.y = gy + p.y;
          } else if (p.yRel !== undefined) {
            const yy = FUNDO + p.yRel * (sup - FUNDO), r = raioInterno(yy) * p.r;
            b.x = Math.cos(p.a) * r; b.z = Math.sin(p.a) * r; b.y = yy;
          } else {
            const r = raioInterno(FUNDO) * p.r;
            b.x = Math.cos(p.a) * r; b.z = Math.sin(p.a) * r; b.y = p.y;
          }
          b.v = .03;
          if (b.y > sup - .012) { b.y = -9; bolhas.setMatrixAt(i, zero); continue; }
        }
        b.v = Math.min(b.v + dt * .9, .45);       // acelera subindo
        b.y += b.v * dt;
        b.x += Math.sin(t * 11 + i) * .0004;
        const tam = (.0025 + Math.min(b.v, .45) * .009) * (.7 + (i % 3) * .2);
        w.set(b.x, b.y, b.z); s.setScalar(tam); q.identity();
        m4.compose(w, q, s);
        bolhas.setMatrixAt(i, m4);
      }
      bolhas.instanceMatrix.needsUpdate = true;
    }
    matParede.opacity = estado.bolhas * .3;
    espuma.material.opacity = estado.bolhas * .35 * (liquido.visible ? 1 : 0);
    paredeBolhas.visible = liquido.visible;
    texBolhas.offset.y -= dt * .015 * estado.bolhas;

    // suor do copo
    gotas.visible = estado.suor > .01;
    if (gotas.visible) {
      gotasBase.forEach((g, i) => {
        const esc = Math.min(1, estado.suor * 1.6 - (i % 7) * .08) * g.s;
        s.setScalar(Math.max(esc, 0));
        w.copy(g.p); w.y -= ((t * .02 * g.s + i * .13) % 1) * .1 * estado.suor; // escorrendo bem devagar
        q.setFromAxisAngle(eixoY, -g.a);   // achatada contra a parede
        m4.compose(w, q, s);
        gotas.setMatrixAt(i, m4);
      });
      gotas.instanceMatrix.needsUpdate = true;
    }

    // copo embaçado: aparece com o gelo; base leve mesmo parado, pra "parecer gelado"
    const frio = Math.max(estado.suor, estado.gelado, .25);
    embacado.material.opacity = frio * .1;
    texEmbacado.offset.y = -t * .004;

    // redemoinho: some enquanto alguém despeja, volta no fim (e com o copo vazio no começo)
    const fluxoAgora = Math.max(estado.fluxoWhisky, estado.fluxoEnergia);
    const alvoRede = reduzido ? 0 : (1 - Math.min(1, fluxoAgora * 3)) * (estado.nivel > .05 && estado.gelado < .5 ? .55 : 1);
    rede += (alvoRede - rede) * Math.min(1, dt * 2.5);
    grupoCopo.getWorldPosition(pFita);
    grupoRedemoinho.position.copy(pFita);

    // névoa: transborda pela borda, desce rente ao copo girando e se abre no balcão
    matNevoa.uniforms.opac.value = .38 * Math.max(frio, .5) * (.35 + rede * .65);
    const angCam = Math.atan2(camera.position.z - pFita.z, camera.position.x - pFita.x);
    for (let i = 0; i < N_NEVOA; i++) {
      const n = nevoa[i];
      n.vida += dt * n.ritmo;
      if (n.vida >= 1) { n.vida = 0; nasceNevoa(n); }
      const v01 = n.vida;
      const giro = .55 + .35 / Math.max(n.raio, .3);                          // gira mais rápido perto do copo
      n.ang += dt * giro * (.4 + rede * .6);
      if (n.borda && n.y > .1) { n.y -= dt * (.16 + v01 * .1); n.raio = raioExterno(Math.max(n.y, .05)) + .03 + v01 * .25; }
      else { n.y = Math.max(.02, n.y + Math.sin(t * .7 + n.semente) * dt * .02); n.raio += dt * (.07 + v01 * .1); }
      const turb = Math.sin(t * 1.3 + n.semente) * .04;
      nevPos[i * 3] = pFita.x + Math.cos(n.ang) * (n.raio + turb);
      nevPos[i * 3 + 1] = pFita.y + n.y + Math.cos(t * 1.1 + n.semente) * .02;
      nevPos[i * 3 + 2] = pFita.z + Math.sin(n.ang) * (n.raio + turb);
      nevTam[i] = n.tam * (.6 + v01 * 1.3);
      // na silhueta do copo (na frente ou atrás dele, visto da câmera) a névoa quase some: o copo fica nítido
      const lateral = Math.abs(Math.sin(n.ang - angCam)) * n.raio;
      const naSilhueta = 1 - THREE.MathUtils.smoothstep(lateral, raioExterno(1.5) - .02, raioExterno(1.5) + .22);
      const naAltura = n.y > .05 && n.y < 1.6 ? 1 : .35;
      nevAlfa[i] = Math.sin(Math.PI * v01) ** 1.5 * (1 - .9 * naSilhueta * naAltura);
      n.giro += n.giroV * dt; nevGiro[i] = n.giro;
    }
    if (N_NEVOA) {
      geoNevoa.attributes.position.needsUpdate = geoNevoa.attributes.aTam.needsUpdate = true;
      geoNevoa.attributes.aAlfa.needsUpdate = geoNevoa.attributes.aGiro.needsUpdate = true;
    }

    // filetes de bebida: a cabeça corre na frente, o rabo afina e solta gotas
    for (const f of filetes) {
      f.tubo.visible = rede > .02;
      if (!f.tubo.visible) continue;
      const cabeca = t * f.vel + f.fase;
      const ponto = (u, out) => {
        const th = cabeca - u * f.arco;
        const R = f.R + Math.sin(th * 2 + t * .6) * .05;
        return out.set(Math.cos(th) * R, f.y + Math.sin(th * 1.3 + t * .5) * f.ondaY - u * .08, Math.sin(th) * R);
      };
      moldarTubo(f.tubo, ponto, u => f.grossura * rede * Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.15)), .55)
        * (1 + .22 * Math.sin(u * 22 - t * 9) + .1 * Math.sin(u * 47 + t * 5)));
      if (Math.random() < dt * 9 * rede) {
        ponto(.85 + Math.random() * .1, tA).add(pFita);
        ponto(.84, tB).add(pFita);
        tT.subVectors(tA, tB).normalize().multiplyScalar(-f.vel * f.R);
        gota(tA, tT, f.cor, .7 + Math.random() * .8);
      }
    }

    // pedras de gelo: orbitam junto, rolando, e pingam água derretida
    for (const m of pedras) {
      const d = m.userData;
      d.ang += dt * d.vel * (.3 + rede * .7);
      d.rx += dt * (.6 + d.vel); d.ry += dt * .8;
      const R = d.R + Math.sin(t * .4 + d.fase) * .1;
      m.position.set(Math.cos(d.ang) * R, d.y + Math.sin(t * .9 + d.fase) * .1, Math.sin(d.ang) * R);
      m.rotation.set(d.rx, d.ry, d.fase);
      m.scale.setScalar(d.tam * Math.min(1, rede * 1.4));
      m.visible = rede > .03;
      if (m.visible && Math.random() < dt * 1.2) {
        tA.copy(m.position).add(pFita); tA.y -= d.tam * .8;
        tT.set(-Math.sin(d.ang) * d.vel * R, -.2, Math.cos(d.ang) * d.vel * R);
        gota(tA, tT, AGUA, .5);
      }
    }

    // respingos: gravidade, esticam na direção do movimento e somem ao cair na bebida ou no balcão
    for (let i = 0; i < N_RESP; i++) {
      if (respVida[i] <= 0) continue;
      respVida[i] -= dt * 1.2;
      respVel[i * 3 + 1] -= 9.8 * dt;
      respPos[i * 3] += respVel[i * 3] * dt;
      respPos[i * 3 + 1] += respVel[i * 3 + 1] * dt;
      respPos[i * 3 + 2] += respVel[i * 3 + 2] * dt;
      const x = respPos[i * 3], y = respPos[i * 3 + 1], z = respPos[i * 3 + 2];
      const dentro = Math.hypot(x, z) < raioInterno(Math.max(y, FUNDO));
      if ((dentro && y < sup && respVel[i * 3 + 1] < 0) || y < 0) respVida[i] = 0;
      if (respVida[i] <= 0) { respingos.setMatrixAt(i, zero); continue; }
      dirV.set(respVel[i * 3], respVel[i * 3 + 1], respVel[i * 3 + 2]);
      const vel = dirV.length();
      q.setFromUnitVectors(eixoY, dirV.normalize());
      const r = respTam[i] * Math.min(1, respVida[i] * 4);
      s.set(r, r * (1 + vel * .35), r);
      w.set(x, y, z);
      m4.compose(w, q, s);
      respingos.setMatrixAt(i, m4);
    }
    respingos.instanceMatrix.needsUpdate = true;

    bokeh.material.opacity = .06 + Math.sin(t * .8) * .02;

    // câmera: órbita final + leve paralaxe do mouse
    mouse.ax += (mouse.x - mouse.ax) * .05; mouse.ay += (mouse.y - mouse.ay) * .05;
    const a = estado.orbita * .9 + mouse.ax * .25;
    const d = distancia * (1 - estado.orbita * .12);
    camera.position.set(Math.sin(a) * d, 1.3 + estado.orbita * .5 - mouse.ay * .4, Math.cos(a) * d);
    camera.lookAt(0, 1.3, 0);

    if (mobile) recolorirLiquidos();
    renderer.render(cena, camera);
    qualidadeAuto(dt);
  }

  /* ----- qualidade automática: se o aparelho não segura ~45 quadros/s, baixa a resolução do 3D
     (de pouco em pouco, até 0,75x; só desce, para não ficar trocando). Celular fraco fica liso; PC e celular bom não perdem nada ----- */
  let somaDt = 0, nQuadros = 0, folgaQ = 1.5;
  const prMin = .75;
  function qualidadeAuto(dt) {
    if (dt <= 0) return;
    somaDt += dt; nQuadros++;
    if (somaDt < 1.5) return; // avalia a cada 1,5 s
    const fps = nQuadros / somaDt; somaDt = 0; nQuadros = 0;
    if (folgaQ > 0) { folgaQ -= 1.5; return; } // ignora o comecinho (carregando)
    const pr = renderer.getPixelRatio();
    let novo = pr;
    if (fps < 45 && pr > prMin) novo = Math.max(prMin, pr - .25);
    if (novo !== pr) { renderer.setPixelRatio(novo); redimensionar(); }
  }
  refazLiquido(0);
  // celular: sem refração (a passada extra de transmissão desenha a cena 2x por quadro e afoga a GPU)
  if (mobile) cena.traverse(o => { if (o.isMesh) (Array.isArray(o.material) ? o.material : [o.material]).forEach(materialLeve); });
  prepararGPU(renderer, cena, camera);
  quadro();

  return { estado, garrafa, lata, tampas, gelos, estouro, redimensionar, escolherMarca, escolha };
}

/* =========================================================
   copaoPronto(copo) -> o mesmo copão do hero, já montado (cheio, gelado, com gás)
   Usado na geladeira e no "Monte seu copão". Unidades do hero (1 = 10 cm):
   quem usa escala o grupo por 0,1 para ficar em metros.
   ========================================================= */
function copaoPronto(copoGLB, { mobile = false } = {}) {
  const g = new THREE.Group();
  const copo = copoGLB.clone(); copo.position.set(0, 0, 0); copo.scale.setScalar(ESCALA); copo.renderOrder = 3;
  g.add(copo);
  const borda = new THREE.Mesh(new THREE.TorusGeometry(.468, .016, 12, 72).rotateX(Math.PI / 2).translate(0, 1.535, 0),
    new THREE.MeshPhysicalMaterial({ color: '#ffffff', transparent: true, opacity: .9, roughness: .04, clearcoat: 1, envMapIntensity: 2.6, depthWrite: false }));
  borda.renderOrder = 4; g.add(borda);

  // bebida (mesma receita de cor do fim da animação do hero)
  const mat = materialLiquido(COR.whisky, 1.75, { side: THREE.DoubleSide, thickness: .3 });
  const liq = new THREE.Mesh(new THREE.BufferGeometry(), mat); liq.renderOrder = 2; g.add(liq);
  const texBolhas = texturaBolhas();
  const matParede = new THREE.MeshBasicMaterial({ map: texBolhas, transparent: true, blending: THREE.AdditiveBlending, opacity: .3, depthWrite: false, toneMapped: false });
  const parede = new THREE.Mesh(new THREE.BufferGeometry(), matParede); parede.renderOrder = 2.5; g.add(parede);
  const espuma = new THREE.Mesh(new THREE.RingGeometry(.9, 1, 64).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#fff4d2', transparent: true, opacity: .35, depthWrite: false, toneMapped: false }));
  espuma.renderOrder = 2.6; g.add(espuma);
  const ANEIS = 10;
  let sup = 0, raioSup = 1, nivel = -1;
  function refazer(n) {
    const h = alturaDoNivel(n), R = raioInterno(h);
    const pts = [new THREE.Vector2(0, FUNDO), new THREE.Vector2(raioInterno(FUNDO), FUNDO), new THREE.Vector2(R, h)];
    for (let k = 1; k <= ANEIS; k++) pts.push(new THREE.Vector2(R * (1 - k / ANEIS), h));
    liq.geometry.dispose(); liq.geometry = new THREE.LatheGeometry(pts, 48);
    parede.geometry.dispose();
    parede.geometry = new THREE.LatheGeometry([new THREE.Vector2(raioInterno(FUNDO) - .004, FUNDO + .01), new THREE.Vector2(R - .004, h - .01)], 40);
    texBolhas.repeat.set(14, h * 6.5);
    espuma.position.y = h + .003; espuma.scale.setScalar(R - .002);
    sup = h; raioSup = R; nivel = n;
  }

  // o barrão de gelo de sabor boiando
  const geada = texturaGeada();
  const gelo = new THREE.Mesh(new RoundedBoxGeometry(.38, MEIA_ALTURA_GELO * 2, .38, 4, .06),
    new THREE.MeshPhysicalMaterial({ color: COR_GELO, roughness: .5, roughnessMap: geada, bumpMap: geada, bumpScale: .35,
      clearcoat: .55, clearcoatRoughness: .12, specularIntensity: .7, envMapIntensity: .9 }));
  gelo.renderOrder = 1; gelo.rotation.set(.04, .6, .06); g.add(gelo);

  // suor do copo e copo embaçado
  const N_GOTAS = mobile ? 70 : 140;
  const gotas = new THREE.InstancedMesh(new THREE.SphereGeometry(.009, 10, 8).scale(1, 1.35, .45),
    new THREE.MeshPhysicalMaterial({ color: '#ffffff', transmission: 1, thickness: .03, ior: 1.33, roughness: 0, envMapIntensity: 1.2 }), N_GOTAS);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), w = new THREE.Vector3(), eixoY = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < N_GOTAS; i++) {
    const y = .18 + Math.random() * 1.2, a = Math.random() * Math.PI * 2, r = raioExterno(y) + .006;
    q.setFromAxisAngle(eixoY, -a); s.setScalar(.35 + Math.random() ** 2 * 1.3);
    gotas.setMatrixAt(i, m4.compose(w.set(Math.cos(a) * r, y, Math.sin(a) * r), q, s));
  }
  g.add(gotas);
  const texEmbacado = texturaEmbacado(); texEmbacado.repeat.set(3, 1);
  const embacado = new THREE.Mesh(new THREE.LatheGeometry([new THREE.Vector2(raioExterno(.06) + .006, .06), new THREE.Vector2(raioExterno(1.48) + .006, 1.48)], 48),
    new THREE.MeshBasicMaterial({ map: texEmbacado, transparent: true, blending: THREE.AdditiveBlending, opacity: .1, depthWrite: false, toneMapped: false }));
  embacado.renderOrder = 5; g.add(embacado);

  // bolhas de gás subindo
  const N_BOLHAS = mobile ? 50 : 110;
  const bolhas = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6),
    new THREE.MeshPhysicalMaterial({ color: '#fffaf0', roughness: .08, clearcoat: 1, envMapIntensity: 2.4 }), N_BOLHAS);
  bolhas.frustumCulled = false; g.add(bolhas);
  const bolha = Array.from({ length: N_BOLHAS }, () => ({ y: -9, v: 0, x: 0, z: 0, atraso: Math.random() * 2, a: Math.random() * 6.28, r: Math.random() }));

  const cor = new THREE.Color(), alvoCor = new THREE.Color(COR.whisky).lerp(COR.misto, 1).lerp(COR.gelado, .45);
  const est = { nivel: .92, alvo: .92 };
  refazer(est.nivel);
  let t = 0;
  return {
    grupo: g,
    // escolhas do "Monte seu copão": cor da base e do energético, sabor do gelo e quanto enche
    definir({ corBase, corEnergia, corGelo, nivel: n }) {
      alvoCor.set(corBase || corEnergia).lerp(cor.set(corEnergia), corBase ? .45 : 0).lerp(COR.gelado, corBase ? .2 : 0);
      est.alvo = n;
      gelo.material.color.set(corGelo);
    },
    animar(dt) {
      t += dt;
      mat.attenuationColor.lerp(alvoCor, 1 - Math.exp(-dt * 4));
      mat.color.set('#ffffff').lerp(mat.attenuationColor, .1);
      est.nivel += (est.alvo - est.nivel) * (1 - Math.exp(-dt * 4));
      if (Math.abs(est.nivel - nivel) > .002) refazer(est.nivel);
      // superfície tremendo com o gás (menisco grudado na parede)
      const pos = liq.geometry.attributes.position, arr = pos.array, nPts = ANEIS + 3;
      for (let i = 0; i < pos.count; i++) {
        if (i % nPts < 2) continue;
        const x = arr[i * 3], z = arr[i * 3 + 2], rc = Math.hypot(x, z) / raioSup, b = 1 - rc ** 6;
        arr[i * 3 + 1] = sup + (1 - b) * .006 + .0025 * Math.sin(x * 70 + t * 9) * Math.sin(z * 64 - t * 7) * b;
      }
      pos.needsUpdate = true; liq.geometry.computeVertexNormals();
      // gelo boiando ~88% afundado
      const alvoY = Math.max(FUNDO + MEIA_ALTURA_GELO + .01, sup + MEIA_ALTURA_GELO - MEIA_ALTURA_GELO * 2 * .88);
      gelo.position.set(.03, alvoY + Math.sin(t * 1.4) * .006, -.02);
      texBolhas.offset.y -= dt * .015; texEmbacado.offset.y = -t * .004;
      for (let i = 0; i < N_BOLHAS; i++) {
        const b = bolha[i];
        if (b.y > sup - .012 || b.y < -1) {
          if ((b.atraso -= dt) > 0) { bolhas.setMatrixAt(i, m4.makeScale(0, 0, 0)); continue; }
          b.atraso = Math.random() * .6;
          const r = raioInterno(FUNDO) * b.r * .9;
          b.x = Math.cos(b.a) * r; b.z = Math.sin(b.a) * r; b.y = FUNDO + .01; b.v = .03;
        }
        b.v = Math.min(b.v + dt * .9, .45); b.y += b.v * dt;
        q.identity(); s.setScalar((.0025 + b.v * .009) * (.7 + (i % 3) * .2));
        bolhas.setMatrixAt(i, m4.compose(w.set(b.x + Math.sin(t * 11 + i) * .004, b.y, b.z), q, s));
      }
      bolhas.instanceMatrix.needsUpdate = true;
    },
  };
}

// usados também pela vitrine 3D (geladeira e "Monte seu copão")
export { carregarPecas, estudioDeFoto, materialLiquido, vidroGarrafa, copaoPronto };
