import { mediana } from './agregacao';
import type { Ponto2D, QuadroBruto, RecorteOlho } from './tipos';

/**
 * Borda da íris com a esclera (limbo), ajustada direto nos pixels da câmera.
 *
 * O MediaPipe reduz o rosto inteiro a 256×256 antes de achar a íris: cada pixel
 * dele vale ~1 mm. No recorte original a íris tem 30–40 px, e a borda sai com
 * fração de pixel. O MediaPipe só diz onde procurar.
 *
 * Só os lados da íris entram na conta: em cima e embaixo a pálpebra e os cílios
 * cobrem a borda. O ajuste é um círculo, e não uma elipse, porque durante a
 * medição o olho aponta para a câmera; com arcos só laterais, os parâmetros a
 * mais da elipse ficariam soltos.
 */
export type Limbo = {
  centro: Ponto2D;
  /** Raio em pixels. */
  raio: number;
  /** Distância típica dos pontos de borda ao círculo, em pixels. */
  residuo: number;
  /** Fração dos raios de busca que acharam uma borda com cara de limbo, no pior dos dois lados (0 a 1). */
  cobertura: number;
};

/** Raios de busca de cada lado, em graus a partir da horizontal; positivo = para baixo. */
const ANGULOS = [-25, -20, -15, -10, -5, 0, 5, 10, 15, 20, 25, 30, 35, 40];
const COBERTURA_MINIMA = 0.35;
const COBERTURA_MINIMA_RAIO_FIXO = 0.2;
/** Diferença mínima entre esclera e íris, em tons de cinza. */
const CONTRASTE_MINIMO = 8;
const RESIDUO_MAXIMO = 0.06; // fração do raio
const CANDIDATOS = 3;
const FAIXA_RAIO = [0.75, 1.25] as const; // em relação ao raio inicial
/** Quanto o centro pode sair do ponto do MediaPipe, em raios: ele erra pouco para os lados, mas com a pálpebra caída desce até um raio. */
const DESVIO_LATERAL = 0.55;
const DESVIO_VERTICAL = 1.05;
/**
 * Diferença máxima, entre os dois olhos, do desvio em relação ao MediaPipe, em
 * raios. Ele erra os dois olhos para o mesmo lado: desvios opostos são sinal de
 * que um dos ajustes agarrou outra coisa (cílio, pálpebra).
 */
const DESVIO_ENTRE_OLHOS = { x: 0.6, y: 0.4 };
/** Diferença máxima entre as íris da mesma pessoa. Reais diferem ~1%; mais que isto é erro de ajuste. */
const DIFERENCA_RAIOS = 0.06;

const DIRECOES = [1, -1].map((lado) =>
  ANGULOS.map((g) => ({
    x: lado * Math.cos((g * Math.PI) / 180),
    y: Math.sin((g * Math.PI) / 180),
  })),
);

export type Limbos = { od: Limbo; oe: Limbo };

/**
 * O quadro com as pupilas e o contorno das íris refeitos na resolução da câmera;
 * null se a borda não aparece bem. `limbos` leva a qualidade do ajuste, para o diagnóstico.
 */
export function refinarPupilas(
  quadro: QuadroBruto,
): { quadro: QuadroBruto; diametroPx: number; limbos: Limbos } | null {
  const { rosto, recortes } = quadro;
  if (!rosto || !recortes) return null;
  const inicio = (centro: Ponto2D, contorno: readonly Ponto2D[]) => ({
    centro,
    raio: Math.max(...contorno.map((p) => Math.hypot(p.x - centro.x, p.y - centro.y))),
  });
  const limbos = ajustarLimbos(recortes, {
    od: inicio(rosto.pupilaOD, rosto.irisOD),
    oe: inicio(rosto.pupilaOE, rosto.irisOE),
  });
  if (!limbos) return null;
  const contorno = ({ centro: c, raio: r }: Limbo): [Ponto2D, Ponto2D, Ponto2D, Ponto2D] => [
    { x: c.x + r, y: c.y },
    { x: c.x, y: c.y + r },
    { x: c.x - r, y: c.y },
    { x: c.x, y: c.y - r },
  ];
  return {
    quadro: {
      ...quadro,
      rosto: {
        ...rosto,
        pupilaOD: limbos.od.centro,
        pupilaOE: limbos.oe.centro,
        irisOD: contorno(limbos.od),
        irisOE: contorno(limbos.oe),
      },
    },
    diametroPx: limbos.od.raio + limbos.oe.raio,
    limbos,
  };
}

