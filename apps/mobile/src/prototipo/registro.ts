import type { RegistroTeste } from '@oculos/teste-precisao';

import type { ResultadoSessao } from '../../modules/medicao';

/** Medida digitada em mm ("31,5") → décimos de mm (315). Uma casa decimal no máximo. */
export function lerMm(texto: string): number | null {
  const limpo = texto.trim().replace(',', '.');
  if (!/^\d+(\.\d)?$/.test(limpo)) return null;
  return Math.round(Number(limpo) * 10);
}

export function formatarMm(decimos: number): string {
  return `${(decimos / 10).toFixed(1).replace('.', ',')} mm`;
}

export function montarRegistro(dados: {
  participante: string;
  aparelho: string;
  versaoSistema?: string | null;
  referencia: { dnpOD: string; dnpOE: string };
  resultado: ResultadoSessao;
  data: Date;
}): RegistroTeste | null {
  const dnpOD = lerMm(dados.referencia.dnpOD);
  const dnpOE = lerMm(dados.referencia.dnpOE);
  if (dnpOD === null || dnpOE === null || !dados.participante.trim()) return null;

  const resultados: RegistroTeste['resultados'] = {};
  for (const r of Object.values(dados.resultado)) {
    if (r)
      resultados[r.metodo] = {
        dnpOD: r.dnpOD,
        dnpOE: r.dnpOE,
        dp: r.dp,
        confianca: r.confianca,
        dispersaoDp: r.dispersaoDp,
        ...(r.diametroIrisMm !== undefined && { diametroIrisMm: r.diametroIrisMm }),
        ...(r.sensor && { sensor: r.sensor }),
        ...(r.narizPelaImagem && { narizPelaImagem: true }),
      };
  }

  return {
    participante: dados.participante.trim(),
    aparelho: dados.aparelho,
    sistema: 'ios',
    ...(dados.versaoSistema && { versaoSistema: dados.versaoSistema }),
    data: dados.data.toISOString(),
    referencia: { dnpOD, dnpOE, dp: dnpOD + dnpOE },
    resultados,
  };
}
