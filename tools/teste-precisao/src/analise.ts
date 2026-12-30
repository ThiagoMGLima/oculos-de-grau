import type { Criterio, Medidas, MetodoEscala, RegistroTeste } from './registro.ts';

export type BlandAltman = { vies: number; desvio: number; limiteInferior: number; limiteSuperior: number };

export type Estatisticas = {
  /** Em mm. */
  erroMedioAbsoluto: number;
  /** 0 a 100. */
  percentualDentro: number;
  blandAltman: BlandAltman;
};

export type Grupo = {
  metodo: MetodoEscala;
  /** Modelo do aparelho (com "· navegador" quando mediu pelo navegador), ou "todos". */
  aparelho: string;
  n: number;
  dp: Estatisticas;
  /** OD e OE juntas: cada medição contribui com duas diferenças. */
  dnp: Estatisticas;
  /**
   * Desvio-padrão da DP entre repetições da mesma pessoa no mesmo aparelho, em mm.
   * null quando ninguém foi medido mais de uma vez.
   */
  repetibilidadeDp: number | null;
  aprovado: boolean;
};

export type Analise = {
  participantes: number;
  registros: number;
  grupos: Grupo[];
  /** Concordância do pupilômetro com ele mesmo, nos participantes lidos duas vezes. */
  pupilometro: { participantes: number; diferencaMediaDpMm: number } | null;
  /** Problemas nos dados que pedem conferência antes de confiar no relatório. */
  avisos: string[];
};

const METODOS: MetodoEscala[] = ['iris', 'profundidade', 'mapa'];

/**
 * Diâmetro médio da íris em adultos, em mm. Cada pessoa varia ~0,4 mm, mas a
 * média de um grupo não: se ela sai do lugar, é a escala do aparelho que erra.
 */
const IRIS_MEDIA_MM = 11.8;
const DESVIO_IRIS_MM = 0.4;
const PESSOAS_PARA_CONFERIR_IRIS = 8;

/** Diferenças são app − referência; viés positivo = o app mede a mais. */
export function blandAltman(diferencas: readonly number[]): BlandAltman {
  const n = diferencas.length;
  const vies = diferencas.reduce((s, d) => s + d, 0) / n;
  const desvio = n > 1 ? Math.sqrt(diferencas.reduce((s, d) => s + (d - vies) ** 2, 0) / (n - 1)) : 0;
  return { vies, desvio, limiteInferior: vies - 1.96 * desvio, limiteSuperior: vies + 1.96 * desvio };
}

function estatisticas(diferencas: readonly number[], toleranciaMm: number): Estatisticas {
  const dentro = diferencas.filter((d) => Math.abs(d) <= toleranciaMm + 1e-9).length;
  return {
    erroMedioAbsoluto: diferencas.reduce((s, d) => s + Math.abs(d), 0) / diferencas.length,
    percentualDentro: (100 * dentro) / diferencas.length,
    blandAltman: blandAltman(diferencas),
  };
}

/** Referência em décimos de mm: média das leituras do pupilômetro. */
export function referenciaDe(r: RegistroTeste): Medidas {
  const b = r.referencia2;
  if (!b) return r.referencia;
  const a = r.referencia;
  return { dp: (a.dp + b.dp) / 2, dnpOD: (a.dnpOD + b.dnpOD) / 2, dnpOE: (a.dnpOE + b.dnpOE) / 2 };
}

export function rotuloAparelho(r: RegistroTeste): string {
  return r.plataforma === 'navegador' ? `${r.aparelho} · navegador` : r.aparelho;
}

/** Desvio-padrão dentro de cada pessoa+aparelho (raiz da média das variâncias), em mm. */
function repetibilidade(registros: readonly RegistroTeste[], metodo: MetodoEscala): number | null {
  const porPessoa = new Map<string, number[]>();
  for (const r of registros) {
    const chave = `${r.participante}\u0000${rotuloAparelho(r)}`;
    porPessoa.set(chave, [...(porPessoa.get(chave) ?? []), r.resultados[metodo]!.dp / 10]);
  }
  const variancias = [...porPessoa.values()]
    .filter((v) => v.length > 1)
    .map((v) => {
      const media = v.reduce((s, x) => s + x, 0) / v.length;
      return v.reduce((s, x) => s + (x - media) ** 2, 0) / (v.length - 1);
    });
  if (variancias.length === 0) return null;
  return Math.sqrt(variancias.reduce((s, x) => s + x, 0) / variancias.length);
}

const mesmasMedidas = (a?: Medidas, b?: Medidas) =>
  a === b || (!!a && !!b && a.dp === b.dp && a.dnpOD === b.dnpOD && a.dnpOE === b.dnpOE);

