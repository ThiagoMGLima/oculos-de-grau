import { describe, expect, it } from 'vitest';

import { ajustarLimbo, ajustarLimbos, refinarPupilas } from './limbo';
import { olhoSintetico, type OpcoesOlho } from './teste/olhoSintetico';
import { rostoSintetico } from './teste/rostoSintetico';

const olho = (centro: { x: number; y: number }, opcoes: Partial<OpcoesOlho> = {}) =>
  olhoSintetico({ centro, raio: 17, x: Math.round(centro.x) - 45, y: Math.round(centro.y) - 27, ...opcoes });

describe('ajustarLimbo', () => {
  const centro = { x: 400.37, y: 300.81 };

  it('acha centro e raio com fração de pixel, partindo de um chute errado', () => {
    const limbo = ajustarLimbo(olho(centro), { x: centro.x + 5, y: centro.y + 4 }, 19)!;
    expect(Math.abs(limbo.centro.x - centro.x)).toBeLessThan(0.1);
    expect(Math.abs(limbo.centro.y - centro.y)).toBeLessThan(0.3);
    expect(Math.abs(limbo.raio - 17)).toBeLessThan(0.2);
  });

  it('íris clara também', () => {
    const limbo = ajustarLimbo(olho(centro, { iris: 130, pele: 160 }), centro, 17)!;
    expect(Math.abs(limbo.centro.x - centro.x)).toBeLessThan(0.15);
  });

  it('sem borda visível, não inventa', () => {
    expect(ajustarLimbo(olho(centro, { iris: 185 }), centro, 17)).toBeNull();
    expect(ajustarLimbo(olho(centro, { abertura: 0.1 }), centro, 17)).toBeNull();
  });

  it('com o olho no canto do recorte, não lê fora dele', () => {
    expect(ajustarLimbo(olho(centro, { x: 400, y: 300 }), centro, 17)).toBeNull();
  });
});

describe('ajustarLimbos', () => {
  const od = { x: 300.2, y: 300.4 };
  const oe = { x: 520.7, y: 302.1 };
  const inicio = { od: { centro: od, raio: 18 }, oe: { centro: oe, raio: 18 } };

  it('ajusta os dois olhos', () => {
    const r = ajustarLimbos({ od: olho(od), oe: olho(oe) }, inicio)!;
    expect(Math.abs(r.oe.centro.x - r.od.centro.x - (oe.x - od.x))).toBeLessThan(0.1);
  });

  it('um olho fechado invalida o quadro', () => {
    expect(ajustarLimbos({ od: olho(od), oe: olho(oe, { abertura: 0 }) }, inicio)).toBeNull();
  });

  it('um olho quase encoberto usa o tamanho da íris do outro e ainda acerta a posição horizontal', () => {
    const encoberto = olho(oe, { abertura: 0.1 });
    expect(ajustarLimbo(encoberto, oe, 18)).toBeNull();
    const r = ajustarLimbos({ od: olho(od), oe: encoberto }, inicio)!;
    expect(Math.abs(r.oe.centro.x - oe.x)).toBeLessThan(0.15);
    expect(r.oe.raio).toBe(r.od.raio);
  });
});

describe('refinarPupilas', () => {
  it('sem recortes, não há o que refinar', () => {
    expect(refinarPupilas(rostoSintetico())).toBeNull();
  });

  it('troca as pupilas e o contorno do MediaPipe pelos da borda da íris', () => {
    const quadro = rostoSintetico();
    const { pupilaOD, pupilaOE, irisOD } = quadro.rosto!;
    const raio = irisOD[0].x - pupilaOD.x;
    const desviado = {
      ...quadro,
      rosto: {
        ...quadro.rosto!,
        pupilaOD: { x: pupilaOD.x + 4, y: pupilaOD.y + 2 },
        pupilaOE: { x: pupilaOE.x + 3, y: pupilaOE.y + 2 },
      },
      recortes: { od: olho(pupilaOD, { raio }), oe: olho(pupilaOE, { raio }) },
    };
    const r = refinarPupilas(desviado)!;
    expect(Math.abs(r.quadro.rosto!.pupilaOD.x - pupilaOD.x)).toBeLessThan(0.1);
    expect(Math.abs(r.quadro.rosto!.pupilaOE.x - pupilaOE.x)).toBeLessThan(0.1);
    expect(Math.abs(r.diametroPx - 2 * raio)).toBeLessThan(0.4);
  });
});