type Inicio = { centro: Ponto2D; raio: number };

/**
 * Os dois olhos juntos. As íris da mesma pessoa têm quase o mesmo tamanho:
 * quando um lado da íris está encoberto, o raio do outro olho completa a conta;
 * quando os dois ajustes discordam no tamanho, vale o de borda mais completa.
 */
export function ajustarLimbos(
  recortes: { od: RecorteOlho; oe: RecorteOlho },
  inicio: { od: Inicio; oe: Inicio },
): Limbos | null {
  const ajustar = (olho: 'od' | 'oe', raioFixo?: number) =>
    ajustarLimbo(recortes[olho], inicio[olho].centro, inicio[olho].raio, raioFixo);
  let od = ajustar('od');
  let oe = ajustar('oe');
  if (!od && !oe) return null;
  if (od && oe && Math.abs(od.raio / oe.raio - 1) > DIFERENCA_RAIOS) {
    if (od.cobertura >= oe.cobertura) oe = null;
    else od = null;
  }
  od ??= ajustar('od', oe!.raio);
  oe ??= ajustar('oe', od?.raio);
  if (!od || !oe) return null;

  const r = (inicio.od.raio + inicio.oe.raio) / 2;
  const desvio = (eixo: 'x' | 'y') =>
    Math.abs(od!.centro[eixo] - inicio.od.centro[eixo] - (oe!.centro[eixo] - inicio.oe.centro[eixo])) / r;
  if (desvio('x') > DESVIO_ENTRE_OLHOS.x || desvio('y') > DESVIO_ENTRE_OLHOS.y) return null;
  return { od, oe };
}

/**
 * `centro` e `raio` iniciais (do MediaPipe) em pixels da imagem inteira, como a
 * saída. Com `raioFixo`, só o centro é procurado.
 */
export function ajustarLimbo(
  recorte: RecorteOlho,
  centro: Ponto2D,
  raio: number,
  raioFixo?: number,
): Limbo | null {
  if (!(raio > 4)) return null;
  const { largura, altura, pixels } = recorte;
  const cinza = (x: number, y: number) => {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    if (x0 < 0 || y0 < 0 || x0 >= largura - 1 || y0 >= altura - 1) return NaN;
    const [fx, fy] = [x - x0, y - y0];
    const i = y0 * largura + x0;
    return (
      (pixels[i] * (1 - fx) + pixels[i + 1] * fx) * (1 - fy) +
      (pixels[i + largura] * (1 - fx) + pixels[i + largura + 1] * fx) * fy
    );
  };

  // O pixel i cobre de i a i + 1: o centro dele está em i + 0,5.
  /** Só o pixel mais próximo, para a busca grossa ser barata. */
  const pixel = (x: number, y: number) => {
    const [i, j] = [Math.round(x), Math.round(y)];
    return i < 0 || j < 0 || i >= largura || j >= altura ? NaN : pixels[j * largura + i];
  };

  const inicial = { x: centro.x - recorte.x - 0.5, y: centro.y - recorte.y - 0.5 };
  const minima = raioFixo === undefined ? COBERTURA_MINIMA : COBERTURA_MINIMA_RAIO_FIXO;
  let melhor: Limbo | null = null;
  for (const grosso of buscar(pixel, inicial, raio, raioFixo)) {
    let atual: Circulo = grosso;
    let ajuste: Ajuste | null = null;
    for (let volta = 0; volta < 3; volta++) {
      const bordas = DIRECOES.map((lado) => lado.map((d) => acharBorda(cinza, atual, d)));
      ajuste = ajustarCirculo(bordas, atual, raioFixo !== undefined);
      if (!ajuste) break;
      atual = ajuste;
    }
    if (!ajuste) continue;

    const razao = ajuste.r / raio;
    const cobertura = cobrir(cinza, ajuste);
    if (
      cobertura < minima ||
      cobertura <= (melhor?.cobertura ?? 0) ||
      ajuste.residuo > RESIDUO_MAXIMO * ajuste.r ||
      razao < FAIXA_RAIO[0] ||
      razao > FAIXA_RAIO[1] ||
      Math.abs(ajuste.x - inicial.x) > DESVIO_LATERAL * raio ||
      Math.abs(ajuste.y - inicial.y) > DESVIO_VERTICAL * raio
    ) {
      continue;
    }
    melhor = {
      centro: { x: ajuste.x + recorte.x + 0.5, y: ajuste.y + recorte.y + 0.5 },
      raio: ajuste.r,
      residuo: ajuste.residuo,
      cobertura,
    };
  }
  return melhor;
}

