import { describe, expect, it } from 'vitest';

import { PARAMETROS_PADRAO, type Parametros } from './parametros';
import { combinarRodadas, criarRodadas, faltaRodada } from './rodadas';
import { criarSessao, type ResultadoSessao } from './sessao';
import { rostoSintetico, type OpcoesRosto } from './teste/rostoSintetico';
import type { MetodoEscala, QuadroBruto, ResultadoMetodo } from './tipos';

const P = PARAMETROS_PADRAO;

/** Resultado de uma rodada, em décimos de mm. */
const rodada = (
  dnpOD: number,
  dnpOE: number,
  resto: Partial<ResultadoMetodo> = {},
  metodo: MetodoEscala = 'mapa',
): ResultadoSessao => ({
  [metodo]: {
    metodo,
    dnpOD,
    dnpOE,
    dp: dnpOD + dnpOE,
    confianca: 'media',
    dispersaoDp: 0.1,
    dispersaoDnp: 0.1,
    quadrosUsados: 30,
    quadrosDescartados: 0,
    ...resto,
  },
});

describe('combinar rodadas', () => {
  it('usa a média, com DP igual à soma das DNPs', () => {
    const r = combinarRodadas([rodada(310, 320), rodada(313, 322), rodada(311, 326)], P);
    expect(r.mapa).toMatchObject({ dnpOD: 311, dnpOE: 323, dp: 634, confianca: 'media', quadrosUsados: 90 });
  });

  it('a dispersão vem da variação entre as rodadas, e não só de dentro delas', () => {
    const r = combinarRodadas([rodada(310, 320), rodada(315, 320), rodada(320, 320)], P);
    expect(r.mapa!.dispersaoDp).toBeCloseTo(0.5);
    const instavelPorDentro = rodada(315, 320, { dispersaoDp: 0.8 });
    expect(combinarRodadas([rodada(310, 320), instavelPorDentro, rodada(320, 320)], P).mapa!.dispersaoDp).toBe(0.8);
  });

  it('três rodadas de confiança alta que concordam dão alta', () => {
    const alta = { confianca: 'alta' } as const;
    const tres = [rodada(310, 320, alta), rodada(312, 320, alta), rodada(311, 321, alta)];
    expect(combinarRodadas(tres, P).mapa!.confianca).toBe('alta');
    // A pessoa não mudou de posição entre elas: a concordância prova menos.
    expect(combinarRodadas(tres, P, true).mapa!.confianca).toBe('media');
    expect(combinarRodadas([...tres.slice(1), rodada(310, 320)], P).mapa!.confianca).toBe('media');
  });

  it('uma rodada que discorda pede mais uma, sai da conta e tira a confiança alta', () => {
    const alta = { confianca: 'alta' } as const;
    const tres = [rodada(310, 320, alta), rodada(330, 320, alta), rodada(311, 321, alta)];
    expect(faltaRodada(tres, P)).toBe(true);
    expect(combinarRodadas(tres, P).mapa!.confianca).toBe('baixa');

    const quatro = [...tres, rodada(312, 319, alta)];
    expect(faltaRodada(quatro, P)).toBe(false);
    const { mapa } = combinarRodadas(quatro, P);
    expect(mapa).toMatchObject({ dnpOD: 311, dnpOE: 320, confianca: 'media', quadrosUsados: 90, quadrosDescartados: 30 });
    // A que saiu da média continua aparecendo na dispersão.
    expect(mapa!.dispersaoDp).toBeGreaterThan(0.9);
  });

  it('compara também cada DNP: a DP pode se repetir com o nariz andando de um olho para o outro', () => {
    const r = [rodada(310, 320), rodada(326, 304), rodada(310, 320)];
    expect(faltaRodada(r, P)).toBe(true);
    expect(combinarRodadas(r, P).mapa!.confianca).toBe('baixa');
  });

  it('o limite é inclusivo', () => {
    expect(faltaRodada([rodada(310, 320), rodada(325, 320), rodada(318, 320)], P)).toBe(false);
    expect(faltaRodada([rodada(310, 320), rodada(326, 320), rodada(318, 320)], P)).toBe(true);
  });

  it('duas discordantes: para de medir e a confiança é baixa', () => {
    const quatro = [rodada(300, 320), rodada(301, 320), rodada(320, 320), rodada(340, 320)];
    expect(faltaRodada(quatro.slice(0, 3), P)).toBe(true);
    expect(faltaRodada(quatro, P)).toBe(false);
    expect(combinarRodadas(quatro, P).mapa).toMatchObject({ dnpOD: 301, confianca: 'baixa' });
    // Três que não batem entre si já bastam para saber que não vai fechar.
    expect(faltaRodada([rodada(300, 320), rodada(320, 320), rodada(340, 320)], P)).toBe(false);
  });

  it('uma rodada ruim por si só é reposta, até o teto, e não entra na média', () => {
    const ruim = rodada(380, 390, { confianca: 'baixa' });
    const boa = rodada(310, 320);
    expect(faltaRodada([boa, ruim, ruim], P)).toBe(true);
    expect(faltaRodada([boa, ruim, ruim, boa], P)).toBe(true);
    const cinco = [boa, ruim, ruim, boa, boa];
    expect(faltaRodada(cinco, P)).toBe(false);
    expect(combinarRodadas(cinco, P).mapa).toMatchObject({ dp: 630, confianca: 'media', quadrosDescartados: 60 });
    // Já não cabem três boas antes do teto: não adianta cansar a pessoa.
    expect(faltaRodada([boa, ruim, ruim, ruim], P)).toBe(false);
    expect(combinarRodadas([boa, ruim, ruim, ruim], P).mapa).toMatchObject({ dp: 630, confianca: 'baixa' });
  });

  it('não mistura métodos: rodada sem mapa não completa as do mapa', () => {
    const sensor = { fxImagem: 1400, absoluta: true };
    const comMapa = { ...rodada(310, 320, { sensor }), ...rodada(300, 310, {}, 'profundidade') };
    const semMapa = rodada(296, 306, {}, 'profundidade');
    expect(faltaRodada([comMapa, semMapa, comMapa], P)).toBe(true);
    const r = combinarRodadas([comMapa, semMapa, comMapa, comMapa], P);
    expect(r.mapa).toMatchObject({ dp: 630, confianca: 'media', quadrosUsados: 90, sensor });
    expect(r.profundidade).toMatchObject({ dnpOD: 299, dnpOE: 309, dp: 608 });
  });

  describe('o que a tela usa para dizer por que repetir', () => {
    const baixa = { confianca: 'baixa' } as const;
    const certo = { fxImagem: 1400, fxMapa: 1400, absoluta: true };
    const duvidoso = { ...certo, absoluta: false };

    it('mantém o diâmetro da íris, mesmo que só uma rodada de fora da média o tenha', () => {
      const [a, b] = [rodada(310, 320, { diametroIrisMm: 11.6 }), rodada(310, 320, { diametroIrisMm: 11.8 })];
      expect(combinarRodadas([a, b, b], P).mapa!.diametroIrisMm).toBeCloseTo(11.733);
      const encoberta = rodada(310, 320, baixa);
      const vista = rodada(350, 360, { ...baixa, diametroIrisMm: 11.7 });
      expect(combinarRodadas([encoberta, vista, encoberta], P).mapa).toMatchObject({ dp: 630, diametroIrisMm: 11.7 });
      expect(combinarRodadas([encoberta, encoberta, encoberta], P).mapa!.diametroIrisMm).toBeUndefined();
    });

    it('mantém o sensor, e o da rodada duvidosa quando houver uma', () => {
      const boa = rodada(310, 320, { sensor: certo });
      const ruim = rodada(310, 320, { ...baixa, sensor: duvidoso });
      expect(combinarRodadas([boa, boa, boa], P).mapa!.sensor).toEqual(certo);
      expect(combinarRodadas([ruim, boa, ruim, ruim], P).mapa).toMatchObject({ confianca: 'baixa', sensor: duvidoso });
      const focal = { ...certo, fxMapa: 1330 };
      const comFocal = rodada(310, 320, { ...baixa, sensor: focal });
      expect(combinarRodadas([boa, comFocal, boa], P).mapa).toMatchObject({ confianca: 'baixa', sensor: focal });
    });

    it('usados e descartados somam os quadros de todas as rodadas', () => {
      const r = combinarRodadas(
        [
          rodada(310, 320, { quadrosUsados: 28, quadrosDescartados: 2 }),
          rodada(380, 390, { ...baixa, quadrosUsados: 12, quadrosDescartados: 5 }),
          rodada(311, 320, { quadrosUsados: 30 }),
        ],
        P,
      );
      expect(r.mapa).toMatchObject({ quadrosUsados: 58, quadrosDescartados: 2 + 17 });
      const poucos = rodada(310, 320, { ...baixa, quadrosUsados: 2 });
      expect(combinarRodadas([poucos, poucos, poucos], P).mapa).toMatchObject({ quadrosUsados: 6, quadrosDescartados: 0 });
    });

    it('rodadas boas que discordam saem com confiança baixa e o resto intacto', () => {
      const r = [300, 320, 340].map((od) => rodada(od, 320, { sensor: certo, diametroIrisMm: 11.7 }));
      const { mapa } = combinarRodadas(r, P);
      expect(mapa).toMatchObject({ confianca: 'baixa', sensor: certo, diametroIrisMm: 11.7 });
      expect(mapa!.quadrosUsados + mapa!.quadrosDescartados).toBe(90);
    });
  });

  it('só com a íris: para nas três rodadas, mesmo discordando, com confiança baixa', () => {
    const iris = (od: number) => rodada(od, 320, { confianca: 'baixa' }, 'iris');
    const r = [iris(300), iris(330), iris(302)];
    expect(faltaRodada(r, P)).toBe(false);
    expect(combinarRodadas(r, P).iris).toMatchObject({ dnpOD: 301, confianca: 'baixa' });
  });
});

