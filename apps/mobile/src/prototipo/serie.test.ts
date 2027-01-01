import { describe, expect, it } from 'vitest';

import { criarSessao, PARAMETROS_PADRAO } from '../../modules/medicao/src/nucleo';
import { olhoSintetico } from '../../modules/medicao/src/nucleo/teste/olhoSintetico';
import { rostoSintetico, type OpcoesRosto } from '../../modules/medicao/src/nucleo/teste/rostoSintetico';
import {
  acrescentar,
  alternarDescarte,
  criarColetor,
  lerEyeMeasure,
  mesmoAmbiente,
  nomeDoArquivo,
  paraJson,
  repeticao,
  resumir,
  rotulosDe,
  type MedicaoDaSerie,
  type Serie,
} from './serie';

const PARAMETROS = { ...PARAMETROS_PADRAO, quadrosAlvo: 10, quadrosSemBordaMaximos: 12, preparoMs: 0 };
const INICIO = new Date('2026-12-31T17:02:33.000Z');

/** Como o Swift entrega: rosto, recortes dos olhos e, se pedido, o mapa. */
function quadro(opcoes: OpcoesRosto, abertura = 0.8) {
  const q = rostoSintetico({ comProfundidade: true, ...opcoes });
  const { pupilaOD, pupilaOE, irisOD } = q.rosto!;
  const raio = irisOD[0].x - pupilaOD.x;
  const olho = (centro: { x: number; y: number }) =>
    olhoSintetico({ centro, raio, abertura, x: Math.round(centro.x) - 50, y: Math.round(centro.y) - 30, largura: 100, altura: 60 });
  return { ...q, recortes: { od: olho(pupilaOD), oe: olho(pupilaOE) } };
}

function medir(quadros: ReturnType<typeof quadro>[], situacao: MedicaoDaSerie['situacao'] = 'concluida') {
  const coletor = criarColetor(PARAMETROS, 'apoiado', INICIO);
  for (const q of quadros) coletor.adicionar(q);
  return coletor.encerrar(situacao);
}
const varios = (n: number, criar: (i: number) => ReturnType<typeof quadro>) => Array.from({ length: n }, (_, i) => criar(i));

const VAZIA: Serie = {
  formato: 'serie-medicao',
  versao: 1,
  inicio: INICIO.toISOString(),
  pessoa: '',
  aparelho: { modelo: 'iPhone 14', modeloId: 'iPhone14,7', sistema: 'iOS', versaoSistema: '26.2' },
  app: { versao: '1.0.0', compilacao: '7' },
  parametros: PARAMETROS,
  medicoes: [],
  eyeMeasure: [],
};

