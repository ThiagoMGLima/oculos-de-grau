/**
 * Contrato entre o lado nativo (Swift/Kotlin) e o núcleo de medição em TypeScript.
 *
 * O lado nativo só observa: câmera, landmarks do MediaPipe Face Landmarker,
 * profundidade do ARKit (quando existe) e intrínsecos da câmera. Toda a conta
 * (escala, correção de convergência, checagens, agregação) fica no núcleo TS,
 * para existir uma única implementação, testada.
 *
 * Convenções do quadro bruto:
 * - Coordenadas de imagem em pixels, imagem SEM espelhamento (como uma foto
 *   tirada de frente para a pessoa: o olho direito do cliente aparece à esquerda).
 * - OD/OE são os olhos do cliente (anatômicos), não os lados da imagem.
 */

export type Ponto2D = { x: number; y: number };
export type Ponto3D = { x: number; y: number; z: number };

/** Intrínsecos da câmera em pixels, na mesma resolução das coordenadas dos landmarks. */
export type Intrinsecos = { fx: number; fy: number; cx: number; cy: number };

/**
 * Ângulos da cabeça em graus; 0 = de frente para a câmera. Os sinais importam,
 * porque a medição corrige a pose: guinada positiva = rosto apontando para a
 * direita da imagem; arfagem positiva = para baixo; rolagem positiva = olho
 * esquerdo do cliente mais baixo na imagem.
 */
export type Pose = { guinada: number; arfagem: number; rolagem: number };

export type RostoBruto = {
  /** Centro da íris do OD (landmark 468 do MediaPipe). */
  pupilaOD: Ponto2D;
  /** Centro da íris do OE (landmark 473). */
  pupilaOE: Ponto2D;
  /** Contorno da íris do OD, 4 pontos em ordem cíclica (469–472). */
  irisOD: [Ponto2D, Ponto2D, Ponto2D, Ponto2D];
  /** Contorno da íris do OE, 4 pontos em ordem cíclica (474–477). */
  irisOE: [Ponto2D, Ponto2D, Ponto2D, Ponto2D];
  /** Ponte do nariz, entre os olhos (landmark 168). */
  ponte: Ponto2D;
  pose: Pose;
  /** Abertura de cada olho, 0 (fechado) a 1 (aberto): 1 − blendshape eyeBlink. */
  aberturaOD: number;
  aberturaOE: number;
};

/** Centros dos globos oculares em mm, no sistema da câmera (ARKit). */
export type ProfundidadeBruta = { olhoOD: Ponto3D; olhoOE: Ponto3D };

export type QuadroBruto = {
  /** Instante do quadro em ms. */
  t: number;
  largura: number;
  altura: number;
  intrinsecos: Intrinsecos;
  /** Luminância média do quadro, 0 a 1. */
  luminancia: number;
  /** null quando nenhum rosto foi detectado. */
  rosto: RostoBruto | null;
  /** Só em iPhones com Face ID (ARKit). */
  profundidade?: ProfundidadeBruta;
};

export type MetodoEscala = 'iris' | 'profundidade';

/** Medidas de um quadro, em mm (ponto flutuante), já convertidas para visão de longe. */
export type MedidaQuadro = {
  dnpOD: number;
  dnpOE: number;
  dp: number;
  /** Distância estimada da câmera ao plano das pupilas, em mm. */
  distancia: number;
};

export type Confianca = 'alta' | 'media' | 'baixa';

/**
 * Resultado final de um método de escala. Medidas em décimos de mm, inteiros (ADR 0007).
 * dp = dnpOD + dnpOE, para ficar coerente com o que a ótica espera.
 */
export type ResultadoMetodo = {
  metodo: MetodoEscala;
  dnpOD: number;
  dnpOE: number;
  dp: number;
  confianca: Confianca;
  /** Desvio robusto da DP entre quadros, em mm. */
  dispersaoDp: number;
  quadrosUsados: number;
  quadrosDescartados: number;
};
