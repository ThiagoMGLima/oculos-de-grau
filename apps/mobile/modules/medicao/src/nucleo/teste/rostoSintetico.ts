import type { Intrinsecos, Ponto2D, Ponto3D, QuadroBruto } from '../tipos';

/**
 * Gera um quadro bruto a partir de um rosto 3D conhecido, como o lado nativo
 * geraria: câmera pinhole na origem olhando para +z, imagem sem espelhamento.
 * Os olhos convergem para a câmera, como acontece durante a medição.
 */
export type OpcoesRosto = {
  /** DNPs reais de longe, em mm (distância da ponte ao centro de rotação de cada olho). */
  dnpOD?: number;
  dnpOE?: number;
  /** Distância da câmera ao plano das pupilas, em mm. */
  distancia?: number;
  /** Posição da ponte do nariz em relação ao eixo da câmera, em mm. */
  deslocamentoX?: number;
  deslocamentoY?: number;
  /** Inclinação lateral da cabeça, em graus. */
  rolagem?: number;
  diametroIris?: number;
  pupilaAoCentroRotacao?: number;
  centroOlhoAPupila?: number;
  ponteAFrente?: number;
  intrinsecos?: Intrinsecos;
  luminancia?: number;
  abertura?: number;
  guinada?: number;
  comProfundidade?: boolean;
  t?: number;
};

export const INTRINSECOS_TESTE: Intrinsecos = { fx: 1400, fy: 1400, cx: 960, cy: 540 };

export function rostoSintetico(opcoes: OpcoesRosto = {}): QuadroBruto {
  const {
    dnpOD = 31,
    dnpOE = 32,
    distancia = 400,
    deslocamentoX = 0,
    deslocamentoY = 0,
    rolagem = 0,
    diametroIris = 11.7,
    pupilaAoCentroRotacao = 10,
    centroOlhoAPupila = 8.5,
    ponteAFrente = 12,
    intrinsecos = INTRINSECOS_TESTE,
    luminancia = 0.5,
    abertura = 1,
    guinada = 0,
    comProfundidade = false,
    t = 0,
  } = opcoes;

  const rad = (rolagem * Math.PI) / 180;
  const girar = (dx: number, dy: number) => ({
    x: deslocamentoX + dx * Math.cos(rad) - dy * Math.sin(rad),
    y: deslocamentoY + dx * Math.sin(rad) + dy * Math.cos(rad),
  });

  // Centros de rotação dos olhos, atrás do plano das pupilas.
  // O olho direito do cliente fica do lado de x menor (esquerda da imagem).
  const zRotacao = distancia + pupilaAoCentroRotacao;
  const rotOD = { ...girar(-dnpOD, 0), z: zRotacao };
  const rotOE = { ...girar(dnpOE, 0), z: zRotacao };

  // Olhando para a câmera, a pupila fica na reta câmera–centro de rotação.
  const pupila = (r: Ponto3D) => aproximar(r, pupilaAoCentroRotacao);
  const pupilaOD = pupila(rotOD);
  const pupilaOE = pupila(rotOE);

  const ponte = { ...girar(0, 0), z: distancia - ponteAFrente };

  const projetar = (p: Ponto3D): Ponto2D => ({
    x: intrinsecos.cx + (intrinsecos.fx * p.x) / p.z,
    y: intrinsecos.cy + (intrinsecos.fy * p.y) / p.z,
  });

  const raio = diametroIris / 2;
  const contorno = (p: Ponto3D) =>
    [
      { x: p.x + raio, y: p.y, z: p.z },
      { x: p.x, y: p.y + raio, z: p.z },
      { x: p.x - raio, y: p.y, z: p.z },
      { x: p.x, y: p.y - raio, z: p.z },
    ].map(projetar) as [Ponto2D, Ponto2D, Ponto2D, Ponto2D];

  const quadro: QuadroBruto = {
    t,
    largura: intrinsecos.cx * 2,
    altura: intrinsecos.cy * 2,
    intrinsecos,
    luminancia,
    rosto: {
      pupilaOD: projetar(pupilaOD),
      pupilaOE: projetar(pupilaOE),
      irisOD: contorno(pupilaOD),
      irisOE: contorno(pupilaOE),
      ponte: projetar(ponte),
      pose: { guinada, arfagem: 0, rolagem },
      aberturaOD: abertura,
      aberturaOE: abertura,
    },
  };

  if (comProfundidade) {
    // O ARKit dá o centro do globo ocular, atrás da pupila na linha do olhar.
    quadro.profundidade = {
      olhoOD: afastar(pupilaOD, centroOlhoAPupila),
      olhoOE: afastar(pupilaOE, centroOlhoAPupila),
    };
  }

  return quadro;
}

/** Ponto a `d` mm de `p`, em direção à câmera (origem). */
function aproximar(p: Ponto3D, d: number): Ponto3D {
  const n = Math.hypot(p.x, p.y, p.z);
  const k = (n - d) / n;
  return { x: p.x * k, y: p.y * k, z: p.z * k };
}

/** Ponto a `d` mm de `p`, afastando-se da câmera. */
function afastar(p: Ponto3D, d: number): Ponto3D {
  const n = Math.hypot(p.x, p.y, p.z);
  const k = (n + d) / n;
  return { x: p.x * k, y: p.y * k, z: p.z * k };
}
