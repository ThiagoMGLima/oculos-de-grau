import { describe, expect, it } from 'vitest';

import { analisar, blandAltman } from './analise.ts';
import type { Criterio, RegistroTeste } from './registro.ts';

const CRITERIO: Criterio = {
  dp: { toleranciaMm: 1, percentualMinimo: 90 },
  dnp: { toleranciaMm: 0.5, percentualMinimo: 80 },
  erroMedioMaximoDpMm: 0.7,
};

function registro(
  participante: string,
  aparelho: string,
  ref: [number, number],
  iris: [number, number],
  profundidade?: [number, number],
): RegistroTeste {
  const medidas = ([od, oe]: [number, number]) => ({ dnpOD: od, dnpOE: oe, dp: od + oe });
  return {
    participante,
    aparelho,
    sistema: aparelho.startsWith('iPhone') ? 'ios' : 'android',
    data: '2027-01-10',
    referencia: medidas(ref),
    resultados: {
      iris: { ...medidas(iris), confianca: 'alta' },
      ...(profundidade && { profundidade: { ...medidas(profundidade), confianca: 'alta' } }),
    },
  };
}

describe('blandAltman', () => {
  it('viés é a média das diferenças e os limites são ±1,96 desvio', () => {
    const r = blandAltman([1, 2, 3]);
    expect(r.vies).toBe(2);
    expect(r.limiteInferior).toBeCloseTo(2 - 1.96, 5);
    expect(r.limiteSuperior).toBeCloseTo(2 + 1.96, 5);
  });
});

describe('analisar', () => {
  const registros = [
    // Erros em décimos de mm: DP +3, DNPs +2/+1
    registro('P01', 'iPhone 13', [310, 320], [312, 321], [310, 320]),
    // DP −15 (fora de ±1 mm), DNPs −10/−5
    registro('P02', 'iPhone 13', [300, 330], [290, 325], [301, 330]),
    registro('P01', 'Moto G84', [310, 320], [311, 320]),
    registro('P02', 'Moto G84', [300, 330], [303, 329]),
  ];

  it('separa por método e por aparelho', () => {
    const r = analisar(registros, CRITERIO);
    expect(r.grupos.map((g) => `${g.metodo}/${g.aparelho}`)).toEqual([
      'iris/todos',
      'iris/iPhone 13',
      'iris/Moto G84',
      'profundidade/todos',
      'profundidade/iPhone 13',
    ]);
  });

  it('calcula erro médio absoluto e percentuais dentro da tolerância, em mm', () => {
    const iphoneIris = analisar(registros, CRITERIO).grupos.find(
      (g) => g.metodo === 'iris' && g.aparelho === 'iPhone 13',
    )!;
    expect(iphoneIris.n).toBe(2);
    expect(iphoneIris.dp.erroMedioAbsoluto).toBeCloseTo((0.3 + 1.5) / 2);
    expect(iphoneIris.dp.percentualDentro).toBe(50);
    // DNPs: 0,2 / 0,1 / 1,0 / 0,5 → 3 de 4 dentro de ±0,5 mm
    expect(iphoneIris.dnp.percentualDentro).toBe(75);
    expect(iphoneIris.dp.blandAltman.vies).toBeCloseTo((0.3 - 1.5) / 2);
  });

  it('avalia o critério por grupo', () => {
    const r = analisar(registros, CRITERIO);
    const grupo = (metodo: string, aparelho: string) =>
      r.grupos.find((g) => g.metodo === metodo && g.aparelho === aparelho)!;
    expect(grupo('profundidade', 'iPhone 13').aprovado).toBe(true);
    expect(grupo('iris', 'iPhone 13').aprovado).toBe(false);
  });

  it('conta participantes distintos', () => {
    expect(analisar(registros, CRITERIO).participantes).toBe(2);
  });
});
