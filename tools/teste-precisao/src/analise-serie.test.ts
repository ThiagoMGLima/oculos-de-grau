import { describe, expect, it } from 'vitest';

import { analisarSeries, lerQuadros, type Causa } from './analise-serie.ts';
import { serieSintetica, type CausaInjetada } from './serie-sintetica.ts';
import type { Serie } from './serie.ts';

const SEMENTES = Array.from({ length: 20 }, (_, i) => i + 1);
/**
 * Com 150 a 400 sementes, a análise acerta de 93% a 100%, conforme a causa: em ~3% das
 * séries alguma condição acompanha a medida por coincidência. Com 20, a conta oscila.
 */
const ACERTO_MINIMO = 0.85;

/** Fração das sementes em que a análise do método do mapa aponta a causa. */
function acertos(causa: CausaInjetada, esperada: Causa, medida: 'dp' | 'dnp', opcoes: { movimento?: number; tamanho?: number } = {}) {
  const certas = SEMENTES.filter((semente) => {
    const [grupo] = analisarSeries([serieSintetica({ causa, semente, ...opcoes })]);
    return grupo.metodos[0][medida].causa === esperada;
  });
  return certas.length / SEMENTES.length;
}

describe('causa da variação da DP', () => {
  it.each<[CausaInjetada, Causa]>([
    ['nenhuma', 'repete'],
    ['sensor', 'sensor'],
    ['borda', 'borda'],
    ['olhar_alem', 'olhar_alem'],
    ['focal', 'focal'],
    ['guinada', 'guinada'],
    ['distancia', 'distancia'],
    ['sem_borda', 'sem_borda'],
    // O foco mudou de verdade e o iOS informou: não há erro nenhum para achar.
    ['foco_informado', 'repete'],
    // Estas só mudam as DNPs.
    ['nariz', 'repete'],
    ['olhar_lado', 'repete'],
    ['atraso', 'repete'],
    ['descentro', 'repete'],
  ])('erro injetado em "%s" → aponta "%s", com o celular apoiado e na mão', (injetada, esperada) => {
    expect(acertos(injetada, esperada, 'dp', { movimento: 6 })).toBeGreaterThanOrEqual(ACERTO_MINIMO);
    expect(acertos(injetada, esperada, 'dp', { movimento: 25 })).toBeGreaterThanOrEqual(ACERTO_MINIMO);
  });

  it('acha também um erro menor, de 1%', () => {
    for (const causa of ['sensor', 'borda', 'focal'] as const) {
      expect(acertos(causa, causa, 'dp', { tamanho: 0.01, movimento: 25 })).toBeGreaterThanOrEqual(ACERTO_MINIMO);
    }
  });

  it('quadros que tremem sem viés: diz que é ruído, ou que a DP se repete, mas não inventa causa', () => {
    expect(acertos('ruido', 'ruido', 'dp') + acertos('ruido', 'repete', 'dp')).toBeGreaterThanOrEqual(ACERTO_MINIMO);
  });

  it('com poucas medições, não arrisca', () => {
    const [grupo] = analisarSeries([serieSintetica({ causa: 'sensor', medicoes: 4 })]);
    expect(grupo.metodos[0].dp.causa).toBe('poucas_medicoes');
  });

  it('o erro do mapa não contamina os outros métodos', () => {
    const [grupo] = analisarSeries([serieSintetica({ causa: 'sensor' })]);
    const [mapa, profundidade, iris] = grupo.metodos.map((m) => m.grandezas['DP (mm)'].entre);
    expect(mapa).toBeGreaterThan(0.6);
    expect(profundidade).toBeLessThan(0.6);
    expect(iris).toBeLessThan(0.6);
    expect(grupo.sinais['Distância, mapa ÷ ARKit'].entre).toBeGreaterThan(0.01);
  });
});

describe('causa da variação das DNPs', () => {
  it.each<[CausaInjetada, Causa]>([
    ['nenhuma', 'repete'],
    ['nariz', 'nariz'],
    ['olhar_lado', 'olhar_lado'],
    ['descentro', 'descentro'],
    ['palpebras', 'desnivel'],
  ])('erro injetado em "%s" → aponta "%s"', (injetada, esperada) => {
    expect(acertos(injetada, esperada, 'dnp')).toBeGreaterThanOrEqual(ACERTO_MINIMO);
  });

  it('mapa 33 ms atrasado, com o celular na mão: aponta a velocidade e mede o atraso', () => {
    expect(acertos('atraso', 'velocidade', 'dnp', { movimento: 25 })).toBeGreaterThanOrEqual(ACERTO_MINIMO);
    const [grupo] = analisarSeries([serieSintetica({ causa: 'atraso', movimento: 25 })]);
    expect(grupo.sinais['Defasagem, imagem − mapa (ms)'].media).toBeCloseTo(33, 0);
    expect(Math.abs(grupo.atraso!.ms - 33)).toBeLessThan(3);
    expect(grupo.atraso!.correlacao).toBeGreaterThan(0.8);
  });

  it('sem atraso, o tremor das pupilas não é confundido com um', () => {
    for (const movimento of [2, 25]) {
      const [grupo] = analisarSeries([serieSintetica({ causa: 'nenhuma', movimento })]);
      expect(Math.abs(grupo.atraso!.correlacao)).toBeLessThan(0.25);
    }
  });
});

