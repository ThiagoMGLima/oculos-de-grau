import type { Criterio, MetodoEscala, RegistroTeste } from './registro.ts';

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
  /** Modelo do aparelho, ou "todos". */
  aparelho: string;
  n: number;
  dp: Estatisticas;
  /** OD e OE juntas: cada medição contribui com duas diferenças. */
  dnp: Estatisticas;
  aprovado: boolean;
};

export type Analise = { participantes: number; registros: number; grupos: Grupo[] };

const METODOS: MetodoEscala[] = ['iris', 'profundidade'];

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

export function analisar(registros: readonly RegistroTeste[], criterio: Criterio): Analise {
  const grupos: Grupo[] = [];

  for (const metodo of METODOS) {
    const comMetodo = registros.filter((r) => r.resultados[metodo]);
    if (comMetodo.length === 0) continue;

    const aparelhos = [...new Set(comMetodo.map((r) => r.aparelho))].sort((a, b) =>
      a.localeCompare(b, 'pt-BR'),
    );
    const recortes: [string, RegistroTeste[]][] = [
      ['todos', comMetodo],
      ...aparelhos.map((a): [string, RegistroTeste[]] => [a, comMetodo.filter((r) => r.aparelho === a)]),
    ];

    for (const [aparelho, doGrupo] of recortes) {
      const difDp = doGrupo.map((r) => (r.resultados[metodo]!.dp - r.referencia.dp) / 10);
      const difDnp = doGrupo.flatMap((r) => [
        (r.resultados[metodo]!.dnpOD - r.referencia.dnpOD) / 10,
        (r.resultados[metodo]!.dnpOE - r.referencia.dnpOE) / 10,
      ]);
      const dp = estatisticas(difDp, criterio.dp.toleranciaMm);
      const dnp = estatisticas(difDnp, criterio.dnp.toleranciaMm);
      grupos.push({
        metodo,
        aparelho,
        n: doGrupo.length,
        dp,
        dnp,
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
  };
}
