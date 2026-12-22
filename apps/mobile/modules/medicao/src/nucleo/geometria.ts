import type { Parametros } from './parametros';
import type { MedidaQuadro, MetodoEscala, Ponto2D, QuadroBruto } from './tipos';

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

  // Pixel → mm num plano à profundidade z, com origem no eixo da câmera.
  const emMm = (p: Ponto2D, z: number): Ponto2D => ({
    x: ((p.x - intrinsecos.cx) * z) / intrinsecos.fx,
    y: ((p.y - intrinsecos.cy) * z) / intrinsecos.fy,
  });

  const fatorConvergencia = (distancia + parametros.pupilaAoCentroRotacaoMm) / distancia;
  const centroRotacao = (pupila: Ponto2D): Ponto2D => {
    const p = emMm(pupila, distancia);
    return { x: p.x * fatorConvergencia, y: p.y * fatorConvergencia };
  };

  const od = centroRotacao(rosto.pupilaOD);
  const oe = centroRotacao(rosto.pupilaOE);
  const ponte = emMm(rosto.ponte, distancia - parametros.ponteAFrenteDasPupilasMm);

  // DNPs medidas ao longo da linha dos olhos, para não depender da inclinação da cabeça.
  const dp = Math.hypot(oe.x - od.x, oe.y - od.y);
  const linha = { x: (oe.x - od.x) / dp, y: (oe.y - od.y) / dp };
  const dnpOD = (ponte.x - od.x) * linha.x + (ponte.y - od.y) * linha.y;
  const dnpOE = (oe.x - ponte.x) * linha.x + (oe.y - ponte.y) * linha.y;

  return { dnpOD, dnpOE, dp, distancia };
}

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
