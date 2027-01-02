import type { Parametros } from './parametros';
import { linhaMediaDoNariz, pontoDaPele, profundidadeDoOlho } from './superficie';
import type { Intrinsecos, MedidaQuadro, MetodoEscala, Ponto2D, Ponto3D, Pose, QuadroBruto } from './tipos';
import { escalar, frenteDoRosto, meioDe, produtoEscalar, subtrair, unitario } from './vetores';

/**
 * Distância da câmera ao plano das pupilas, em mm, pelo método de escala pedido.
 * null quando o método não se aplica ao quadro (sem rosto, sem profundidade).
 */
export function estimarDistancia(
  quadro: QuadroBruto,
  metodo: MetodoEscala,
  parametros: Parametros,
): number | null {
  const { rosto, profundidade, intrinsecos } = quadro;
  if (!rosto) return null;

  if (metodo === 'iris') {
    const diametroPx = (diametroHorizontal(rosto.irisOD) + diametroHorizontal(rosto.irisOE)) / 2;
    if (!(diametroPx > 0)) return null;
    return (intrinsecos.fx * parametros.diametroIrisMm) / diametroPx;
  }

  if (metodo === 'mapa') {
    const olhos = olhosNoMapa(quadro, parametros);
    return olhos && (olhos.od.z + olhos.oe.z) / 2 - parametros.pupilaAoCentroRotacaoMm;
  }

  if (!profundidade) return null;
  const centroDosOlhos = (profundidade.olhoOD.z + profundidade.olhoOE.z) / 2;
  return centroDosOlhos - parametros.centroOlhoAPupilaMm;
}

/**
 * A que distância está o rosto, para orientar a pessoa e para saber se ela mudou o
 * celular de posição: pelo sensor quando existe, senão pela íris.
 */
export function distanciaDoRosto(quadro: QuadroBruto, parametros: Parametros): number | null {
  return estimarDistancia(quadro, 'profundidade', parametros) ?? estimarDistancia(quadro, 'iris', parametros);
}

/**
 * Medidas de longe de um quadro, em mm.
 *
 * Durante a medição o cliente olha para a câmera, então cada pupila está na reta
 * entre a câmera e o centro de rotação do olho. Olhando para longe, a pupila fica
 * à frente do centro de rotação: por isso as DNPs de longe são as distâncias da
 * ponte do nariz aos centros de rotação, obtidos prolongando aquela reta.
 *
 * A cabeça quase nunca está exatamente de frente: a guinada e a arfagem do quadro
 * são usadas para medir no referencial do rosto, não no da câmera.
 */
export function medirQuadro(
  quadro: QuadroBruto,
  metodo: MetodoEscala,
  parametros: Parametros,
): MedidaQuadro | null {
  const { rosto, intrinsecos } = quadro;
  const distancia = estimarDistancia(quadro, metodo, parametros);
  if (!rosto || distancia === null) return null;

  if (rosto.pupilaOD.x >= rosto.pupilaOE.x) {
    throw new Error(
      'Quadro espelhado: o olho direito do cliente deve aparecer à esquerda da imagem.',
    );
  }

  if (metodo === 'mapa') return medirPeloMapa(quadro, parametros);

  const retaOD = reta(rosto.pupilaOD, intrinsecos);
  const retaOE = reta(rosto.pupilaOE, intrinsecos);

  // Para onde o rosto aponta. Com a cabeça virada, um olho fica mais longe da
  // câmera que o outro: a linha dos olhos é perpendicular à frente do rosto.
  const frenteX = Math.tan(radianos(rosto.pose.guinada));
  const frenteY = Math.tan(radianos(rosto.pose.arfagem));

  // Essa diferença de profundidade depende da DP, que depende dela: converge em poucas voltas.
  let od = escalar(retaOD, distancia + parametros.pupilaAoCentroRotacaoMm);
  let oe = escalar(retaOE, distancia + parametros.pupilaAoCentroRotacaoMm);
  for (let volta = 0; volta < 4; volta++) {
    const desnivel = (oe.x - od.x) * frenteX + (oe.y - od.y) * frenteY;
    od = escalar(retaOD, distancia - desnivel / 2 + parametros.pupilaAoCentroRotacaoMm);
    oe = escalar(retaOE, distancia + desnivel / 2 + parametros.pupilaAoCentroRotacaoMm);
  }

  // DNPs medidas ao longo da linha dos olhos, para não depender da inclinação da cabeça.
  const olhos = subtrair(oe, od);
  const dp = Math.hypot(olhos.x, olhos.y, olhos.z);
  const linha = escalar(olhos, 1 / dp);

  // A ponte fica à frente da linha dos olhos na direção do rosto, não na da
  // câmera: sem isto, cada grau de guinada passaria ~0,4 mm de uma DNP para a outra.
  const modulo = Math.hypot(frenteX, frenteY, 1);
  const frente = { x: frenteX / modulo, y: frenteY / modulo, z: -1 / modulo };
  const aFrente = parametros.ponteAFrenteDasPupilasMm + parametros.pupilaAoCentroRotacaoMm;
  const retaPonte = reta(rosto.ponte, intrinsecos);
  const ponte = escalar(retaPonte, (produtoEscalar(od, frente) + aFrente) / produtoEscalar(retaPonte, frente));

  const dnpOD = produtoEscalar(subtrair(ponte, od), linha);
  const dnpOE = dp - dnpOD;

  return { dnpOD, dnpOE, dp, distancia };
}

