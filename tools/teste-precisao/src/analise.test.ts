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

describe('repetições, segunda leitura e navegador', () => {
  const base = registro('P01', 'iPhone 14', [310, 320], [310, 320]);
  const comDp = (dp: number, tentativa: number): RegistroTeste => ({
    ...base,
    plataforma: 'navegador',
    tentativa,
    resultados: { iris: { dnpOD: dp / 2, dnpOE: dp / 2, dp, confianca: 'alta' } },
  });

  it('separa o navegador do app no mesmo aparelho', () => {
    const r = analisar([base, comDp(630, 1)], CRITERIO);
    expect(r.grupos.map((g) => g.aparelho)).toEqual(['todos', 'iPhone 14', 'iPhone 14 · navegador']);
  });

  it('mede a variação entre repetições da mesma pessoa no mesmo aparelho', () => {
    // DPs 62,0 / 63,0 / 64,0 → desvio-padrão 1,0 mm
    const r = analisar([comDp(620, 1), comDp(630, 2), comDp(640, 3)], CRITERIO);
    expect(r.grupos[0]!.repetibilidadeDp).toBeCloseTo(1);
  });

  it('sem repetições, não há repetibilidade', () => {
    expect(analisar([base], CRITERIO).grupos[0]!.repetibilidadeDp).toBeNull();
  });

  it('usa a média das duas leituras do pupilômetro como referência', () => {
    const r = analisar(
      [{ ...base, referencia2: { dnpOD: 320, dnpOE: 330, dp: 650 } }],
      CRITERIO,
    );
    // Referência DP = (630 + 650) / 2 = 640; app mediu 630 → −1,0 mm
    expect(r.grupos[0]!.dp.blandAltman.vies).toBeCloseTo(-1);
    expect(r.pupilometro).toEqual({ participantes: 1, diferencaMediaDpMm: 2 });
  });

  it('avisa quando o pupilômetro foi digitado diferente para a mesma pessoa', () => {
    const outro = { ...base, aparelho: 'iPhone 17 Pro', referencia: { dnpOD: 311, dnpOE: 320, dp: 631 } };
    expect(analisar([base, outro], CRITERIO).avisos).toEqual([
      'P01: o pupilômetro foi digitado com valores diferentes em registros diferentes.',
    ]);
    expect(analisar([base, comDp(630, 1)], CRITERIO).avisos).toEqual([]);
  });

  it('avisa quando a íris média de um aparelho denuncia escala errada', () => {
    const comIris = (diametro: number, pessoas: number) =>
      Array.from({ length: pessoas }, (_, i) => {
        const r = registro(`P${i}`, 'iPhone XR', [310, 320], [310, 320]);
        r.resultados.mapa = { dnpOD: 310, dnpOE: 320, dp: 630, confianca: 'alta', diametroIrisMm: diametro };
        return r;
      });
    const deEscala = (registros: RegistroTeste[]) =>
      analisar(registros, CRITERIO).avisos.filter((a) => a.includes('íris média'));
    expect(deEscala(comIris(11.8, 8))).toEqual([]);
    expect(deEscala(comIris(12.5, 8))).toHaveLength(1);
    // Com poucas pessoas, a média ainda pode ser só variação natural.
    expect(deEscala(comIris(12.5, 5))).toEqual([]);
  });
});

describe('avisos do sensor', () => {
  const comSensor = (sensor: NonNullable<RegistroTeste['resultados']['mapa']>['sensor']) => {
    const r = registro('P01', 'iPhone XR', [310, 320], [310, 320]);
    r.resultados.mapa = { dnpOD: 310, dnpOE: 320, dp: 630, confianca: 'media', sensor };
    return analisar([r, r], CRITERIO).avisos;
  };

  it('sem nada fora do lugar, não avisa', () => {
    expect(comSensor({ fxImagem: 1270, fxMapa: 1271, larguraReferencia: 4032, absoluta: true })).toEqual([]);
  });

  it('avisa uma vez por aparelho sobre distância relativa, focais diferentes e a referência suspeita', () => {
    expect(comSensor({ fxImagem: 1270, fxMapa: 1270, absoluta: false })).toEqual([expect.stringContaining('relativa')]);
    expect(comSensor({ fxImagem: 1270, fxMapa: 1200, absoluta: true })).toEqual([expect.stringContaining('não batem')]);
    expect(comSensor({ fxImagem: 1284, fxMapa: 1284, larguraReferencia: 3248, absoluta: true })).toEqual([
      expect.stringContaining('Conferir aparelho'),
    ]);
    expect(comSensor({ fxImagem: 1270, absoluta: true })).toEqual([expect.stringContaining('sem calibração')]);
  });
});