describe('criarColetor', () => {
  it('guarda os números de cada quadro e o mesmo resultado que a sessão', () => {
    const quadros = varios(10, (i) => quadro({ comMapa: true, t: 5000 + i * 66, guinada: i / 10, distancia: 300 + i }));
    const medicao = medir(quadros);
    const { colunas, ...contagens } = medicao.quadros;
    expect(contagens).toEqual({
      recebidos: 10,
      preparo: 0,
      recusados: 0,
      motivos: {},
      validos: 10,
      semBorda: 0,
      comMapa: 10,
      semMapa: 0,
    });
    expect(medicao).toMatchObject({ rotulo: 'apoiado', inicio: INICIO.toISOString(), duracaoMs: 594, situacao: 'concluida' });

    const sessao = criarSessao(PARAMETROS);
    for (const q of quadros) sessao.adicionar(q);
    const { mapa } = sessao.resultado();
    expect(medicao.resultados.mapa).toMatchObject({ situacao: 'ok', dp: mapa!.dp, dnpOD: mapa!.dnpOD, quadrosUsados: mapa!.quadrosUsados });

    expect(colunas.t).toEqual(varios(10, () => quadros[0]).map((_, i) => i * 66));
    // Igual em todos os quadros: um valor só.
    expect(colunas.fx).toBe(1400);
    expect(colunas.borda).toBe(1);
    expect(colunas.dp_mapa).toHaveLength(10);
    const { rosto } = quadros[3];
    /** Valor no quadro 3, também quando a coluna é um número só. */
    const no3 = (coluna: keyof typeof colunas) => {
      const v = colunas[coluna];
      return (Array.isArray(v) ? v[3] : v)!;
    };
    expect(no3('mpODx')).toBeCloseTo(rosto!.pupilaOD.x, 1);
    expect(no3('odX')).toBeCloseTo(rosto!.pupilaOD.x, 0);
    expect(no3('raioMmOD')).toBeCloseTo(5.85, 0);
    expect(no3('zOD')).toBeGreaterThan(300);
    expect(no3('guinada')).toBeCloseTo(0.3, 1);
    // As partes da leitura do mapa cercam a medida que sai delas.
    expect(Math.abs(no3('nariz2') - no3('dnpOD_mapa'))).toBeLessThan(0.5);
    expect(Math.abs(no3('nariz12') - no3('dnpOD_mapa'))).toBeLessThan(0.5);
    expect(Math.abs(no3('zCimaOD') - no3('zBaixoOD'))).toBeLessThan(1);
    // O olho do ARKit projetado cai na pupila.
    expect(Math.abs(960 + (1400 * no3('arkitXOD')) / no3('arkitZOD') - no3('odX'))).toBeLessThan(0.3);
  });

  it('mede a velocidade entre quadros seguidos com a borda da íris', () => {
    // 1 mm para a direita da imagem a cada 100 ms: 10 mm/s.
    const { quadros } = medir(varios(10, (i) => quadro({ comMapa: true, t: i * 100 + (i > 6 ? 900 : 0), deslocamentoX: i }, i === 3 ? 0.1 : 0.8)));
    const v = quadros.colunas.velocidadeX as (number | null)[];
    // Sem anterior, sem borda (e o seguinte) e depois de uma pausa não há velocidade.
    expect(v.map((x) => x === null)).toEqual([true, false, false, true, true, false, false, true, false, false]);
    for (const x of v) if (x !== null) expect(Math.abs(x - 10)).toBeLessThan(2);
  });

  it('registra como o iOS capturou, uma vez só o que não muda', () => {
    const captura = {
      mapaFiltrado: true,
      mapaCalibrado: true,
      mapaLargura: 480,
      mapaAltura: 640,
      larguraReferencia: 4032,
      alturaReferencia: 3024,
      formato: { largura: 1440, altura: 1080, quadrosPorSegundo: 60, camera: 'AVCaptureDeviceTypeBuiltInTrueDepthCamera' },
      orientacao: [0, 1, 1, 0],
    };
    const medicao = medir(
      varios(10, (i) => ({ ...quadro({ comMapa: i > 0, t: i * 66 }), captura: { ...captura, instanteMapa: i * 66 - 20.5 - i, processamentoMs: 30 + i } })),
    );
    expect(medicao.captura).toEqual({ formato: captura.formato, orientacao: captura.orientacao });
    expect(medicao.quadros).toMatchObject({ comMapa: 9, semMapa: 1 });
    const { colunas } = medicao.quadros;
    expect(colunas).toMatchObject({ mapaFiltrado: 1, mapaCalibrado: 1, mapaLargura: 480, mapaReferenciaAltura: 3024 });
    expect((colunas.defasagem as number[]).slice(0, 3)).toEqual([20.5, 21.5, 22.5]);
    expect(colunas.mapa).toEqual([0, 1, 1, 1, 1, 1, 1, 1, 1, 1]);
  });

  it('não leva imagem nem mapa: cada coluna tem no máximo um número por quadro', () => {
    const medicao = medir(varios(10, (i) => quadro({ comMapa: true, t: i * 66 })));
    for (const valores of Object.values(medicao.quadros.colunas)) {
      expect(Array.isArray(valores) ? valores.length : 1).toBeLessThanOrEqual(10);
    }
    expect(JSON.stringify(medicao)).not.toMatch(/pixels|recortes|"mm"/);
  });

  it('sem leitura do mapa, o método aparece como falho e os outros não o substituem', () => {
    const { resultados } = medir(varios(10, (i) => quadro({ t: i * 66 })));
    expect(resultados.mapa).toEqual({ situacao: 'falhou' });
    expect(resultados.profundidade).toMatchObject({ situacao: 'ok' });
  });

  it('com o mapa em poucos quadros, a medida sai marcada', () => {
    const { resultados } = medir(varios(10, (i) => quadro({ comMapa: i < 3, t: i * 66 })));
    expect(resultados.mapa).toMatchObject({ situacao: 'poucos_quadros', quadrosUsados: 3 });
  });

  it('sem a borda da íris: registra os quadros e marca que a medida veio do MediaPipe', () => {
    const { resultados, quadros } = medir(varios(12, (i) => quadro({ comMapa: true, t: i * 66 }, 0.1)));
    expect(resultados.mapa).toMatchObject({ situacao: 'sem_borda' });
    expect(quadros).toMatchObject({ validos: 0, semBorda: 12, colunas: { borda: 0 } });
    expect(quadros.colunas.dp_mapa).toBeDefined();
    expect(quadros.colunas.raioOD).toBeUndefined();
  });

  it('íris de tamanho impossível: o raio encontrado fica registrado', () => {
    const { quadros } = medir(
      varios(12, (i) => {
        const q = quadro({ comMapa: true, t: i * 66 });
        return { ...q, mapa: { ...q.mapa!, mm: Array.from(q.mapa!.mm, (z) => z * 0.85) } };
      }),
    );
    expect(quadros).toMatchObject({ validos: 0, semBorda: 12, colunas: { borda: 0 } });
    expect(2 * (quadros.colunas.raioMmOD as number)).toBeLessThan(10.5);
  });

  it('cancelada: sem resultado, mas com os quadros e os motivos de recusa', () => {
    const medicao = medir(
      [quadro({ guinada: 10, abertura: 0.1 }), quadro({ guinada: 10, t: 66 }), quadro({ comMapa: true, t: 132 })],
      'cancelada',
    );
    expect(medicao).toMatchObject({ situacao: 'cancelada', resultados: {} });
    expect(medicao.quadros).toMatchObject({ recebidos: 3, recusados: 2, validos: 1, motivos: { rosto_virado: 2, olhos_fechados: 1 } });
  });
});

