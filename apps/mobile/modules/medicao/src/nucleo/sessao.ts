import { agregar, conferirNariz, irisPlausivel, partesConcordam } from './agregacao';
import { checarQuadro, type Problema } from './checagens';
import { lerSensor, sensorDuvidoso } from './conferencia';
import { medirQuadro } from './geometria';
import { refinarPupilas, type Limbos } from './limbo';
import { PARAMETROS_PADRAO, type Parametros } from './parametros';
import type { MedidaQuadro, MetodoEscala, QuadroBruto, ResultadoMetodo, Sensor } from './tipos';

export type EstadoSessao = {
  problemas: Problema[];
  /** Os problemas são de agora há pouco (uma piscada, uma tremida): a tela não precisa reclamar deles. */
  falhaCurta: boolean;
  quadrosValidos: number;
  /** 0 a 1: quanto do tempo de preparo já passou com o rosto bem posicionado. */
  preparo: number;
  /** 0 a 1. */
  progresso: number;
  /** Já há quadros suficientes, mas as partes da captura ainda não concordam: falta pouco. */
  confirmando: boolean;
  concluida: boolean;
};

export type ResultadoSessao = Partial<Record<MetodoEscala, ResultadoMetodo>>;

/**
 * O que a sessão fez com um quadro, para quem quiser registrar (a série de
 * diagnóstico do protótipo). O resultado não depende de haver alguém olhando.
 */
export type QuadroObservado = {
  /** Como chegou do lado nativo, com as pupilas do MediaPipe. */
  quadro: QuadroBruto;
  /** Falhou nas checagens, caiu no tempo de preparo, ficou sem a borda da íris ou sem a leitura do sensor, ou entrou na medida. */
  destino: 'recusado' | 'preparo' | 'sem_borda' | 'sem_mapa' | 'valido';
  problemas: Problema[];
  /** Quadro de onde saíram as medidas: com as pupilas refeitas, quando a borda foi achada. */
  medido?: QuadroBruto;
  medidas: Partial<Record<MetodoEscala, MedidaQuadro>>;
  /** Borda da íris achada. Num quadro 'sem_borda', é a que saiu com tamanho impossível. */
  limbos?: Limbos;
};

const METODOS: MetodoEscala[] = ['iris', 'profundidade', 'mapa'];

type Medidas = Record<MetodoEscala, MedidaQuadro[]>;
const nenhuma = (): Medidas => ({ iris: [], profundidade: [], mapa: [] });

/**
 * Quanto um intervalo entre quadros pode contar para o preparo, em ms. Uma
 * pausa maior (o primeiro quadro do detector costuma levar mais de um segundo)
 * é tempo em que ninguém viu o rosto e não deve contar como estabilidade.
 */
const INTERVALO_MAXIMO_PREPARO_MS = 200;

/**
 * Uma medição: recebe os quadros do lado nativo, um a um, e diz à tela o que
 * corrigir. É uma captura só, sem a pessoa afastar o celular: termina quando os
 * últimos `quadrosAlvo` quadros concordam entre si do começo ao fim. Isso não pega
 * um erro igual em todos os quadros, como o de escala (ADR 0014). Cada quadro válido é medido por todos os métodos de escala
 * disponíveis no aparelho, para o teste de precisão poder compará-los.
 */
