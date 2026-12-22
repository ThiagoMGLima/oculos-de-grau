import { describe, expect, it } from 'vitest';

import { agregar, mediana } from './agregacao';
import { PARAMETROS_PADRAO } from './parametros';
import type { MedidaQuadro } from './tipos';

/** Ruído determinístico entre −amplitude e +amplitude. */
const ruido = (i: number, amplitude: number) => Math.sin(i * 12.9898) * amplitude;

function medidas(n: number, base: { dnpOD: number; dnpOE: number }, amplitude: number) {
  return Array.from({ length: n }, (_, i): MedidaQuadro => {
    const dnpOD = base.dnpOD + ruido(i, amplitude);
    const dnpOE = base.dnpOE + ruido(i + 100, amplitude);
    return { dnpOD, dnpOE, dp: dnpOD + dnpOE, distancia: 400 };
  });
}

describe('mediana', () => {
  it('ímpar e par', () => {
    expect(mediana([3, 1, 2])).toBe(2);
    expect(mediana([4, 1, 3, 2])).toBe(2.5);
  });
});

describe('agregar', () => {
  it('sem quadros, não há resultado', () => {
    expect(agregar([], 'iris', PARAMETROS_PADRAO)).toBeNull();
  });

  it('devolve medianas em décimos de mm, com DP = soma das DNPs', () => {
    const r = agregar(medidas(30, { dnpOD: 31.24, dnpOE: 32.46 }, 0.2), 'iris', PARAMETROS_PADRAO)!;
    expect(r.metodo).toBe('iris');
    expect(Math.abs(r.dnpOD - 312)).toBeLessThanOrEqual(1);
    expect(Math.abs(r.dnpOE - 325)).toBeLessThanOrEqual(1);
    expect(Number.isInteger(r.dnpOD) && Number.isInteger(r.dnpOE)).toBe(true);
    expect(r.dp).toBe(r.dnpOD + r.dnpOE);
    expect(r.quadrosUsados).toBe(30);
  });

  it('descarta quadros discrepantes', () => {
    const quadros = medidas(30, { dnpOD: 31, dnpOE: 32 }, 0.2);
    quadros[5] = { dnpOD: 36, dnpOE: 32, dp: 68, distancia: 400 };
    quadros[17] = { dnpOD: 31, dnpOE: 27, dp: 58, distancia: 400 };
    const r = agregar(quadros, 'iris', PARAMETROS_PADRAO)!;
    expect(r.quadrosDescartados).toBe(2);
    expect(r.quadrosUsados).toBe(28);
    expect(Math.abs(r.dnpOD - 310)).toBeLessThanOrEqual(1);
  });

  it('quadros idênticos não são descartados', () => {
    const r = agregar(medidas(30, { dnpOD: 31, dnpOE: 32 }, 0), 'iris', PARAMETROS_PADRAO)!;
    expect(r.quadrosDescartados).toBe(0);
    expect(r.confianca).toBe('alta');
  });

  it('confiança cai com a dispersão', () => {
    const conf = (amplitude: number) =>
      agregar(medidas(30, { dnpOD: 31, dnpOE: 32 }, amplitude), 'iris', PARAMETROS_PADRAO)!
        .confianca;
    expect(conf(0.2)).toBe('alta');
    expect(conf(0.5)).toBe('media');
    expect(conf(2)).toBe('baixa');
  });

  it('confiança baixa quando muitos quadros são descartados', () => {
    const quadros = medidas(30, { dnpOD: 31, dnpOE: 32 }, 0.1);
    for (let i = 0; i < 10; i++) quadros[i] = { dnpOD: 40, dnpOE: 32, dp: 72, distancia: 400 };
    expect(agregar(quadros, 'iris', PARAMETROS_PADRAO)!.confianca).toBe('baixa');
  });
});