describe('série', () => {
  const medicao = (dp: number, extra: Partial<MedicaoDaSerie> = {}): MedicaoDaSerie => ({
    numero: 0,
    rotulo: 'apoiado',
    inicio: INICIO.toISOString(),
    duracaoMs: 4000,
    situacao: 'concluida',
    descartada: false,
    resultados: {
      mapa: { situacao: 'ok', dp, dnpOD: 310, dnpOE: dp - 310, confianca: 'media', dispersaoDp: 0.2, dispersaoDnpOD: 0.1, dispersaoDnpOE: 0.1, quadrosUsados: 30, quadrosDescartados: 0 },
    },
    quadros: { recebidos: 0, preparo: 0, recusados: 0, motivos: {}, validos: 0, semBorda: 0, comMapa: 0, semMapa: 0, colunas: {} },
    ...extra,
  });

  it('resume cada método só com as medições que valem, sem esconder as outras', () => {
    const medicoes = [
      medicao(630),
      medicao(640),
      medicao(900, { descartada: true }),
      medicao(0, { situacao: 'cancelada', resultados: {} }),
      medicao(0, { resultados: { mapa: { situacao: 'falhou' }, iris: medicao(800).resultados.mapa } }),
    ];
    const resumo = resumir(medicoes, 'mapa');
    expect(resumo.linhas.map((l) => l.conta)).toEqual([true, true, false, false, false]);
    expect(resumo.dp).toMatchObject({ n: 2, media: 635, amplitude: 10 });
    expect(resumo.dp!.desvio).toBeCloseTo(7.07, 2);
  });

  it('com uma medição só não há desvio, e sem nenhuma não há conta', () => {
    expect(repeticao([630])).toEqual({ n: 1, media: 630, desvio: null, amplitude: 0 });
    expect(repeticao([])).toBeNull();
  });

  it('numera em ordem, separa por rótulo e o descarte vai e volta', () => {
    let serie = acrescentar(VAZIA, medicao(630));
    serie = acrescentar(serie, medicao(640, { rotulo: 'na mão' }));
    serie = acrescentar(serie, medir([], 'cancelada'));
    expect(serie.medicoes.map((m) => m.numero)).toEqual([1, 2, 3]);
    expect(rotulosDe(serie.medicoes)).toEqual(['apoiado', 'na mão']);
    serie = alternarDescarte(serie, 1);
    expect(serie.medicoes.map((m) => m.descartada)).toEqual([true, false, false]);
    expect(alternarDescarte(serie, 1).medicoes[0].descartada).toBe(false);
  });

  it('só mistura medições do mesmo aparelho, app e parâmetros', () => {
    const relida = JSON.parse(paraJson(VAZIA)) as Serie;
    expect(mesmoAmbiente(relida, { ...VAZIA, inicio: 'outro', pessoa: 'P07' })).toBe(true);
    expect(mesmoAmbiente(relida, { ...VAZIA, app: { versao: '1.0.0', compilacao: '8' } })).toBe(false);
    expect(mesmoAmbiente(relida, { ...VAZIA, parametros: { ...PARAMETROS, quadrosAlvo: 60 } })).toBe(false);
  });

  it('o nome do arquivo leva o código e o início', () => {
    expect(nomeDoArquivo(VAZIA)).toBe('serie-2026-12-31-17-02.json');
    expect(nomeDoArquivo({ ...VAZIA, pessoa: 'P 07/á' })).toBe('serie-P07-2026-12-31-17-02.json');
  });
});

describe('lerEyeMeasure', () => {
  it('aceita só a DP, só as DNPs ou tudo', () => {
    expect(lerEyeMeasure({ dp: '63,5', dnpOD: '', dnpOE: '' })).toEqual({ dp: 635 });
    expect(lerEyeMeasure({ dp: '', dnpOD: '31,5', dnpOE: '32' })).toEqual({ dp: 635, dnpOD: 315, dnpOE: 320 });
    expect(lerEyeMeasure({ dp: '63', dnpOD: '31', dnpOE: '32' })).toEqual({ dp: 630, dnpOD: 310, dnpOE: 320 });
  });

  it('recusa vazio, uma DNP sozinha e campo ilegível', () => {
    expect(lerEyeMeasure({ dp: '', dnpOD: '', dnpOE: '' })).toBeNull();
    expect(lerEyeMeasure({ dp: '', dnpOD: '31', dnpOE: '' })).toBeNull();
    expect(lerEyeMeasure({ dp: '63', dnpOD: '31,25', dnpOE: '' })).toBeNull();
  });
});
