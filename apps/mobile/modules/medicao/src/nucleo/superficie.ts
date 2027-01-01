import type { Parametros } from './parametros';
import type { MapaProfundidade, Ponto3D, Pose } from './tipos';
import { escalar, frenteDoRosto, produtoEscalar, produtoVetorial, subtrair, unitario } from './vetores';

/**
 * Medidas tiradas do mapa de profundidade do TrueDepth, em vez dos olhos que o
 * ARKit estima com um rosto genérico.
 */

/**
 * Onde a pele é amostrada em volta de cada pupila, em mm no plano do rosto.
 *
 * São as pálpebras, logo fora da abertura do olho: elas se apoiam no globo
 * ocular, então a distância delas à pupila varia pouco entre pessoas (~1 mm; na
 * testa, na bochecha e no osso em volta do olho varia de 2 a 3,5 mm). O olho em
 * si fica de fora porque o infravermelho não mede bem a córnea.
 */
const PALPEBRA = { lateral: 10, inicio: 7, fim: 12 };
const PONTOS_MINIMOS = 25;

/**
 * Trecho do nariz em que os óculos (e o pupilômetro) se apoiam, em mm abaixo da
 * linha das pupilas, e quanto abaixo da crista ficam os flancos comparados.
 */
const APOIO = { inicio: 2, fim: 12, passo: 1, meiaLargura: 20 };
const DESCIDAS_DA_CRISTA = [4, 5, 6, 7];
const FATIAS_MINIMAS = 4;

/**
 * Distância do plano da câmera ao centro de rotação de um olho, em mm, pela pele
 * das pálpebras. `reta` é a direção da câmera à pupila com z = 1; como o cliente
 * olha para a câmera, o centro de rotação está na mesma reta.
 *
 * A região amostrada acompanha o centro de rotação, e não a pupila: com a cabeça
 * virada, a pupila anda na abertura do olho e as pálpebras não.
 */
export function profundidadeDoOlho(
  mapa: MapaProfundidade,
  reta: Ponto3D,
  pose: Pose,
  parametros: Pick<Parametros, 'palpebraAFrenteDaPupilaMm' | 'pupilaAoCentroRotacaoMm'>,
  /** Só para o diagnóstico: a estimativa de cada ponto, separada por pálpebra. */
  detalhar?: (porPalpebra: { cima: number[]; baixo: number[] }) => void,
): number | null {
  const { palpebraAFrenteDaPupilaMm, pupilaAoCentroRotacaoMm: raioRotacao } = parametros;
  const frente = frenteDoRosto(pose);
  const rolagem = (pose.rolagem * Math.PI) / 180;
  const inclinada = { x: Math.cos(rolagem), y: Math.sin(rolagem), z: 0 };
  const lateral = unitario(subtrair(inclinada, escalar(frente, produtoEscalar(inclinada, frente))));
  const baixo = produtoVetorial(lateral, frente);

  // A distância inicial só serve para saber quantos pixels têm 10 mm.
  const perto = pontosNaJanela(mapa, reta, 12, 350).map((p) => p.z);
  if (perto.length < PONTOS_MINIMOS) return null;
  const z0 = medianaDe(perto);
  // Onde a pupila estaria com o olho apontado para a frente do rosto.
  const centro = subtrair(escalar(reta, z0 + raioRotacao), escalar(frente, -raioRotacao));

  const estimativas: number[] = [];
  const porPalpebra = { cima: [] as number[], baixo: [] as number[] };
  for (const p of pontosNaJanela(mapa, escalar(centro, 1 / centro.z), PALPEBRA.fim + 2, z0)) {
    const d = subtrair(p, centro);
    const altura = Math.abs(produtoEscalar(d, baixo));
    if (altura < PALPEBRA.inicio || altura > PALPEBRA.fim) continue;
    if (Math.abs(produtoEscalar(d, lateral)) > PALPEBRA.lateral) continue;
    // Plano do centro de rotação, perpendicular à frente do rosto: compensa a cabeça inclinada.
    const recuo = palpebraAFrenteDaPupilaMm + raioRotacao;
    const z = (produtoEscalar(p, frente) - recuo) / produtoEscalar(reta, frente);
    estimativas.push(z);
    porPalpebra[produtoEscalar(d, baixo) < 0 ? 'cima' : 'baixo'].push(z);
  }
  detalhar?.(porPalpebra);
  return estimativas.length >= PONTOS_MINIMOS ? mediaAparada(estimativas) : null;
}

