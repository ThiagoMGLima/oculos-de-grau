import { describe, expect, it } from 'vitest';

import { estimarDistancia, medirQuadro } from './geometria';
import { PARAMETROS_PADRAO } from './parametros';
import { rostoSintetico } from './teste/rostoSintetico';

const TOLERANCIA_MM = 0.1;

function esperarMedidas(
  medida: ReturnType<typeof medirQuadro>,
  esperado: { dnpOD: number; dnpOE: number },
) {
  expect(medida).not.toBeNull();
  expect(Math.abs(medida!.dnpOD - esperado.dnpOD)).toBeLessThan(TOLERANCIA_MM);
  expect(Math.abs(medida!.dnpOE - esperado.dnpOE)).toBeLessThan(TOLERANCIA_MM);
  expect(Math.abs(medida!.dp - (esperado.dnpOD + esperado.dnpOE))).toBeLessThan(TOLERANCIA_MM);
}

describe('estimarDistancia', () => {
  it('pela íris, usa o tamanho aparente da íris', () => {
    const quadro = rostoSintetico({ distancia: 400 });
    expect(estimarDistancia(quadro, 'iris', PARAMETROS_PADRAO)).toBeCloseTo(400, 0);
  });

  it('pela profundidade, usa os olhos do ARKit', () => {
    const quadro = rostoSintetico({ distancia: 350, comProfundidade: true });
    expect(estimarDistancia(quadro, 'profundidade', PARAMETROS_PADRAO)).toBeCloseTo(350, 0);
  });

  it('sem profundidade no quadro, o método profundidade não se aplica', () => {
    const quadro = rostoSintetico();
    expect(estimarDistancia(quadro, 'profundidade', PARAMETROS_PADRAO)).toBeNull();
  });

  it('sem rosto, não há distância', () => {
    const quadro = { ...rostoSintetico(), rosto: null };
    expect(estimarDistancia(quadro, 'iris', PARAMETROS_PADRAO)).toBeNull();
  });

  it('uma íris maior que a média faz a escala pela íris errar na mesma proporção', () => {
    // Limitação conhecida do método: é o que o teste de precisão vai quantificar.
    const quadro = rostoSintetico({ distancia: 400, diametroIris: 12.2 });
    const distancia = estimarDistancia(quadro, 'iris', PARAMETROS_PADRAO)!;
    expect(distancia).toBeCloseTo((400 * 11.7) / 12.2, 0);
  });
});

describe('medirQuadro', () => {
  it('recupera as DNPs de longe de um rosto centralizado', () => {
    const quadro = rostoSintetico({ dnpOD: 31, dnpOE: 32 });
    esperarMedidas(medirQuadro(quadro, 'iris', PARAMETROS_PADRAO), { dnpOD: 31, dnpOE: 32 });
  });

  it('corrige a convergência: sem a correção a DP sairia ~1,5 mm menor', () => {
    const quadro = rostoSintetico({ dnpOD: 32, dnpOE: 32 });
    const semCorrecao = medirQuadro(quadro, 'iris', {
      ...PARAMETROS_PADRAO,
      pupilaAoCentroRotacaoMm: 0,
    })!;
    const comCorrecao = medirQuadro(quadro, 'iris', PARAMETROS_PADRAO)!;
    expect(64 - semCorrecao.dp).toBeGreaterThan(1.3);
    expect(Math.abs(64 - comCorrecao.dp)).toBeLessThan(TOLERANCIA_MM);
  });

  it('funciona com o rosto fora do eixo da câmera', () => {
    const quadro = rostoSintetico({ dnpOD: 30, dnpOE: 33, deslocamentoX: 35, deslocamentoY: -25 });
    esperarMedidas(medirQuadro(quadro, 'iris', PARAMETROS_PADRAO), { dnpOD: 30, dnpOE: 33 });
  });

  it('funciona com a cabeça inclinada para o lado', () => {
    const quadro = rostoSintetico({ dnpOD: 31.5, dnpOE: 30.5, rolagem: 4 });
    esperarMedidas(medirQuadro(quadro, 'iris', PARAMETROS_PADRAO), { dnpOD: 31.5, dnpOE: 30.5 });
  });

  it('funciona perto e longe dentro da faixa permitida', () => {
    for (const distancia of [300, 500]) {
      const quadro = rostoSintetico({ dnpOD: 29, dnpOE: 30, distancia });
      esperarMedidas(medirQuadro(quadro, 'iris', PARAMETROS_PADRAO), { dnpOD: 29, dnpOE: 30 });
    }
  });

  it('pela profundidade, chega às mesmas medidas', () => {
    const quadro = rostoSintetico({
      dnpOD: 33,
      dnpOE: 32,
      deslocamentoX: -20,
      comProfundidade: true,
    });
    esperarMedidas(medirQuadro(quadro, 'profundidade', PARAMETROS_PADRAO), {
      dnpOD: 33,
      dnpOE: 32,
    });
  });

  it.each([
    { guinada: 5 },
    { guinada: -5 },
    { guinada: 8, arfagem: 15, rolagem: 8 },
    { guinada: -8, arfagem: -15, rolagem: 8 },
    { guinada: 5, deslocamentoX: 35, deslocamentoY: -25 },
  ])('corrige a cabeça virada: %o', (pose) => {
    const quadro = rostoSintetico({ dnpOD: 30, dnpOE: 33, comProfundidade: true, ...pose });
    for (const metodo of ['iris', 'profundidade'] as const) {
      esperarMedidas(medirQuadro(quadro, metodo, PARAMETROS_PADRAO), { dnpOD: 30, dnpOE: 33 });
    }
  });

  it('sem a pose, 5° de guinada errariam ~2 mm em cada DNP', () => {
    const quadro = rostoSintetico({ dnpOD: 31, dnpOE: 32, guinada: 5 });
    quadro.rosto!.pose = { guinada: 0, arfagem: 0, rolagem: 0 };
    const medida = medirQuadro(quadro, 'iris', PARAMETROS_PADRAO)!;
    expect(medida.dnpOD - 31).toBeGreaterThan(1.8);
    expect(medida.dnpOE - 32).toBeLessThan(-1.8);
  });

  it('informa a distância usada', () => {
    const quadro = rostoSintetico({ distancia: 420 });
    expect(medirQuadro(quadro, 'iris', PARAMETROS_PADRAO)!.distancia).toBeCloseTo(420, 0);
  });

  it('recusa um quadro com OD e OE trocados (imagem espelhada)', () => {
    const quadro = rostoSintetico();
    const rosto = quadro.rosto!;
    const espelhado = {
      ...quadro,
      rosto: { ...rosto, pupilaOD: rosto.pupilaOE, pupilaOE: rosto.pupilaOD },
    };
    expect(() => medirQuadro(espelhado, 'iris', PARAMETROS_PADRAO)).toThrow(/espelhad/);
  });
});
