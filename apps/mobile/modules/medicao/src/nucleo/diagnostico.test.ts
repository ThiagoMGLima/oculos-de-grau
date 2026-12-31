import { describe, expect, it } from 'vitest';

import { detalharMapa } from './diagnostico';
import { medirQuadro, olhosNoMapa } from './geometria';
import { PARAMETROS_PADRAO } from './parametros';
import { rostoSintetico } from './teste/rostoSintetico';

describe('detalharMapa', () => {
  const quadro = rostoSintetico({ comMapa: true, guinada: 2 });

  it('parte da mesma leitura que a medição usa', () => {
    const { od, oe, nariz } = detalharMapa(quadro, PARAMETROS_PADRAO)!;
    const olhos = olhosNoMapa(quadro, PARAMETROS_PADRAO)!;
    expect(od.z).toBe(olhos.od.z);
    expect(oe.z).toBe(olhos.oe.z);
    const lidas = nariz.filter((m) => m !== null);
    expect(nariz).toHaveLength(11);
    const { dnpOD } = medirQuadro(quadro, 'mapa', PARAMETROS_PADRAO)!;
    expect(Math.min(...lidas)).toBeLessThanOrEqual(dnpOD);
    expect(Math.max(...lidas)).toBeGreaterThanOrEqual(dnpOD);
  });

  it('separa a pálpebra de cima da de baixo', () => {
    // Pele de cima 2 mm mais perto da câmera, só na metade de cima do recorte.
    const mapa = quadro.mapa!;
    const linhaDosOlhos = mapa.intrinsecos.cy - mapa.y;
    const inclinado = {
      ...quadro,
      mapa: { ...mapa, mm: Array.from(mapa.mm, (z, i) => (z > 0 && i / mapa.largura < linhaDosOlhos ? z - 2 : z)) },
    };
    const { od } = detalharMapa(inclinado, PARAMETROS_PADRAO)!;
    expect(od.baixo.z! - od.cima.z!).toBeCloseTo(2, 0);
    expect(od.cima.pontos).toBeGreaterThan(20);
    expect(od.baixo.pontos).toBeGreaterThan(20);
  });

  it('sem mapa não há o que detalhar', () => {
    expect(detalharMapa(rostoSintetico(), PARAMETROS_PADRAO)).toBeNull();
  });
});
