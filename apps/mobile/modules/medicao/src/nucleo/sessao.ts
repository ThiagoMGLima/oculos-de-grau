import { agregar, irisPlausivel } from './agregacao';
import { checarQuadro, type Problema } from './checagens';
import { lerSensor, sensorDuvidoso } from './conferencia';
import { medirQuadro } from './geometria';
import { refinarPupilas } from './limbo';
import { PARAMETROS_PADRAO, type Parametros } from './parametros';
import type { MedidaQuadro, MetodoEscala, QuadroBruto, ResultadoMetodo, Sensor } from './tipos';

export type EstadoSessao = {
  problemas: Problema[];
  quadrosValidos: number;
  /** 0 a 1: quanto do tempo de preparo já passou com o rosto bem posicionado. */
  preparo: number;
  /** 0 a 1. */
  progresso: number;
  concluida: boolean;
};

export type ResultadoSessao = Partial<Record<MetodoEscala, ResultadoMetodo>>;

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
 * corrigir. Cada quadro válido é medido por todos os métodos de escala
 * disponíveis no aparelho, para o teste de precisão poder compará-los.
 */
export function criarSessao(parametros: Parametros = PARAMETROS_PADRAO) {
  const medidas = nenhuma();
  /** Medidas dos quadros em que a borda da íris não apareceu: só são usadas se faltar dos outros. */
  const semBorda = nenhuma();
  let quadrosValidos = 0;
  let quadrosSemBorda = 0;
  /** O que o aparelho informou no último quadro medido com mapa, e se em algum deles os dados não bateram. */
  let sensor: Sensor | undefined;
  let sensorRuim = false;
  /** Tempo observado na sequência atual de quadros sem problemas, e o instante do último deles. */
  let estavelMs = 0;
  let ultimoEstavel: number | null = null;
  let preparo = 0;

  const concluida = () =>
    quadrosValidos >= parametros.quadrosAlvo || quadrosSemBorda >= parametros.quadrosSemBordaMaximos;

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

  const estado = (problemas: Problema[]): EstadoSessao => ({
    problemas,
    quadrosValidos,
    preparo,
    progresso: Math.min(1, quadrosValidos / parametros.quadrosAlvo),
    concluida: concluida(),
  });

  return {
    adicionar(quadro: QuadroBruto): EstadoSessao {
      if (concluida()) return estado([]);

      const problemas = checarQuadro(quadro, parametros);
      if (problemas.length > 0) {
        estavelMs = 0;
        ultimoEstavel = null;
        preparo = 0;
        return estado(problemas);
      }

      if (ultimoEstavel !== null) {
        estavelMs += Math.min(quadro.t - ultimoEstavel, INTERVALO_MAXIMO_PREPARO_MS);
      }
      ultimoEstavel = quadro.t;
      preparo = parametros.preparoMs > 0 ? Math.min(1, estavelMs / parametros.preparoMs) : 1;
      if (estavelMs < parametros.preparoMs) return estado([]);

      const doMapa = lerSensor(quadro);
      if (doMapa) {
        sensor = doMapa;
        sensorRuim ||= sensorDuvidoso(doMapa, parametros);
      }

      const refinado = refinarPupilas(quadro);
      const doQuadro = medir(refinado?.quadro ?? quadro, refinado?.diametroPx);
      const diametro = (doQuadro.mapa ?? doQuadro.profundidade)?.diametroIris;
      // Íris de tamanho impossível: o ajuste agarrou outra borda (cílio, pálpebra).
      if (quadro.recortes && (!refinado || !irisPlausivel(diametro, parametros))) {
        // Não recomeça o preparo: o rosto está no lugar, falta só abrir mais os olhos.
        quadrosSemBorda++;
        guardar(medir(quadro), semBorda);
        return estado(['iris_encoberta']);
      }
      quadrosValidos++;
      guardar(doQuadro, medidas);
      return estado([]);
    },

    resultado(): ResultadoSessao {
      const resultado: ResultadoSessao = {};
      // Quando a borda some na maioria dos quadros, os poucos aceitos também não são confiáveis.
      const bordaRara = quadrosSemBorda > quadrosValidos;
      for (const metodo of METODOS) {
        const boas = medidas[metodo];
        const duvidosa = bordaRara || (metodo === 'mapa' && sensorRuim);
        const r =
          boas.length >= parametros.quadrosMinimos || semBorda[metodo].length === 0
            ? agregar(boas, metodo, parametros, duvidosa)
            : agregar([...boas, ...semBorda[metodo]], metodo, parametros, true);
        if (r) resultado[metodo] = metodo === 'mapa' && sensor ? { ...r, sensor } : r;
      }
      return resultado;
    },
  };
}

export type Sessao = ReturnType<typeof criarSessao>;
