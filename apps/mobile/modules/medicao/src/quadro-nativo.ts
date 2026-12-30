import type { MapaProfundidade, QuadroBruto } from './nucleo/tipos';

/**
 * O quadro como chega do Swift: campos ausentes são omitidos (em vez de null) e
 * o mapa de profundidade vem como bytes de Float32.
 */
export type QuadroNativo = Omit<QuadroBruto, 'rosto' | 'mapa'> & {
  rosto?: QuadroBruto['rosto'];
  mapa?: Omit<MapaProfundidade, 'mm'> & { mm: Uint8Array };
};

export function lerQuadroNativo({ rosto, mapa, ...resto }: QuadroNativo): QuadroBruto {
  const quadro: QuadroBruto = { ...resto, rosto: rosto ?? null };
  if (mapa) {
    // slice() copia para um buffer próprio: Float32Array exige início múltiplo de 4.
    quadro.mapa = { ...mapa, mm: new Float32Array(mapa.mm.slice().buffer) };
  }
  return quadro;
}