describe('números do relatório', () => {
  it('separa o desvio dentro da medição do desvio entre medições', () => {
    const serie = serieSintetica({ causa: 'nenhuma', medicoes: 3, quadros: 4 });
    // DP de cada quadro à mão: medianas 62, 63 e 65, e o mesmo tremor em todas.
    [62, 63, 65].forEach((dp, i) => {
      serie.medicoes[i].quadros.colunas.dp_mapa = [dp - 0.5, dp - 0.5, dp + 0.5, dp + 0.5];
    });
    const { media, dentro, entre, amplitude } = analisarSeries([serie])[0].metodos[0].grandezas['DP (mm)'];
    expect(media).toBeCloseTo(190 / 3, 6);
    expect(dentro).toBeCloseTo(Math.sqrt(1 / 3), 6);
    expect(entre).toBeCloseTo(Math.sqrt(7 / 3), 6);
    expect(amplitude).toBe(3);
  });

  it('as parcelas somam 100%', () => {
    const [grupo] = analisarSeries([serieSintetica({ causa: 'sensor' })]);
    for (const { parcelas } of grupo.metodos) {
      for (const f of [parcelas!.entre, parcelas!.dentro]) expect(f.pupilas + f.sensor + f.focal).toBeCloseTo(1, 6);
    }
  });

  it('coluna com um valor só vale para todos os quadros, e a que falta vira NaN', () => {
    const [medicao] = serieSintetica({ causa: 'nenhuma', medicoes: 1, quadros: 3 }).medicoes;
    const quadros = lerQuadros(medicao);
    expect(quadros.map((q) => q('cx'))).toEqual([540, 540, 540]);
    expect(quadros[0]('processamento')).toBeNaN();
  });

  it('mapa que falha é contado como falha, e a troca de método aparece', () => {
    const [grupo] = analisarSeries([serieSintetica({ causa: 'troca' })]);
    expect(grupo.metodos[0]).toMatchObject({ metodo: 'mapa', valem: 7, falhou: 3, dp: { causa: 'repete' } });
    expect(grupo.troca).toMatchObject({ metodos: 'mapa em 7, profundidade em 3', culpada: true });
    expect(grupo.troca!.mostrado).toBeGreaterThan(2 * grupo.troca!.soMapa);
    expect(grupo.semMapa).toEqual({ quadros: 90, de: 300, medicoes: 3 });
  });

  it('lista os formatos de vídeo usados e só os sinais que a exportação trouxe', () => {
    const serie = serieSintetica({ causa: 'nenhuma' });
    const formato = { largura: 1440, altura: 1080, quadrosPorSegundo: 60, camera: 'TrueDepth' };
    for (const m of serie.medicoes) m.captura = { formato, orientacao: [0, 1, 1, 0] };
    const [grupo] = analisarSeries([serie]);
    expect(grupo.formatos).toEqual(['TrueDepth 1440×1080 a 60 qps']);
    expect(Object.keys(grupo.sinais)).toContain('Focal, mapa ÷ imagem');
    expect(Object.keys(grupo.sinais)).not.toContain('Processamento do quadro (ms)');
  });

  it('canceladas e descartadas aparecem na contagem e ficam fora das contas', () => {
    const serie = serieSintetica({ causa: 'nenhuma' });
    serie.medicoes[0].descartada = true;
    serie.medicoes[1] = { ...serie.medicoes[1], situacao: 'cancelada', resultados: {} };
    serie.medicoes[2].quadros.motivos = { rosto_virado: 4 };
    const [grupo] = analisarSeries([serie]);
    expect(grupo).toMatchObject({ medicoes: 10, canceladas: 1, descartadas: 1, motivos: { rosto_virado: 4 } });
    expect(grupo.metodos[0].valem).toBe(8);
  });
});

describe('vários arquivos', () => {
  const apoiado = serieSintetica({ causa: 'nenhuma', semente: 1 });

  it('a mesma série exportada duas vezes conta uma vez, com a versão mais completa', () => {
    const parcial: Serie = { ...apoiado, medicoes: apoiado.medicoes.slice(0, 5) };
    expect(analisarSeries([apoiado, parcial]).map((g) => g.medicoes)).toEqual([10]);
  });

  it('separa rótulos e pessoas, e avisa quando a versão mudou', () => {
    const naMao = serieSintetica({ causa: 'nenhuma', semente: 2, rotulo: 'na mão' });
    naMao.app = { versao: '1.0.0', compilacao: '8' };
    const outra = { ...serieSintetica({ causa: 'nenhuma', semente: 3 }), pessoa: 'P02' };
    const grupos = analisarSeries([apoiado, naMao, outra]);
    expect(grupos.map((g) => [g.pessoa, g.rotulo, g.avisos.length])).toEqual([
      ['P01', 'apoiado', 1],
      ['P01', 'na mão', 1],
      ['P02', 'apoiado', 0],
    ]);
  });

  it('compara com o EyeMeasure', () => {
    const serie: Serie = { ...apoiado, eyeMeasure: [{ dp: 620 }, { dp: 630, dnpOD: 310, dnpOE: 320 }] };
    const { eyeMeasure } = analisarSeries([serie])[0];
    expect(eyeMeasure).toMatchObject({ n: 2, media: 62.5, amplitude: 1 });
    expect(eyeMeasure!.diferenca).toBeCloseTo(0.5, 0);
  });
});