export function criarSessao(
  parametros: Parametros = PARAMETROS_PADRAO,
  observar?: (observado: QuadroObservado) => void,
) {
  const medidas = nenhuma();
  /** Medidas dos quadros em que a borda da íris não apareceu: só são usadas no lugar das outras, nunca junto. */
  const semBorda = nenhuma();
  let quadrosValidos = 0;
  let quadrosSemBorda = 0;
  let quadrosSemMapa = 0;
  /** O que o aparelho informou no último quadro medido com mapa, e se em algum deles os dados não bateram. */
  let sensor: Sensor | undefined;
  let sensorRuim = false;
  /** Tempo observado na sequência atual de quadros sem problemas, e o instante do último deles. */
  let estavelMs = 0;
  let ultimoEstavel: number | null = null;
  let preparo = 0;
  /** Instante do primeiro quadro da sequência atual de falhas. */
  let falhaDesde: number | null = null;
  /** As partes da captura concordam. Só vale a partir de `quadrosAlvo` quadros. */
  let estavel = false;

  /** Os quadros de onde sai a medida: os últimos, para um começo agitado ir ficando de fora. */
  const janela = (metodo: MetodoEscala) => medidas[metodo].slice(-parametros.quadrosAlvo);
  const conferirPartes = () => {
    // Só com a íris a confiança é baixa de qualquer jeito: não vale prender a pessoa.
    const metodo = (['mapa', 'profundidade'] as const).find((m) => medidas[m].length > 0);
    if (!metodo) return true;
    return partesConcordam(conferirNariz(janela(metodo), parametros).medidas, parametros.limiteEntrePartesMm);
  };

  const concluida = () =>
    (quadrosValidos >= parametros.quadrosAlvo && estavel) ||
    quadrosValidos >= Math.max(parametros.quadrosMaximos, parametros.quadrosAlvo) ||
    quadrosSemBorda >= parametros.quadrosSemBordaMaximos ||
    quadrosSemMapa >= parametros.quadrosSemMapaMaximos;

  const medir = (quadro: QuadroBruto, diametroPx?: number) => {
    const doQuadro: Partial<Record<MetodoEscala, MedidaQuadro>> = {};
    for (const metodo of METODOS) {
      const medida = medirQuadro(quadro, metodo, parametros);
      if (!medida) continue;
      if (diametroPx !== undefined && metodo !== 'iris') {
        medida.diametroIris = (diametroPx * medida.distancia) / quadro.intrinsecos.fx;
      }
      doQuadro[metodo] = medida;
    }
    return doQuadro;
  };
  const guardar = (doQuadro: ReturnType<typeof medir>, destino: Medidas) => {
    for (const metodo of METODOS) {
      const medida = doQuadro[metodo];
      if (medida) destino[metodo].push(medida);
    }
  };

  const estado = (problemas: Problema[], falhaCurta = false): EstadoSessao => ({
    problemas,
    falhaCurta,
    quadrosValidos,
    preparo,
    progresso: Math.min(1, quadrosValidos / parametros.quadrosAlvo),
    confirmando: quadrosValidos >= parametros.quadrosAlvo && !concluida(),
    concluida: concluida(),
  });
  /** Anota mais um quadro com falha e diz se a sequência delas ainda é curta. */
  const falhou = (t: number) => {
    falhaDesde ??= t;
    return t - falhaDesde < parametros.falhaCurtaMs;
  };

  return {
    adicionar(quadro: QuadroBruto): EstadoSessao {
      if (concluida()) return estado([]);

      const problemas = checarQuadro(quadro, parametros);
      if (problemas.length > 0) {
        const curta = falhou(quadro.t);
        ultimoEstavel = null;
        if (!curta) {
          estavelMs = 0;
          preparo = 0;
        }
        observar?.({ quadro, destino: 'recusado', problemas, medidas: {} });
        return estado(problemas, curta);
      }

      if (ultimoEstavel !== null) {
        estavelMs += Math.min(quadro.t - ultimoEstavel, INTERVALO_MAXIMO_PREPARO_MS);
      }
      ultimoEstavel = quadro.t;
      preparo = parametros.preparoMs > 0 ? Math.min(1, estavelMs / parametros.preparoMs) : 1;
      if (estavelMs < parametros.preparoMs) {
        falhaDesde = null;
        observar?.({ quadro, destino: 'preparo', problemas: [], medidas: {} });
        return estado([]);
      }

      const doMapa = lerSensor(quadro);
      if (doMapa) {
        sensor = doMapa;
        sensorRuim ||= sensorDuvidoso(doMapa, parametros);
      }

      const refinado = refinarPupilas(quadro);
      const limbos = refinado?.limbos;
      const medido = refinado?.quadro ?? quadro;
      const doQuadro = medir(medido, refinado?.diametroPx);
      const diametro = (doQuadro.mapa ?? doQuadro.profundidade)?.diametroIris;
      // Íris de tamanho impossível: o ajuste agarrou outra borda (cílio, pálpebra).
      if (quadro.recortes && (!refinado || !irisPlausivel(diametro, parametros))) {
        // Não recomeça o preparo: o rosto está no lugar, falta só abrir mais os olhos.
        quadrosSemBorda++;
        const medidasSemBorda = medir(quadro);
        guardar(medidasSemBorda, semBorda);
        const problemas: Problema[] = ['iris_encoberta'];
        observar?.({ quadro, destino: 'sem_borda', problemas, medido: quadro, medidas: medidasSemBorda, limbos });
        return estado(problemas, falhou(quadro.t));
      }
      falhaDesde = null;
      guardar(doQuadro, medidas);
      // O sensor não leu os olhos: serve para os outros métodos, mas não conta. Senão a
      // medição terminaria com 30 quadros e só um punhado deles no método que vale.
      if (parametros.exigirMapa && quadro.profundidade && !doQuadro.mapa) {
        quadrosSemMapa++;
        observar?.({ quadro, destino: 'sem_mapa', problemas: [], medido, medidas: doQuadro, limbos });
        return estado([]);
      }
      quadrosValidos++;
      estavel = quadrosValidos >= parametros.quadrosAlvo && conferirPartes();
      observar?.({ quadro, destino: 'valido', problemas: [], medido, medidas: doQuadro, limbos });
      return estado([]);
    },

    resultado(): ResultadoSessao {
      const resultado: ResultadoSessao = {};
      // Quando a borda some na maioria dos quadros, os poucos aceitos também não são confiáveis.
      const bordaRara = quadrosSemBorda > quadrosValidos + quadrosSemMapa;
      // Chegou ao teto sem as partes concordarem.
      const instavel = quadrosValidos >= parametros.quadrosAlvo && !estavel;
      for (const metodo of METODOS) {
        const boas = medidas[metodo];
        const ruins = semBorda[metodo];
        const duvidosa = bordaRara || instavel || (metodo === 'mapa' && sensorRuim);
        // Uma coisa ou outra: a distância entre as pupilas do MediaPipe sai ~0,7 mm errada,
        // e misturá-las às boas moveria a mediana conforme a proporção de cada uma na medição.
        const comBorda = usaAsBoas(boas.length, ruins.length, parametros);
        const { medidas: usadas, pelaImagem } = conferirNariz(comBorda ? janela(metodo) : ruins, parametros);
        const r = agregar(usadas, metodo, parametros, duvidosa || !comBorda);
        if (!r) continue;
        resultado[metodo] = {
          ...r,
          // O nariz da imagem erra mais que o do mapa: não chega à confiança alta.
          ...(pelaImagem && { narizPelaImagem: true, confianca: r.confianca === 'alta' ? 'media' : r.confianca }),
          ...(metodo === 'mapa' && sensor && { sensor }),
        };
      }
      return resultado;
    },
  };
}

/**
 * O que está atrapalhando a medição, para a tela pedir. Com ela já em andamento, uma
 * piscada ou tremida só pausa a contagem: trocar a mensagem por um instante assusta.
 */
export function problemaVisivel({ problemas, falhaCurta, preparo, quadrosValidos }: EstadoSessao): Problema | undefined {
  return falhaCurta && (preparo > 0 || quadrosValidos > 0) ? undefined : problemas[0];
}

/** Se a medida sai dos quadros com a borda da íris: quando bastam, ou quando os sem ela nem são mais numerosos. */
export const usaAsBoas = (boas: number, semBorda: number, parametros: Parametros) =>
  boas >= parametros.quadrosMinimos || boas >= semBorda;

export type Sessao = ReturnType<typeof criarSessao>;
