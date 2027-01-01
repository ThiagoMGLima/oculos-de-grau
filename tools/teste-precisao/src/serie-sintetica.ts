/**
 * Séries inventadas com uma causa conhecida de variação, para testar a análise.
 * A câmera é um furo (pinhole) e a pessoa mexe a cabeça entre as medições; o erro
 * entra onde entraria no aparelho, e a DP sai da mesma conta que o app faz.
 */
import type { MetodoEscala } from './registro.ts';
import type { Coluna, MedicaoDaSerie, ResultadoNaSerie, Serie } from './serie.ts';

export type CausaInjetada =
  | 'nenhuma'
  /** A escala do mapa salta de uma medição para a outra. */
  | 'sensor'
  /** O ajuste da borda da íris acha centros diferentes, e o MediaPipe não. */
  | 'borda'
  /** A pessoa olha para longe, em vez de para o celular: as pupilas se afastam de verdade. */
  | 'olhar_alem'
  /** A focal informada muda e a imagem não. */
  | 'focal'
  /** O foco automático muda a focal de verdade, e o iOS informa certo: não é erro. */
  | 'foco_informado'
  | 'guinada'
  | 'distancia'
  | 'nariz'
  /** A pessoa olha para o lado da lente: as duas pupilas andam juntas. */
  | 'olhar_lado'
  /** O mapa é mais velho que a imagem, e o celular anda de lado. */
  | 'atraso'
  /** O mapa e a imagem têm centros ópticos diferentes, que mudam entre medições. */
  | 'descentro'
  /** A pele das pálpebras de um olho é lida mais perto que a do outro. */
  | 'palpebras'
  | 'sem_borda'
  /** O mapa falha em algumas medições, e os olhos do ARKit medem com outra escala. */
  | 'troca'
  /** Cada quadro treme muito, sem viés por medição. */
  | 'ruido';

type Opcoes = {
  causa: CausaInjetada;
  semente?: number;
  medicoes?: number;
  quadros?: number;
  /** Quanto a pessoa muda de distância entre medições, em mm (desvio): ~6 apoiado, ~25 na mão. */
  movimento?: number;
  rotulo?: string;
  /** Tamanho do erro injetado: 0,02 = 2% na escala, ou ~1,3 mm na DP. */
  tamanho?: number;
};

const DP = 63;
const DNP_OD = 31;
const RECUO = 11.7;
const RAIO_IRIS = 5.9;
const INTERVALO_MS = 66;

export function sortear(semente: number) {
  let s = semente >>> 0;
  // mulberry32: pequeno e repetível.
  const uniforme = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return (sigma: number) => sigma * Math.sqrt(-2 * Math.log(1 - uniforme())) * Math.cos(2 * Math.PI * uniforme());
}

