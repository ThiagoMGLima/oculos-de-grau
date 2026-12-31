import { distanciaDoRosto } from './geometria';
import type { Parametros } from './parametros';
import type { QuadroBruto } from './tipos';

export type Problema =
  | 'sem_rosto'
  | 'rosto_virado'
  | 'olhos_fechados'
  /** A pálpebra ou os cílios cobrem a borda da íris. Não sai daqui: é a sessão que descobre. */
  | 'iris_encoberta'
  | 'muito_perto'
  | 'muito_longe'
  | 'pouca_luz'
  | 'luz_demais'
  | 'fora_do_centro';

/**
 * Checagens em tempo real: o quadro só entra na medição se a lista vier vazia. A tela
 * mostra o primeiro problema. A distância vem antes: acertá-la muda a pose e o centro.
 */
export function checarQuadro(quadro: QuadroBruto, parametros: Parametros): Problema[] {
  const { rosto } = quadro;
  if (!rosto) return ['sem_rosto'];

  const problemas: Problema[] = [];
  const distancia = distanciaDoRosto(quadro, parametros);
  if (distancia !== null && distancia < parametros.distanciaMinimaMm) problemas.push('muito_perto');
  if (distancia !== null && distancia > parametros.distanciaMaximaMm) problemas.push('muito_longe');

  const { guinada, arfagem, rolagem } = rosto.pose;
  if (
    Math.max(Math.abs(guinada), Math.abs(rolagem)) > parametros.anguloMaximoGraus ||
    Math.abs(arfagem) > parametros.arfagemMaximaGraus
  ) {
    problemas.push('rosto_virado');
  }

  if (Math.min(rosto.aberturaOD, rosto.aberturaOE) < parametros.aberturaMinimaOlho) {
    problemas.push('olhos_fechados');
  }

  if (quadro.luminancia < parametros.luminanciaMinima) problemas.push('pouca_luz');
  if (quadro.luminancia > parametros.luminanciaMaxima) problemas.push('luz_demais');

  const { cx, cy } = quadro.intrinsecos;
  const limite = parametros.descentralizacaoMaxima;
  if (
    Math.abs(rosto.ponte.x - cx) > limite * quadro.largura ||
    Math.abs(rosto.ponte.y - cy) > limite * quadro.altura
  ) {
    problemas.push('fora_do_centro');
  }

  return problemas;
}
