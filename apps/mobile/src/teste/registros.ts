/**
 * Regras do modo teste de precisão no navegador: valida o que a pessoa da ótica
 * digita e monta os registros no formato que tools/teste-precisao analisa.
 */
import type { Medidas, RegistroTeste } from '@oculos/teste-precisao';

import { dnpValida, lerMm } from '../demo/regras';
import type { ResultadoSessao } from '../../modules/medicao';

/** Medições por participante em cada aparelho. */
export const REPETICOES = 3;

export type Leitura = { od: string; oe: string };

export type Cadastro = {
  participante: string;
  aparelho: string;
  leitura1: Leitura;
  /** Opcional: os dois campos vazios = não foi feita. */
  leitura2: Leitura;
  consentimento: boolean;
};

export type CadastroValido = {
  participante: string;
  aparelho: string;
  referencia: Medidas;
  referencia2?: Medidas;
};

function lerLeitura(l: Leitura): Medidas | null {
  const od = lerMm(l.od);
  const oe = lerMm(l.oe);
  if (!dnpValida(od) || !dnpValida(oe)) return null;
  return { dnpOD: od, dnpOE: oe, dp: od + oe };
}

const vazia = (l: Leitura) => !l.od.trim() && !l.oe.trim();

export function validarCadastro(c: Cadastro): { ok: true; valor: CadastroValido } | { ok: false; erros: string[] } {
  const erros: string[] = [];
  const participante = c.participante.trim().toUpperCase();
  const aparelho = c.aparelho.trim();
  if (!participante) erros.push('Falta o código do participante.');
  if (!aparelho) erros.push('Falta o nome do aparelho.');
  const referencia = lerLeitura(c.leitura1);
  if (!referencia) erros.push('Confira a 1ª leitura do pupilômetro (DNP entre 25 e 40 mm).');
  const referencia2 = vazia(c.leitura2) ? undefined : lerLeitura(c.leitura2);
  if (referencia2 === null) erros.push('Confira a 2ª leitura do pupilômetro, ou deixe os dois campos vazios.');
  if (!c.consentimento) erros.push('Confirme que o participante assinou o termo de consentimento.');
  if (erros.length || !referencia || referencia2 === null) return { ok: false, erros };
  return { ok: true, valor: { participante, aparelho, referencia, ...(referencia2 && { referencia2 }) } };
}

export function montarRegistroTeste(dados: {
  cadastro: CadastroValido;
  resultado: ResultadoSessao;
  tentativa: number;
  sistema: RegistroTeste['sistema'];
  data: Date;
}): RegistroTeste | null {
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
      };
  }
  if (Object.keys(resultados).length === 0) return null;
  const { participante, aparelho, referencia, referencia2 } = dados.cadastro;
  return {
    participante,
    aparelho,
    sistema: dados.sistema,
    plataforma: 'navegador',
    data: dados.data.toISOString(),
    tentativa: dados.tentativa,
    referencia,
    ...(referencia2 && { referencia2 }),
    resultados,
  };
}

export function detectarSistema(userAgent: string): RegistroTeste['sistema'] {
  if (/iPhone|iPad|iPod/i.test(userAgent)) return 'ios';
  // iPad com iPadOS 13+ se apresenta como Mac; só o toque denuncia.
  if (/Macintosh/i.test(userAgent) && /Mobile/i.test(userAgent)) return 'ios';
  if (/Android/i.test(userAgent)) return 'android';
  return 'outro';
}

/** Próximo código livre: P01, P02… (segue o maior número já usado). */
export function proximoCodigo(codigos: readonly string[]): string {
  const maior = codigos.reduce((m, c) => {
    const n = /^P(\d+)$/i.exec(c.trim())?.[1];
    return n ? Math.max(m, Number(n)) : m;
  }, 0);
  return `P${String(maior + 1).padStart(2, '0')}`;
}

export function nomeArquivo(aparelho: string, data: Date): string {
  const slug =
    aparelho
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'aparelho';
  const dia = data.toISOString().slice(0, 10);
  return `teste-precisao-${slug}-${dia}.json`;
}
