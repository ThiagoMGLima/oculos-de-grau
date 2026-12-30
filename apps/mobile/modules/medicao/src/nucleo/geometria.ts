import type { Parametros } from './parametros';
import type { MedidaQuadro, MetodoEscala, Ponto2D, Ponto3D, QuadroBruto } from './tipos';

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

  if (!profundidade) return null;
  const centroDosOlhos = (profundidade.olhoOD.z + profundidade.olhoOE.z) / 2;
  return centroDosOlhos - parametros.centroOlhoAPupilaMm;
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

  // Direção da reta que sai da câmera e passa pelo pixel, com z = 1.
  const reta = (p: Ponto2D): Ponto3D => ({
    x: (p.x - intrinsecos.cx) / intrinsecos.fx,
    y: (p.y - intrinsecos.cy) / intrinsecos.fy,
    z: 1,
  });
  const retaOD = reta(rosto.pupilaOD);
  const retaOE = reta(rosto.pupilaOE);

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
  const retaPonte = reta(rosto.ponte);
  const ponte = escalar(retaPonte, (produtoEscalar(od, frente) + aFrente) / produtoEscalar(retaPonte, frente));

  const dnpOD = produtoEscalar(subtrair(ponte, od), linha);
  const dnpOE = dp - dnpOD;

  return { dnpOD, dnpOE, dp, distancia };
}

const radianos = (graus: number) => (graus * Math.PI) / 180;
const escalar = (p: Ponto3D, k: number): Ponto3D => ({ x: p.x * k, y: p.y * k, z: p.z * k });
const subtrair = (a: Ponto3D, b: Ponto3D): Ponto3D => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const produtoEscalar = (a: Ponto3D, b: Ponto3D) => a.x * b.x + a.y * b.y + a.z * b.z;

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
