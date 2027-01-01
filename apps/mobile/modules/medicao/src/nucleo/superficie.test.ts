import { describe, expect, it } from 'vitest';

import { medirQuadro } from './geometria';
import { PARAMETROS_PADRAO } from './parametros';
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
