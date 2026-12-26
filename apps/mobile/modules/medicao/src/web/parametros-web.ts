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
  distanciaMinimaMm: 250,
  distanciaMaximaMm: 600,
};