export function serieSintetica({
  causa,
  semente = 1,
  medicoes = 10,
  quadros = 30,
  movimento = 6,
  rotulo = 'apoiado',
  tamanho = 0.02,
}: Opcoes): Serie {
  const normal = sortear(semente);
  const mediana = (v: number[]) => [...v].sort((a, b) => a - b)[v.length >> 1];

  const medir = (indice: number): MedicaoDaSerie => {
    const se = (c: CausaInjetada, v: number) => (causa === c ? v : 0);
    const pose = { guinada: normal(1.5), arfagem: normal(1.5), rolagem: normal(1) };
    const z = 400 + normal(movimento);
    let lado = normal(6);
    const fx = 1400 * (1 + se('foco_informado', normal(tamanho)));
    const fxInformado = fx * (1 + se('focal', normal(tamanho)));
    const escala =
      1 + normal(0.001) + se('sensor', normal(tamanho)) + se('guinada', (tamanho * pose.guinada) / 1.5) + se('distancia', (tamanho * (z - 400)) / movimento);
    const escalaArkit = 1 + normal(0.004) + se('troca', 0.03);
    // Erros das pupilas em mm no rosto: para fora nos dois olhos, ou para o mesmo lado.
    const abreBorda = se('borda', normal((tamanho * DP) / 2)) + normal(0.03);
    const abreOlhar = se('olhar_alem', Math.min(0.92, Math.abs(normal((tamanho * DP) / 2))));
    const olharDaMedicao = se('olhar_lado', normal(0.5)) + normal(0.03);
    const doNariz = normal(0.05) + se('nariz', normal(0.6)) + se('descentro', normal(0.6));
    const descentroPx = causa === 'descentro' ? -(doNariz * fx) / z : 0;
    const palpebra = { od: normal(0.1) + se('palpebras', normal(1)), oe: normal(0.1) + se('palpebras', normal(1)) };
    /** Velocidade lateral: uma deriva por medição mais o balanço da mão, em mm/s. */
    const deriva = normal(movimento / 2);
    const fase = normal(3);
    const vies = normal(0.03);
    const mpOD = normal(0.6);
    const mpOE = normal(0.6);
    const semBorda = causa === 'sem_borda' && indice % 3 === 0;
    const mediaPipe = semBorda ? normal(2) : 0;
    const semMapa = causa === 'troca' && indice % 4 === 1;
    const luz = 0.5 + normal(0.03);
    const abertura = 0.9 + normal(0.02);

    const linhas: Partial<Record<Coluna, number>>[] = [];
    let anterior: number | null = null;
    for (let i = 0; i < quadros; i++) {
      const zq = z + normal(0.6);
      const guinada = pose.guinada + normal(0.2);
      const g = (guinada * Math.PI) / 180;
      const treme = causa === 'ruido' ? normal(0.9) : 0;
      const velocidadeX = deriva + movimento * Math.sin(fase + i / 3);
      lado += (velocidadeX * INTERVALO_MS) / 1000;
      // Os dois olhos também tremem juntos, sem nada a ver com a velocidade.
      const olhar = olharDaMedicao + normal(0.1);
      // Lateral do rosto = (cos, sen); para a frente dele, em direção à câmera = (sen, −cos).
      const noRosto = (x: number, frente: number) => ({
        x: lado + x * Math.cos(g) + frente * Math.sin(g),
        z: zq + RECUO + x * Math.sin(g) - frente * Math.cos(g),
      });
      const naImagem = (x: number, erroMm: number) => {
        const p = noRosto(x, 0);
        return { px: 540 + (fx * (p.x + erroMm)) / p.z + normal(0.06), z: p.z };
      };
      const abre = abreBorda + abreOlhar + (treme + mediaPipe) / 2;
      const od = naImagem(-DNP_OD, olhar - abre);
      const oe = naImagem(DP - DNP_OD, olhar + abre);
      const raio = (p: { z: number }) => (fx * RAIO_IRIS) / (p.z - RECUO) + vies + normal(0.08);
      const [raioOD, raioOE] = [raio(od), raio(oe)];
      const bordaPx = (abreBorda * fx) / z;
      const meio = ((od.px + oe.px) / 2 - 540) * (z / fx);
      const linha: Partial<Record<Coluna, number>> = {
        t: i * INTERVALO_MS,
        borda: semBorda ? 0 : 1,
        mapa: semMapa ? 0 : 1,
        luz: luz + normal(0.002),
        aberturaOD: abertura,
        aberturaOE: abertura,
        largura: 1080,
        altura: 1440,
        fx: fxInformado,
        cx: 540,
        cy: 720,
        ...pose,
        guinada,
        ponteX: 540 + (fx * lado) / z,
        ponteY: 720 + normal(0.5),
        // O MediaPipe vê o olhar mudar, mas não o erro do ajuste da borda.
        mpODx: od.px + bordaPx + mpOD + normal(1),
        mpODy: 720,
        mpOEx: oe.px - bordaPx + mpOE + normal(1),
        mpOEy: 720,
        ...(anterior !== null && { velocidadeX: (1000 * (meio - anterior)) / INTERVALO_MS, velocidadeY: normal(movimento / 2) }),
        ...(!semBorda && { odX: od.px, odY: 720, oeX: oe.px, oeY: 720, raioOD, raioOE }),
      };
      const medido = (metodo: MetodoEscala, escalaZ: number, desvioZ: { od: number; oe: number }, erroNariz: number) => {
        const [zod, zoe] = [od.z * escalaZ + desvioZ.od, oe.z * escalaZ + desvioZ.oe];
        const [a, b] = [((od.px - 540) / fxInformado) * zod, ((oe.px - 540) / fxInformado) * zoe];
        const dp = Math.hypot(b - a, zoe - zod);
        const nariz = noRosto(0, 25);
        // O mapa tem calibração própria; nos outros métodos o nariz sai da imagem, com a focal dela.
        const focal = metodo === 'mapa' ? 1 : fx / fxInformado;
        const [nx, nz] = [nariz.x * escalaZ * focal + erroNariz, nariz.z * escalaZ];
        const dnpOD = ((nx - a) * (b - a) + (nz - zod) * (zoe - zod)) / dp;
        linha[`dp_${metodo}`] = dp;
        linha[`dnpOD_${metodo}`] = dnpOD;
        linha[`dnpOE_${metodo}`] = dp - dnpOD;
        linha[`distancia_${metodo}`] = (zod + zoe) / 2 - RECUO;
        return { zOD: zod, zOE: zoe };
      };
      if (!semMapa) {
        const atrasoMs = causa === 'atraso' ? 33 : 0;
        const erroNariz = doNariz - (velocidadeX * atrasoMs) / 1000 + normal(0.1);
        Object.assign(linha, medido('mapa', escala, palpebra, erroNariz), {
          defasagem: atrasoMs + normal(0.5),
          mapaFx: fx / 2.25,
          mapaCx: 240 - descentroPx / 2.25,
          mapaLargura: 480,
          mapaFxNaImagem: fx,
        });
      }
      medido('profundidade', escalaArkit, { od: 0, oe: 0 }, normal(0.1));
      medido('iris', ((fxInformado * 11.7) / (raioOD + raioOE) + RECUO) / ((od.z + oe.z) / 2), { od: 0, oe: 0 }, 0);
      linhas.push(linha);
      anterior = meio;
    }

    const colunas: MedicaoDaSerie['quadros']['colunas'] = {};
    for (const c of Object.keys(linhas[1]) as Coluna[]) {
      const valores = linhas.map((l) => (l[c] === undefined ? null : Number(l[c].toFixed(3))));
      colunas[c] = valores.every((v) => v === valores[0]) ? valores[0] : valores;
    }
    const resultado = (metodo: MetodoEscala): ResultadoNaSerie => {
      if (metodo === 'mapa' && semMapa) return { situacao: 'falhou' };
      const [dnpOD, dnpOE] = (['dnpOD', 'dnpOE'] as const).map((c) => Math.round(10 * mediana(linhas.map((l) => l[`${c}_${metodo}`]!))));
      return {
        situacao: semBorda ? 'sem_borda' : 'ok',
        dnpOD,
        dnpOE,
        dp: dnpOD + dnpOE,
        confianca: 'media',
        dispersaoDp: 0.2,
        dispersaoDnpOD: 0.1,
        dispersaoDnpOE: 0.1,
        quadrosUsados: quadros,
        quadrosDescartados: 0,
      };
    };
    return {
      numero: indice + 1,
      rotulo,
      inicio: new Date(Date.UTC(2026, 11, 31, 17, indice)).toISOString(),
      duracaoMs: quadros * INTERVALO_MS,
      situacao: 'concluida',
      descartada: false,
      resultados: { mapa: resultado('mapa'), profundidade: resultado('profundidade'), iris: resultado('iris') },
      quadros: {
        recebidos: quadros + 20,
        preparo: 20,
        recusados: 0,
        motivos: {},
        validos: semBorda ? 0 : quadros,
        semBorda: semBorda ? quadros : 0,
        comMapa: semMapa ? 0 : quadros,
        semMapa: semMapa ? quadros : 0,
        colunas,
      },
    };
  };

  return {
    formato: 'serie-medicao',
    versao: 1,
    inicio: new Date(Date.UTC(2026, 11, 31, 17, 0, semente % 60)).toISOString(),
    pessoa: 'P01',
    aparelho: { modelo: 'iPhone 14', modeloId: 'iPhone14,7', sistema: 'iOS', versaoSistema: '26.2' },
    app: { versao: '1.0.0', compilacao: '7' },
    parametros: {},
    medicoes: Array.from({ length: medicoes }, (_, i) => medir(i)),
    eyeMeasure: [],
  };
}
