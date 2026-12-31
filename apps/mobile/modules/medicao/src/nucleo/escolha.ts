import { sensorDuvidoso } from './conferencia';
import { PARAMETROS_PADRAO, type Parametros } from './parametros';
import type { ResultadoSessao } from './sessao';
import type { ResultadoMetodo } from './tipos';

/** Por que a medição não serve para a compra. A tela traduz em uma dica. */
export type MotivoRepetir =
  /** O sensor de profundidade não leu o rosto, ou leu em pouquíssimos quadros. */
  | 'sem_leitura'
  /** O aparelho informa dados que não batem: é do aparelho, repetir não deve resolver. */
  | 'sensor_duvidoso'
  /** A borda da íris não apareceu em nenhum quadro (pálpebra, cílios, reflexo). */
  | 'olhos_encobertos'
  /** Medidas que não se repetem, ou confiança baixa sem uma causa mais clara. */
  | 'instavel';

export type Escolha =
  | { tipo: 'pronta'; medida: ResultadoMetodo }
  | { tipo: 'repetir'; motivo: MotivoRepetir };

/**
 * Decide se a sessão tem uma medida que serve para a compra.
 *
 * Com o sensor de profundidade, só vale o método do mapa: os outros erram bem
 * mais, e trocar de método sem avisar faria a medida mudar de uma vez para a
 * outra sem ninguém saber por quê. Sem o sensor, só existe a íris, sempre com
 * confiança baixa e com o aviso na tela.
 */
export function escolherResultado(
  { mapa, iris }: ResultadoSessao,
  { temSensor }: { temSensor: boolean },
  parametros: Parametros = PARAMETROS_PADRAO,
): Escolha {
  if (!temSensor) return iris ? { tipo: 'pronta', medida: iris } : { tipo: 'repetir', motivo: 'instavel' };
  if (!mapa) return { tipo: 'repetir', motivo: 'sem_leitura' };
  if (mapa.confianca === 'baixa') return { tipo: 'repetir', motivo: motivoDaConfiancaBaixa(mapa, parametros) };
  return { tipo: 'pronta', medida: mapa };
}

/** Do motivo mais específico para o mais geral. */
function motivoDaConfiancaBaixa(mapa: ResultadoMetodo, parametros: Parametros): MotivoRepetir {
  if (mapa.sensor && sensorDuvidoso(mapa.sensor, parametros)) return 'sensor_duvidoso';
  if (mapa.quadrosUsados + mapa.quadrosDescartados < parametros.quadrosMinimos) return 'sem_leitura';
  // O diâmetro da íris só é medido nos quadros em que a borda apareceu.
  if (mapa.diametroIrisMm === undefined) return 'olhos_encobertos';
  return 'instavel';
}
