import { describe, expect, it } from 'vitest';

import { agregar, conferirNariz, mediana, partesConcordam } from './agregacao';
import { PARAMETROS_PADRAO, type Parametros } from './parametros';
import type { MedidaQuadro, MetodoEscala } from './tipos';

/** Aparelho com a escala conferida com gabarito: o único caso em que cabe confiança alta. */
const CONFERIDO = { ...PARAMETROS_PADRAO, escalaConferida: true };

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
    const r = agregar(medidas(30, { dnpOD: 31, dnpOE: 32 }, 0), 'mapa', CONFERIDO)!;
    expect(r.quadrosDescartados).toBe(0);
    expect(r.confianca).toBe('alta');
  });

  it('meio do nariz tremendo: a DP nem mexe, mas a confiança cai', () => {
    const tremendo = (amplitude: number) =>
      Array.from({ length: 30 }, (_, i): MedidaQuadro => {
        const x = ruido(i, amplitude);
        return { dnpOD: 31 + x, dnpOE: 32 - x, dp: 63, distancia: 300 };
      });
    const instavel = agregar(tremendo(2.5), 'mapa', CONFERIDO)!;
    expect(instavel.dispersaoDp).toBeCloseTo(0);
    expect(instavel.dispersaoDnp).toBeGreaterThan(1);
    expect(instavel.confianca).toBe('baixa');
    expect(agregar(tremendo(0.3), 'mapa', CONFERIDO)!.confianca).toBe('alta');
  });

  it('confiança cai com a dispersão', () => {
    const conf = (amplitude: number) =>
      agregar(medidas(30, { dnpOD: 31, dnpOE: 32 }, amplitude), 'mapa', CONFERIDO)!
        .confianca;
    expect(conf(0.2)).toBe('alta');
    expect(conf(0.5)).toBe('media');
    expect(conf(2)).toBe('baixa');
  });

  it('confiança baixa quando muitos quadros são descartados', () => {
    const quadros = medidas(30, { dnpOD: 31, dnpOE: 32 }, 0.1);
    for (let i = 0; i < 10; i++) quadros[i] = { dnpOD: 40, dnpOE: 32, dp: 72, distancia: 400 };
    expect(agregar(quadros, 'mapa', PARAMETROS_PADRAO)!.confianca).toBe('baixa');
  });

  it('por mais que se repita, só chega a alta pelo mapa e em aparelho conferido', () => {
    const conf = (metodo: MetodoEscala, parametros: Parametros) =>
      agregar(medidas(30, { dnpOD: 31, dnpOE: 32 }, 0), metodo, parametros)!.confianca;
    expect(conf('mapa', PARAMETROS_PADRAO)).toBe('media');
    expect(conf('mapa', CONFERIDO)).toBe('alta');
    expect(conf('profundidade', CONFERIDO)).toBe('media');
    expect(conf('iris', CONFERIDO)).toBe('baixa');
  });

  it('confiança baixa sem a borda da íris ou com poucos quadros', () => {
    const quadros = medidas(30, { dnpOD: 31, dnpOE: 32 }, 0);
    expect(agregar(quadros, 'mapa', PARAMETROS_PADRAO, true)!.confianca).toBe('baixa');
    expect(agregar(quadros.slice(0, 5), 'mapa', PARAMETROS_PADRAO)!.confianca).toBe('baixa');
  });

  it('íris de tamanho impossível denuncia escala errada', () => {
    const com = (diametroIris: number) =>
      agregar(
        medidas(30, { dnpOD: 31, dnpOE: 32 }, 0).map((m) => ({ ...m, diametroIris })),
        'mapa',
        CONFERIDO,
      )!;
    expect(com(11.8)).toMatchObject({ confianca: 'alta', diametroIrisMm: 11.8 });
    expect(com(10).confianca).toBe('baixa');
    expect(com(13.5).confianca).toBe('baixa');
  });
});

describe('partes da captura', () => {
  const captura = (...partes: number[]) => partes.flatMap((dnpOD) => medidas(15, { dnpOD, dnpOE: 32 }, 0.1));

  it('concordam quando o começo, o meio e o fim dão a mesma medida', () => {
    expect(partesConcordam(captura(31, 31.3, 31.6), 1)).toBe(true);
    expect(partesConcordam(captura(31, 31.8, 32.6), 1)).toBe(false);
    expect(partesConcordam(captura(33, 31, 31), 1)).toBe(false);
  });

  it('compara também cada DNP: a DP pode se repetir com o nariz andando de um olho para o outro', () => {
    const andando = [0, 1, 2].flatMap((x) =>
      Array.from({ length: 15 }, (): MedidaQuadro => ({ dnpOD: 31 + x, dnpOE: 32 - x, dp: 63, distancia: 300 })),
    );
    expect(partesConcordam(andando, 1)).toBe(false);
  });

  it('com menos de três quadros, não há o que comparar', () => {
    expect(partesConcordam(captura(31).slice(0, 2), 1)).toBe(true);
  });
});

describe('meio do nariz: mapa contra imagem', () => {
  const com = (diferenca: number): MedidaQuadro[] =>
    medidas(15, { dnpOD: 33.5, dnpOE: 30 }, 0).map((m) => ({ ...m, dnpODImagem: m.dnpOD - diferenca }));

  it('perto um do outro, vale o do mapa', () => {
    for (const diferenca of [0, 1.4, -1.4]) {
      expect(conferirNariz(com(diferenca), PARAMETROS_PADRAO)).toEqual({ medidas: com(diferenca), pelaImagem: false });
    }
  });

  it('longe demais, para qualquer lado, vale o da imagem, e a DP não muda', () => {
    for (const diferenca of [2.4, -2.4]) {
      const r = conferirNariz(com(diferenca), PARAMETROS_PADRAO);
      expect(r.pelaImagem).toBe(true);
      expect(r.medidas[0].dnpOD).toBeCloseTo(33.5 - diferenca);
      expect(r.medidas[0].dnpOE).toBeCloseTo(30 + diferenca);
      expect(r.medidas[0].dp).toBeCloseTo(63.5);
    }
  });

  it('decide pelo conjunto: alguns quadros discordando não trocam o nariz, nem só o deles', () => {
    const quadros = [...com(0).slice(0, 10), ...com(3).slice(0, 5)];
    expect(conferirNariz(quadros, PARAMETROS_PADRAO).medidas).toBe(quadros);
  });

  it('sem o ponto da imagem (outros métodos), não mexe em nada', () => {
    const quadros = medidas(15, { dnpOD: 31, dnpOE: 32 }, 0);
    expect(conferirNariz(quadros, PARAMETROS_PADRAO)).toEqual({ medidas: quadros, pelaImagem: false });
  });
});
