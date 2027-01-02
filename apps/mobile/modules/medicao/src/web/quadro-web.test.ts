import { describe, expect, it } from 'vitest';

import { medirQuadro } from '../nucleo/geometria';
import { PARAMETROS_PADRAO } from '../nucleo/parametros';
import { rostoSintetico } from '../nucleo/teste/rostoSintetico';
import type { QuadroBruto } from '../nucleo/tipos';
import {
  calcularPose,
  emCinza,
  estimarIntrinsecos,
  montarQuadro,
  regioesDosOlhos,
  type SaidaFaceLandmarker,
} from './quadro-web';

/** Faz o caminho inverso: quadro sintético → saída do MediaPipe (pontos normalizados). */
function comoMediaPipe(quadro: QuadroBruto, piscadas = { direita: 0, esquerda: 0 }): SaidaFaceLandmarker {
  const rosto = quadro.rosto!;
  const pontos = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5 }));
  const norm = (p: { x: number; y: number }) => ({ x: p.x / quadro.largura, y: p.y / quadro.altura });
  pontos[468] = norm(rosto.pupilaOD);
  pontos[473] = norm(rosto.pupilaOE);
  rosto.irisOD.forEach((p, i) => (pontos[469 + i] = norm(p)));
  rosto.irisOE.forEach((p, i) => (pontos[474 + i] = norm(p)));
  pontos[168] = norm(rosto.ponte);
  pontos[133] = norm(rosto.cantoOD!);
  pontos[362] = norm(rosto.cantoOE!);
  return {
    faceLandmarks: [pontos],
    faceBlendshapes: [
      {
        categories: [
          { categoryName: 'eyeBlinkRight', score: piscadas.direita },
          { categoryName: 'eyeBlinkLeft', score: piscadas.esquerda },
        ],
      },
    ],
  };
}

describe('montarQuadro', () => {
  it('sem rosto detectado devolve rosto null', () => {
    const q = montarQuadro({ t: 1, largura: 720, altura: 1280, luminancia: 0.5, saida: null });
    expect(q.rosto).toBeNull();
    expect(q.intrinsecos.cx).toBe(360);
  });

  it('recupera as DNPs pela íris mesmo com a distância focal estimada errada', () => {
    // Câmera "real" com fx bem diferente da estimativa do navegador.
    const largura = 1080;
    const altura = 1920;
    const intrinsecos = { fx: 1700, fy: 1700, cx: largura / 2, cy: altura / 2 };
    const sintetico = { ...rostoSintetico({ dnpOD: 31, dnpOE: 32.5, intrinsecos }), largura, altura };

    const quadro = montarQuadro({ t: 0, largura, altura, luminancia: 0.5, saida: comoMediaPipe(sintetico) });
    expect(quadro.intrinsecos.fx).not.toBeCloseTo(1700, 0);

    const medida = medirQuadro(quadro, 'iris', PARAMETROS_PADRAO)!;
    expect(medida.dnpOD).toBeCloseTo(31, 0);
    expect(medida.dnpOE).toBeCloseTo(32.5, 0);
    expect(Math.abs(medida.dnpOD - 31)).toBeLessThan(0.3);
    expect(Math.abs(medida.dnpOE - 32.5)).toBeLessThan(0.3);
  });

  it('usa a piscada do próprio lado do rosto para a abertura de cada olho', () => {
    const sintetico = rostoSintetico();
    const quadro = montarQuadro({
      t: 0,
      largura: sintetico.largura,
      altura: sintetico.altura,
      luminancia: 0.5,
      saida: comoMediaPipe(sintetico, { direita: 0.9, esquerda: 0.1 }),
    });
    expect(quadro.rosto!.aberturaOD).toBeCloseTo(0.1);
    expect(quadro.rosto!.aberturaOE).toBeCloseTo(0.9);
  });
});

describe('estimarIntrinsecos', () => {
  it('centro óptico no meio da imagem e fx da ordem da diagonal', () => {
    const k = estimarIntrinsecos(720, 1280);
    expect(k.cx).toBe(360);
    expect(k.cy).toBe(640);
    expect(k.fx).toBeGreaterThan(800);
    expect(k.fx).toBeLessThan(1100);
  });
});

describe('calcularPose', () => {
  const od = { x: 400, y: 500 };
  const oe = { x: 600, y: 500 };
  const identidade = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -40, 1];

  it('rosto de frente: tudo perto de zero', () => {
    const pose = calcularPose({ data: identidade }, od, oe);
    expect(pose.guinada).toBeCloseTo(0);
    expect(pose.arfagem).toBeCloseTo(0);
    expect(pose.rolagem).toBeCloseTo(0);
  });

  it('cabeça girada 10° em torno do eixo vertical vira guinada de 10°', () => {
    const a = (10 * Math.PI) / 180;
    // Rotação em y, coluna maior.
    const data = [Math.cos(a), 0, -Math.sin(a), 0, 0, 1, 0, 0, Math.sin(a), 0, Math.cos(a), 0, 0, 0, -40, 1];
    expect(Math.abs(calcularPose({ data }, od, oe).guinada)).toBeCloseTo(10);
  });

  it('sinais da pose: + para a direita da imagem e para baixo', () => {
    const a = (10 * Math.PI) / 180;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    // Terceira coluna = frente do rosto, com y para cima.
    const direita = [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, -40, 1];
    const baixo = [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, -40, 1];
    expect(calcularPose({ data: direita }, od, oe).guinada).toBeCloseTo(10);
    expect(calcularPose({ data: baixo }, od, oe).arfagem).toBeCloseTo(10);
  });

  it('aceita a matriz em linha maior', () => {
    const a = (10 * Math.PI) / 180;
    const data = [Math.cos(a), 0, Math.sin(a), 0, 0, 1, 0, 0, -Math.sin(a), 0, Math.cos(a), -40, 0, 0, 0, 1];
    expect(Math.abs(calcularPose({ data }, od, oe).guinada)).toBeCloseTo(10);
  });

  it('rolagem sai da linha entre as pupilas', () => {
    const pose = calcularPose(undefined, od, { x: 600, y: 500 + 200 * Math.tan((8 * Math.PI) / 180) });
    expect(pose.rolagem).toBeCloseTo(8);
  });
});

describe('regioesDosOlhos', () => {
  const rosto = rostoSintetico().rosto!;

  it('recorta cada olho centrado na pupila, em proporção à distância entre elas', () => {
    const { od, oe } = regioesDosOlhos({ ...rosto, pupilaOD: { x: 400, y: 500 }, pupilaOE: { x: 600, y: 510 } }, 1080, 1440);
    expect(od).toEqual({ x: 356, y: 474, largura: 88, altura: 52 });
    expect(oe).toEqual({ x: 556, y: 484, largura: 88, altura: 52 });
  });

  it('não sai da imagem', () => {
    const { od } = regioesDosOlhos({ ...rosto, pupilaOD: { x: 10, y: 5 }, pupilaOE: { x: 210, y: 5 } }, 1080, 1440);
    expect(od).toMatchObject({ x: 0, y: 0 });
  });
});

describe('emCinza', () => {
  it('pesa as cores como o olho vê', () => {
    expect(Array.from(emCinza([255, 255, 255, 255, 255, 0, 0, 255, 0, 0, 255, 0]))).toEqual([255, 76, 29]);
  });
});
