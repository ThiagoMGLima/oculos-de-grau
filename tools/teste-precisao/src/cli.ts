/**
 * Lê os registros exportados pelo protótipo (dados/*.json) e o critério
 * definido pelo cliente (dados/criterio.json) e gera o relatório do teste.
 *
 *   pnpm analisar [pasta]   (padrão: ./dados, fora do git)
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { analisar, referenciaDe, rotuloAparelho, type Analise } from './analise.ts';
import type { Criterio, RegistroTeste } from './registro.ts';

const pasta = process.argv[2] ?? 'dados';
const arquivoCriterio = join(pasta, 'criterio.json');

if (!existsSync(arquivoCriterio)) {
  console.error(
    `Falta ${arquivoCriterio}. O critério de aprovação precisa ser definido antes do teste (veja criterio.exemplo.json).`,
  );
  process.exit(1);
}

const criterio: Criterio = JSON.parse(readFileSync(arquivoCriterio, 'utf8'));
const registros: RegistroTeste[] = readdirSync(pasta)
  .filter((f) => f.endsWith('.json') && f !== 'criterio.json')
  .flatMap((f) => [JSON.parse(readFileSync(join(pasta, f), 'utf8'))].flat());

const analise = analisar(registros, criterio);
const relatorio = formatar(analise, criterio);
writeFileSync(join(pasta, 'relatorio.md'), relatorio);
writeFileSync(join(pasta, 'bland-altman-dp.csv'), csvBlandAltman(registros));
console.log(relatorio);

function formatar(a: Analise, c: Criterio): string {
  const mm = (v: number) => v.toFixed(2).replace('.', ',');
  const pct = (v: number) => `${v.toFixed(0)}%`;
  const linhas = a.grupos.map((g) =>
    [
      g.metodo,
      g.aparelho,
      g.n,
      mm(g.dp.erroMedioAbsoluto),
      pct(g.dp.percentualDentro),
      `${mm(g.dp.blandAltman.vies)} [${mm(g.dp.blandAltman.limiteInferior)}; ${mm(g.dp.blandAltman.limiteSuperior)}]`,
      mm(g.dnp.erroMedioAbsoluto),
      pct(g.dnp.percentualDentro),
      g.repetibilidadeDp === null ? '–' : mm(g.repetibilidadeDp),
      g.aprovado ? 'sim' : 'não',
    ].join(' | '),
  );
  return [
    '# Teste de precisão: relatório',
    '',
    `${a.participantes} participantes, ${a.registros} medições.`,
    '',
    `Critério: DP ±${c.dp.toleranciaMm} mm em ≥${c.dp.percentualMinimo}%, DNP ±${c.dnp.toleranciaMm} mm em ≥${c.dnp.percentualMinimo}%, erro médio da DP ≤${c.erroMedioMaximoDpMm} mm.`,
    '',
    '| Método | Aparelho | n | Erro médio DP (mm) | DP dentro | Bland-Altman DP: viés [limites] (mm) | Erro médio DNP (mm) | DNP dentro | Repetibilidade DP (mm) | Aprovado |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
    ...linhas.map((l) => `| ${l} |`),
    '',
    'Repetibilidade: desvio-padrão da DP entre as repetições da mesma pessoa no mesmo aparelho.',
    '',
    ...(a.pupilometro
      ? [
          `Pupilômetro lido duas vezes em ${a.pupilometro.participantes} participante(s): diferença média de ${mm(a.pupilometro.diferencaMediaDpMm)} mm na DP entre as leituras (a referência usada é a média das duas).`,
          '',
        ]
      : []),
    ...(a.avisos.length ? ['## Conferir antes de usar', '', ...a.avisos.map((t) => `- ${t}`), ''] : []),
  ].join('\n');
}

function csvBlandAltman(rs: readonly RegistroTeste[]): string {
  const linhas = rs.flatMap((r) =>
    Object.entries(r.resultados).map(([metodo, m]) => {
      const app = m!.dp / 10;
      const ref = referenciaDe(r).dp / 10;
      return [metodo, rotuloAparelho(r), r.participante, ((app + ref) / 2).toFixed(2), (app - ref).toFixed(2)].join(',');
    }),
  );
  return ['metodo,aparelho,participante,media_mm,diferenca_mm', ...linhas].join('\n') + '\n';
}
