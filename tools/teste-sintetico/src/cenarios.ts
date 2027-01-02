// O que acontece com a sessão do app quando algo sai errado. Lê uma sessão por vez, para caber na memória e rodar vários blocos em paralelo.
// Medir:  node dados/cenarios.cjs medir dados/bloco.jsonl saida.json [cenário,cenário…]   (sem lista, todos)
// Resumo: node dados/cenarios.cjs resumo saida1.json saida2.json …
// Conferência do aparelho, com o plano "lado":  node dados/cenarios.cjs alinhamento dados/lado.jsonl
import fs from 'fs';
import readline from 'readline';
import {alinhamentoDoMapa, amostrarAlinhamento, type AmostraAlinhamento} from '../../../apps/mobile/modules/medicao/src/nucleo/conferencia';
import {criarSessao} from '../../../apps/mobile/modules/medicao/src/nucleo/sessao';
import {PARAMETROS_PADRAO, type Parametros} from '../../../apps/mobile/modules/medicao/src/nucleo/parametros';
import type {MapaProfundidade, QuadroBruto, ResultadoSessao} from '../../../apps/mobile/modules/medicao/src/nucleo/tipos';

/** Erros do aparelho num cenário. Focais e escala são fatores; ângulos em graus; o resto em mm. */
type Defeito = {
  /** σ da escala do mapa entre sessões, em mm a 400 mm. */
  sigmaEscala?: number;
  escala?: number;
  /** Focal informada ÷ focal real, na imagem e no mapa. */
  focal?: number;
  /** Focal do mapa ÷ focal real, sem a imagem acompanhar. */
  focalMapa?: number;
  /** σ de quanto a pálpebra de cada olho foge da média, além do que os rostos já variam. */
  sigmaPalpebra?: number;
  /** Guinada informada pelo ARKit ÷ guinada real. */
  ganhoGuinada?: number;
  /** O que o aparelho informa sobre o mapa. */
  sensor?: Partial<MapaProfundidade>;
  /** Recusa quadros com guinada informada acima disto, em graus, além do limite do app. */
  guinadaMaxima?: number;
  /** Mapa deslocado para o lado em relação à imagem, em mm no rosto: o que o iPhone 13 mostrou em 31/12/2026. */
  lado?: number;
  /** O que mudar nos parâmetros do app, para comparar com e sem uma regra. */
  parametros?: Partial<Parametros>;
};
const SEM_CONFERIR_NARIZ = {parametros: {diferencaNarizMaximaMm: Infinity}};
const CENARIOS: Record<string, Defeito> = {
  base: {},
  'guinada até 3°': {guinadaMaxima: 3},
  'guinada até 1,5°': {guinadaMaxima: 1.5},
  'escala do mapa σ 4 mm': {sigmaEscala: 4},
  'escala do mapa +5%': {escala: 1.05},
  'escala do mapa −5%': {escala: 0.95},
  'focal de fábrica +1,7%': {focal: 1.017},
  'focal de fábrica +2,8%': {focal: 1.028},
  'mapa 5% mais aberto': {focalMapa: 3088 / 3248},
  'focais que não batem': {focalMapa: 0.97, sensor: {fxNaImagem: -0.97}},
  'distância relativa': {sensor: {absoluta: false}},
  'pálpebra σ +1 mm': {sigmaPalpebra: 1},
  'guinada lida 30% a menos': {ganhoGuinada: 0.7},
  'idem, com guinada até 3°': {ganhoGuinada: 0.7, guinadaMaxima: 3},
  'arfagem até 5°': {parametros: {arfagemMaximaGraus: 5}},
  'base, sem conferir o nariz': SEM_CONFERIR_NARIZ,
  'mapa 3 mm para o lado': {lado: 3},
  'idem, sem conferir o nariz': {lado: 3, ...SEM_CONFERIR_NARIZ},
  'mapa 3 mm para o lado e pálpebra σ +1 mm': {lado: 3, sigmaPalpebra: 1},
};

let semente = 11;
const sorteio = () => (semente = (semente * 16807) % 2147483647) / 2147483647;
const normal = () => Math.sqrt(-2 * Math.log(sorteio())) * Math.cos(2 * Math.PI * sorteio());

type Recorte = {x: number; y: number; largura: number; altura: number; larguraTotal: number; alturaTotal: number; b64: string};
type ErroSessao = {z: number; tx: number; ty: number; od: number; oe: number};

