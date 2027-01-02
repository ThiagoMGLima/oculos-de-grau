/**
 * Série de diagnóstico: guarda o que aconteceu em cada quadro de várias medições
 * seguidas, para comparar uma com a outra. Só números (ADR 0003): os recortes dos
 * olhos e o mapa passam pela sessão e não ficam aqui.
 */
import type {
  Coluna,
  FatiaDoNariz,
  LeituraEyeMeasure,
  MedicaoDaSerie,
  ResultadoNaSerie,
  Serie,
  Valores,
} from '@oculos/teste-precisao/serie';

import {
  criarSessao,
  desvioRobusto,
  detalharMapa,
  usaAsBoas,
  type MetodoEscala,
  type Parametros,
  type QuadroBruto,
  type QuadroObservado,
  type ResultadoSessao,
} from '../../modules/medicao/src/nucleo';
import { lerMm } from './registro';

export type { LeituraEyeMeasure, MedicaoDaSerie, ResultadoNaSerie, Serie };

export const METODOS: MetodoEscala[] = ['mapa', 'profundidade', 'iris'];

/** Fatias do nariz que a medição compara, em mm abaixo das pupilas (`APOIO`, em superficie.ts). */
const FATIAS: FatiaDoNariz[] = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

/** Colunas exportadas e casas decimais de cada uma: 0,01 px na pupila vale ~0,003 mm. */
const CASAS: Record<Coluna, number> = {
  t: 0,
  borda: 0,
  mapa: 0,
  defasagem: 1,
  processamento: 0,
  luz: 3,
  aberturaOD: 2,
  aberturaOE: 2,
  largura: 0,
  altura: 0,
  fx: 2,
  fy: 2,
  cx: 2,
  cy: 2,
  mapaFx: 2,
  mapaFy: 2,
  mapaCx: 2,
  mapaCy: 2,
  mapaFxNaImagem: 2,
  mapaLargura: 0,
  mapaAltura: 0,
  mapaReferenciaLargura: 0,
  mapaReferenciaAltura: 0,
  mapaAbsoluta: 0,
  mapaFiltrado: 0,
  mapaCalibrado: 0,
  guinada: 2,
  arfagem: 2,
  rolagem: 2,
  ponteX: 2,
  ponteY: 2,
  cantoODx: 2,
  cantoODy: 2,
  cantoOEx: 2,
  cantoOEy: 2,
  mpODx: 2,
  mpODy: 2,
  mpOEx: 2,
  mpOEy: 2,
  odX: 2,
  odY: 2,
  oeX: 2,
  oeY: 2,
  raioOD: 2,
  raioOE: 2,
  residuoOD: 2,
  residuoOE: 2,
  coberturaOD: 2,
  coberturaOE: 2,
  raioMmOD: 3,
  raioMmOE: 3,
  velocidadeX: 1,
  velocidadeY: 1,
  zOD: 2,
  zOE: 2,
  zCimaOD: 2,
  zBaixoOD: 2,
  zCimaOE: 2,
  zBaixoOE: 2,
  pontosCimaOD: 0,
  pontosBaixoOD: 0,
  pontosCimaOE: 0,
  pontosBaixoOE: 0,
  arkitXOD: 2,
  arkitYOD: 2,
  arkitZOD: 2,
  arkitXOE: 2,
  arkitYOE: 2,
  arkitZOE: 2,
  nariz2: 2,
  nariz3: 2,
  nariz4: 2,
  nariz5: 2,
  nariz6: 2,
  nariz7: 2,
  nariz8: 2,
  nariz9: 2,
  nariz10: 2,
  nariz11: 2,
  nariz12: 2,
  dp_mapa: 2,
  dnpOD_mapa: 2,
  dnpOE_mapa: 2,
  distancia_mapa: 2,
  dnpODImagem_mapa: 2,
  dp_profundidade: 2,
  dnpOD_profundidade: 2,
  dnpOE_profundidade: 2,
  distancia_profundidade: 2,
  dp_iris: 2,
  dnpOD_iris: 2,
  dnpOE_iris: 2,
  distancia_iris: 2,
};
const COLUNAS = Object.keys(CASAS) as Coluna[];

