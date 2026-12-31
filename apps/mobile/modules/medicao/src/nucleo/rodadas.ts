import { sensorDuvidoso } from './conferencia';
import { distanciaDoRosto, reta } from './geometria';
import { PARAMETROS_PADRAO, type Parametros } from './parametros';
import { criarSessao, type EstadoSessao, type ResultadoSessao } from './sessao';
import type { Confianca, MetodoEscala, Ponto3D, Pose, QuadroBruto, ResultadoMetodo } from './tipos';
import { escalar, subtrair } from './vetores';

/**
 * Uma medição em várias rodadas. Os quadros de uma rajada só compartilham a mesma
 * posição do celular, a mesma pose e o mesmo olhar: ela sai com dispersão pequena
 * mesmo quando a rajada seguinte daria outro valor. Aqui a pessoa muda o celular
 * de posição entre as rodadas, e a concordância entre elas é que diz se a medida
 * se repete.
 *
 * Isto só reduz a variação de uma medição para outra. Um erro de escala do
 * aparelho é igual em todas as rodadas: elas concordam, e a medida sai errada do
 * mesmo jeito. Quem pega esse erro é o gabarito (ADR 0014).
 */

/** `problemas`, `preparo` e `quadrosValidos` são da rodada em andamento; `progresso` e `concluida`, da medição inteira. */
export type EstadoRodadas = EstadoSessao & {
  /** A rodada em andamento ou, durante a pausa, a que acabou de terminar. Começa em 1. */
  rodada: number;
  /** Quantas rodadas estão previstas até aqui: aumenta quando é preciso mais uma. */
  totalRodadas: number;
  /** Pausa entre rodadas: a pessoa precisa abaixar o celular e trazer de volta. */
  reposicionar: boolean;
};

/** Do preferido ao último recurso. */
const METODOS: MetodoEscala[] = ['mapa', 'profundidade', 'iris'];
const CAMPOS = ['dp', 'dnpOD', 'dnpOE'] as const;

/**
 * Rodadas confiáveis que podem ficar de fora por discordar das outras. Com duas
 * fora, a medida está instável, e insistir até três baterem seria escolher o resultado.
 */
const DISCORDANTES_MAXIMAS = 1;

/**
 * O que conta como ter mudado o celular de posição: bem mais que o balanço da mão,
 * e bem menos que abaixar o celular até o peito, que costuma tirar o rosto do quadro.
 */
const DESLOCAMENTO_MINIMO_MM = 80;
/** Mais do que cabe dentro da faixa aceita no iPhone (±5°): obriga a sair dela. */
const GIRO_MINIMO_GRAUS = 10;
/** Um quadro perdido pelo detector não é mudança de posição. */
const FORA_MINIMO_MS = 300;

type Posicao = { ponte: Ponto3D; pose: Pose };

/** Onde está o rosto em relação à câmera; null quando não há rosto. */
function posicaoDoRosto(quadro: QuadroBruto, parametros: Parametros): Posicao | null {
  const distancia = distanciaDoRosto(quadro, parametros);
  if (!quadro.rosto || distancia === null) return null;
  return { ponte: escalar(reta(quadro.rosto.ponte, quadro.intrinsecos), distancia), pose: quadro.rosto.pose };
}

function mudouDePosicao(antes: Posicao | null, agora: Posicao | null): boolean {
  if (!antes || !agora) return true;
  const d = subtrair(agora.ponte, antes.ponte);
  const giro = Math.max(
    Math.abs(agora.pose.guinada - antes.pose.guinada),
    Math.abs(agora.pose.arfagem - antes.pose.arfagem),
  );
  return Math.hypot(d.x, d.y, d.z) >= DESLOCAMENTO_MINIMO_MM || giro >= GIRO_MINIMO_GRAUS;
}