/** Entrega quadros a cada 100 ms, com o relógio andando de uma chamada para a outra. */
function medidor(parametros: Partial<Parametros> = {}) {
  // As telas usam só o rosto do ARKit: desenhar o mapa em todo quadro seria lento.
  const rodadas = criarRodadas({ ...P, preparoMs: 0, quadrosAlvo: 8, exigirMapa: false, ...parametros });
  let t = 0;
  // Desenhar o mapa é lento: o mesmo rosto é gerado uma vez só.
  const prontos = new Map<string, QuadroBruto>();
  const quadro = (opcoes: OpcoesRosto = {}) => {
    const chave = JSON.stringify(opcoes);
    const pronto = prontos.get(chave) ?? rostoSintetico({ comProfundidade: true, ...opcoes });
    prontos.set(chave, pronto);
    return rodadas.adicionar({ ...pronto, t: (t += 100) });
  };
  return {
    rodadas,
    quadro,
    quadros(n: number, opcoes: OpcoesRosto = {}) {
      let estado = quadro(opcoes);
      for (let i = 1; i < n; i++) estado = quadro(opcoes);
      return estado;
    },
    semRosto: () => rodadas.adicionar({ ...rostoSintetico({ t: (t += 100) }), rosto: null }),
  };
}

describe('rodadas de medição', () => {
  it('conta a rodada e o progresso da medição inteira', () => {
    const m = medidor();
    expect(m.quadros(4)).toMatchObject({ rodada: 1, totalRodadas: 3, reposicionar: false, concluida: false });
    expect(m.quadros(1).progresso).toBeCloseTo(5 / 8 / 3);
    const fim = m.quadros(3);
    expect(fim).toMatchObject({ rodada: 1, totalRodadas: 3, reposicionar: true, concluida: false });
    expect(fim.progresso).toBeCloseTo(1 / 3);
  });

  it('só começa a próxima depois que o rosto sai do quadro', () => {
    const m = medidor();
    m.quadros(8);
    // Parado, com o balanço normal da mão, ou com um quadro perdido pelo detector: continua esperando.
    expect(m.quadros(10, { deslocamentoX: 10, guinada: 2 }).reposicionar).toBe(true);
    expect(m.semRosto().reposicionar).toBe(true);
    expect(m.quadro().reposicionar).toBe(true);

    for (let i = 0; i < 3; i++) expect(m.semRosto().reposicionar).toBe(true);
    expect(m.semRosto()).toMatchObject({ reposicionar: false, rodada: 2, problemas: ['sem_rosto'] });
    expect(m.quadro()).toMatchObject({ rodada: 2, quadrosValidos: 1 });
  });

  it.each([
    ['abaixou', { deslocamentoY: -100 }],
    ['afastou', { distancia: 500 }],
    ['inclinou', { arfagem: 15 }],
    ['virou', { guinada: 15 }],
  ])('também vale mudar de posição com o rosto ainda no quadro: %s', (_, opcoes) => {
    const m = medidor();
    m.quadros(8);
    expect(m.quadros(3, opcoes).reposicionar).toBe(true);
    expect(m.quadro(opcoes)).toMatchObject({ reposicionar: false, rodada: 2 });
  });

  it('quem não se mexe segue depois da espera, sem confiança alta', () => {
    const conferido = { escalaConferida: true, reposicaoMaximaMs: 1000 };
    const medirTudo = (pausar: (m: ReturnType<typeof medidor>) => void) => {
      const m = medidor(conferido);
      const comMapa = { comMapa: true };
      let estado = m.quadros(8, comMapa);
      for (let i = 0; i < 2; i++) {
        pausar(m);
        estado = m.quadros(8, comMapa);
      }
      expect(estado).toMatchObject({ concluida: true, progresso: 1, rodada: 3, totalRodadas: 3 });
      return m.rodadas.resultado().mapa!.confianca;
    };
    expect(medirTudo((m) => [1, 2, 3, 4].forEach(m.semRosto))).toBe('alta');
    // Os 9 quadros parados esgotam a espera; o seguinte já é da nova rodada.
    expect(medirTudo((m) => expect(m.quadros(9).reposicionar).toBe(true))).toBe('media');
  });

  it('se uma rodada destoa, prevê mais uma e conclui com as que concordam', () => {
    const m = medidor();
    let estado = m.quadros(8);
    for (const dnpOD of [35, 31]) {
      [1, 2, 3, 4].forEach(m.semRosto);
      estado = m.quadros(8, { dnpOD });
    }
    expect(estado).toMatchObject({ concluida: false, reposicionar: true, rodada: 3, totalRodadas: 4 });
    expect(estado.progresso).toBeCloseTo(3 / 4);
    [1, 2, 3, 4].forEach(m.semRosto);
    expect(m.quadros(8)).toMatchObject({ concluida: true, rodada: 4, totalRodadas: 4 });
    expect(m.rodadas.resultado().profundidade).toMatchObject({ dnpOD: 310, dnpOE: 320, confianca: 'media' });
    // Depois de concluída, ignora os quadros.
    expect(m.quadro({ dnpOD: 35 })).toMatchObject({ concluida: true, progresso: 1, rodada: 4 });
  });

  it('com uma rodada só, é a sessão de sempre', () => {
    const parametros = { ...P, preparoMs: 0, quadrosAlvo: 8, rodadasAlvo: 1, rodadasMaximas: 1 };
    const [rodadas, sessao] = [criarRodadas(parametros), criarSessao(parametros)];
    for (let i = 0; i < 8; i++) {
      const quadro = rostoSintetico({ comMapa: true, comProfundidade: true, t: i * 33, dnpOD: 31 + (i % 3) / 5 });
      expect(rodadas.adicionar(quadro)).toMatchObject({ concluida: i === 7, progresso: (i + 1) / 8, totalRodadas: 1 });
      sessao.adicionar(quadro);
    }
    expect(rodadas.resultado()).toEqual(sessao.resultado());
  });
});

