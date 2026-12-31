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
 *
 * `duvidosa`: há motivo para não confiar nas medidas, por mais que elas se repitam
 * (a borda da íris mal apareceu, ou o sensor informou dados que não batem).
 */
export function agregar(
  medidas: readonly MedidaQuadro[],
  metodo: MetodoEscala,
  parametros: Parametros,
  duvidosa = false,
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
  const dispersaoDnp = Math.max(
    desvioRobusto(usadas.map((m) => m.dnpOD)),
    desvioRobusto(usadas.map((m) => m.dnpOE)),
  );
  const fracaoDescartada = (medidas.length - usadas.length) / medidas.length;
  const diametros = usadas.flatMap((m) => m.diametroIris ?? []);
  const diametroIrisMm = diametros.length ? mediana(diametros) : undefined;

  let confianca = classificar(Math.max(dispersaoDp, dispersaoDnp), fracaoDescartada, parametros);
  // Repetir bem não é acertar: um erro de escala é igual em todos os quadros.
  if (confianca === 'alta' && !(metodo === 'mapa' && parametros.escalaConferida)) confianca = 'media';
  // A íris varia ~4% entre pessoas (~2,7 mm na DP): sozinha, não serve para fazer lentes.
  if (
    metodo === 'iris' ||
    duvidosa ||
    !irisPlausivel(diametroIrisMm, parametros) ||
    usadas.length < parametros.quadrosMinimos
  ) {
    confianca = 'baixa';
  }

  return {
    metodo,
    dnpOD,
    dnpOE,
    dp: dnpOD + dnpOE,
    confianca,
    dispersaoDp,
    dispersaoDnp,
    ...(diametroIrisMm !== undefined && { diametroIrisMm }),
    quadrosUsados: usadas.length,
    quadrosDescartados: medidas.length - usadas.length,
  };
}

/**
 * Troca o meio do nariz do mapa pelo da imagem quando os dois discordam demais. Decide
 * pelo conjunto dos quadros, e não em cada um: alternar entre os dois numa mesma medição
 * juntaria dois valores diferentes.
 */
export function conferirNariz(medidas: readonly MedidaQuadro[], parametros: Parametros) {
  const diferencas = medidas.flatMap((m) => (m.dnpODImagem === undefined ? [] : [m.dnpOD - m.dnpODImagem]));
  if (diferencas.length === 0 || Math.abs(mediana(diferencas)) <= parametros.diferencaNarizMaximaMm) {
    return { medidas, pelaImagem: false };
  }
  return {
    medidas: medidas.flatMap((m) =>
      m.dnpODImagem === undefined ? [] : [{ ...m, dnpOD: m.dnpODImagem, dnpOE: m.dp - m.dnpODImagem }],
    ),
    pelaImagem: true,
  };
}

/**
 * Se o começo, o meio e o fim da captura dão a mesma medida. A dispersão entre
 * quadros vizinhos é pequena mesmo quando a medida anda devagar ao longo da captura.
 */
export function partesConcordam(medidas: readonly MedidaQuadro[], limiteMm: number): boolean {
  const tamanho = Math.floor(medidas.length / 3);
  if (tamanho === 0) return true;
  const partes = [0, 1, 2].map((i) => medidas.slice(i * tamanho, i === 2 ? undefined : (i + 1) * tamanho));
  return (['dp', 'dnpOD', 'dnpOE'] as const).every((campo) => {
    const valores = partes.map((parte) => mediana(parte.map((m) => m[campo])));
    return Math.max(...valores) - Math.min(...valores) <= limiteMm;
  });
}

/** Sem distância medida por sensor não há o que conferir: vale como plausível. */
export function irisPlausivel(diametroMm: number | undefined, parametros: Parametros): boolean {
  const [minimo, maximo] = parametros.diametroIrisPlausivelMm;
  return diametroMm === undefined || (diametroMm >= minimo && diametroMm <= maximo);
}

function classificar(dispersao: number, fracaoDescartada: number, p: Parametros): Confianca {
  if (fracaoDescartada > p.fracaoDescarteMaxima) return 'baixa';
  if (dispersao <= p.dispersaoAltaMm) return 'alta';
  if (dispersao <= p.dispersaoMediaMm) return 'media';
  return 'baixa';
}
