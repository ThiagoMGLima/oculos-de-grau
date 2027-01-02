import { describe, expect, it } from 'vitest';

import { medirQuadro, olhosNoMapa } from './geometria';
import { PARAMETROS_PADRAO } from './parametros';
import { linhaMediaDoNariz } from './superficie';
import { rostoSintetico, type OpcoesRosto } from './teste/rostoSintetico';

const medir = (opcoes: OpcoesRosto) =>
  medirQuadro(rostoSintetico({ comMapa: true, ...opcoes }), 'mapa', PARAMETROS_PADRAO);

describe('medir pelo mapa de profundidade', () => {
  it.each<OpcoesRosto>([
    {},
    { dnpOD: 29, dnpOE: 33.5 },
    { distancia: 275 },
    { distancia: 325 },
    { distancia: 400 },
    { deslocamentoX: 30, deslocamentoY: -25 },
    { guinada: 7 },
    { guinada: -7, arfagem: 10 },
    { rolagem: 6, guinada: 4 },
  ])('recupera as DNPs: %j', (opcoes) => {
    const m = medir(opcoes)!;
    expect(Math.abs(m.dnpOD - (opcoes.dnpOD ?? 31))).toBeLessThan(0.3);
    expect(Math.abs(m.dnpOE - (opcoes.dnpOE ?? 32))).toBeLessThan(0.3);
    expect(Math.abs(m.dp - ((opcoes.dnpOD ?? 31) + (opcoes.dnpOE ?? 32)))).toBeLessThan(0.2);
  });

  it('a DNP vem do nariz medido, e não do ponto da ponte do MediaPipe', () => {
    const quadro = rostoSintetico({ comMapa: true });
    quadro.rosto!.ponte.x += 10;
    const m = medirQuadro(quadro, 'mapa', PARAMETROS_PADRAO)!;
    expect(Math.abs(m.dnpOD - 31)).toBeLessThan(0.3);
  });

  it('pálpebra lida errada num olho passa para a DNP só metade do que passaria', () => {
    // 2 mm a mais de distância em volta do OD, com a pose certa.
    const quadro = rostoSintetico({ comMapa: true });
    const mapa = quadro.mapa!;
    const ladoOD = (i: number) => mapa.x + (i % mapa.largura) < mapa.intrinsecos.cx - 30;
    const torto = { ...quadro, mapa: { ...mapa, mm: Array.from(mapa.mm, (z, i) => (z > 0 && ladoOD(i) ? z + 2 : z)) } };
    const olhos = olhosNoMapa(torto, PARAMETROS_PADRAO)!;
    const soMapa = linhaMediaDoNariz(torto.mapa, olhos.od, olhos.oe, quadro.rosto!.pose)!;
    const m = medirQuadro(torto, 'mapa', PARAMETROS_PADRAO)!;
    expect(Math.abs(soMapa - 31)).toBeGreaterThan(0.5);
    expect(Math.abs(m.dnpOD - 31)).toBeLessThan(0.65 * Math.abs(soMapa - 31));
  });

  it.each<OpcoesRosto>([{}, { guinada: 5, arfagem: 8 }, { guinada: -5, deslocamentoX: 30 }, { rolagem: 4, arfagem: -8 }])(
    'o meio do rosto na imagem dá a mesma DNP que o nariz do mapa: %j',
    (opcoes) => {
      expect(Math.abs(medir(opcoes)!.dnpODImagem! - 31)).toBeLessThan(0.3);
    },
  );

  it('um erro no ponto da ponte pesa metade na reserva, e sem os cantos pesa inteiro', () => {
    const erro = (semCantos: boolean) => {
      const quadro = rostoSintetico({ comMapa: true });
      const certo = medirQuadro(quadro, 'mapa', PARAMETROS_PADRAO)!.dnpODImagem!;
      quadro.rosto!.ponte.x += 5;
      if (semCantos) quadro.rosto!.cantoOD = undefined;
      return medirQuadro(quadro, 'mapa', PARAMETROS_PADRAO)!.dnpODImagem! - certo;
    };
    expect(erro(false) / erro(true)).toBeCloseTo(0.5, 1);
  });

  it('sem mapa, sem leitura nas pálpebras ou sem nariz visível, não mede', () => {
    expect(medirQuadro(rostoSintetico(), 'mapa', PARAMETROS_PADRAO)).toBeNull();
    const vazio = rostoSintetico({ comMapa: true });
    vazio.mapa = { ...vazio.mapa!, mm: new Float32Array(vazio.mapa!.mm.length) };
    expect(medirQuadro(vazio, 'mapa', PARAMETROS_PADRAO)).toBeNull();
    expect(medir({ alturaNariz: 1 })).toBeNull();
  });

  it('1 mm a mais de pálpebra muda a DP em ~0,2 mm', () => {
    const diferenca = medir({ palpebraAFrente: 4 })!.dp - medir({})!.dp;
    expect(Math.abs(diferenca)).toBeGreaterThan(0.15);
    expect(Math.abs(diferenca)).toBeLessThan(0.25);
  });
});
