import { describe, expect, it } from 'vitest';

import { PARAMETROS_PADRAO } from './parametros';
import { criarSessao } from './sessao';
import { rostoSintetico } from './teste/rostoSintetico';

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