type Circulo = { x: number; y: number; r: number };
type Borda = Ponto2D & { lado: number; direcao: Ponto2D };
type Ajuste = Circulo & { residuo: number; usados: Borda[] };
type Amostrar = (x: number, y: number) => number;

/**
 * Busca grossa: o círculo com o maior salto de escuro (íris) para claro
 * (esclera) somado nos dois lados. Somar o arco todo, em vez de confiar em
 * pontos isolados, é o que segura íris de pouco contraste e reflexos. Devolve os
 * melhores de tamanhos diferentes: cílios às vezes ganham aqui e perdem no ajuste fino.
 */
function buscar(pixel: Amostrar, inicial: Ponto2D, raio: number, raioFixo?: number): Circulo[] {
  const melhores: (Circulo & { nota: number })[] = [];
  const passo = 0.1 * raio;
  const raios = raioFixo !== undefined ? [raioFixo] : [0.8, 0.87, 0.94, 1.01, 1.08, 1.15].map((k) => k * raio);
  for (const r of raios) {
    let melhor = { x: 0, y: 0, r, nota: 0 };
    for (let ix = -5; ix <= 5; ix++) {
      for (let iy = -10; iy <= 4; iy++) {
        const x = inicial.x + ix * passo;
        const y = inicial.y + iy * passo;
        let nota = 0;
        for (const lado of DIRECOES) {
          let soma = 0;
          for (let i = 0; i < lado.length; i += 2) {
            const d = lado[i];
            const salto =
              pixel(x + d.x * r * 1.12, y + d.y * r * 1.12) - pixel(x + d.x * r * 0.88, y + d.y * r * 0.88);
            if (salto > 0) soma += Math.min(salto, 60);
          }
          // Raiz: dois lados razoáveis valem mais que um lado ótimo e outro sem borda.
          nota += Math.sqrt(soma);
        }
        if (nota > melhor.nota) melhor = { x, y, r, nota };
      }
    }
    if (melhor.nota > 0) melhores.push(melhor);
  }
  return melhores.sort((a, b) => b.nota - a.nota).slice(0, CANDIDATOS);
}

/** Ponto de maior subida de brilho ao longo de um raio, com fração de pixel. */
function acharBorda(cinza: Amostrar, c: Circulo, d: Ponto2D): Ponto2D | null {
  const passo = 0.5;
  const meio = Math.max(1, 0.06 * c.r);
  const n = Math.ceil((0.36 * c.r) / passo);
  const inicio = 0.82 * c.r;
  const saltos: number[] = [];
  for (let i = 0; i <= n; i++) {
    const t = inicio + i * passo;
    let salto = 0;
    // Média com os vizinhos ao longo da borda, contra o ruído da câmera.
    for (const lateral of [-1, 0, 1]) {
      const [lx, ly] = [c.x - d.y * lateral, c.y + d.x * lateral];
      salto += cinza(lx + d.x * (t + meio), ly + d.y * (t + meio)) - cinza(lx + d.x * (t - meio), ly + d.y * (t - meio));
    }
    saltos.push(salto / 3);
  }
  let pico = -1;
  for (let i = 1; i < saltos.length - 1; i++) {
    if (saltos[i] >= saltos[i - 1] && saltos[i] >= saltos[i + 1] && (pico < 0 || saltos[i] > saltos[pico])) pico = i;
  }
  if (pico < 0 || !(saltos[pico] > 4)) return null;
  const [a, b, e] = [saltos[pico - 1], saltos[pico], saltos[pico + 1]];
  const curva = a - 2 * b + e;
  const t = inicio + (pico + (curva < 0 ? (a - e) / (2 * curva) : 0)) * passo;
  return { x: c.x + d.x * t, y: c.y + d.y * t };
}