type Linha = Partial<Record<Coluna, number | null>>;

const umOuZero = (v?: boolean) => (v === undefined ? undefined : Number(v));

function lerLinha({ quadro, medido, medidas, limbos, destino }: QuadroObservado, t0: number, parametros: Parametros): Linha {
  const { rosto, intrinsecos: k, mapa, profundidade, captura } = quadro;
  if (!rosto || !medido) return {};
  const detalhe = detalharMapa(medido, parametros);
  const distancia = (medidas.mapa ?? medidas.profundidade)?.distancia;
  const emMm = (raio?: number) => (raio && distancia ? (raio * distancia) / k.fx : undefined);
  const linha: Linha = {
    t: quadro.t - t0,
    borda: umOuZero(destino !== 'sem_borda'),
    mapa: umOuZero(!!mapa),
    defasagem: captura?.instanteMapa === undefined ? undefined : quadro.t - captura.instanteMapa,
    processamento: captura?.processamentoMs,
    luz: quadro.luminancia,
    aberturaOD: rosto.aberturaOD,
    aberturaOE: rosto.aberturaOE,
    largura: quadro.largura,
    altura: quadro.altura,
    ...k,
    mapaFx: mapa?.intrinsecos.fx,
    mapaFy: mapa?.intrinsecos.fy,
    mapaCx: mapa?.intrinsecos.cx,
    mapaCy: mapa?.intrinsecos.cy,
    mapaFxNaImagem: mapa?.fxNaImagem,
    mapaLargura: captura?.mapaLargura,
    mapaAltura: captura?.mapaAltura,
    mapaReferenciaLargura: captura?.larguraReferencia ?? mapa?.larguraReferencia,
    mapaReferenciaAltura: captura?.alturaReferencia,
    mapaAbsoluta: umOuZero(mapa?.absoluta),
    mapaFiltrado: umOuZero(captura?.mapaFiltrado),
    mapaCalibrado: umOuZero(captura?.mapaCalibrado),
    ...rosto.pose,
    ponteX: rosto.ponte.x,
    ponteY: rosto.ponte.y,
    cantoODx: rosto.cantoOD?.x,
    cantoODy: rosto.cantoOD?.y,
    cantoOEx: rosto.cantoOE?.x,
    cantoOEy: rosto.cantoOE?.y,
    mpODx: rosto.pupilaOD.x,
    mpODy: rosto.pupilaOD.y,
    mpOEx: rosto.pupilaOE.x,
    mpOEy: rosto.pupilaOE.y,
    odX: limbos?.od.centro.x,
    odY: limbos?.od.centro.y,
    oeX: limbos?.oe.centro.x,
    oeY: limbos?.oe.centro.y,
    raioOD: limbos?.od.raio,
    raioOE: limbos?.oe.raio,
    residuoOD: limbos?.od.residuo,
    residuoOE: limbos?.oe.residuo,
    coberturaOD: limbos?.od.cobertura,
    coberturaOE: limbos?.oe.cobertura,
    raioMmOD: emMm(limbos?.od.raio),
    raioMmOE: emMm(limbos?.oe.raio),
    zOD: detalhe?.od.z,
    zOE: detalhe?.oe.z,
    zCimaOD: detalhe?.od.cima.z,
    zBaixoOD: detalhe?.od.baixo.z,
    zCimaOE: detalhe?.oe.cima.z,
    zBaixoOE: detalhe?.oe.baixo.z,
    pontosCimaOD: detalhe?.od.cima.pontos,
    pontosBaixoOD: detalhe?.od.baixo.pontos,
    pontosCimaOE: detalhe?.oe.cima.pontos,
    pontosBaixoOE: detalhe?.oe.baixo.pontos,
    arkitXOD: profundidade?.olhoOD.x,
    arkitYOD: profundidade?.olhoOD.y,
    arkitZOD: profundidade?.olhoOD.z,
    arkitXOE: profundidade?.olhoOE.x,
    arkitYOE: profundidade?.olhoOE.y,
    arkitZOE: profundidade?.olhoOE.z,
  };
  FATIAS.forEach((fatia, i) => {
    linha[`nariz${fatia}`] = detalhe?.nariz[i];
  });
  linha.dnpODImagem_mapa = medidas.mapa?.dnpODImagem;
  for (const metodo of METODOS) {
    const m = medidas[metodo];
    if (!m) continue;
    linha[`dp_${metodo}`] = m.dp;
    linha[`dnpOD_${metodo}`] = m.dnpOD;
    linha[`dnpOE_${metodo}`] = m.dnpOE;
    linha[`distancia_${metodo}`] = m.distancia;
  }
  return linha;
}

