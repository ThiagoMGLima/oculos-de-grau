/**
 * Lê séries exportadas pelo protótipo e mostra quanto cada medida muda dentro de
 * uma medição e entre medições, e o que explica a variação da DP.
 *
 *   pnpm analisar-serie [arquivo ou pasta...]   (padrão: ./dados/series, fora do git)
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { analisarSeries, mm, pct, type AnaliseGrupo, type AnaliseMetodo, type Dispersao } from './analise-serie.ts';
import type { Serie } from './serie.ts';

const caminhos = process.argv.length > 2 ? process.argv.slice(2) : ['dados/series'];
const arquivos = caminhos.flatMap((c) => {
  if (!existsSync(c)) return sair(`Não existe: ${c}`);
  return statSync(c).isDirectory() ? readdirSync(c).filter((f) => f.endsWith('.json')).sort().map((f) => join(c, f)) : [c];
});
if (arquivos.length === 0) sair(`Nenhum .json em ${caminhos.join(', ')}.`);

console.log(analisarSeries(arquivos.map(ler)).map(formatar).join('\n'));

function sair(mensagem: string): never {
  console.error(mensagem);
  process.exit(1);
}

function ler(arquivo: string): Serie {
  let serie: Serie;
  try {
    serie = JSON.parse(readFileSync(arquivo, 'utf8'));
  } catch {
    return sair(`${arquivo}: não é um JSON inteiro. Se veio como texto, pode ter sido cortado; exporte como arquivo.`);
  }
  if (serie.formato !== 'serie-medicao' || serie.versao !== 1) return sair(`${arquivo}: não é uma série de medições.`);
  return serie;
}

function formatar(g: AnaliseGrupo): string {
  const [mapa, ...outros] = g.metodos;
  const motivos = Object.entries(g.motivos)
    .sort((a, b) => b[1] - a[1])
    .map(([motivo, n]) => `${motivo} ${n}`);
  return [
    `# ${[g.pessoa || 'sem código', g.aparelho, g.rotulo].join(' · ')}`,
    '',
    `${g.medicoes} medições; ${g.canceladas} não chegaram ao fim, ${g.descartadas} descartadas.` +
      (motivos.length ? ` Quadros recusados: ${motivos.join(', ')}.` : ''),
    ...g.avisos.map((a) => `Atenção: ${a}`),
    '',
    `**DP (mapa):** ${mapa.dp.texto}`,
    `**DNP (mapa):** ${mapa.dnp.texto}`,
    ...(g.troca
      ? [
          `**Troca de método:** a tela de compra mostraria ${g.troca.metodos}. Desvio da DP mostrada: ${mm(g.troca.mostrado)} mm; só com o mapa: ${mm(g.troca.soMapa)} mm.` +
            (g.troca.culpada ? ' A troca explica a maior parte da variação que o cliente vê.' : ''),
        ]
      : []),
    ...(g.semMapa.quadros > 0
      ? [
          `**Perda do sensor:** ${g.semMapa.quadros} de ${g.semMapa.de} quadros medidos vieram sem o mapa, em ${g.semMapa.medicoes} medições. Eles não contam para completar a medição, que só demora mais.`,
        ]
      : []),
    ...atraso(g),
    ...(g.formatos.length ? [`**Vídeo:** ${g.formatos.join('; ')}.`] : []),
    '',
    '| Método | Valem | Falhou | Sem borda | Poucos quadros | DP | Desvio | Maior − menor |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
    ...g.metodos.map((m) => {
      const dp = m.grandezas['DP (mm)'];
      return linha([m.metodo, m.valem, m.falhou, m.semBorda, m.poucosQuadros, mm(dp?.media), mm(dp?.entre), mm(dp?.amplitude)]);
    }),
    ...(g.eyeMeasure
      ? [linha(['EyeMeasure', g.eyeMeasure.n, '', '', '', mm(g.eyeMeasure.media), mm(g.eyeMeasure.desvio), mm(g.eyeMeasure.amplitude)])]
      : []),
    '',
    ...(g.eyeMeasure ? [`Diferença média, mapa − EyeMeasure: ${mm(g.eyeMeasure.diferenca)} mm.`, ''] : []),
    ...[mapa, ...outros].filter((m) => m.valem > 0).flatMap((m) => formatarMetodo(m, m === mapa)),
    '## Sinais do sensor e da câmera',
    '',
    ...tabela(g.sinais),
    '',
  ].join('\n');
}

function atraso({ sinais, atraso: a }: AnaliseGrupo): string[] {
  const d = sinais['Defasagem, imagem − mapa (ms)'];
  const texto = [
    ...(d ? [`o iOS informa ${mm(d.media, 1)} ms entre a imagem e o mapa (mediana)`] : []),
    ...(a ? [`dentro das medições, o nariz fica ${mm(a.ms, 0)} ms atrás das pupilas, com correlação de ${mm(a.correlacao)} com a velocidade`] : []),
  ];
  return texto.length ? [`**Defasagem:** ${texto.join('; ')}.`] : [];
}

function tabela(grandezas: Record<string, Dispersao>): string[] {
  // Razões mudam na quarta casa; o resto, na segunda.
  const casas = (nome: string) => (nome.includes('÷') ? 4 : 2);
  return [
    '| Grandeza | Média | Desvio dentro da medição | Desvio entre medições | Maior − menor |',
    '| --- | --- | --- | --- | --- |',
    ...Object.entries(grandezas).map(([nome, d]) =>
      linha([nome, ...[d.media, d.dentro, d.entre, d.amplitude].map((v) => mm(v, casas(nome)))]),
    ),
  ];
}

function formatarMetodo(m: AnaliseMetodo, noComeco: boolean): string[] {
  return [
    `## ${m.metodo}`,
    '',
    ...tabela(m.grandezas),
    '',
    // Se a DP se repete, dividir a variação dela só mostraria ruído.
    ...(m.parcelas && m.dp.causa !== 'repete'
      ? [
          '| De onde vem a variação da DP | Entre medições | Dentro da medição |',
          '| --- | --- | --- |',
          linha(['Pupilas na imagem (a DP muda, a íris não)', pct(m.parcelas.entre.pupilas), pct(m.parcelas.dentro.pupilas)]),
          linha(['Escala (a DP e a íris mudam juntas)', pct(m.parcelas.entre.sensor), pct(m.parcelas.dentro.sensor)]),
          linha(['Focal informada', pct(m.parcelas.entre.focal), pct(m.parcelas.dentro.focal)]),
          '',
        ]
      : []),
    // As do mapa já estão no começo do relatório.
    ...(noComeco ? [] : [`DP: ${m.dp.texto}`, `DNP: ${m.dnp.texto}`, '']),
  ];
}

function linha(celulas: (string | number)[]): string {
  return `| ${celulas.join(' | ')} |`;
}