/**
 * Mede pelo mapa de profundidade. Cada olho tem a própria distância, então a
 * cabeça virada já aparece na posição 3D dos olhos, sem depender do ângulo que o
 * ARKit informa; e o nariz é medido onde os óculos se apoiam.
 */
function medirPeloMapa(quadro: QuadroBruto, parametros: Parametros): MedidaQuadro | null {
  const { rosto, mapa } = quadro;
  const olhos = olhosNoMapa(quadro, parametros);
  if (!rosto || !mapa || !olhos) return null;
  const { od, oe } = olhos;
  const nivelados = nivelarOlhos(olhos, rosto.pose);
  const dnpOD = linhaMediaDoNariz(mapa, nivelados.od, nivelados.oe, rosto.pose);
  if (dnpOD === null) return null;

  const dp = Math.hypot(oe.x - od.x, oe.y - od.y, oe.z - od.z);
  const distancia = (od.z + oe.z) / 2 - parametros.pupilaAoCentroRotacaoMm;
  const dnpODImagem = meioDoRostoNaImagem(quadro, nivelados, parametros);
  return { dnpOD, dnpOE: dp - dnpOD, dp, distancia, ...(dnpODImagem !== null && { dnpODImagem }) };
}

/**
 * Os mesmos olhos, com a linha entre eles na média de duas leituras: a das pálpebras de
 * cada olho, no mapa, e a da pose do ARKit. O nariz fica ~25 mm à frente dessa linha:
 * cada grau de erro nela passa ~0,4 mm de uma DNP para a outra, e as duas erram por
 * motivos diferentes. A DP não muda.
 */
export function nivelarOlhos({ od, oe }: { od: Ponto3D; oe: Ponto3D }, pose: Pose) {
  const d = subtrair(oe, od);
  const frente = frenteDoRosto(pose);
  // Quanto um olho estaria mais longe que o outro com a linha deles perpendicular à frente do rosto.
  const desnivel = -(d.x * frente.x + d.y * frente.y) / frente.z;
  const metade = escalar(unitario({ ...d, z: (d.z + desnivel) / 2 }), Math.hypot(d.x, d.y, d.z) / 2);
  const meio = meioDe(od, oe);
  return {
    od: subtrair(meio, metade),
    oe: { x: meio.x + metade.x, y: meio.y + metade.y, z: meio.z + metade.z },
  };
}

/**
 * DNP do OD pelo que se vê na imagem, para quando o nariz do mapa não serve: a média
 * entre a ponte do nariz e o meio dos cantos internos dos olhos. Os dois erram por
 * motivos diferentes, e os cantos quase não andam quando a cabeça vira.
 */
function meioDoRostoNaImagem(quadro: QuadroBruto, { od, oe }: { od: Ponto3D; oe: Ponto3D }, parametros: Parametros) {
  const { rosto, intrinsecos } = quadro;
  const ponte = narizNaImagem(quadro, od, oe)?.dnpOD;
  if (!rosto?.cantoOD || !rosto.cantoOE) return ponte ?? null;
  const z = (od.z + oe.z) / 2 - parametros.pupilaAoCentroRotacaoMm + parametros.cantosAtrasDasPupilasMm;
  const [a, b] = [rosto.cantoOD, rosto.cantoOE].map((canto) => escalar(reta(canto, intrinsecos), z));
  const cantos = produtoEscalar(subtrair(meioDe(a, b), od), unitario(subtrair(oe, od)));
  return ponte === undefined ? cantos : (ponte + cantos) / 2;
}

/** A ponte do nariz vista na imagem, com a profundidade do mapa: a DNP do OD e a posição dela na cena. */
export function narizNaImagem({ rosto, mapa, intrinsecos }: QuadroBruto, od: Ponto3D, oe: Ponto3D) {
  const ponte = rosto && mapa && pontoDaPele(mapa, reta(rosto.ponte, intrinsecos), (od.z + oe.z) / 2);
  return ponte ? { ponte, dnpOD: produtoEscalar(subtrair(ponte, od), unitario(subtrair(oe, od))) } : null;
}

/** Centros de rotação dos dois olhos no sistema da câmera. */
export function olhosNoMapa({ rosto, mapa, intrinsecos }: QuadroBruto, parametros: Parametros) {
  if (!rosto || !mapa) return null;
  const localizar = (pupila: Ponto2D) => {
    const direcao = reta(pupila, intrinsecos);
    const z = profundidadeDoOlho(mapa, direcao, rosto.pose, parametros);
    return z === null ? null : escalar(direcao, z);
  };
  const od = localizar(rosto.pupilaOD);
  const oe = localizar(rosto.pupilaOE);
  return od && oe ? { od, oe } : null;
}

/** Direção da reta que sai da câmera e passa pelo pixel, com z = 1. */
export const reta = (p: Ponto2D, k: Intrinsecos): Ponto3D => ({
  x: (p.x - k.cx) / k.fx,
  y: (p.y - k.cy) / k.fy,
  z: 1,
});

const radianos = (graus: number) => (graus * Math.PI) / 180;

/**
 * Diâmetro da íris em pixels, pelo par de pontos opostos mais próximo da
 * horizontal (o diâmetro vertical sofre com a pálpebra).
 */
function diametroHorizontal(contorno: readonly Ponto2D[]): number {
  const pares: [Ponto2D, Ponto2D][] = [
    [contorno[0], contorno[2]],
    [contorno[1], contorno[3]],
  ];
  const [a, b] = pares.reduce((melhor, par) =>
    Math.abs(par[1].x - par[0].x) > Math.abs(melhor[1].x - melhor[0].x) ? par : melhor,
  );
  return Math.hypot(b.x - a.x, b.y - a.y);
}
