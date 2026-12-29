import type { Parametros } from './parametros';
import type { Confianca, MedidaQuadro, MetodoEscala, ResultadoMetodo } from './tipos';

export function mediana(valores: readonly number[]): number {
  const ordenados = [...valores].sort((a, b) => a - b);
  const meio = Math.floor(ordenados.length / 2);
  return ordenados.length % 2 ? ordenados[meio] : (ordenados[meio - 1] + ordenados[meio]) / 2;
}

/** Desvio-padrão robusto: 1,4826 × desvio absoluto mediano. */
export function desvioRobusto(valores: readonly number[]): number {
  const m = mediana(valores);
  return 1.4826 * mediana(valores.map((v) => Math.abs(v - m)));
}

/**
 * Junta as medidas dos quadros válidos de um método: descarta quadros
 * discrepantes e usa a mediana. Saída em décimos de mm (ADR 0007).
 */
export function agregar(
  medidas: readonly MedidaQuadro[],
  metodo: MetodoEscala,
  parametros: Parametros,
): ResultadoMetodo | null {
  if (medidas.length === 0) return null;

  const discrepante = (campo: 'dnpOD' | 'dnpOE') => {
    const valores = medidas.map((m) => m[campo]);
    const centro = mediana(valores);
    const corte = parametros.limiteOutlier * Math.max(desvioRobusto(valores), parametros.pisoDesvioMm);
    return (m: MedidaQuadro) => Math.abs(m[campo] - centro) > corte;
  };
  const discrepanteOD = discrepante('dnpOD');
  const discrepanteOE = discrepante('dnpOE');
  const usadas = medidas.filter((m) => !discrepanteOD(m) && !discrepanteOE(m));

  const dnpOD = Math.round(mediana(usadas.map((m) => m.dnpOD)) * 10);
  const dnpOE = Math.round(mediana(usadas.map((m) => m.dnpOE)) * 10);
  const dispersaoDp = desvioRobusto(usadas.map((m) => m.dp));
  const fracaoDescartada = (medidas.length - usadas.length) / medidas.length;

  return {
    metodo,
    dnpOD,
    dnpOE,
    dp: dnpOD + dnpOE,
    confianca: classificar(dispersaoDp, fracaoDescartada, parametros),
    dispersaoDp,
    quadrosUsados: usadas.length,
    quadrosDescartados: medidas.length - usadas.length,
  };
}

function classificar(dispersao: number, fracaoDescartada: number, p: Parametros): Confianca {
  if (fracaoDescartada > p.fracaoDescarteMaxima) return 'baixa';
  if (dispersao <= p.dispersaoAltaMm) return 'alta';
  if (dispersao <= p.dispersaoMediaMm) return 'media';
  return 'baixa';
}