/** Ponto da pele na direção `reta` (z = 1), lido no mapa; `z` é a distância aproximada, em mm. */
export function pontoDaPele(mapa: MapaProfundidade, reta: Ponto3D, z: number): Ponto3D | null {
  const perto = pontosNaJanela(mapa, reta, 2, z).map((p) => p.z);
  return perto.length >= 5 ? escalar(reta, medianaDe(perto)) : null;
}

/**
 * Posição da linha média do nariz ao longo da reta entre os olhos, em mm a
 * partir de `od`: é a própria DNP do OD.
 *
 * Corta o nariz em fatias horizontais na altura das plaquetas e, em cada uma,
 * acha o meio entre os dois flancos, alguns mm abaixo da crista. É assim que os
 * óculos e o pupilômetro se centram: apoiados nos lados do nariz.
 */
export function linhaMediaDoNariz(
  mapa: MapaProfundidade,
  od: Ponto3D,
  oe: Ponto3D,
  pose: Pose,
  /** Só para o diagnóstico: o meio de cada fatia, de cima para baixo; null onde não há um nariz claro. */
  detalhar?: (porFatia: (number | null)[]) => void,
): number | null {
  const olhos = subtrair(oe, od);
  const dp = Math.hypot(olhos.x, olhos.y, olhos.z);
  const lateral = escalar(olhos, 1 / dp);
  // Frente do rosto, corrigida para ser perpendicular à linha dos olhos.
  const f = frenteDoRosto(pose);
  const frente = unitario(subtrair(f, escalar(lateral, produtoEscalar(f, lateral))));
  let baixo = produtoVetorial(lateral, frente);
  if (baixo.y < 0) baixo = escalar(baixo, -1);

  // Perfil do nariz: altura da pele numa grade de 1 mm.
  const nx = 2 * APOIO.meiaLargura + 1;
  const ny = Math.round((APOIO.fim - APOIO.inicio) / APOIO.passo) + 1;
  const soma = new Float64Array(nx * ny);
  const peso = new Float64Array(nx * ny);
  // Meio do trecho de apoio, ~20 mm à frente dos centros de rotação.
  const apoio = (APOIO.inicio + APOIO.fim) / 2;
  const alvo = {
    x: (od.x + oe.x) / 2 + baixo.x * apoio + frente.x * 20,
    y: (od.y + oe.y) / 2 + baixo.y * apoio + frente.y * 20,
    z: (od.z + oe.z) / 2 + baixo.z * apoio + frente.z * 20,
  };
  for (const p of pontosNaJanela(mapa, escalar(alvo, 1 / alvo.z), APOIO.meiaLargura + 4, alvo.z, 14)) {
    const d = subtrair(p, od);
    const gx = produtoEscalar(d, lateral) - dp / 2 + APOIO.meiaLargura;
    const gy = (produtoEscalar(d, baixo) - APOIO.inicio) / APOIO.passo;
    if (gx < -1 || gx > nx || gy < -1 || gy > ny) continue;
    const h = produtoEscalar(d, frente);
    // Espalha cada ponto nas 4 casas vizinhas da grade.
    const ix = Math.floor(gx);
    const iy = Math.floor(gy);
    for (let cy = Math.max(0, iy); cy <= Math.min(ny - 1, iy + 1); cy++) {
      for (let cx = Math.max(0, ix); cx <= Math.min(nx - 1, ix + 1); cx++) {
        const w = (1 - Math.abs(gx - cx)) * (1 - Math.abs(gy - cy));
        soma[cy * nx + cx] += w * h;
        peso[cy * nx + cx] += w;
      }
    }
  }

  const meios: number[] = [];
  const porFatia: (number | null)[] = [];
  for (let fatia = 0; fatia < ny; fatia++) {
    const perfil: number[] = [];
    for (let i = 0; i < nx; i++) {
      const w = peso[fatia * nx + i];
      perfil.push(w > 0.05 ? soma[fatia * nx + i] / w : NaN);
    }
    const meio = meioDaFatia(perfil);
    if (meio !== null) meios.push(meio - APOIO.meiaLargura + dp / 2);
    porFatia.push(meio === null ? null : meios[meios.length - 1]);
  }
  detalhar?.(porFatia);
  return meios.length >= FATIAS_MINIMAS ? medianaDe(meios) : null;
}