/**
 * De onde saem os números do ADR 0014 e de docs/arquitetura.md. Supõe rodadas
 * independentes e normais, com o σ do teste sintético; o do iPhone falta medir.
 */
describe('repetibilidade esperada', () => {
  let semente = 1;
  const sorteio = () => (semente = (semente * 48271) % 2147483647) / 2147483647;
  const normal = () => Math.sqrt(-2 * Math.log(sorteio())) * Math.cos(2 * Math.PI * sorteio());
  /** `sigmaDp` e `sigmaNariz` em mm; o segundo é o que passa de uma DNP para a outra sem mudar a DP. */
  const simular = (sigmaDp: number, sigmaNariz: number, vezes = 10_000) => {
    const conta = { extra: 0, recusa: 0, dps: [] as number[] };
    for (let i = 0; i < vezes; i++) {
      const rodadas: ResultadoSessao[] = [];
      do {
        const [dp, nariz] = [normal() * sigmaDp, normal() * sigmaNariz];
        rodadas.push(rodada(Math.round(310 + 5 * dp + 10 * nariz), Math.round(320 + 5 * dp - 10 * nariz)));
      } while (faltaRodada(rodadas, P));
      const mapa = combinarRodadas(rodadas, P).mapa!;
      if (rodadas.length > P.rodadasAlvo) conta.extra++;
      if (mapa.confianca === 'baixa') conta.recusa++;
      else conta.dps.push(mapa.dp / 10 - 63);
    }
    const sigma = Math.sqrt(conta.dps.reduce((s, v) => s + v * v, 0) / conta.dps.length);
    return { extra: conta.extra / vezes, recusa: conta.recusa / vezes, sigma };
  };

  it('com a variação do teste sintético, a DP final varia ~0,28 mm e quase ninguém é recusado', () => {
    const { extra, recusa, sigma } = simular(0.46, 0.35);
    expect(sigma).toBeLessThan(0.3);
    expect(extra).toBeLessThan(0.12);
    expect(recusa).toBeLessThan(0.01);
  });

  it('com o dobro da variação, recusa boa parte', () => {
    expect(simular(1, 0.7).recusa).toBeGreaterThan(0.35);
  });
});