/** Roda uma sessão depois da outra e junta os resultados. Usa-se como `criarSessao`. */
export function criarRodadas(parametros: Parametros = PARAMETROS_PADRAO) {
  const resultados: ResultadoSessao[] = [];
  let sessao = criarSessao(parametros);
  let pausa: { inicio: number; antes: Posicao | null; foraDesde: number | null } | null = null;
  /** Alguma pausa terminou pelo tempo, sem a pessoa se mexer. */
  let semMudanca = false;
  let concluida = false;

  const estado = (daSessao: Partial<EstadoSessao> = {}): EstadoRodadas => {
    const feitas = resultados.length;
    const totalRodadas = concluida ? feitas : Math.max(parametros.rodadasAlvo, feitas + 1);
    return {
      problemas: [],
      quadrosValidos: 0,
      preparo: 0,
      ...daSessao,
      progresso: concluida ? 1 : (feitas + (daSessao.progresso ?? 0)) / totalRodadas,
      concluida,
      rodada: concluida || pausa ? feitas : feitas + 1,
      totalRodadas,
      reposicionar: pausa !== null,
    };
  };

  /** Diz se a pausa acabou: a pessoa mudou de posição ou o tempo passou. */
  const terminouPausa = (p: NonNullable<typeof pausa>, quadro: QuadroBruto) => {
    if (mudouDePosicao(p.antes, posicaoDoRosto(quadro, parametros))) {
      p.foraDesde ??= quadro.t;
      if (quadro.t - p.foraDesde >= FORA_MINIMO_MS) return true;
    } else {
      p.foraDesde = null;
    }
    // Ninguém fica preso: quem não se mexe segue, mas sem a confiança alta.
    if (quadro.t - p.inicio < parametros.reposicaoMaximaMs) return false;
    semMudanca = true;
    return true;
  };

  return {
    adicionar(quadro: QuadroBruto): EstadoRodadas {
      if (concluida) return estado();
      if (pausa) {
        if (!terminouPausa(pausa, quadro)) return estado();
        pausa = null;
      }

      const daSessao = sessao.adicionar(quadro);
      if (!daSessao.concluida) return estado(daSessao);

      resultados.push(sessao.resultado());
      if (faltaRodada(resultados, parametros)) {
        sessao = criarSessao(parametros);
        pausa = { inicio: quadro.t, antes: posicaoDoRosto(quadro, parametros), foraDesde: null };
      } else {
        concluida = true;
      }
      return estado();
    },

    resultado: (): ResultadoSessao => combinarRodadas(resultados, parametros, semMudanca),
  };
}

export type Rodadas = ReturnType<typeof criarRodadas>;

/**
 * Se é preciso medir mais uma vez: ainda não há rodadas suficientes concordando e
 * elas ainda podem aparecer antes do teto. Decide pelo melhor método que o aparelho
 * tem. Só com a íris, para nas primeiras: a confiança é baixa de qualquer jeito.
 */
export function faltaRodada(resultados: readonly ResultadoSessao[], parametros: Parametros): boolean {
  const { rodadasAlvo, rodadasMaximas } = parametros;
  if (resultados.length < rodadasAlvo) return true;
  const principal = METODOS.find((metodo) => resultados.some((r) => r[metodo]));
  if (!principal) return false;
  const { acordo, discordantes } = separar(resultados, principal, parametros);
  const faltam = rodadasAlvo - acordo;
  return faltam > 0 && discordantes <= DISCORDANTES_MAXIMAS && resultados.length + faltam <= rodadasMaximas;
}

/**
 * Junta as rodadas, cada método só com ele mesmo: as escalas vêm de fontes
 * diferentes, e misturá-las somaria os erros de uma aos da outra.
 *
 * Usa a média, e não a mediana. Com três valores, a média varia 0,58 σ e a mediana,
 * 0,67 σ; a vantagem da mediana, resistir a um valor absurdo, aqui já vem do limite
 * entre rodadas, que tira esse valor antes. E a média da DP é a soma das médias das
 * DNPs, enquanto as medianas podem vir de rodadas diferentes e não fechar.
 *
 * Com confiança baixa, a tela descobre o motivo pelo sensor, pelo diâmetro da íris e
 * pelo total de quadros: os três consideram todas as rodadas, inclusive as que ficaram
 * fora da média.
 *
 * `semMudanca`: em alguma pausa a pessoa não se mexeu. As rodadas concordarem prova
 * menos, e a confiança não passa de média.
 */
