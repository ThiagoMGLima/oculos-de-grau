import { describe, expect, it } from 'vitest';

import { alinhamentoDoMapa, amostrarAlinhamento, distanciaNoMapa } from './conferencia';
import { PARAMETROS_PADRAO } from './parametros';
import { INTRINSECOS_TESTE, rostoSintetico } from './teste/rostoSintetico';
import type { MapaProfundidade } from './tipos';

/** O rosto vai de um lado ao outro da imagem, sempre virado para a câmera. Uma vez só: desenhar o mapa é lento. */
const QUADROS = Array.from({ length: 21 }, (_, i) => {
  const x = -45 + 4.5 * i;
  return rostoSintetico({ comMapa: true, deslocamentoX: x, guinada: (-Math.atan2(x, 400) * 180) / Math.PI });
});

function andar(alterar: (mapa: MapaProfundidade) => MapaProfundidade, desvioDaPonte = 0) {
  return QUADROS.flatMap((quadro) => {
    const rosto = { ...quadro.rosto!, ponte: { ...quadro.rosto!.ponte, x: quadro.rosto!.ponte.x + desvioDaPonte } };
    return amostrarAlinhamento({ ...quadro, rosto, mapa: alterar(quadro.mapa!) }, PARAMETROS_PADRAO) ?? [];
  });
}

const focal = (k: number) => (mapa: MapaProfundidade) => ({
  ...mapa,
  intrinsecos: { ...mapa.intrinsecos, fx: mapa.intrinsecos.fx * k, fy: mapa.intrinsecos.fy * k },
});

describe('alinhamento entre o mapa e a imagem', () => {
  it('mapa alinhado: a diferença não muda com a posição', () => {
    const r = alinhamentoDoMapa(andar((m) => m));
    expect(r).toMatchObject({ pronto: true, alinhado: true });
    expect(r.pronto && Math.abs(r.desvio)).toBeLessThan(0.01);
  });

  it('acha o defeito do ARKit (mapa 5% mais aberto), que as distâncias focais não mostram', () => {
    const r = alinhamentoDoMapa(andar(focal(3088 / 3248)));
    expect(r).toMatchObject({ pronto: true, alinhado: false });
    expect(r.pronto && r.desvio).toBeGreaterThan(0.04);
    expect(r.pronto && r.desvio).toBeLessThan(0.07);
  });

  it('erro fixo do ponto da ponte não conta como desalinhamento', () => {
    expect(alinhamentoDoMapa(andar((m) => m, 4))).toMatchObject({ pronto: true, alinhado: true });
  });

  it('mapa espelhado nunca passa por alinhado', () => {
    const espelhar = (m: MapaProfundidade) => {
      const mm = Float32Array.from(m.mm, (_, i) => m.mm[i - (i % m.largura) + (m.largura - 1 - (i % m.largura))]);
      return { ...m, x: 2 * m.intrinsecos.cx - m.x - m.largura, mm };
    };
    expect(alinhamentoDoMapa(andar(espelhar))).not.toMatchObject({ alinhado: true });
  });

  it('com o rosto quase parado, não conclui nada', () => {
    const parado = andar((m) => m).filter((a) => Math.abs(a.posicao) < 20);
    expect(alinhamentoDoMapa([...parado, ...parado, ...parado])).toMatchObject({ pronto: false });
    expect(alinhamentoDoMapa([])).toEqual({ amplitude: 0, pronto: false });
  });
});

describe('régua do gabarito', () => {
  /** Duas marcas a 80 mm uma da outra na testa (pele plana do rosto sintético), com a cabeça virada. */
  const gabarito = (guinada: number) => {
    const distancia = 300;
    const quadro = rostoSintetico({ comMapa: true, distancia, guinada, pupilaAoCentroRotacao: 0, palpebraAFrente: 0 });
    const g = (guinada * Math.PI) / 180;
    const { fx, fy, cx, cy } = INTRINSECOS_TESTE;
    const [a, b] = [-40, 40].map((x) => {
      const z = distancia + x * Math.sin(g);
      return { x: cx + (fx * x * Math.cos(g)) / z, y: cy - (fy * 30) / z };
    });
    return { quadro, a, b };
  };

  it('mede a distância real, de frente ou de lado', () => {
    for (const guinada of [0, 12]) {
      const { quadro, a, b } = gabarito(guinada);
      expect(Math.abs(distanciaNoMapa(quadro, a, b)! - 80)).toBeLessThan(0.3);
    }
  });

  it('mostra o erro de escala do aparelho', () => {
    const { quadro, a, b } = gabarito(0);
    const mm = Array.from(quadro.mapa!.mm, (z) => z * 1.02);
    expect(distanciaNoMapa({ ...quadro, mapa: { ...quadro.mapa!, mm } }, a, b)).toBeCloseTo(81.6, 0);
  });

  it('sem leitura do sensor num dos pontos, não mede', () => {
    const { quadro, a } = gabarito(0);
    expect(distanciaNoMapa(quadro, a, { x: 5, y: 5 })).toBeNull();
    expect(distanciaNoMapa({ ...quadro, mapa: undefined }, a, a)).toBeNull();
  });
});