/** Mapa do TrueDepth com o ruído de tecnicas.ts: σ de Beltrán et al. (2025), correlacionado, com furos e sem leitura no olho. */
function mapaComRuido(o: Recorte, x: any, c: any, e: ErroSessao, d: Defeito): MapaProfundidade {
  const z = new Uint16Array(new Uint8Array(Buffer.from(o.b64, 'base64')).buffer);
  const {largura: l, altura: a} = o;
  const k = o.larguraTotal / c.l;
  const gl = Math.ceil(l / 3) + 2;
  const grade = Float32Array.from({length: gl * (Math.ceil(a / 3) + 2)}, () => normal() * 1.5);
  const olhos = [[x.v.pupOD, e.od], [x.v.pupOE, e.oe]].map(([p, pele]: any) => ({u: p.x * k - o.x, v: p.y * k - o.y, mm: (c.f * k) / p.z, pele}));
  const mm = new Float32Array(l * a);
  for (let j = 0; j < a; j++)
    for (let i = 0; i < l; i++) {
      const real = z[j * l + i] / 50;
      if (!real || olhos.some((p) => Math.hypot(i + 0.5 - p.u, (j + 0.5 - p.v) * 1.3) < 6.5 * p.mm) || sorteio() < 0.03) continue;
      const [u, v] = [i / 3, j / 3];
      const [iu, iv] = [u | 0, v | 0];
      const [fu, fv] = [u - iu, v - iv];
      const n = (grade[iv * gl + iu] * (1 - fu) + grade[iv * gl + iu + 1] * fu) * (1 - fv) + (grade[(iv + 1) * gl + iu] * (1 - fu) + grade[(iv + 1) * gl + iu + 1] * fu) * fv;
      const pele = olhos.reduce((s, p) => s + (Math.hypot(i + 0.5 - p.u, j + 0.5 - p.v) < 16 * p.mm ? p.pele : 0), 0);
      mm[j * l + i] = (real * (1 + e.z / 400) + (0.211 + 2.607e-6 * real * real) * n + e.tx * (i / l - 0.5) + e.ty * (j / a - 0.5) - pele) * (d.escala ?? 1);
    }
  const f = c.f * k * (d.focal ?? 1) * (d.focalMapa ?? 1);
  const sensor = {fxNaImagem: c.f * (d.focal ?? 1), larguraReferencia: 4032, absoluta: true, ...d.sensor};
  if (sensor.fxNaImagem! < 0) sensor.fxNaImagem = -sensor.fxNaImagem! * c.f; // fator informado no cenário
  return {x: o.x, y: o.y, largura: l, altura: a, mm, intrinsecos: {fx: f, fy: f, cx: o.larguraTotal / 2 - ((d.lado ?? 0) * f) / c.dist, cy: o.alturaTotal / 2}, ...sensor};
}

/** Erros em mm; null quando a sessão não deu resultado (nenhum quadro passou nas checagens). */
type Linha = {id: number; gui: number; dist: number; x: number; iris: number; dp: number; od: number; oe: number; conf: string; irisConf?: string; irisDp?: number} | null;

/** O quadro como o aparelho o entregaria: pose e olhos com o erro do ARKit, mapa com ruído e defeito. */
function quadroDoAparelho(x: any, c: any, e: ErroSessao, ar: {z: number; gui: number; arf: number}, d: Defeito): QuadroBruto {
  const q: QuadroBruto = structuredClone(x.q);
  const f = c.f * (d.focal ?? 1);
  q.intrinsecos = {...q.intrinsecos, fx: f, fy: f};
  q.rosto!.pose = {guinada: x.v.gui * (d.ganhoGuinada ?? 1) + ar.gui, arfagem: x.v.arf + ar.arf, rolagem: q.rosto!.pose.rolagem};
  const olho = (v: any) => ({x: 0, y: 0, z: v.z + PARAMETROS_PADRAO.centroOlhoAPupilaMm + ar.z});
  q.profundidade = {olhoOD: olho(x.v.pupOD), olhoOE: olho(x.v.pupOE)};
  // Rodadas renderizadas antes de os cantos dos olhos entrarem no quadro: saem da lista completa de pontos.
  const ponto = (i: number) => ({x: x.lm[2 * i], y: x.lm[2 * i + 1]});
  if (x.lm) Object.assign(q.rosto!, {cantoOD: ponto(133), cantoOE: ponto(362)});
  q.mapa = mapaComRuido(x.rec.prof, x, c, e, d);
  const cinza = (o: Recorte) => ({...o, pixels: Buffer.from(o.b64, 'base64')});
  q.recortes = {od: cinza(x.rec.od), oe: cinza(x.rec.oe)};
  return q;
}

