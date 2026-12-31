import { describe, expect, it } from 'vitest';

import { PARAMETROS_PADRAO } from './parametros';
import { criarSessao } from './sessao';
import { olhoSintetico } from './teste/olhoSintetico';
import { rostoSintetico, type OpcoesRosto } from './teste/rostoSintetico';
import type { MapaProfundidade } from './tipos';

/** Rosto com os recortes dos olhos; `abertura` pequena esconde a borda da íris sem passar pela checagem de piscada. */
function comRecortes(opcoes: OpcoesRosto, abertura: number) {
  const quadro = rostoSintetico(opcoes);
  const { pupilaOD, pupilaOE, irisOD } = quadro.rosto!;
  const raio = irisOD[0].x - pupilaOD.x;
  const olho = (centro: { x: number; y: number }) =>
    olhoSintetico({ centro, raio, abertura, x: Math.round(centro.x) - 50, y: Math.round(centro.y) - 30, largura: 100, altura: 60 });
  return { ...quadro, recortes: { od: olho(pupilaOD), oe: olho(pupilaOE) } };
}

describe('sessão de medição', () => {
  it('só conta quadros que passam nas checagens', () => {
    const sessao = criarSessao({ ...PARAMETROS_PADRAO, preparoMs: 0 });
    const estado = sessao.adicionar(rostoSintetico({ guinada: 10 }));
    expect(estado.problemas).toEqual(['rosto_virado']);
    expect(estado.quadrosValidos).toBe(0);
    expect(sessao.adicionar(rostoSintetico()).quadrosValidos).toBe(1);
  });

  it('conclui ao atingir os quadros-alvo e mede por todos os métodos disponíveis', () => {
    const sessao = criarSessao({ ...PARAMETROS_PADRAO, quadrosAlvo: 5, preparoMs: 0 });
    let estado = sessao.adicionar(rostoSintetico({ comProfundidade: true }));
    expect(estado.progresso).toBeCloseTo(0.2);
    for (let i = 1; i < 5; i++) {
      estado = sessao.adicionar(rostoSintetico({ comProfundidade: true, t: i * 33 }));
    }
    expect(estado.concluida).toBe(true);

    const resultado = sessao.resultado();
    expect(resultado.iris).toMatchObject({ dnpOD: 310, dnpOE: 320, dp: 630 });
    expect(resultado.profundidade).toMatchObject({ dnpOD: 310, dnpOE: 320, dp: 630 });
  });

  it('sem profundidade, só há resultado pela íris', () => {
    const sessao = criarSessao({ ...PARAMETROS_PADRAO, quadrosAlvo: 1, preparoMs: 0 });
    sessao.adicionar(rostoSintetico());
    expect(Object.keys(sessao.resultado())).toEqual(['iris']);
  });

  it('mede também pelo mapa e confere o tamanho da íris', () => {
    const sessao = criarSessao({ ...PARAMETROS_PADRAO, quadrosAlvo: 8, preparoMs: 0 });
    for (let i = 0; i < 8; i++) sessao.adicionar(comRecortes({ comMapa: true, comProfundidade: true, t: i * 33 }, 0.8));
    const { mapa, iris } = sessao.resultado();
    expect(Math.abs(mapa!.dp - 630)).toBeLessThanOrEqual(2);
    expect(Math.abs(mapa!.diametroIrisMm! - 11.7)).toBeLessThan(0.2);
    expect(mapa!.confianca).toBe('media');
    expect(iris!.diametroIrisMm).toBeUndefined();
  });

  it('sensor com dados que não batem: a medida sai, mas com confiança baixa e o motivo registrado', () => {
    const comSensor = (sensor: Partial<MapaProfundidade>) => {
      const sessao = criarSessao({ ...PARAMETROS_PADRAO, quadrosAlvo: 8, preparoMs: 0, escalaConferida: true });
      for (let i = 0; i < 8; i++) {
        const quadro = comRecortes({ comMapa: true, t: i * 33 }, 0.8);
        quadro.mapa = { ...quadro.mapa!, ...sensor };
        sessao.adicionar(quadro);
      }
      return sessao.resultado().mapa!;
    };
    const bom = { fxNaImagem: 1400, larguraReferencia: 4032, absoluta: true };
    expect(comSensor(bom)).toMatchObject({
      confianca: 'alta',
      sensor: { fxImagem: 1400, fxMapa: 1400, larguraReferencia: 4032, absoluta: true },
    });
    expect(comSensor({ ...bom, absoluta: false }).confianca).toBe('baixa');
    expect(comSensor({ ...bom, fxNaImagem: 1330 })).toMatchObject({ confianca: 'baixa', sensor: { fxMapa: 1330 } });
  });

  it('íris encoberta: pede para abrir os olhos, não conta o quadro e não recomeça o preparo', () => {
    const sessao = criarSessao({ ...PARAMETROS_PADRAO, preparoMs: 100 });
    sessao.adicionar(comRecortes({ t: 0 }, 0.8));
    expect(sessao.adicionar(comRecortes({ t: 100 }, 0.1))).toMatchObject({
      problemas: ['iris_encoberta'],
      quadrosValidos: 0,
      preparo: 1,
    });
    expect(sessao.adicionar(comRecortes({ t: 133 }, 0.8)).quadrosValidos).toBe(1);
  });

  it('íris de tamanho impossível não conta: o ajuste pegou outra borda', () => {
    const sessao = criarSessao({ ...PARAMETROS_PADRAO, preparoMs: 0 });
    // Sensor lendo tudo 15% mais perto: a íris sairia com 9,9 mm.
    const quadro = comRecortes({ comMapa: true }, 0.8);
    quadro.mapa = { ...quadro.mapa!, mm: Array.from(quadro.mapa!.mm, (z) => z * 0.85) };
    expect(sessao.adicionar(quadro)).toMatchObject({ problemas: ['iris_encoberta'], quadrosValidos: 0 });
  });

  it('borda visível em menos da metade dos quadros: confiança baixa', () => {
    const sessao = criarSessao({ ...PARAMETROS_PADRAO, quadrosAlvo: 8, preparoMs: 0 });
    for (let i = 0; i < 9; i++) sessao.adicionar(comRecortes({ comMapa: true, t: i * 33 }, 0.1));
    for (let i = 9; i < 17; i++) sessao.adicionar(comRecortes({ comMapa: true, t: i * 33 }, 0.8));
    expect(sessao.resultado().mapa).toMatchObject({ quadrosUsados: 8, confianca: 'baixa' });
  });

  it('se a borda da íris nunca aparece, conclui com o MediaPipe e confiança baixa', () => {
    const sessao = criarSessao({ ...PARAMETROS_PADRAO, quadrosSemBordaMaximos: 10, preparoMs: 0 });
    let estado = sessao.adicionar(comRecortes({ t: 0 }, 0.1));
    for (let i = 1; i < 10; i++) estado = sessao.adicionar(comRecortes({ t: i * 33 }, 0.1));
    expect(estado.concluida).toBe(true);
    expect(sessao.resultado().iris).toMatchObject({ dp: 630, confianca: 'baixa', quadrosUsados: 10 });
  });

  it('ignora quadros depois de concluída', () => {
    const sessao = criarSessao({ ...PARAMETROS_PADRAO, quadrosAlvo: 1, preparoMs: 0 });
    sessao.adicionar(rostoSintetico());
    expect(sessao.adicionar(rostoSintetico()).quadrosValidos).toBe(1);
  });

  it('espera o rosto ficar parado e bem posicionado antes de contar', () => {
    const sessao = criarSessao({ ...PARAMETROS_PADRAO, preparoMs: 1000 });
    let estado = sessao.adicionar(rostoSintetico({ t: 0 }));
    expect(estado).toMatchObject({ quadrosValidos: 0, preparo: 0 });
    for (let t = 100; t <= 500; t += 100) estado = sessao.adicionar(rostoSintetico({ t }));
    expect(estado).toMatchObject({ quadrosValidos: 0, preparo: 0.5 });
    for (let t = 600; t <= 1000; t += 100) estado = sessao.adicionar(rostoSintetico({ t }));
    expect(estado).toMatchObject({ quadrosValidos: 1, preparo: 1 });
    expect(sessao.adicionar(rostoSintetico({ t: 1066 })).quadrosValidos).toBe(2);
  });

  it('um quadro ruim recomeça o preparo, sem perder os quadros já medidos', () => {
    const sessao = criarSessao({ ...PARAMETROS_PADRAO, preparoMs: 1000 });
    for (let t = 0; t <= 1000; t += 100) sessao.adicionar(rostoSintetico({ t }));
    expect(sessao.adicionar(rostoSintetico({ t: 1100, guinada: 10 }))).toMatchObject({ quadrosValidos: 1, preparo: 0 });
    let estado = sessao.adicionar(rostoSintetico({ t: 1200 }));
    expect(estado).toMatchObject({ quadrosValidos: 1, preparo: 0 });
    for (let t = 1300; t <= 2200; t += 100) estado = sessao.adicionar(rostoSintetico({ t }));
    expect(estado.quadrosValidos).toBe(2);
  });

  it('uma pausa longa entre quadros não conta como tempo parado', () => {
    const sessao = criarSessao({ ...PARAMETROS_PADRAO, preparoMs: 1000 });
    sessao.adicionar(rostoSintetico({ t: 0 }));
    // O primeiro quadro do detector costuma demorar mais de um segundo.
    expect(sessao.adicionar(rostoSintetico({ t: 1200 }))).toMatchObject({ quadrosValidos: 0, preparo: 0.2 });
  });
});
