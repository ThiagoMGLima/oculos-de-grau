import { olhosNoMapa, reta } from './geometria';
import type { Parametros } from './parametros';
import { linhaMediaDoNariz, pontoDaPele } from './superficie';
import type { Ponto2D, QuadroBruto, Sensor } from './tipos';
import { produtoEscalar, subtrair, unitario } from './vetores';

/**
 * Conferências do sensor de profundidade. Existem porque um erro de escala ou de
 * alinhamento é igual em todos os quadros: a medida se repete bem e sai errada.
 */

export function lerSensor({ mapa, intrinsecos }: QuadroBruto): Sensor | undefined {
  if (!mapa) return undefined;
  return {
    fxImagem: intrinsecos.fx,
    ...(mapa.fxNaImagem !== undefined && { fxMapa: mapa.fxNaImagem }),
    ...(mapa.larguraReferencia !== undefined && { larguraReferencia: mapa.larguraReferencia }),
    ...(mapa.absoluta !== undefined && { absoluta: mapa.absoluta }),
  };
}

/** A distância é só relativa, ou o mapa e a imagem não são da mesma câmera calibrada. */
export function sensorDuvidoso(
  { absoluta, fxMapa, fxImagem }: Sensor,
  { diferencaFocalMaxima }: Pick<Parametros, 'diferencaFocalMaxima'>,
): boolean {
  return absoluta === false || (fxMapa !== undefined && Math.abs(fxMapa / fxImagem - 1) > diferencaFocalMaxima);
}

/**
 * Distância real, em mm, entre dois pontos da imagem, com a mesma escala que a
 * medição usa (distância focal da imagem e profundidade do mapa). Serve para
 * fotografar um gabarito de tamanho conhecido e conferir a escala do aparelho.
 */
export function distanciaNoMapa({ mapa, intrinsecos }: QuadroBruto, a: Ponto2D, b: Ponto2D): number | null {
  if (!mapa) return null;
  // A distância aproximada só define o tamanho da janela lida em volta de cada ponto.
  const [pa, pb] = [a, b].map((p) => pontoDaPele(mapa, reta(p, intrinsecos), 400));
  if (!pa || !pb) return null;
  const d = subtrair(pb, pa);
  return Math.hypot(d.x, d.y, d.z);
}

export type AmostraAlinhamento = {
  /** Posição da ponte do nariz em relação ao eixo da câmera, em mm. */
  posicao: number;
  /** Quanto o meio do nariz no mapa fica para o lado do meio do nariz na imagem, em mm. */
  diferenca: number;
};

/**
 * Compara, num quadro, o meio do nariz visto no mapa com o visto na imagem.
 * Sozinha a diferença diz pouco (o ponto do MediaPipe erra ~0,6 mm, sempre para
 * o mesmo lado em cada pessoa); o que importa é ela mudar com a posição do rosto.
 */
export function amostrarAlinhamento(quadro: QuadroBruto, parametros: Parametros): AmostraAlinhamento | null {
  const { rosto, mapa, intrinsecos } = quadro;
  const olhos = olhosNoMapa(quadro, parametros);
  if (!rosto || !mapa || !olhos) return null;
  const { od, oe } = olhos;
  const ponte = pontoDaPele(mapa, reta(rosto.ponte, intrinsecos), (od.z + oe.z) / 2);
  const noMapa = linhaMediaDoNariz(mapa, od, oe, rosto.pose);
  if (!ponte || noMapa === null) return null;
  const naImagem = produtoEscalar(subtrair(ponte, od), unitario(subtrair(oe, od)));
  return { posicao: ponte.x, diferenca: noMapa - naImagem };
}

/** Quanto o rosto precisa andar de um lado ao outro para a conta valer, em mm. */
const AMPLITUDE_MINIMA_MM = 60;
const AMOSTRAS_MINIMAS = 20;
/** No teste sintético, um mapa alinhado dá 0,3 ± 0,5%; o defeito conhecido do ARKit, 5,3 ± 0,5%. */
const DESVIO_MAXIMO = 0.02;

/**
 * Com o rosto indo de um lado ao outro da imagem, diz se o mapa e a imagem estão
 * na mesma escala. `desvio` é a fração a mais (ou a menos) do mapa.
 *
 * As distâncias focais não bastam: no defeito descrito para o iPhone XR e alguns
 * iPads, o ARKit informa o mesmo valor para os dois e o mapa vem 5% mais aberto.
 */
export function alinhamentoDoMapa(
  amostras: readonly AmostraAlinhamento[],
): { amplitude: number; pronto: false } | { amplitude: number; pronto: true; desvio: number; alinhado: boolean } {
  const posicoes = amostras.map((a) => a.posicao);
  const amplitude = amostras.length ? Math.max(...posicoes) - Math.min(...posicoes) : 0;
  if (amostras.length < AMOSTRAS_MINIMAS || amplitude < AMPLITUDE_MINIMA_MM) return { amplitude, pronto: false };

  const media = (v: readonly number[]) => v.reduce((s, x) => s + x, 0) / v.length;
  const [mx, my] = [media(posicoes), media(amostras.map((a) => a.diferenca))];
  const desvio =
    amostras.reduce((s, a) => s + (a.posicao - mx) * (a.diferenca - my), 0) /
    amostras.reduce((s, a) => s + (a.posicao - mx) ** 2, 0);
  return { amplitude, pronto: true, desvio, alinhado: Math.abs(desvio) <= DESVIO_MAXIMO };
}
