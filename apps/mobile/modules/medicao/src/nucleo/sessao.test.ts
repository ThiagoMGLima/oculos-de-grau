import { describe, expect, it } from 'vitest';

import { PARAMETROS_PADRAO } from './parametros';
import { criarSessao } from './sessao';
import { rostoSintetico } from './teste/rostoSintetico';

describe('sessão de medição', () => {
  it('só conta quadros que passam nas checagens', () => {
    const sessao = criarSessao();
    const estado = sessao.adicionar(rostoSintetico({ guinada: 10 }));
    expect(estado.problemas).toEqual(['rosto_virado']);
    expect(estado.quadrosValidos).toBe(0);
    expect(sessao.adicionar(rostoSintetico()).quadrosValidos).toBe(1);
  });

  it('conclui ao atingir os quadros-alvo e mede por todos os métodos disponíveis', () => {
    const sessao = criarSessao({ ...PARAMETROS_PADRAO, quadrosAlvo: 5 });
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
    const sessao = criarSessao({ ...PARAMETROS_PADRAO, quadrosAlvo: 1 });
    sessao.adicionar(rostoSintetico());
    expect(Object.keys(sessao.resultado())).toEqual(['iris']);
  });

  it('ignora quadros depois de concluída', () => {
    const sessao = criarSessao({ ...PARAMETROS_PADRAO, quadrosAlvo: 1 });
    sessao.adicionar(rostoSintetico());
    expect(sessao.adicionar(rostoSintetico()).quadrosValidos).toBe(1);
  });
});