/** Meio entre os flancos, em casas da grade (fração), ou null se a fatia não tem um nariz claro. */
function meioDaFatia(perfil: number[]): number | null {
  let crista = -1;
  const centro = (perfil.length - 1) / 2;
  for (let i = 0; i < perfil.length; i++) {
    if (Math.abs(i - centro) > 10 || Number.isNaN(perfil[i])) continue;
    if (crista < 0 || perfil[i] > perfil[crista]) crista = i;
  }
  if (crista < 1 || crista > perfil.length - 2) return null;
  // Média de 3 casas, para um ponto ruidoso não virar a crista.
  const topo = (perfil[crista - 1] + perfil[crista] + perfil[crista + 1]) / 3;
  if (Number.isNaN(topo)) return null;

  const cruzar = (nivel: number, sentido: 1 | -1): number | null => {
    for (let i = crista + sentido; i >= 0 && i < perfil.length; i += sentido) {
      const [antes, agora] = [perfil[i - sentido], perfil[i]];
      if (Number.isNaN(agora) || Number.isNaN(antes)) return null;
      if (agora <= nivel) return i - sentido * ((nivel - agora) / Math.max(antes - agora, 1e-9));
    }
    return null;
  };
  const meios: number[] = [];
  for (const descida of DESCIDAS_DA_CRISTA) {
    const [e, d] = [cruzar(topo - descida, -1), cruzar(topo - descida, 1)];
    if (e !== null && d !== null) meios.push((e + d) / 2);
  }
  // Nariz baixo: aceita só as descidas menores, desde que haja pelo menos duas.
  return meios.length >= 2 ? meios.reduce((s, m) => s + m, 0) / meios.length : null;
}

/** Pontos 3D do mapa numa janela de ±`raioMm` (e ±`raioVerticalMm`) em volta da reta, supondo a distância `z`. */
function pontosNaJanela(
  mapa: MapaProfundidade,
  reta: Ponto3D,
  raioMm: number,
  z: number,
  raioVerticalMm = raioMm,
): Ponto3D[] {
  const { x: x0, y: y0, largura, altura, mm, intrinsecos: k } = mapa;
  const u = k.cx + k.fx * reta.x - x0 - 0.5;
  const v = k.cy + k.fy * reta.y - y0 - 0.5;
  const raio = (raioMm * k.fx) / z;
  const raioV = (raioVerticalMm * k.fy) / z;
  const pontos: Ponto3D[] = [];
  for (let j = Math.max(0, Math.ceil(v - raioV)); j <= Math.min(altura - 1, v + raioV); j++) {
    for (let i = Math.max(0, Math.ceil(u - raio)); i <= Math.min(largura - 1, u + raio); i++) {
      const d = mm[j * largura + i];
      if (!(d > 0)) continue;
      pontos.push({ x: ((i + x0 + 0.5 - k.cx) / k.fx) * d, y: ((j + y0 + 0.5 - k.cy) / k.fy) * d, z: d });
    }
  }
  return pontos;
}

function medianaDe(valores: number[]): number {
  const o = [...valores].sort((a, b) => a - b);
  const m = o.length >> 1;
  return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2;
}

/** Média sem os 20% extremos de cada lado: quase tão estável quanto a média, sem o efeito dos furos do mapa. */
function mediaAparada(valores: number[]): number {
  const o = [...valores].sort((a, b) => a - b);
  const corte = Math.floor(o.length * 0.2);
  const meio = o.slice(corte, o.length - corte);
  return meio.reduce((s, v) => s + v, 0) / meio.length;
}
