import type { MetodoEscala } from './registro.ts';
import type { Coluna, LeituraEyeMeasure, MedicaoDaSerie, Serie } from './serie.ts';

/**
 * Por que a medida muda de uma medição para a outra, a partir dos números de
 * cada quadro.
 *
 * A íris da pessoa não muda de tamanho, então serve de régua. A DP de cada quadro
 * é (DP ÷ íris) × (íris em px × distância) ÷ focal: a primeira parcela só depende
 * de onde as pupilas foram vistas na imagem; as outras, da escala. Quem varia
 * junto com a DP é quem a faz variar. Olhar só para a distância ou para os pixels
 * não serve: os dois mudam quando a pessoa se aproxima, sem erro nenhum.
 */

const METODOS: MetodoEscala[] = ['mapa', 'profundidade', 'iris'];

/** Um quadro com os nomes das colunas; NaN = sem valor. */
type Quadro = (coluna: Coluna) => number;

export function lerQuadros({ quadros }: MedicaoDaSerie): Quadro[] {
  return Array.from({ length: quadros.validos + quadros.semBorda }, (_, i) => (coluna: Coluna) => {
    const v = quadros.colunas[coluna];
    return (Array.isArray(v) ? v[i] : v) ?? NaN;
  });
}

const media = (v: readonly number[]) => v.reduce((s, x) => s + x, 0) / v.length;
const covariancia = (a: readonly number[], b: readonly number[]) => {
  const [ma, mb] = [media(a), media(b)];
  return a.reduce((s, x, i) => s + (x - ma) * (b[i] - mb), 0) / (a.length - 1);
};
const desvio = (v: readonly number[]) => (v.length > 1 ? Math.sqrt(covariancia(v, v)) : NaN);
const correlacao = (a: readonly number[], b: readonly number[]) => {
  const r = covariancia(a, b) / (desvio(a) * desvio(b));
  return Number.isFinite(r) ? r : 0;
};
function mediana(v: readonly number[]): number {
  if (v.length === 0) return NaN;
  const o = [...v].sort((a, b) => a - b);
  const m = o.length >> 1;
  return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2;
}

// ---- Grandezas de cada quadro

const RADIANOS = Math.PI / 180;
const irisPx = (q: Quadro) => q('raioOD') + q('raioOE');
const entrePupilas = (q: Quadro) => Math.hypot(q('oeX') - q('odX'), q('oeY') - q('odY'));
const entrePupilasMediaPipe = (q: Quadro) => Math.hypot(q('mpOEx') - q('mpODx'), q('mpOEy') - q('mpODy'));
const irisMm = (q: Quadro, m: MetodoEscala) => (irisPx(q) * q(`distancia_${m}`)) / q('fx');
/** Quanto o meio do nariz fica para o lado do OE: muda as DNPs sem mudar a DP. */
const nariz = (q: Quadro, m: MetodoEscala) => (q(`dnpOD_${m}`) - q(`dnpOE_${m}`)) / 2;

const GRANDEZAS: Record<string, (q: Quadro, m: MetodoEscala) => number> = {
  'DP (mm)': (q, m) => q(`dp_${m}`),
  'DNP OD (mm)': (q, m) => q(`dnpOD_${m}`),
  'DNP OE (mm)': (q, m) => q(`dnpOE_${m}`),
  'Meio do nariz (mm)': nariz,
  'Distância (mm)': (q, m) => q(`distancia_${m}`),
  'Entre as pupilas (px)': entrePupilas,
  'Íris (mm)': irisMm,
};

/** As parcelas do logaritmo da DP: a soma delas é a própria DP. */
const PARCELAS = {
  pupilas: (q: Quadro, m: MetodoEscala) => Math.log(q(`dp_${m}`) / irisMm(q, m)),
  sensor: (q: Quadro, m: MetodoEscala) => Math.log(irisPx(q) * q(`distancia_${m}`)),
  focal: (q: Quadro) => -Math.log(q('fx')),
};
type Parcela = keyof typeof PARCELAS;