/** Mais que isto entre dois quadros e a velocidade já não é a do instante da medida. */
const INTERVALO_MAXIMO_MS = 250;

/** Meio das pupilas, como direção a partir da câmera (z = 1), num instante. */
type Meio = { t: number; x: number; y: number };

/**
 * Só com a borda da íris: a pupila do MediaPipe treme ~1 px por quadro, o que
 * pareceria uma mão a ~4 mm/s.
 */
function meioDasPupilas({ quadro: { t, intrinsecos: k }, limbos }: QuadroObservado): Meio | null {
  if (!limbos) return null;
  const [od, oe] = [limbos.od.centro, limbos.oe.centro];
  return { t, x: ((od.x + oe.x) / 2 - k.cx) / k.fx, y: ((od.y + oe.y) / 2 - k.cy) / k.fy };
}

function velocidade(antes: Meio | null, agora: Meio | null, distancia?: number | null): Linha {
  const dt = antes && agora ? agora.t - antes.t : 0;
  if (!antes || !agora || !distancia || !(dt > 0) || dt > INTERVALO_MAXIMO_MS) return {};
  return {
    velocidadeX: (1000 * distancia * (agora.x - antes.x)) / dt,
    velocidadeY: (1000 * distancia * (agora.y - antes.y)) / dt,
  };
}

/** Uma lista por coluna; quando todos os quadros têm o mesmo valor, só o valor. */
function emColunas(linhas: readonly Linha[]): Partial<Record<Coluna, Valores>> {
  const colunas: Partial<Record<Coluna, Valores>> = {};
  for (const c of COLUNAS) {
    const valores = linhas.map((l) => {
      const v = l[c];
      return v === undefined || v === null || !Number.isFinite(v) ? null : Number(v.toFixed(CASAS[c]));
    });
    if (valores.some((v) => v !== null)) colunas[c] = valores.every((v) => v === valores[0]) ? valores[0] : valores;
  }
  return colunas;
}

/**
 * Uma medição da série: recebe os quadros no lugar da sessão e, no fim, devolve
 * o registro. Também quando foi cancelada ou deu erro: nada some calado.
 */
