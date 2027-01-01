import { describe, expect, it } from 'vitest';

import { formatarMm, lerMm, montarRegistro } from './registro';

describe('lerMm', () => {
  it('aceita vírgula ou ponto e devolve décimos de mm', () => {
    expect(lerMm('31,5')).toBe(315);
    expect(lerMm('31.5')).toBe(315);
    expect(lerMm(' 63 ')).toBe(630);
  });

  it('recusa vazio, texto e mais de uma casa decimal', () => {
    expect(lerMm('')).toBeNull();
    expect(lerMm('abc')).toBeNull();
    expect(lerMm('31,25')).toBeNull();
  });
});

describe('formatarMm', () => {
  it('mostra em mm com vírgula', () => {
    expect(formatarMm(315)).toBe('31,5 mm');
  });
});

describe('montarRegistro', () => {
  it('junta referência e resultados por método', () => {
    const registro = montarRegistro({
      participante: 'P07',
      aparelho: 'iPhone 14',
      versaoSistema: '26.2',
      referencia: { dnpOD: '31,5', dnpOE: '32' },
      resultado: {
        iris: { metodo: 'iris', dnpOD: 312, dnpOE: 322, dp: 634, confianca: 'media', dispersaoDp: 0.3, dispersaoDnp: 0.3, quadrosUsados: 30, quadrosDescartados: 0 },
        mapa: { metodo: 'mapa', dnpOD: 314, dnpOE: 321, dp: 635, confianca: 'alta', dispersaoDp: 0.2, dispersaoDnp: 0.2, diametroIrisMm: 11.8, sensor: { fxImagem: 1270, fxMapa: 1271, absoluta: true }, quadrosUsados: 30, quadrosDescartados: 0 },
      },
      data: new Date('2027-01-10T12:00:00Z'),
    });
    expect(registro).toEqual({
      participante: 'P07',
      aparelho: 'iPhone 14',
      sistema: 'ios',
      versaoSistema: '26.2',
      data: '2027-01-10T12:00:00.000Z',
      referencia: { dnpOD: 315, dnpOE: 320, dp: 635 },
      resultados: {
        iris: { dnpOD: 312, dnpOE: 322, dp: 634, confianca: 'media', dispersaoDp: 0.3 },
        mapa: { dnpOD: 314, dnpOE: 321, dp: 635, confianca: 'alta', dispersaoDp: 0.2, diametroIrisMm: 11.8, sensor: { fxImagem: 1270, fxMapa: 1271, absoluta: true } },
      },
    });
  });

  it('sem referência válida, não monta', () => {
    expect(
      montarRegistro({
        participante: 'P07',
        aparelho: 'iPhone 14',
        referencia: { dnpOD: '', dnpOE: '32' },
        resultado: {},
        data: new Date(),
      }),
    ).toBeNull();
  });
});