/** Quanto um olho aparece mais longe que o outro no mapa, além do que a guinada explica: pálpebras lidas diferente. */
const desnivel = (q: Quadro) => q('zOE') - q('zOD') - q('dp_mapa') * Math.sin(q('guinada') * RADIANOS);
/** Diferença entre os centros ópticos da imagem e do mapa, em mm no rosto. Desloca o nariz em relação às pupilas. */
const descentro = (q: Quadro) =>
  ((q('cx') - q('largura') / 2 - ((q('mapaCx') - q('mapaLargura') / 2) * q('fx')) / q('mapaFx')) * q('distancia_mapa')) / q('fx');
const daFatia = (q: Quadro) => ([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const).map((f) => q(`nariz${f}`)).filter(Number.isFinite);

/** Sinais do sensor e da câmera, iguais para todos os métodos. */
const SINAIS: Record<string, (q: Quadro) => number> = {
  'Defasagem, imagem − mapa (ms)': (q) => q('defasagem'),
  'Velocidade do rosto na imagem (mm/s)': (q) => Math.hypot(q('velocidadeX'), q('velocidadeY')),
  'Focal da imagem (px)': (q) => q('fx'),
  'Focal, mapa ÷ imagem': (q) => q('mapaFxNaImagem') / q('fx'),
  'Centro óptico, imagem − mapa (mm)': descentro,
  'Distância, mapa ÷ ARKit': (q) => q('distancia_mapa') / q('distancia_profundidade'),
  'Desnível entre os olhos no mapa (mm)': desnivel,
  'Pálpebras do OD, cima − baixo (mm)': (q) => q('zCimaOD') - q('zBaixoOD'),
  'Pálpebras do OE, cima − baixo (mm)': (q) => q('zCimaOE') - q('zBaixoOE'),
  'Nariz, maior − menor entre fatias (mm)': (q) => Math.max(...daFatia(q)) - Math.min(...daFatia(q)),
  'Olho OD do ARKit − pupila (px)': (q) => q('cx') + (q('fx') * q('arkitXOD')) / q('arkitZOD') - q('odX'),
  'Olho OE do ARKit − pupila (px)': (q) => q('cx') + (q('fx') * q('arkitXOE')) / q('arkitZOE') - q('oeX'),
  'Processamento do quadro (ms)': (q) => q('processamento'),
};

/** O que pode mudar de uma medição para a outra e levar a medida junto. */
const CONDICOES = {
  guinada: (q: Quadro) => q('guinada'),
  arfagem: (q: Quadro) => q('arfagem'),
  rolagem: (q: Quadro) => q('rolagem'),
  // Pelo tamanho da íris na imagem, e não pelo sensor, que pode ser o próprio culpado.
  distancia: (q: Quadro) => -Math.log(irisPx(q)),
  luz: (q: Quadro) => q('luz'),
  abertura: (q: Quadro) => Math.min(q('aberturaOD'), q('aberturaOE')),
  posicaoX: (q: Quadro) => q('ponteX') - q('cx'),
  posicaoY: (q: Quadro) => q('ponteY') - q('cy'),
  ordem: () => NaN,
  // Só mudam a divisão entre OD e OE.
  velocidade: (q: Quadro) => q('velocidadeX'),
  desnivel,
  descentro,
};
export type Condicao = keyof typeof CONDICOES;
const CONDICOES_DA_DNP: Condicao[] = ['velocidade', 'desnivel', 'descentro'];

const NOME_CONDICAO: Record<Condicao, string> = {
  guinada: 'a guinada da cabeça (virar para os lados)',
  arfagem: 'a arfagem da cabeça (para cima ou para baixo)',
  rolagem: 'a inclinação lateral da cabeça',
  distancia: 'a distância do celular',
  luz: 'a luz',
  abertura: 'a abertura dos olhos',
  posicaoX: 'a posição do rosto na imagem, de um lado ao outro (mapa e imagem com focal ou centro diferentes)',
  posicaoY: 'a posição do rosto na imagem, de cima a baixo',
  ordem: 'a ordem das medições (aquecimento do aparelho ou cansaço)',
  velocidade: 'a velocidade lateral do celular (mapa e imagem de instantes diferentes)',
  desnivel: 'a diferença de leitura entre as pálpebras dos dois olhos',
  descentro: 'a diferença entre os centros ópticos do mapa e da imagem',
};

const ONDE: Record<Parcela, string> = {
  pupilas: 'as pupilas na imagem: a DP muda e a íris não',
  sensor: 'a escala, porque a DP e a íris mudam juntas: a distância lida pelo sensor salta (ou o foco mudou e o iOS não informou)',
  focal: 'a focal que o iOS informa: ela muda e a imagem não acompanha',
};

// ---- Resultado

/** `dentro` = desvio entre quadros da mesma medição; `entre` = desvio entre as medianas das medições. */
export type Dispersao = { media: number; dentro: number; entre: number; amplitude: number };

export type Causa =
  | 'sensor'
  | 'focal'
  /** As pupilas mudam na imagem e o MediaPipe também vê: a pessoa olhou para além do celular. */
  | 'olhar_alem'
  /** As pupilas mudam só pela borda da íris, e o MediaPipe não vê. */
  | 'borda'
  /** As duas pupilas para o mesmo lado: olhar para o lado da lente. Só muda as DNPs. */
  | 'olhar_lado'
  | Condicao
  /** A DP se repete. */
  | 'repete'
  /** Só o tremor de cada quadro já explica a variação. */
  | 'ruido'
  /** Parte das medições usou as pupilas do MediaPipe, por falta da borda da íris. */
  | 'sem_borda'
  | 'nariz'
  | 'mista'
  | 'poucas_medicoes';

export type Veredito = { causa: Causa; texto: string };

export type AnaliseMetodo = {
  metodo: MetodoEscala;
  /** Medições que entram nas contas. */
  valem: number;
  falhou: number;
  semBorda: number;
  poucosQuadros: number;
  grandezas: Record<string, Dispersao>;
  /** Fração da variação da DP que vem de cada parcela. Pode passar de 100%, com outra negativa. */
  parcelas: { entre: Record<Parcela, number>; dentro: Record<Parcela, number> } | null;
  dp: Veredito;
  dnp: Veredito;
};

export type AnaliseGrupo = {
  pessoa: string;
  aparelho: string;
  rotulo: string;
  medicoes: number;
  canceladas: number;
  descartadas: number;
  motivos: Record<string, number>;
  metodos: AnaliseMetodo[];
  /** Sinais do sensor e da câmera. Só os que a exportação trouxe. */
  sinais: Record<string, Dispersao>;
  /** Quadros medidos que vieram sem o mapa de profundidade, e em quantas medições. */
  semMapa: { quadros: number; de: number; medicoes: number };
  /**
   * Atraso do mapa visto na própria medida: quanto o nariz fica para trás das pupilas,
   * em ms, quando o celular se mexe. Se a correlação for forte, deve bater com a
   * defasagem que o iOS informa.
   */
  atraso: { ms: number; correlacao: number } | null;
  /** Formatos de vídeo do ARKit usados. Mais de um = medições com câmeras ou resoluções diferentes. */
  formatos: string[];
  /**
   * O que a tela de compra mostraria: ela troca de método quando o mapa falha. Desvios
   * da DP em mm; `culpada` = a troca explica a maior parte da variação que o cliente vê.
   * null quando o método foi o mesmo em todas.
   */
  troca: { metodos: string; mostrado: number; soMapa: number; culpada: boolean } | null;
  /** DP em mm; `diferenca` = app (mapa) − EyeMeasure. */
  eyeMeasure: { n: number; media: number; desvio: number; amplitude: number; diferenca: number } | null;
  avisos: string[];
};

/** Abaixo disto a medida se repete bem e não há o que explicar, em mm. */
const DESVIO_PEQUENO = { dp: 0.2, nariz: 0.15 };
const MEDICOES_MINIMAS = 5;
/** Quanto o ruído dos quadros pode explicar: a mediana de n quadros varia ~1,25 ÷ √n do desvio deles. */
const FOLGA_RUIDO = 1.5 * 1.25;
/** Fisher z mínimo para acreditar numa condição: são até 12 testadas, e com 10 medições isso pede r de ~0,84. */
const FISHER_MINIMO = 3.2;

type Sessao = { medicao: MedicaoDaSerie; quadros: Quadro[] };

const finitos = (sessao: Sessao, ler: (q: Quadro) => number) => sessao.quadros.map(ler).filter(Number.isFinite);

function dispersao(sessoes: readonly Sessao[], ler: (q: Quadro) => number): Dispersao | null {
  const porSessao = sessoes.map((s) => finitos(s, ler)).filter((v) => v.length > 0);
  if (porSessao.length === 0) return null;
  const medianas = porSessao.map(mediana);
  const comDesvio = porSessao.filter((v) => v.length > 1);
  const graus = comDesvio.reduce((s, v) => s + v.length - 1, 0);
  return {
    media: media(medianas),
    dentro: Math.sqrt(comDesvio.reduce((s, v) => s + desvio(v) ** 2 * (v.length - 1), 0) / graus),
    entre: desvio(medianas),
    amplitude: Math.max(...medianas) - Math.min(...medianas),
  };
}

/** Fração da variação de `total` que cada parcela traz: covariância com ele ÷ variância dele. */
function fracoes(parcelas: Record<Parcela, number[]>): Record<Parcela, number> {
  const total = parcelas.pupilas.map((v, i) => v + parcelas.sensor[i] + parcelas.focal[i]);
  const variancia = covariancia(total, total);
  const de = (p: Parcela) => covariancia(parcelas[p], total) / variancia;
  return { pupilas: de('pupilas'), sensor: de('sensor'), focal: de('focal') };
}

function decompor(sessoes: readonly Sessao[], metodo: MetodoEscala): AnaliseMetodo['parcelas'] {
  const nomes = Object.keys(PARCELAS) as Parcela[];
  // Só quadros com todas as parcelas, para a soma fechar.
  const completas = sessoes
    .map((s) => s.quadros.map((q) => nomes.map((p) => PARCELAS[p](q, metodo))).filter((v) => v.every(Number.isFinite)))
    .filter((quadros) => quadros.length > 1);
  if (completas.length < 2) return null;
  const juntar = (linhas: number[][]) => {
    const colunas = nomes.map((_, i) => linhas.map((l) => l[i]));
    return fracoes({ pupilas: colunas[0], sensor: colunas[1], focal: colunas[2] });
  };
  const medias = completas.map((quadros) => nomes.map((_, i) => media(quadros.map((q) => q[i]))));
  return {
    entre: juntar(completas.map((quadros) => nomes.map((_, i) => mediana(quadros.map((q) => q[i]))))),
    dentro: juntar(completas.flatMap((quadros, s) => quadros.map((q) => q.map((v, i) => v - medias[s][i])))),
  };
}

/** A condição que mais acompanha a medida, se acompanhar de um jeito que não seja coincidência. */
function condicaoQueAcompanha(
  sessoes: readonly Sessao[],
  medidas: readonly number[],
  ignorar: readonly Condicao[] = [],
): { condicao: Condicao; r: number } | null {
  const testadas = (Object.keys(CONDICOES) as Condicao[]).filter((c) => !ignorar.includes(c));
  const candidatas = testadas.flatMap((condicao) => {
    const valores = sessoes.map((s) =>
      condicao === 'ordem' ? s.medicao.numero : mediana(finitos(s, CONDICOES[condicao])),
    );
    if (!valores.every(Number.isFinite)) return [];
    return [{ condicao, r: correlacao(valores, medidas) }];
  });
  const melhor = candidatas.reduce<(typeof candidatas)[number] | null>(
    (a, b) => (a && Math.abs(a.r) >= Math.abs(b.r) ? a : b),
    null,
  );
  if (!melhor) return null;
  const fisher = Math.abs(Math.atanh(Math.min(0.999999, Math.abs(melhor.r)))) * Math.sqrt(sessoes.length - 3);
  return fisher >= FISHER_MINIMO && melhor.r ** 2 >= 0.5 ? melhor : null;
}

export const mm = (v: number, casas = 2) =>
  Number.isFinite(v) ? v.toFixed(casas).replace(/^-(0(\.0+)?)$/, '$1').replace('.', ',') : '–';
export const pct = (v: number) => (Number.isFinite(v) ? `${Math.round(100 * v)}%` : '–');

/** Tirar as medições suspeitas derruba a variância pela metade ou mais. Com menos de 2 sobrando, não há como negar. */
const explicaAVariacao = (todas: number, semElas: number) =>
  todas > DESVIO_PEQUENO.dp && !(1 - (semElas / todas) ** 2 < 0.5);

/**
 * As pupilas mudaram na imagem: foi a pessoa ou o ajuste? O MediaPipe vê o olhar
 * mudar, mas não o erro do ajuste. Olhar para longe em vez de para o celular
 * aumenta a DP em até ~1,8 mm, porque a conta supõe os olhos virados para a lente.
 */
function dasPupilas(metodo: MetodoEscala, boas: readonly Sessao[]): Veredito {
  const porSessao = (ler: (q: Quadro) => number) => boas.map((s) => mediana(finitos(s, ler)));
  const dp = porSessao((q) => Math.log(q(`dp_${metodo}`)));
  const soNoAjuste = porSessao((q) => Math.log(entrePupilas(q) / entrePupilasMediaPipe(q)));
  const parte = covariancia(soNoAjuste, dp) / covariancia(dp, dp);
  // Na escala pela íris o raio também entra na conta, e o MediaPipe não o confere.
  return metodo === 'iris' || !(parte < 0.5)
    ? { causa: 'borda', texto: 'O MediaPipe não vê essa mudança: é o ajuste da borda da íris que acha posições diferentes.' }
    : { causa: 'olhar_alem', texto: 'O MediaPipe vê a mesma mudança: a pessoa olhou para além do celular, ou para perto dele, em vez de para a lente.' };
}

const explicadoPeloRuido = (d: Dispersao, sessoes: readonly Sessao[]) =>
  d.entre <= (FOLGA_RUIDO * d.dentro) / Math.sqrt(media(sessoes.map((s) => s.quadros.length)));

function vereditoDp(
  metodo: MetodoEscala,
  boas: readonly Sessao[],
  semBorda: readonly MedicaoDaSerie[],
  d: Dispersao | undefined,
  parcelas: AnaliseMetodo['parcelas'],
): Veredito {
  const dpFinal = (m: MedicaoDaSerie) => {
    const r = m.resultados[metodo];
    return r && r.situacao !== 'falhou' ? r.dp / 10 : NaN;
  };
  if (semBorda.length > 0) {
    const doMetodo = boas.map((s) => dpFinal(s.medicao));
    const todas = desvio([...doMetodo, ...semBorda.map(dpFinal)]);
    const semElas = desvio(doMetodo);
    if (semBorda.length > boas.length || explicaAVariacao(todas, semElas)) {
      return {
        causa: 'sem_borda',
        texto:
          `Em ${semBorda.length} medições a borda da íris quase não apareceu e a medida saiu das pupilas do MediaPipe. ` +
          `Desvio da DP com elas: ${mm(todas)} mm` + (boas.length > 1 ? `; sem elas: ${mm(semElas)} mm.` : '.'),
      };
    }
  }
  if (boas.length < MEDICOES_MINIMAS || !d || !parcelas) {
    return { causa: 'poucas_medicoes', texto: `Só ${boas.length} medições valem: são precisas ${MEDICOES_MINIMAS} para procurar a causa.` };
  }
  if (d.entre <= DESVIO_PEQUENO.dp) return { causa: 'repete', texto: `A DP se repete: desvio de ${mm(d.entre)} mm entre medições.` };

  const maior = (f: Record<Parcela, number>) => (Object.keys(f) as Parcela[]).reduce((a, b) => (f[b] > f[a] ? b : a));
  if (explicadoPeloRuido(d, boas)) {
    const p = maior(parcelas.dentro);
    return {
      causa: 'ruido',
      texto:
        `O tremor de cada quadro (${mm(d.dentro)} mm) já explica a variação entre medições (${mm(d.entre)} mm): mais quadros ajudariam. ` +
        `Dentro da medição, vem de: ${ONDE[p]} (${pct(Math.min(1, parcelas.dentro[p]))}).`,
    };
  }

  const principal = maior(parcelas.entre);
  const parte = parcelas.entre[principal];
  const pupilas = parte >= 0.6 && principal === 'pupilas' ? dasPupilas(metodo, boas) : null;
  const onde =
    parte >= 0.6
      ? `De onde vem: ${ONDE[principal]} (${pct(Math.min(1, parte))} da variação).${pupilas ? ` ${pupilas.texto}` : ''}`
      : 'Vem de mais de um lugar: veja a tabela do método.';
  const acompanha = condicaoQueAcompanha(
    boas,
    boas.map((s) => mediana(finitos(s, (q) => q(`dp_${metodo}`)))),
    CONDICOES_DA_DNP,
  );
  if (acompanha) {
    return {
      causa: acompanha.condicao,
      texto: `A DP acompanha ${NOME_CONDICAO[acompanha.condicao]}, com correlação de ${mm(acompanha.r)}. ${onde}`,
    };
  }
  if (parte < 0.6) return { causa: 'mista', texto: onde };
  return { causa: principal === 'pupilas' ? pupilas!.causa : principal, texto: onde };
}

function vereditoDnp(metodo: MetodoEscala, boas: readonly Sessao[], d: Dispersao | undefined, dp: Veredito): Veredito {
  if (boas.length < MEDICOES_MINIMAS || !d) return { causa: 'poucas_medicoes', texto: 'Poucas medições para procurar a causa.' };
  if (d.entre <= DESVIO_PEQUENO.nariz) {
    return { causa: 'repete', texto: `A divisão entre OD e OE se repete (${mm(d.entre)} mm): as DNPs só mudam junto com a DP.` };
  }
  const passa = `Entre uma medição e outra, ${mm(d.entre)} mm (desvio) passam de uma DNP para a outra, fora o que muda na DP.`;
  if (explicadoPeloRuido(d, boas)) return { causa: 'ruido', texto: `${passa} O tremor de cada quadro já explica isso.` };

  if (dp.causa === 'focal') {
    return { causa: 'focal', texto: `${passa} Com a focal errada, as pupilas também saem do lugar quando o rosto está fora do centro.` };
  }

  const medidas = boas.map((s) => mediana(finitos(s, (q) => nariz(q, metodo))));
  // Velocidade, pálpebras e centro óptico são sinais do mapa: só ele pode errar por causa deles.
  const acompanha = condicaoQueAcompanha(boas, medidas, metodo === 'mapa' ? [] : CONDICOES_DA_DNP);
  if (acompanha) {
    return {
      causa: acompanha.condicao,
      texto: `${passa} Acompanha ${NOME_CONDICAO[acompanha.condicao]}, com correlação de ${mm(acompanha.r)}.`,
    };
  }
  // O mapa e o MediaPipe acham o nariz cada um do seu jeito, com as mesmas pupilas: se os dois mudam juntos, foram elas.
  const outro: MetodoEscala = metodo === 'mapa' ? 'profundidade' : 'mapa';
  const doOutro = boas.map((s) => mediana(finitos(s, (q) => nariz(q, outro))));
  if (doOutro.every(Number.isFinite) && correlacao(medidas, doOutro) > Math.SQRT1_2) {
    return {
      causa: 'olhar_lado',
      texto: `${passa} O nariz visto pelo outro método muda junto: são as duas pupilas indo para o mesmo lado (olhar para o lado da lente).`,
    };
  }
  const fonte = metodo === 'mapa' ? 'lido no mapa' : 'dado pelo MediaPipe';
  return { causa: 'nariz', texto: `${passa} O que salta é o meio do nariz ${fonte}, sem acompanhar nenhum dos sinais.` };
}

function analisarMetodo(concluidas: readonly MedicaoDaSerie[], metodo: MetodoEscala): AnaliseMetodo {
  const com = (situacao: string) => concluidas.filter((m) => (m.resultados[metodo]?.situacao ?? 'falhou') === situacao);
  const boas = com('ok').map((medicao): Sessao => ({ medicao, quadros: lerQuadros(medicao).filter((q) => q('borda') === 1) }));
  const grandezas: Record<string, Dispersao> = {};
  for (const [nome, ler] of Object.entries(GRANDEZAS)) {
    const d = dispersao(boas, (q) => ler(q, metodo));
    if (d) grandezas[nome] = d;
  }
  const parcelas = decompor(boas, metodo);
  const dp = vereditoDp(metodo, boas, com('sem_borda'), grandezas['DP (mm)'], parcelas);
  return {
    metodo,
    valem: boas.length,
    falhou: com('falhou').length,
    semBorda: com('sem_borda').length,
    poucosQuadros: com('poucos_quadros').length,
    grandezas,
    parcelas,
    dp,
    dnp: vereditoDnp(metodo, boas, grandezas['Meio do nariz (mm)'], dp),
  };
}

/**
 * Velocidade lateral em torno do quadro `i`, do anterior ao seguinte. A exportada vai
 * do anterior até ele, e o tremor da pupila nele entraria na velocidade e na medida
 * ao mesmo tempo: pareceria um atraso de meio quadro. Assim, a posição nele se cancela.
 */
function velocidadeCentrada(quadros: readonly Quadro[], i: number): number {
  if (i === 0 || i === quadros.length - 1) return NaN;
  const [antes, agora, depois] = [quadros[i - 1], quadros[i], quadros[i + 1]].map((q) => q('t'));
  const andou = quadros[i]('velocidadeX') * (agora - antes) + quadros[i + 1]('velocidadeX') * (depois - agora);
  return andou / (depois - antes);
}

/** Regressão dos quadros, cada um contra a média da sua medição: o que muda dentro dela. */
function medirAtraso(sessoes: readonly Sessao[]): AnaliseGrupo['atraso'] {
  const pares = sessoes.flatMap((s) => {
    const validos = s.quadros
      .map((q, i) => [velocidadeCentrada(s.quadros, i), nariz(q, 'mapa')])
      .filter(([v, n]) => Number.isFinite(v) && Number.isFinite(n));
    const [mv, mn] = [media(validos.map(([v]) => v)), media(validos.map(([, n]) => n))];
    return validos.map(([v, n]) => [v - mv, n - mn]);
  });
  if (pares.length < 30) return null;
  const [v, n] = [pares.map((p) => p[0]), pares.map((p) => p[1])];
  // Com o mapa mais velho que a imagem, o nariz fica para trás das pupilas: daí o sinal.
  return { ms: (-1000 * covariancia(v, n)) / covariancia(v, v), correlacao: -correlacao(v, n) };
}

/** O que a tela de compra mostraria em cada medição: mapa; sem ele, os olhos do ARKit; sem eles, a íris. */
function trocaDeMetodo(concluidas: readonly MedicaoDaSerie[]): AnaliseGrupo['troca'] {
  const mostradas = concluidas.flatMap((m) => {
    for (const metodo of METODOS) {
      const r = m.resultados[metodo];
      if (r && r.situacao !== 'falhou') return [{ metodo, dp: r.dp / 10 }];
    }
    return [];
  });
  const usados = METODOS.filter((m) => mostradas.some((x) => x.metodo === m));
  if (usados.length < 2) return null;
  const mostrado = desvio(mostradas.map((x) => x.dp));
  const soMapa = desvio(mostradas.filter((x) => x.metodo === 'mapa').map((x) => x.dp));
  return {
    metodos: usados.map((m) => `${m} em ${mostradas.filter((x) => x.metodo === m).length}`).join(', '),
    mostrado,
    soMapa,
    culpada: explicaAVariacao(mostrado, soMapa),
  };
}

function compararComEyeMeasure(leituras: readonly LeituraEyeMeasure[], dpDoMapa?: number): AnaliseGrupo['eyeMeasure'] {
  if (leituras.length === 0) return null;
  const dps = leituras.map((l) => l.dp / 10);
  return {
    n: dps.length,
    media: media(dps),
    desvio: desvio(dps),
    amplitude: Math.max(...dps) - Math.min(...dps),
    diferenca: (dpDoMapa ?? NaN) - media(dps),
  };
}

/** A mesma série exportada duas vezes (com 10 e depois com 20 medições) conta uma vez: vale a mais completa. */
function semRepetidas(series: readonly Serie[]): Serie[] {
  const unicas = new Map<string, Serie>();
  const tamanho = (s: Serie) => s.medicoes.length + s.eyeMeasure.length;
  for (const s of series) {
    const chave = `${s.aparelho.modelo}|${s.aparelho.modeloId}|${s.inicio}`;
    const anterior = unicas.get(chave);
    if (!anterior || tamanho(s) >= tamanho(anterior)) unicas.set(chave, s);
  }
  return [...unicas.values()];
}

export function analisarSeries(series: readonly Serie[]): AnaliseGrupo[] {
  const porPessoa = new Map<string, Serie[]>();
  for (const s of semRepetidas(series)) {
    const chave = `${s.pessoa.trim()}\u0000${s.aparelho.modelo}`;
    porPessoa.set(chave, [...(porPessoa.get(chave) ?? []), s]);
  }

  return [...porPessoa.values()].flatMap((dela) => {
    const todas = dela.flatMap((s) => s.medicoes);
    const leituras = dela.flatMap((s) => s.eyeMeasure);
    const versoes = new Set(dela.map((s) => JSON.stringify([s.app, s.aparelho.versaoSistema, s.parametros])));
    const avisos = [
      ...(versoes.size > 1 ? ['As séries são de versões diferentes do app, do iOS ou dos parâmetros: a diferença entre elas pode vir daí.'] : []),
      ...(!dela[0].pessoa.trim() && dela.length > 1 ? ['Séries sem código de pessoa foram tratadas como da mesma pessoa.'] : []),
    ];

    return [...new Set(todas.map((m) => m.rotulo))].map((rotulo): AnaliseGrupo => {
      const medicoes = todas.filter((m) => m.rotulo === rotulo);
      const concluidas = medicoes.filter((m) => m.situacao === 'concluida' && !m.descartada);
      const sessoes = concluidas.map((medicao) => ({ medicao, quadros: lerQuadros(medicao) }));
      const motivos: Record<string, number> = {};
      for (const m of medicoes) {
        for (const [motivo, n] of Object.entries(m.quadros.motivos)) motivos[motivo] = (motivos[motivo] ?? 0) + n;
      }
      const metodos = METODOS.map((metodo) => analisarMetodo(concluidas, metodo));
      const sinais: AnaliseGrupo['sinais'] = {};
      for (const [nome, ler] of Object.entries(SINAIS)) {
        const d = dispersao(sessoes, ler);
        if (d) sinais[nome] = d;
      }
      return {
        pessoa: dela[0].pessoa.trim(),
        aparelho: dela[0].aparelho.modelo,
        rotulo,
        medicoes: medicoes.length,
        canceladas: medicoes.filter((m) => m.situacao !== 'concluida').length,
        descartadas: medicoes.filter((m) => m.descartada).length,
        motivos,
        metodos,
        sinais,
        semMapa: {
          quadros: concluidas.reduce((s, m) => s + m.quadros.semMapa, 0),
          de: concluidas.reduce((s, m) => s + m.quadros.semMapa + m.quadros.comMapa, 0),
          medicoes: concluidas.filter((m) => m.quadros.semMapa > 0).length,
        },
        atraso: medirAtraso(sessoes),
        formatos: [
          ...new Set(
            concluidas.flatMap(({ captura: c }) =>
              c?.formato ? [`${c.formato.camera} ${c.formato.largura}×${c.formato.altura} a ${c.formato.quadrosPorSegundo} qps`] : [],
            ),
          ),
        ],
        troca: trocaDeMetodo(concluidas),
        eyeMeasure: compararComEyeMeasure(leituras, metodos[0].grandezas['DP (mm)']?.media),
        avisos,
      };
    });
  });
}
