import { describe, expect, it } from 'vitest';

import { PARAMETROS_PADRAO } from '../../modules/medicao/src/nucleo';
import { rostoSintetico } from '../../modules/medicao/src/nucleo/teste/rostoSintetico';
import type { QuadroBruto } from '../../modules/medicao/src/nucleo';
import { criarLeituraBruta, leituraBrutaParaJson } from './leitura-bruta';

const APARELHO = { modelo: 'iPhone 13', modeloId: 'iPhone14,5', versaoSistema: '27.1' };
const comMapa = rostoSintetico({ comMapa: true, comProfundidade: true });

describe('leitura bruta', () => {
  it('guarda um quadro por posição do nariz, o mais recente, da esquerda para a direita', () => {
    const leitura = criarLeituraBruta();
    [30, 2, -28, 3].forEach((posicao, t) => leitura.guardar({ ...comMapa, t }, posicao));
    leitura.guardar(rostoSintetico(), 60);
    expect(leitura.posicoes()).toBe(3);
    expect(leitura.quadros().map((q) => q.t)).toEqual([2, 3, 0]);
    leitura.recomecar();
    expect(leitura.posicoes()).toBe(0);
  });

  it('não cresce sem limite', () => {
    const leitura = criarLeituraBruta();
    for (let i = -20; i <= 20; i++) leitura.guardar(comMapa, i * 10);
    expect(leitura.posicoes()).toBe(13);
  });

  it('leva o mapa e as medidas, sem a imagem dos olhos nem dados que ninguém listou', () => {
    const recorte = { x: 0, y: 0, largura: 2, altura: 2, pixels: [251, 252, 253, 254] };
    const quadro = { ...comMapa, recortes: { od: recorte, oe: recorte }, novidade: 1 } as QuadroBruto;
    const json = leituraBrutaParaJson([quadro], PARAMETROS_PADRAO, APARELHO);
    expect(json).not.toMatch(/recortes|pixels|novidade/);
    const [lido] = JSON.parse(json).quadros;
    expect(Math.abs(lido.medidas.mapa.dp - 63)).toBeLessThan(0.3);
    expect(lido.mapa.mm).toHaveLength(quadro.mapa!.mm.length);
    const i = lido.mapa.mm.findIndex((z: number) => z > 0);
    expect(lido.mapa.mm[i] / 10).toBeCloseTo(quadro.mapa!.mm[i], 0);
    expect(lido.mapa.mm.every(Number.isInteger)).toBe(true);
    expect(lido).toMatchObject({ intrinsecos: quadro.intrinsecos, mapa: { intrinsecos: quadro.mapa!.intrinsecos } });
  });
});