/** Erros do aparelho nesta sessão. A mesma sessão sorteia sempre os mesmos, e os cenários ficam comparáveis entre si. */
function sortear(k: number, d: Defeito) {
  semente = 11 + 7919 * (k + 1);
  for (let i = 0; i < 5; i++) sorteio();
  const [z, tx, ty, od, oe, az, gui, arf] = Array.from({length: 8}, normal);
  const e: ErroSessao = {z: z * (d.sigmaEscala ?? 2), tx: tx * 0.7, ty: ty * 0.7, od: od * (d.sigmaPalpebra ?? 0), oe: oe * (d.sigmaPalpebra ?? 0)};
  return {e, ar: {z: az * 5, gui, arf}};
}

function medir({c, r}: any, t: any, d: Defeito): Linha {
  const {e, ar} = sortear(c.k, d);
  // A sessão do app, com os 8 quadros da bancada no lugar de 45, num aparelho já conferido.
  // A distância é a do plano, para comparar uma com a outra: a faixa do app recusaria as demais.
  const p: Parametros = {...PARAMETROS_PADRAO, distanciaMinimaMm: 200, distanciaMaximaMm: 600, preparoMs: 0, quadrosAlvo: 8, quadrosMinimos: 3, escalaConferida: true, ...d.parametros};
  const u = t.oe.map((v: number, i: number) => (v - t.od[i]) / t.dp);
  const dnpEm = (q: number[]) => q.reduce((s, v, i) => s + (v - (t.od[i] - (i == 2 ? c.rcor - 10 : 0))) * u[i], 0);
  const apoio = (dnpEm(t.dorso[0]) + dnpEm(t.dorso[1])) / 2;
  const sessao = criarSessao(p);
  const xs: number[] = [];
  for (const x of r) {
    if (!x.rec?.prof) continue;
    xs.push(((x.v.ponte.x - c.l / 2) * x.v.pupOD.z) / c.f);
    const q = quadroDoAparelho(x, c, e, ar, d);
    if (Math.abs(q.rosto!.pose.guinada) <= (d.guinadaMaxima ?? Infinity)) sessao.adicionar(q);
  }
  const {mapa: m, iris}: ResultadoSessao = sessao.resultado();
  if (!m) return null;
  return {id: c.id, gui: c.gui, dist: c.dist, x: media(xs), iris: c.iris[2], dp: m.dp / 10 - t.dp, od: m.dnpOD / 10 - apoio, oe: m.dnpOE / 10 - (t.dp - apoio), conf: m.confianca, irisConf: iris?.confianca, irisDp: iris && iris.dp / 10 - t.dp};
}

const media = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length;
const desvio = (v: number[]) => Math.sqrt(media(v.map((x) => (x - media(v)) ** 2)));
/** Percentual com intervalo de 95% (Wilson). `n`: pessoas diferentes, porque as medidas da mesma pessoa erram parecido. */
function dentro(v: number[], t: number, n: number) {
  const q = v.filter((x) => Math.abs(x) <= t + 1e-9).length / v.length;
  const z2 = 1.96 ** 2;
  const meio = (q + z2 / (2 * n)) / (1 + z2 / n);
  const raio = (1.96 * Math.sqrt((q * (1 - q)) / n + z2 / (4 * n * n))) / (1 + z2 / n);
  return `${(100 * q).toFixed(0)}% [${(100 * (meio - raio)).toFixed(0)}–${(100 * (meio + raio)).toFixed(0)}]`;
}
type Medida = NonNullable<Linha>;
function resumir(nome: string, m: Medida[]) {
  if (!m.length) return console.log(nome.padEnd(30), 'nenhuma');
  const dp = m.map((x) => x.dp);
  const dnp = m.flatMap((x) => [x.od, x.oe]);
  const n = new Set(m.map((x) => x.id)).size;
  console.log(nome.padEnd(30), `n${m.length} (${n} pessoas)`.padEnd(20), `DP viés ${media(dp).toFixed(2)} σ ${desvio(dp).toFixed(2)} ±1 ${dentro(dp, 1, n)} pior ${Math.max(...dp.map(Math.abs)).toFixed(1)} >2mm ${dp.filter((x) => Math.abs(x) > 2).length} | DNP ±0,5 ${dentro(dnp, 0.5, n)} ±0,75 ${dentro(dnp, 0.75, n)} ±1 ${dentro(dnp, 1, n)}`);
}