export function criarColetor(parametros: Parametros, rotulo: string, inicio: Date) {
  const linhas: Linha[] = [];
  const motivos: Record<string, number> = {};
  const total = { recebidos: 0, preparo: 0, recusados: 0, validos: 0, semBorda: 0, comMapa: 0, semMapa: 0 };
  /** Quadros medidos por método, com e sem a borda da íris. */
  const quadrosDe = { valido: contagem(), sem_borda: contagem() };
  let captura: MedicaoDaSerie['captura'];
  let anterior: Meio | null = null;
  let t0: number | null = null;
  let ultimo = 0;

  const sessao = criarSessao(parametros, (observado) => {
    const { quadro, destino, problemas, medidas } = observado;
    t0 ??= quadro.t;
    ultimo = quadro.t;
    total.recebidos++;
    if (destino === 'preparo') total.preparo++;
    if (destino === 'recusado') {
      total.recusados++;
      for (const p of problemas) motivos[p] = (motivos[p] ?? 0) + 1;
    }
    if (destino === 'preparo' || destino === 'recusado') return;
    // Os sem mapa entram aqui como válidos: a borda apareceu, e `semMapa` já os conta à parte.
    const comBorda = destino !== 'sem_borda';
    total[comBorda ? 'validos' : 'semBorda']++;
    total[quadro.mapa ? 'comMapa' : 'semMapa']++;
    if (quadro.captura) captura ??= { formato: quadro.captura.formato, orientacao: quadro.captura.orientacao };
    for (const m of METODOS) if (medidas[m]) quadrosDe[comBorda ? 'valido' : 'sem_borda'][m]++;
    const linha = lerLinha(observado, t0, parametros);
    const meio = meioDasPupilas(observado);
    linhas.push({ ...linha, ...velocidade(anterior, meio, linha.distancia_mapa ?? linha.distancia_profundidade) });
    anterior = meio;
  });

  const situacaoDo = (metodo: MetodoEscala): 'ok' | 'sem_borda' | 'poucos_quadros' => {
    const [boas, ruins] = [quadrosDe.valido[metodo], quadrosDe.sem_borda[metodo]];
    if (!usaAsBoas(boas, ruins, parametros)) return 'sem_borda';
    return boas >= parametros.quadrosMinimos ? 'ok' : 'poucos_quadros';
  };

  /** Desvio robusto entre os quadros de onde saiu a medida, em mm. */
  const dispersao = (metodo: MetodoEscala, campo: 'dnpOD' | 'dnpOE', situacao: string) => {
    const usadas = linhas.filter((l) => l.borda === (situacao === 'sem_borda' ? 0 : 1));
    return Number(desvioRobusto(usadas.flatMap((l) => l[`${campo}_${metodo}`] ?? [])).toFixed(3));
  };

  return {
    adicionar: (quadro: QuadroBruto) => sessao.adicionar(quadro),
    recebidos: () => total.recebidos,
    encerrar(situacao: MedicaoDaSerie['situacao'], erro?: string): Omit<MedicaoDaSerie, 'numero'> {
      const resultado: ResultadoSessao = situacao === 'concluida' ? sessao.resultado() : {};
      const resultados: MedicaoDaSerie['resultados'] = {};
      if (situacao === 'concluida') {
        for (const metodo of METODOS) {
          const r = resultado[metodo];
          if (!r) {
            resultados[metodo] = { situacao: 'falhou' };
            continue;
          }
          const { metodo: _, dispersaoDp, dispersaoDnp: _maior, diametroIrisMm, ...resto } = r;
          const situacaoDoMetodo = situacaoDo(metodo);
          resultados[metodo] = {
            situacao: situacaoDoMetodo,
            ...resto,
            dispersaoDp: Number(dispersaoDp.toFixed(3)),
            dispersaoDnpOD: dispersao(metodo, 'dnpOD', situacaoDoMetodo),
            dispersaoDnpOE: dispersao(metodo, 'dnpOE', situacaoDoMetodo),
            ...(diametroIrisMm !== undefined && { diametroIrisMm: Number(diametroIrisMm.toFixed(3)) }),
          };
        }
      }
      return {
        rotulo,
        inicio: inicio.toISOString(),
        duracaoMs: Math.round(ultimo - (t0 ?? ultimo)),
        ...(captura && { captura }),
        situacao,
        ...(erro && { erro }),
        descartada: false,
        resultados,
        quadros: { ...total, motivos, colunas: emColunas(linhas) },
      };
    },
  };
}

const contagem = (): Record<MetodoEscala, number> => ({ iris: 0, profundidade: 0, mapa: 0 });

/** Repetição de uma medida, em décimos de mm. `amplitude` = maior − menor. */
export type Repeticao = { n: number; media: number; desvio: number | null; amplitude: number };