/** Círculo por mínimos quadrados com peso de Tukey: ponto longe do círculo (cílio, reflexo) perde o voto. */
function ajustarCirculo(bordas: (Ponto2D | null)[][], inicial: Circulo, raioFixo: boolean): Ajuste | null {
  const pontos: Borda[] = bordas.flatMap((lado, i) =>
    lado.flatMap((b, j) => (b ? [{ ...b, lado: i, direcao: DIRECOES[i][j] }] : [])),
  );
  if (pontos.length < 6) return null;
  let { x, y, r } = inicial;
  let corte = 0.12 * r;
  let pesos: number[] = [];
  for (let volta = 0; volta < 12; volta++) {
    const res = pontos.map((p) => Math.hypot(p.x - x, p.y - y) - r);
    pesos = res.map((e) => (Math.abs(e) < corte ? (1 - (e / corte) ** 2) ** 2 : 0));
    // Gauss-Newton em (x, y, r); a pequena rigidez em y evita que ele fuja quando só há arcos rasos.
    const m = [0, 0, 0, 0, 0, 0];
    const v = [0, 0, 0];
    pontos.forEach((p, i) => {
      const dist = Math.hypot(p.x - x, p.y - y) || 1e-9;
      const j = [(p.x - x) / dist, (p.y - y) / dist, raioFixo ? 0 : 1];
      const w = pesos[i];
      m[0] += w * j[0] * j[0];
      m[1] += w * j[0] * j[1];
      m[2] += w * j[0] * j[2];
      m[3] += w * j[1] * j[1];
      m[4] += w * j[1] * j[2];
      m[5] += w * j[2] * j[2];
      for (let k = 0; k < 3; k++) v[k] += w * j[k] * res[i];
    });
    m[3] += 0.05 * pesos.reduce((s, w) => s + w, 0);
    if (raioFixo) m[5] = 1;
    const passo = resolver3(m, v);
    if (!passo) return null;
    x += passo[0];
    y += passo[1];
    r += passo[2];
    corte = Math.max(0.035 * r, 0.8, corte * 0.75);
  }
  const usados = pontos.filter((_, i) => pesos[i] > 0);
  if (usados.length < 6) return null;
  const residuo = Math.sqrt(
    usados.reduce((s, p) => s + (Math.hypot(p.x - x, p.y - y) - r) ** 2, 0) / usados.length,
  );
  return { x, y, r, residuo, usados };
}

/**
 * Fração dos raios com borda que parece mesmo limbo: por dentro, o tom uniforme
 * da íris; por fora, mais claro. Cílios formam bordas nítidas, mas o lado de
 * dentro delas alterna entre pelo e pele.
 */
function cobrir(cinza: Amostrar, { x, y, r, usados }: Ajuste): number {
  const amostras = usados.flatMap(({ lado, direcao: d }) => {
    const dentro = (cinza(x + d.x * r * 0.86, y + d.y * r * 0.86) + cinza(x + d.x * r * 0.76, y + d.y * r * 0.76)) / 2;
    const fora = (cinza(x + d.x * r * 1.12, y + d.y * r * 1.12) + cinza(x + d.x * r * 1.2, y + d.y * r * 1.2)) / 2;
    return Number.isNaN(dentro) || Number.isNaN(fora) ? [] : [{ lado, dentro, salto: fora - dentro }];
  });
  if (amostras.length < 6) return 0;
  const tomDaIris = mediana(amostras.map((a) => a.dentro));
  const contraste = mediana(amostras.map((a) => a.salto));
  if (contraste < CONTRASTE_MINIMO) return 0;
  const boas = amostras.filter((a) => Math.abs(a.dentro - tomDaIris) < 0.45 * contraste && a.salto > 0.35 * contraste);
  return Math.min(...[0, 1].map((lado) => boas.filter((a) => a.lado === lado).length)) / ANGULOS.length;
}

/** Sistema simétrico 3×3 [m0 m1 m2; m1 m3 m4; m2 m4 m5] · s = v. */
function resolver3(m: number[], v: number[]): [number, number, number] | null {
  const [a, b, c, d, e, f] = m;
  const A = d * f - e * e;
  const B = c * e - b * f;
  const C = b * e - c * d;
  const det = a * A + b * B + c * C;
  if (Math.abs(det) < 1e-9) return null;
  return [
    (A * v[0] + B * v[1] + C * v[2]) / det,
    (B * v[0] + (a * f - c * c) * v[1] + (b * c - a * e) * v[2]) / det,
    (C * v[0] + (b * c - a * e) * v[1] + (a * d - b * b) * v[2]) / det,
  ];
}