/**
 * Como a medida apareceria no teste com pessoas, depois de calibrado o desvio médio. Por leitura do
 * pupilômetro, σ de 0,30 mm na DP (0,27 em McMahon 2012, 0,35 em Wesemann 2010), metade da variância em cada olho; 0,25 mm do
 * encaixe no nariz; e 0,2 mm por olho da distância entre o centro da íris e o reflexo na córnea.
 */
function contraPupilometro(m: Medida[]) {
  semente = 5;
  const vies = [media(m.map((x) => x.od)), media(m.map((x) => x.oe))];
  const comLeituras = (k: number) => (x: Medida) => {
    const olho = () => normal() * 0.2 + (normal() * 0.3) / Math.sqrt(2 * k);
    const [a, b, nariz] = [olho(), olho(), normal() * 0.25];
    const [od, oe] = [x.od - vies[0] + a + nariz, x.oe - vies[1] + b - nariz];
    return {od, oe, dp: od + oe};
  };
  const fracao = (v: number[], t: number) => v.filter((x) => Math.abs(x) <= t).length / v.length;
  for (const k of [1, 3]) {
    const v = Array.from({length: 10}, () => m.map(comLeituras(k))).flat();
    const dnp = v.flatMap((x) => [x.od, x.oe]);
    console.log(`   contra pupilômetro, ${k} leitura(s): DP ±1 ${(100 * fracao(v.map((x) => x.dp), 1)).toFixed(0)}%, erro médio ${media(v.map((x) => Math.abs(x.dp))).toFixed(2)} | DNP ${[0.5, 0.75, 1].map((t) => `±${t} ${(100 * fracao(dnp, t)).toFixed(0)}%`).join(' ')}`);
  }
  // Chance de um teste com 80 pessoas passar em cada critério, se o app for exatamente tão bom quanto aqui.
  const pessoas = [...new Map(m.map((x) => [x.id, x])).values()];
  const passa = {'DP ±1 em 90%': 0, 'DNP ±0,5 em 80%': 0, 'DNP ±0,75 em 85%': 0, 'DNP ±0,75 em 80%': 0, 'DNP ±1 em 95%': 0, 'DNP ±1 em 90%': 0};
  const vezes = 2000;
  for (let i = 0; i < vezes; i++) {
    const v = Array.from({length: 80}, () => comLeituras(3)(pessoas[(sorteio() * pessoas.length) | 0]));
    const dp = v.map((x) => x.dp);
    const dnp = v.flatMap((x) => [x.od, x.oe]);
    const ok = [fracao(dp, 1) >= 0.9, fracao(dnp, 0.5) >= 0.8, fracao(dnp, 0.75) >= 0.85, fracao(dnp, 0.75) >= 0.8, fracao(dnp, 1) >= 0.95, fracao(dnp, 1) >= 0.9];
    (Object.keys(passa) as (keyof typeof passa)[]).forEach((c, j) => (passa[c] += +ok[j] / vezes));
  }
  console.log('   chance de passar com 80 pessoas:', Object.entries(passa).map(([c, q]) => `${c} → ${(100 * q).toFixed(0)}%`).join(' | '));
}

