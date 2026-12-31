/**
 * Constantes da medição. As anatômicas são médias populacionais: o teste de
 * precisão da fase 0 serve também para calibrá-las.
 */
export type Parametros = {
  /** Diâmetro horizontal da íris visível (HVID), média adulta ~11,7 mm (DP populacional ~0,5 mm). */
  diametroIrisMm: number;
  /**
   * Do plano da pupila ao centro de rotação do olho. Na horizontal, o centro de
   * rotação fica 15,3 mm atrás do ápice da córnea (Ohlendorf et al., 2022, 59
   * olhos) e a pupila ~3,6 mm atrás dele. Não varia com o grau da receita.
   * Usado na correção de convergência: o cliente olha para a câmera, a ~40 cm.
   */
  pupilaAoCentroRotacaoMm: number;
  /** Do centro do globo ocular (origem do olho no ARKit) ao plano da pupila. */
  centroOlhoAPupilaMm: number;
  /**
   * Quanto a pele das pálpebras, na faixa amostrada pelo método do mapa, fica à
   * frente do plano da pupila. Vem dos rostos sintéticos; calibrar no piloto.
   */
  palpebraAFrenteDaPupilaMm: number;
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
  /** Com menos quadros que isto, a confiança é baixa. */
  quadrosMinimos: number;
  /**
   * Quadros em que a borda da íris não apareceu bem (pálpebra caída, cílios,
   * íris de tamanho impossível) antes de desistir dela e medir pelo MediaPipe,
   * com confiança baixa.
   */
  quadrosSemBordaMaximos: number;
  /** Faixa plausível do diâmetro da íris em adultos, em mm; fora dela, a escala está errada. */
  diametroIrisPlausivelMm: [number, number];
  /** Quadro descartado se alguma medida se afasta da mediana mais que isto × desvio robusto. */
  limiteOutlier: number;
  /** Piso do desvio robusto usado no corte de outliers, em mm (evita descartar tudo quando a dispersão é quase zero). */
  pisoDesvioMm: number;
  dispersaoAltaMm: number;
  dispersaoMediaMm: number;
  fracaoDescarteMaxima: number;

  // Sensor de profundidade
  /**
   * A escala deste modelo de aparelho já foi conferida com gabarito (ver
   * aparelhos-conferidos.ts). Sem isso, a confiança não passa de média: um erro
   * de escala se repete igual em todos os quadros e não aparece na dispersão.
   */
  escalaConferida: boolean;
  /** Diferença máxima entre as distâncias focais do mapa e da imagem, em fração. */
  diferencaFocalMaxima: number;
};

export const PARAMETROS_PADRAO: Parametros = {
  diametroIrisMm: 11.7,
  pupilaAoCentroRotacaoMm: 11.7,
  centroOlhoAPupilaMm: 8.5,
  palpebraAFrenteDaPupilaMm: 3,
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
  quadrosMinimos: 8,
  quadrosSemBordaMaximos: 90,
  diametroIrisPlausivelMm: [10.5, 13.1],
  limiteOutlier: 3,
  pisoDesvioMm: 0.2,
  dispersaoAltaMm: 0.5,
  dispersaoMediaMm: 1,
  fracaoDescarteMaxima: 0.3,

  escalaConferida: false,
  diferencaFocalMaxima: 0.01,
};
