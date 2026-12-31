import { PARAMETROS_PADRAO, type Parametros } from '../nucleo/parametros';

/**
 * Parâmetros para o navegador, onde a distância focal é estimada e a pose vem
 * do modelo (sem ARKit): tolerâncias um pouco mais largas para a distância e a
 * pose, sem mexer na agregação.
 */
export const PARAMETROS_WEB: Parametros = {
  ...PARAMETROS_PADRAO,
  anguloMaximoGraus: 8,
  // A arfagem estimada pelo modelo no navegador é a menos confiável dos três ângulos.
  arfagemMaximaGraus: 15,
  // A faixa do iPhone com mais folga, para a distância focal estimada e para o oval menor
  // das webcams, em que o rosto a 30 cm não caberia na tela (ver `ovalDoRosto`).
  distanciaMinimaMm: 240,
  distanciaMaximaMm: 500,
  // A prévia é cortada para caber na tela: com a tolerância nativa, o rosto
  // podia estar meio fora do oval e mesmo assim ser aceito.
  descentralizacaoMaxima: 0.1,
};