const [, , modo, ...args] = process.argv;
async function principal() {
  if (modo === 'medir') {
    const [entrada, saida, lista] = args;
    const pessoas = JSON.parse(fs.readFileSync('dados/www/people.json', 'utf8'));
    const nomes = lista ? lista.split(',').map((n) => Object.keys(CENARIOS)[+n]) : Object.keys(CENARIOS);
    const linhas: Record<string, Linha[]> = Object.fromEntries(nomes.map((n) => [n, []]));
    for await (const l of readline.createInterface({input: fs.createReadStream(entrada)})) {
      const s = JSON.parse(l);
      for (const n of nomes) linhas[n].push(medir(s, pessoas[s.c.id], CENARIOS[n]));
    }
    fs.writeFileSync(saida, JSON.stringify(linhas));
  } else if (modo === 'alinhamento') {
    // Cada pessoa leva o celular de um lado ao outro uma vez; o erro do aparelho é o mesmo do começo ao fim.
    const casos: Record<string, Defeito> = {alinhado: {}, 'mapa 5% mais aberto': CENARIOS['mapa 5% mais aberto'], 'mapa 3% mais aberto': {focalMapa: 0.97}, 'mapa 1% mais aberto': {focalMapa: 0.99}};
    const amostras: Record<string, Map<number, AmostraAlinhamento[]>> = Object.fromEntries(Object.keys(casos).map((n) => [n, new Map()]));
    for await (const l of readline.createInterface({input: fs.createReadStream(args[0])})) {
      const {c, r} = JSON.parse(l);
      for (const [n, d] of Object.entries(casos)) {
        const {e, ar} = sortear(c.id, d);
        const lista = amostras[n].get(c.id) ?? [];
        amostras[n].set(c.id, lista);
        for (const x of r) if (x.rec?.prof) lista.push(...[amostrarAlinhamento(quadroDoAparelho(x, c, e, ar, d), PARAMETROS_PADRAO) ?? []].flat());
      }
    }
    for (const [n, m] of Object.entries(amostras)) {
      const r = [...m.values()].map(alinhamentoDoMapa);
      const prontos = r.flatMap((x) => (x.pronto ? [x] : []));
      const v = prontos.map((x) => 100 * x.desvio);
      console.log(n.padEnd(22), `pessoas ${r.length} | conclusivas ${prontos.length} | "alinhado" em ${prontos.filter((x) => x.alinhado).length} | desvio ${media(v).toFixed(1)}% σ ${desvio(v).toFixed(1)} de ${Math.min(...v).toFixed(1)} a ${Math.max(...v).toFixed(1)}`);
    }
  } else {
    const tudo: Record<string, Linha[]> = {};
    for (const a of args) for (const [n, v] of Object.entries(JSON.parse(fs.readFileSync(a, 'utf8')) as Record<string, Linha[]>)) (tudo[n] ??= []).push(...v);
    for (const [n, v] of Object.entries(tudo)) {
      const m = v.filter((x): x is Medida => !!x);
      const aceitas = m.filter((x) => x.conf !== 'baixa');
      resumir(n, aceitas);
      console.log(`   sessões ${v.length} | cabeça fora do limite ${v.length - m.length} | baixa ${m.length - aceitas.length} | média ${m.filter((x) => x.conf === 'media').length} | alta ${m.filter((x) => x.conf === 'alta').length}`);
      if (n.startsWith('mapa 5%')) for (const [a, b] of [[0, 10], [10, 99]]) resumir(`   rosto a ${a}–${b} mm do centro`, aceitas.filter((x) => Math.abs(x.x) >= a && Math.abs(x.x) < b));
      const pares = [...Map.groupBy(aceitas, (x) => x.id).values()].filter((v) => v.length === 2);
      const repetir = (campo: 'dp' | 'od' | 'oe') => Math.sqrt(media(pares.map(([a, b]) => (a[campo] - b[campo]) ** 2)) / 2).toFixed(2);
      if (pares.length) console.log(`   repetir a medida na mesma pessoa: σ da DP ${repetir('dp')} mm, da DNP ${repetir('od')} (OD) e ${repetir('oe')} (OE) (${pares.length} pares)`);
      if (n !== 'base') continue;
      contraPupilometro(aceitas);
      resumir('   recusadas (baixa)', m.filter((x) => x.conf === 'baixa'));
      for (const [a, b] of [[0, 1.5], [1.5, 3], [3, 4], [4, 9]]) resumir(`   guinada ${a} a ${b}°`, aceitas.filter((x) => Math.abs(x.gui) >= a && Math.abs(x.gui) < b));
      for (const [a, b] of [[0, 380], [380, 420], [420, 999]]) resumir(`   distância ${a} a ${b} mm`, aceitas.filter((x) => x.dist >= a && x.dist < b));
      for (const [nome, ok] of [['íris clara', (i: number) => i > 0.2], ['íris escura', (i: number) => i < 0.05]] as const) {
        const g = m.filter((x) => ok(x.iris));
        resumir(`   ${nome}`, g.filter((x) => x.conf !== 'baixa'));
        console.log(`      aceitas ${((100 * g.filter((x) => x.conf !== 'baixa').length) / g.length).toFixed(0)}%`);
      }
      const iris = m.filter((x) => x.irisDp !== undefined);
      console.log(`   só pela íris: DP ±1 ${dentro(iris.map((x) => x.irisDp!), 1, new Set(iris.map((x) => x.id)).size)}, com confiança acima de baixa: ${iris.filter((x) => x.irisConf !== 'baixa').length}`);
    }
  }
}
principal();
