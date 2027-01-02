/**
 * Converte a saída do MediaPipe Face Landmarker para navegador num QuadroBruto,
 * o mesmo contrato que o Swift entrega ao núcleo TS.
 *
 * No navegador não há profundidade nem intrínsecos da câmera: só o método de
 * escala pela íris funciona. A distância focal é estimada; na conta da DNP pela
 * íris ela se cancela (só influi na checagem de distância e na pequena correção
 * de convergência).
 */
import type { Intrinsecos, Ponto2D, Pose, QuadroBruto, RecorteOlho, RostoBruto } from '../nucleo/tipos';

export type PontoNormalizado = { x: number; y: number };

export type SaidaFaceLandmarker = {
  faceLandmarks: PontoNormalizado[][];
  faceBlendshapes?: { categories: { categoryName: string; score: number }[] }[];
  facialTransformationMatrixes?: { rows: number; columns: number; data: number[] }[];
};

/**
 * Campo de visão diagonal típico da câmera frontal de celulares (~75°).
 * Estimativa: o teste de precisão dirá se precisa de ajuste por aparelho.
 */
const CAMPO_VISAO_DIAGONAL_GRAUS = 75;

export function estimarIntrinsecos(largura: number, altura: number): Intrinsecos {
  const diagonal = Math.hypot(largura, altura);
  const f = diagonal / 2 / Math.tan(((CAMPO_VISAO_DIAGONAL_GRAUS / 2) * Math.PI) / 180);
  return { fx: f, fy: f, cx: largura / 2, cy: altura / 2 };
}

const graus = (rad: number) => (rad * 180) / Math.PI;

/**
 * Pose da cabeça. Guinada e arfagem saem da matriz de transformação do
 * MediaPipe (para onde aponta a frente do rosto); a rolagem sai da linha entre
 * as pupilas na imagem, que é medida direta e sem viés de modelo.
 */
export function calcularPose(
  matriz: { data: number[] } | undefined,
  pupilaOD: Ponto2D,
  pupilaOE: Ponto2D,
): Pose {
  const rolagem = graus(Math.atan2(pupilaOE.y - pupilaOD.y, pupilaOE.x - pupilaOD.x));
  if (!matriz || matriz.data.length !== 16) return { guinada: 0, arfagem: 0, rolagem };

  const d = matriz.data;
  // A translação fica em 12–14 (coluna maior, padrão do MediaPipe) ou em 3, 7, 11 (linha maior).
  const colunaMaior = Math.abs(d[14]) >= Math.abs(d[11]);
  const r = (linha: number, coluna: number) => (colunaMaior ? d[coluna * 4 + linha] : d[linha * 4 + coluna]);
  // A frente do rosto é o eixo +z do modelo canônico; a câmera olha para −z.
  const frente = { x: r(0, 2), y: r(1, 2), z: r(2, 2) };
  return {
    guinada: graus(Math.atan2(frente.x, frente.z)),
    // O MediaPipe usa y para cima; no contrato, arfagem positiva é para baixo.
    arfagem: graus(Math.atan2(-frente.y, frente.z)),
    rolagem,
  };
}

export type Regiao = Pick<RecorteOlho, 'x' | 'y' | 'largura' | 'altura'>;

/**
 * Pedaço da imagem a recortar em volta de cada olho: a abertura das pálpebras
 * com folga, em proporção à distância entre as pupilas. O Swift usa a mesma conta.
 */
export function regioesDosOlhos(rosto: RostoBruto, largura: number, altura: number): { od: Regiao; oe: Regiao } {
  const { pupilaOD: od, pupilaOE: oe } = rosto;
  const distancia = Math.hypot(oe.x - od.x, oe.y - od.y);
  const l = Math.min(largura, Math.round(distancia * 0.44));
  const a = Math.min(altura, Math.round(distancia * 0.26));
  const regiao = (olho: Ponto2D): Regiao => ({
    x: Math.max(0, Math.min(largura - l, Math.round(olho.x - l / 2))),
    y: Math.max(0, Math.min(altura - a, Math.round(olho.y - a / 2))),
    largura: l,
    altura: a,
  });
  return { od: regiao(od), oe: regiao(oe) };
}

/** Luminância (Rec. 601, 0 a 255) de uma imagem RGBA. */
export function emCinza(rgba: ArrayLike<number>): Uint8Array {
  const cinza = new Uint8Array(rgba.length / 4);
  for (let i = 0; i < cinza.length; i++) {
    cinza[i] = Math.round(0.299 * rgba[4 * i] + 0.587 * rgba[4 * i + 1] + 0.114 * rgba[4 * i + 2]);
  }
  return cinza;
}

function blendshape(saida: SaidaFaceLandmarker, nome: string): number | undefined {
  return saida.faceBlendshapes?.[0]?.categories.find((c) => c.categoryName === nome)?.score;
}

/**
 * Monta o quadro a partir de uma imagem SEM espelho (o vídeo cru da câmera
 * frontal: o olho direito do cliente aparece à esquerda). A prévia na tela pode
 * ser espelhada à vontade; a análise, não.
 */
export function montarQuadro(entrada: {
  t: number;
  largura: number;
  altura: number;
  luminancia: number;
  saida: SaidaFaceLandmarker | null;
}): QuadroBruto {
  const { t, largura, altura, luminancia, saida } = entrada;
  const intrinsecos = estimarIntrinsecos(largura, altura);
  const pontos = saida?.faceLandmarks[0];
  if (!saida || !pontos || pontos.length < 478) {
    return { t, largura, altura, intrinsecos, luminancia, rosto: null };
  }

  const px = (i: number): Ponto2D => ({ x: pontos[i].x * largura, y: pontos[i].y * altura });
  const contorno = (inicio: number) =>
    [px(inicio), px(inicio + 1), px(inicio + 2), px(inicio + 3)] as [Ponto2D, Ponto2D, Ponto2D, Ponto2D];

  // Índices do Face Landmarker com íris: 468/473 centros das íris do olho
  // direito/esquerdo do próprio rosto, 469–472 e 474–477 contornos, 168 ponte,
  // 133/362 cantos internos dos olhos.
  const pupilaOD = px(468);
  const pupilaOE = px(473);
  const rosto: RostoBruto = {
    pupilaOD,
    pupilaOE,
    irisOD: contorno(469),
    irisOE: contorno(474),
    ponte: px(168),
    cantoOD: px(133),
    cantoOE: px(362),
    pose: calcularPose(saida.facialTransformationMatrixes?.[0], pupilaOD, pupilaOE),
    // Os blendshapes *Right/*Left são do lado do próprio rosto, como OD/OE.
    aberturaOD: 1 - (blendshape(saida, 'eyeBlinkRight') ?? 0),
    aberturaOE: 1 - (blendshape(saida, 'eyeBlinkLeft') ?? 0),
  };
  return { t, largura, altura, intrinsecos, luminancia, rosto };
}