export function combinarRodadas(
  resultados: readonly ResultadoSessao[],
  parametros: Parametros,
  semMudanca = false,
): ResultadoSessao {
  const combinado: ResultadoSessao = {};
  for (const metodo of METODOS) {
    const { rodadas, candidatas, grupo, acordo, discordantes } = separar(resultados, metodo, parametros);
    if (grupo.length === 0) continue;

    let confianca: Confianca = grupo.every((r) => r.confianca === 'alta') ? 'alta' : 'media';
    if (discordantes > 0 || semMudanca) confianca = 'media';
    if (acordo < parametros.rodadasAlvo || discordantes > DISCORDANTES_MAXIMAS) confianca = 'baixa';

    const dnpOD = Math.round(media(grupo.map((r) => r.dnpOD)));
    const dnpOE = Math.round(media(grupo.map((r) => r.dnpOE)));
    const diametrosDe = (lista: readonly ResultadoMetodo[]) => lista.flatMap((r) => r.diametroIrisMm ?? []);
    // Sem nenhum no grupo, vale o das outras: a borda da íris chegou a aparecer.
    const diametros = diametrosDe(grupo).length > 0 ? diametrosDe(grupo) : diametrosDe(rodadas);
    const sensores = rodadas.flatMap((r) => r.sensor ?? []);
    const sensor = sensores.find((s) => sensorDuvidoso(s, parametros)) ?? sensores[sensores.length - 1];
    const quadrosUsados = soma(grupo.map((r) => r.quadrosUsados));
    combinado[metodo] = {
      metodo,
      dnpOD,
      dnpOE,
      dp: dnpOD + dnpOE,
      confianca,
      // A maior entre a variação dentro de uma rodada e a de uma rodada para outra,
      // contando a que discordou: tirá-la da média não a faz deixar de existir.
      dispersaoDp: Math.max(...grupo.map((r) => r.dispersaoDp), desvioPadrao(candidatas.map((r) => r.dp / 10))),
      dispersaoDnp: Math.max(
        ...grupo.map((r) => r.dispersaoDnp),
        desvioPadrao(candidatas.map((r) => r.dnpOD / 10)),
        desvioPadrao(candidatas.map((r) => r.dnpOE / 10)),
      ),
      ...(diametros.length > 0 && { diametroIrisMm: media(diametros) }),
      ...(sensor && { sensor }),
      quadrosUsados,
      quadrosDescartados: soma(rodadas.map((r) => r.quadrosUsados + r.quadrosDescartados)) - quadrosUsados,
    };
  }
  return combinado;
}

/**
 * Separa, num método, as rodadas que entram na medida (`grupo`) das que ficam de
 * fora. `acordo` é quantas rodadas confiáveis concordam.
 */
function separar(resultados: readonly ResultadoSessao[], metodo: MetodoEscala, parametros: Parametros) {
  const rodadas = resultados.flatMap((r) => r[metodo] ?? []);
  // Uma rodada que já saiu ruim sozinha só entra se todas saíram (na íris, é sempre
  // assim), para haver um valor a mostrar, com confiança baixa.
  const confiaveis = rodadas.filter((r) => r.confianca !== 'baixa');
  const candidatas = confiaveis.length > 0 ? confiaveis : rodadas;
  const grupo = maiorGrupo(candidatas, parametros.limiteEntreRodadasMm);
  return {
    rodadas,
    candidatas,
    grupo,
    acordo: confiaveis.length > 0 ? grupo.length : 0,
    discordantes: candidatas.length - grupo.length,
  };
}

/** O maior grupo de rodadas em que nenhuma medida difere mais que o limite; no empate, o mais junto. */
function maiorGrupo(rodadas: readonly ResultadoMetodo[], limiteMm: number): ResultadoMetodo[] {
  let melhor: ResultadoMetodo[] = [];
  // São no máximo 5 rodadas: cabe testar todas as combinações.
  for (let mascara = 1; mascara < 1 << rodadas.length; mascara++) {
    const grupo = rodadas.filter((_, i) => mascara & (1 << i));
    if (amplitude(grupo) / 10 > limiteMm || grupo.length < melhor.length) continue;
    if (grupo.length > melhor.length || amplitude(grupo) < amplitude(melhor)) melhor = grupo;
  }
  return melhor;
}

/** Maior diferença entre rodadas, na DP ou numa das DNPs, em décimos de mm. */
function amplitude(rodadas: readonly ResultadoMetodo[]): number {
  return Math.max(
    ...CAMPOS.map((campo) => {
      const valores = rodadas.map((r) => r[campo]);
      return Math.max(...valores) - Math.min(...valores);
    }),
  );
}

const soma = (valores: readonly number[]) => valores.reduce((s, v) => s + v, 0);
const media = (valores: readonly number[]) => soma(valores) / valores.length;
/** O desvio comum, e não o robusto: com três valores, o robusto ignora justamente o que discorda. */
function desvioPadrao(valores: readonly number[]): number {
  if (valores.length < 2) return 0;
  const m = media(valores);
  return Math.sqrt(soma(valores.map((v) => (v - m) ** 2)) / (valores.length - 1));
}
