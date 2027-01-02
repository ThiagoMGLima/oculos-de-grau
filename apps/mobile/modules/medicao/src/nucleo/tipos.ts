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
  /**
   * Cantos internos dos olhos (landmarks 133 e 362). Ficam quase no plano das pupilas:
   * o meio deles anda menos que a ponte quando a cabeça vira.
   */
  cantoOD?: Ponto2D;
  cantoOE?: Ponto2D;
  pose: Pose;
  /** Abertura de cada olho, 0 (fechado) a 1 (aberto): 1 − blendshape eyeBlink. */
  aberturaOD: number;
  aberturaOE: number;
};

/**
 * Pedaço da imagem em volta de um olho, em tons de cinza (0 a 255), linha a
 * linha, na resolução original da câmera. Só existe na memória durante a medição.
 */
export type RecorteOlho = {
  /** Posição do primeiro pixel do recorte na imagem inteira. */
  x: number;
  y: number;
  largura: number;
  altura: number;
  pixels: ArrayLike<number>;
};

/**
 * Pedaço do mapa de profundidade do TrueDepth que cobre os olhos e o nariz, em
 * pé e sem espelho como a imagem, no mesmo sistema de câmera.
 */
export type MapaProfundidade = {
  /** Intrínsecos do mapa inteiro (640×480 no iPhone), em pixels do mapa. */
  intrinsecos: Intrinsecos;
  /** Posição do primeiro ponto do recorte no mapa inteiro. */
  x: number;
  y: number;
  largura: number;
  altura: number;
  /** Distância ao plano da câmera em mm, linha a linha; 0 ou NaN = sem leitura. */
  mm: ArrayLike<number>;
  /** O sensor garante a distância em valor absoluto, e não só relativa (AVDepthData.Accuracy). */
  absoluta?: boolean;
  /**
   * Distância focal do mapa convertida para a resolução da imagem; deve bater com
   * a da imagem. Ausente quando o mapa vem sem calibração própria.
   */
  fxNaImagem?: number;
  /** Largura da imagem a que a calibração do mapa se refere, em pixels (AVCameraCalibrationData). */
  larguraReferencia?: number;
};

/** O que o aparelho informou sobre o sensor de profundidade. Vai para o registro do teste de precisão. */
export type Sensor = {
  /** Distâncias focais da imagem e do mapa, as duas na resolução da imagem. */
  fxImagem: number;
  fxMapa?: number;
  larguraReferencia?: number;
  absoluta?: boolean;
};

/** Centros dos globos oculares em mm, no sistema da câmera (ARKit). */
export type ProfundidadeBruta = { olhoOD: Ponto3D; olhoOE: Ponto3D };

/**
 * Como o iOS capturou o quadro. Só para o diagnóstico: nada daqui entra na
 * medição. Ausente na web.
 */
export type Captura = {
  /** Instante do mapa em ms, no mesmo relógio de `t`. O sensor e a câmera não disparam juntos. */
  instanteMapa?: number;
  /** O iOS suavizou o mapa com o de quadros vizinhos. */
  mapaFiltrado?: boolean;
  /** O mapa veio com calibração própria. */
  mapaCalibrado?: boolean;
  /** Tamanho do mapa inteiro, em pé como a imagem. */
  mapaLargura?: number;
  mapaAltura?: number;
  /** Tamanho a que a calibração do mapa se refere, na orientação do sensor. */
  larguraReferencia?: number;
  alturaReferencia?: number;
  /** Formato de vídeo pedido ao ARKit; `camera` é o AVCaptureDevice.DeviceType. */
  formato?: { largura: number; altura: number; quadrosPorSegundo: number; camera: string };
  /** Rotação ou espelhamento aplicado para pôr a imagem em pé: matriz 2×2, linha a linha. */
  orientacao: number[];
  processamentoMs: number;
};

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
  /** Imagem dos olhos na resolução da câmera, para achar a borda da íris com precisão. */
  recortes?: { od: RecorteOlho; oe: RecorteOlho };
  /** Só em iPhones com Face ID, e só nos quadros em que o sensor de profundidade também leu. */
  mapa?: MapaProfundidade;
  captura?: Captura;
};

/**
 * 'profundidade' usa os olhos que o ARKit estima; 'mapa' usa o mapa de
 * profundidade do sensor direto. O teste de precisão compara os dois.
 */
export type MetodoEscala = 'iris' | 'profundidade' | 'mapa';

/** Medidas de um quadro, em mm (ponto flutuante), já convertidas para visão de longe. */
export type MedidaQuadro = {
  dnpOD: number;
  dnpOE: number;
  dp: number;
  /** Só no método do mapa: a DNP do OD com o meio do rosto visto na imagem, para conferir o do mapa. */
  dnpODImagem?: number;
  /** Distância estimada da câmera ao plano das pupilas, em mm. */
  distancia: number;
  /** Diâmetro da íris em mm, quando a escala não vem dela e a borda foi achada. */
  diametroIris?: number;
};

/**
 * Quanto dá para confiar na medida, e não só o quanto ela se repete:
 * - alta: mapa de profundidade, num modelo de aparelho já conferido com gabarito;
 * - media: há medida do sensor, mas a escala deste modelo ainda não foi conferida;
 * - baixa: não serve para fazer lentes (só a íris, medida instável ou sensor duvidoso).
 */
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
  /**
   * O mesmo para a DNP que mais varia, em mm. Se o meio do nariz treme, uma DNP
   * ganha o que a outra perde e a DP não muda: só aqui aparece.
   */
  dispersaoDnp: number;
  /**
   * Diâmetro da íris medido, em mm. Em adultos fica perto de 11,8: serve para
   * conferir a escala sem depender de outra referência.
   */
  diametroIrisMm?: number;
  /** Só no método do mapa. */
  sensor?: Sensor;
  /** Só no método do mapa: o meio do nariz lido no sensor não bateu com o da imagem, e as DNPs saíram pela imagem. */
  narizPelaImagem?: true;
  quadrosUsados: number;
  quadrosDescartados: number;
};
