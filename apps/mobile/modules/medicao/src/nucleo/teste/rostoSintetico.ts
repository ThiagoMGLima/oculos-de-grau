import type { Intrinsecos, MapaProfundidade, Ponto2D, Ponto3D, QuadroBruto } from '../tipos';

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
  /** Cabeça virada para a direita da imagem (+), em graus. */
  guinada?: number;
  /** Cabeça para baixo (+), em graus. */
  arfagem?: number;
  comProfundidade?: boolean;
  /** Mapa do TrueDepth de um rosto simples: pele plana na altura das pálpebras, nariz e olhos sem leitura. */
  comMapa?: boolean;
  /** Quanto a pele das pálpebras fica à frente do plano das pupilas, em mm. */
  palpebraAFrente?: number;
  /** Altura do nariz na região das plaquetas, em mm. */
  alturaNariz?: number;
  t?: number;
};

export const INTRINSECOS_TESTE: Intrinsecos = { fx: 1400, fy: 1400, cx: 960, cy: 540 };

export function rostoSintetico(opcoes: OpcoesRosto = {}): QuadroBruto {
  const {
    dnpOD = 31,
    dnpOE = 32,
    distancia = 300,
    deslocamentoX = 0,
    deslocamentoY = 0,
    rolagem = 0,
    diametroIris = 11.7,
    pupilaAoCentroRotacao = 11.7,
    centroOlhoAPupila = 8.5,
    ponteAFrente = 12,
    intrinsecos = INTRINSECOS_TESTE,
    luminancia = 0.5,
    abertura = 1,
    guinada = 0,
    arfagem = 0,
    comProfundidade = false,
    comMapa = false,
    palpebraAFrente = 3,
    alturaNariz = 14,
    t = 0,
  } = opcoes;

  const rad = (g: number) => (g * Math.PI) / 180;
  const [r, g, a] = [rad(rolagem), rad(guinada), rad(arfagem)];
  // Gira a cabeça em torno do meio da linha dos olhos: arfagem, depois guinada, depois rolagem.
  const girar = (p: Ponto3D): Ponto3D => {
    const p1 = { x: p.x, y: p.y * Math.cos(a) - p.z * Math.sin(a), z: p.y * Math.sin(a) + p.z * Math.cos(a) };
    const p2 = { x: p1.x * Math.cos(g) - p1.z * Math.sin(g), y: p1.y, z: p1.x * Math.sin(g) + p1.z * Math.cos(g) };
    return { x: p2.x * Math.cos(r) - p2.y * Math.sin(r), y: p2.x * Math.sin(r) + p2.y * Math.cos(r), z: p2.z };
  };
  // Centros de rotação dos olhos, atrás do plano das pupilas.
  // O olho direito do cliente fica do lado de x menor (esquerda da imagem).
  const naCena = (p: Ponto3D): Ponto3D => {
    const q = girar(p);
    return { x: q.x + deslocamentoX, y: q.y + deslocamentoY, z: q.z + distancia + pupilaAoCentroRotacao };
  };
  const rotOD = naCena({ x: -dnpOD, y: 0, z: 0 });
  const rotOE = naCena({ x: dnpOE, y: 0, z: 0 });

  // Olhando para a câmera, a pupila fica na reta câmera–centro de rotação.
  const pupila = (r: Ponto3D) => aproximar(r, pupilaAoCentroRotacao);
  const pupilaOD = pupila(rotOD);
  const pupilaOE = pupila(rotOE);

  const canto = (x: number) => naCena({ x, y: 0, z: 1 - pupilaAoCentroRotacao });
  const ponte = naCena({ x: 0, y: 0, z: -(ponteAFrente + pupilaAoCentroRotacao) });

  // A pose informada sai da direção do rosto já girado, como no ARKit e no MediaPipe.
  const frente = girar({ x: 0, y: 0, z: -1 });
  const graus = (v: number) => (v * 180) / Math.PI;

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
      cantoOD: projetar(canto(-18)),
      cantoOE: projetar(canto(18)),
      pose: {
        guinada: graus(Math.atan2(frente.x, -frente.z)),
        arfagem: graus(Math.atan2(frente.y, -frente.z)),
        rolagem,
      },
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

  if (comMapa) {
    const pele = pupilaAoCentroRotacao + palpebraAFrente;
    quadro.mapa = renderizarMapa({
      origem: naCena({ x: 0, y: 0, z: 0 }),
      lateral: girar({ x: 1, y: 0, z: 0 }),
      baixo: girar({ x: 0, y: 1, z: 0 }),
      frente,
      altura: (x, y) => pele + alturaNariz * Math.exp(-((x / 8) ** 2)) * Math.min(1, Math.max(0, (y + 25) / 25)),
      semLeitura: (x, y) => [-dnpOD, dnpOE].some((olho) => ((x - olho) / 14) ** 2 + (y / 5) ** 2 < 1),
    });
  }

  return quadro;
}

/** Mapa em pé do TrueDepth (480×640), da pele dada como altura sobre o plano dos centros de rotação. */
export const INTRINSECOS_MAPA: Intrinsecos = { fx: 600, fy: 600, cx: 240, cy: 320 };

function renderizarMapa(rosto: {
  origem: Ponto3D;
  lateral: Ponto3D;
  baixo: Ponto3D;
  frente: Ponto3D;
  altura: (x: number, y: number) => number;
  semLeitura: (x: number, y: number) => boolean;
}): MapaProfundidade {
  const { fx, fy, cx, cy } = INTRINSECOS_MAPA;
  const { origem } = rosto;
  const [largura, altura] = [220, 180];
  const x0 = Math.round(cx + (fx * origem.x) / origem.z - largura / 2);
  const y0 = Math.round(cy + (fy * origem.y) / origem.z - altura / 2);
  const escalar = (a: Ponto3D, b: Ponto3D) => a.x * b.x + a.y * b.y + a.z * b.z;
  const mm = new Float32Array(largura * altura);
  for (let j = 0; j < altura; j++) {
    for (let i = 0; i < largura; i++) {
      const raio = { x: (x0 + i + 0.5 - cx) / fx, y: (y0 + j + 0.5 - cy) / fy, z: 1 };
      let z = origem.z - 40;
      let [x, y] = [0, 0];
      // Avança pelo raio até encostar na pele.
      for (let passo = 0; passo < 60; passo++) {
        const p = { x: raio.x * z - origem.x, y: raio.y * z - origem.y, z: z - origem.z };
        [x, y] = [escalar(p, rosto.lateral), escalar(p, rosto.baixo)];
        z += 0.5 * (escalar(p, rosto.frente) - rosto.altura(x, y));
      }
      if (!rosto.semLeitura(x, y)) mm[j * largura + i] = z;
    }
  }
  return { intrinsecos: INTRINSECOS_MAPA, x: x0, y: y0, largura, altura, mm };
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