export function repeticao(valores: readonly number[]): Repeticao | null {
  const n = valores.length;
  if (n === 0) return null;
  const media = valores.reduce((s, v) => s + v, 0) / n;
  return {
    n,
    media,
    desvio: n > 1 ? Math.sqrt(valores.reduce((s, v) => s + (v - media) ** 2, 0) / (n - 1)) : null,
    amplitude: Math.max(...valores) - Math.min(...valores),
  };
}

export type LinhaDoResumo = {
  medicao: MedicaoDaSerie;
  resultado?: ResultadoNaSerie;
  /** Entra na média: concluída, não descartada e medida pela borda da íris em quadros suficientes. */
  conta: boolean;
};

/** O que a tela mostra de um método nas medições com o mesmo rótulo. */
export function resumir(medicoes: readonly MedicaoDaSerie[], metodo: MetodoEscala) {
  const linhas: LinhaDoResumo[] = medicoes.map((medicao) => {
    const resultado = medicao.resultados[metodo];
    return { medicao, resultado, conta: !medicao.descartada && resultado?.situacao === 'ok' };
  });
  const valores = (campo: 'dp' | 'dnpOD' | 'dnpOE') =>
    linhas.flatMap(({ resultado: r, conta }) => (conta && r && r.situacao !== 'falhou' ? [r[campo]] : []));
  return {
    linhas,
    dp: repeticao(valores('dp')),
    dnpOD: repeticao(valores('dnpOD')),
    dnpOE: repeticao(valores('dnpOE')),
  };
}

/** Rótulos na ordem em que apareceram. */
export const rotulosDe = (medicoes: readonly MedicaoDaSerie[]) => [...new Set(medicoes.map((m) => m.rotulo))];

export function acrescentar(serie: Serie, medicao: Omit<MedicaoDaSerie, 'numero'>): Serie {
  return { ...serie, medicoes: [...serie.medicoes, { ...medicao, numero: serie.medicoes.length + 1 }] };
}

export function alternarDescarte(serie: Serie, numero: number): Serie {
  return {
    ...serie,
    medicoes: serie.medicoes.map((m) => (m.numero === numero ? { ...m, descartada: !m.descartada } : m)),
  };
}

/** Leitura digitada do EyeMeasure. Sem a DP, ela é a soma das DNPs; null se não dá para entender. */
export function lerEyeMeasure(texto: { dp: string; dnpOD: string; dnpOE: string }): LeituraEyeMeasure | null {
  const campos = [texto.dp, texto.dnpOD, texto.dnpOE];
  const [dp, dnpOD, dnpOE] = campos.map(lerMm);
  // Um campo preenchido e ilegível não pode sumir da leitura sem aviso.
  if (campos.some((c, i) => c.trim() !== '' && [dp, dnpOD, dnpOE][i] === null)) return null;
  const total = dp ?? (dnpOD !== null && dnpOE !== null ? dnpOD + dnpOE : null);
  if (total === null) return null;
  return { dp: total, ...(dnpOD !== null && { dnpOD }), ...(dnpOE !== null && { dnpOE }) };
}

/** Mesmo app, aparelho e parâmetros: só assim as medições de duas ocasiões são comparáveis. */
export const mesmoAmbiente = (a: Serie, b: Serie) =>
  JSON.stringify([a.aparelho, a.app, a.parametros]) === JSON.stringify([b.aparelho, b.app, b.parametros]);

/** Sem espaços: uma série de 20 medições passa de 300 KB. */
export const paraJson = (serie: Serie) => JSON.stringify(serie);

/** `serie-P07-2026-12-31-17-02.json`, com a hora em UTC. */
export function nomeDoArquivo({ pessoa, inicio }: Serie): string {
  const codigo = pessoa.replace(/[^\w-]/g, '');
  return ['serie', ...(codigo ? [codigo] : []), inicio.slice(0, 16).replace(/[T:]/g, '-')].join('-') + '.json';
}