function conferirEscala(registros: readonly RegistroTeste[]): string[] {
  const porPessoa = new Map<string, Map<string, number[]>>();
  for (const r of registros) {
    for (const metodo of METODOS) {
      const iris = r.resultados[metodo]?.diametroIrisMm;
      if (iris === undefined) continue;
      const grupo = `${rotuloAparelho(r)}, método ${metodo}`;
      const pessoas = porPessoa.get(grupo) ?? new Map<string, number[]>();
      pessoas.set(r.participante, [...(pessoas.get(r.participante) ?? []), iris]);
      porPessoa.set(grupo, pessoas);
    }
  }
  const media = (v: readonly number[]) => v.reduce((s, x) => s + x, 0) / v.length;
  return [...porPessoa].flatMap(([grupo, pessoas]) => {
    if (pessoas.size < PESSOAS_PARA_CONFERIR_IRIS) return [];
    const iris = media([...pessoas.values()].map(media));
    if (Math.abs(iris - IRIS_MEDIA_MM) <= DESVIO_IRIS_MM) return [];
    const mm = (v: number) => v.toFixed(1).replace('.', ',');
    return [
      `${grupo}: a íris média deu ${mm(iris)} mm, e o esperado é ~${mm(IRIS_MEDIA_MM)}. A escala deste aparelho parece errada.`,
    ];
  });
}

/** Diferença entre as distâncias focais do mapa e da imagem a partir da qual vale avisar, em fração. */
const DIFERENCA_FOCAL_MAXIMA = 0.01;
/** Referência informada pelo ARKit nos aparelhos em que o mapa vinha 5% mais aberto que a imagem. */
const LARGURA_DO_DEFEITO = 3248;

function conferirSensor(registros: readonly RegistroTeste[]): string[] {
  const avisos = new Set<string>();
  for (const r of registros) {
    const s = r.resultados.mapa?.sensor;
    if (!s) continue;
    const aparelho = rotuloAparelho(r);
    if (s.absoluta === false) avisos.add(`${aparelho}: o sensor informou distância relativa, e não absoluta. O método mapa não vale nele.`);
    if (s.fxMapa === undefined) avisos.add(`${aparelho}: o mapa veio sem calibração própria.`);
    else if (Math.abs(s.fxMapa / s.fxImagem - 1) > DIFERENCA_FOCAL_MAXIMA)
      avisos.add(`${aparelho}: as distâncias focais do mapa e da imagem não batem.`);
    if (s.larguraReferencia === LARGURA_DO_DEFEITO)
      avisos.add(`${aparelho}: a calibração do mapa tem a mesma referência (${LARGURA_DO_DEFEITO} px) de aparelhos com o mapa desalinhado. Rode "Conferir aparelho".`);
  }
  return [...avisos].sort();
}

function verificar(registros: readonly RegistroTeste[]): Pick<Analise, 'pupilometro' | 'avisos'> {
  const primeiro = new Map<string, RegistroTeste>();
  const divergentes = new Set<string>();
  for (const r of registros) {
    const anterior = primeiro.get(r.participante);
    if (!anterior) primeiro.set(r.participante, r);
    else if (!mesmasMedidas(anterior.referencia, r.referencia) || !mesmasMedidas(anterior.referencia2, r.referencia2))
      divergentes.add(r.participante);
  }

  const avisos = [...divergentes]
    .sort()
    .map((p) => `${p}: o pupilômetro foi digitado com valores diferentes em registros diferentes.`);

  const duasLeituras = [...primeiro.values()].filter((r) => r.referencia2);
  const pupilometro =
    duasLeituras.length === 0
      ? null
      : {
          participantes: duasLeituras.length,
          diferencaMediaDpMm:
            duasLeituras.reduce((s, r) => s + Math.abs(r.referencia2!.dp - r.referencia.dp), 0) /
            duasLeituras.length /
            10,
        };

  return { pupilometro, avisos: [...avisos, ...conferirSensor(registros), ...conferirEscala(registros)] };
}

export function analisar(registros: readonly RegistroTeste[], criterio: Criterio): Analise {
  const grupos: Grupo[] = [];

  for (const metodo of METODOS) {
    const comMetodo = registros.filter((r) => r.resultados[metodo]);
    if (comMetodo.length === 0) continue;

    const aparelhos = [...new Set(comMetodo.map(rotuloAparelho))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    const recortes: [string, RegistroTeste[]][] = [
      ['todos', comMetodo],
      ...aparelhos.map((a): [string, RegistroTeste[]] => [a, comMetodo.filter((r) => rotuloAparelho(r) === a)]),
    ];

    for (const [aparelho, doGrupo] of recortes) {
      const difDp = doGrupo.map((r) => (r.resultados[metodo]!.dp - referenciaDe(r).dp) / 10);
      const difDnp = doGrupo.flatMap((r) => [
        (r.resultados[metodo]!.dnpOD - referenciaDe(r).dnpOD) / 10,
        (r.resultados[metodo]!.dnpOE - referenciaDe(r).dnpOE) / 10,
      ]);
      const dp = estatisticas(difDp, criterio.dp.toleranciaMm);
      const dnp = estatisticas(difDnp, criterio.dnp.toleranciaMm);
      grupos.push({
        metodo,
        aparelho,
        n: doGrupo.length,
        dp,
        dnp,
        repetibilidadeDp: repetibilidade(doGrupo, metodo),
        aprovado:
          dp.percentualDentro >= criterio.dp.percentualMinimo &&
          dnp.percentualDentro >= criterio.dnp.percentualMinimo &&
          dp.erroMedioAbsoluto <= criterio.erroMedioMaximoDpMm,
      });
    }
  }

  return {
    participantes: new Set(registros.map((r) => r.participante)).size,
    registros: registros.length,
    grupos,
    ...verificar(registros),
  };
}
