/**
 * Constantes da medição. As anatômicas são médias populacionais: o teste de
 * precisão da fase 0 serve também para calibrá-las.
 */
export type Parametros = {
  /** Diâmetro horizontal da íris visível (HVID), média adulta ~11,7 mm (DP populacional ~0,5 mm). */
  diametroIrisMm: number;
  /**
   * Do plano da pupila ao centro de rotação do olho. O centro de rotação fica
   * ~13,5 mm atrás do ápice da córnea e a pupila ~3,5 mm atrás dele.
   * Usado na correção de convergência: o cliente olha para a câmera, a ~40 cm.
   */
  pupilaAoCentroRotacaoMm: number;
  /** Do centro do globo ocular (origem do olho no ARKit) ao plano da pupila. */
  centroOlhoAPupilaMm: number;
  /** Quanto a ponte do nariz (landmark 168) fica à frente do plano das pupilas. */
  ponteAFrenteDasPupilasMm: number;

  // Checagens em tempo real
  /** Limite de guinada e rolagem. */
  anguloMaximoGraus: number;
  /**
   * Limite de arfagem (cabeça para cima ou para baixo). Separado porque pesa
   * pouco na DNP, que é horizontal, enquanto a guinada distorce OD × OE.
   */
  arfagemMaximaGraus: number;
  aberturaMinimaOlho: number;
  distanciaMinimaMm: number;
  distanciaMaximaMm: number;
  luminanciaMinima: number;
  luminanciaMaxima: number;
  /** Desvio máximo da ponte do nariz em relação ao centro óptico, em fração da largura da imagem. */
  descentralizacaoMaxima: number;
  /**
   * Tempo que o rosto precisa ficar bem posicionado antes de os quadros
   * contarem, em ms. Evita medir enquanto a pessoa ainda se ajeita; volta a
   * valer sempre que algum quadro falha nas checagens.
   */
  preparoMs: number;

  // Agregação
  quadrosAlvo: number;
  /** Quadro descartado se alguma medida se afasta da mediana mais que isto × desvio robusto. */
  limiteOutlier: number;
  /** Piso do desvio robusto usado no corte de outliers, em mm (evita descartar tudo quando a dispersão é quase zero). */
  pisoDesvioMm: number;
  dispersaoAltaMm: number;
  dispersaoMediaMm: number;
  fracaoDescarteMaxima: number;
};

export const PARAMETROS_PADRAO: Parametros = {
  diametroIrisMm: 11.7,
  pupilaAoCentroRotacaoMm: 10,
  centroOlhoAPupilaMm: 8.5,
  ponteAFrenteDasPupilasMm: 12,

  anguloMaximoGraus: 5,
  arfagemMaximaGraus: 5,
  aberturaMinimaOlho: 0.6,
  distanciaMinimaMm: 300,
  distanciaMaximaMm: 500,
  luminanciaMinima: 0.25,
  luminanciaMaxima: 0.85,
  descentralizacaoMaxima: 0.15,
  preparoMs: 1500,

  quadrosAlvo: 30,
  limiteOutlier: 3,
  pisoDesvioMm: 0.2,
  dispersaoAltaMm: 0.5,
  dispersaoMediaMm: 1,
  fracaoDescarteMaxima: 0.3,
};
