/**
 * Série de diagnóstico: várias medições seguidas da mesma pessoa, para ver quanto
 * o resultado muda de uma para a outra e exportar os números de cada quadro.
 *
 * A câmera é desligada e religada entre as medições, como no uso real: um salto
 * de escala entre sessões só aparece assim.
 */
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { OvalGuia } from '@/demo/componentes/oval-guia';

import {
  aparelhoConferido,
  MedicaoView,
  PARAMETROS_PADRAO,
  problemaVisivel,
  type EstadoSessao,
  type MetodoEscala,
  type Parametros,
  type QuadroBruto,
} from '../../modules/medicao';
import { carregarSerie, compartilharSerie, guardarSerie, manterTelaAcesa } from './arquivo';
import { Botao, estilos, instrucaoPara, NOME_METODO } from './comum';
import { formatarMm } from './registro';
import {
  acrescentar,
  alternarDescarte,
  criarColetor,
  lerEyeMeasure,
  mesmoAmbiente,
  METODOS,
  paraJson,
  repeticao,
  resumir,
  rotulosDe,
  type LinhaDoResumo,
  type MedicaoDaSerie,
  type Repeticao,
  type Serie,
} from './serie';

const ROTULOS = ['apoiado', 'na mão'];
const SEGUIDAS = 10;
/** Tempo para ver o resultado e se ajeitar antes da próxima. */
const PAUSA_S = 4;

const parametros = (): Parametros => ({ ...PARAMETROS_PADRAO, escalaConferida: aparelhoConferido(Device.modelName) });

const serieNova = (): Serie => ({
  formato: 'serie-medicao',
  versao: 1,
  inicio: new Date().toISOString(),
  pessoa: '',
  aparelho: {
    modelo: Device.modelName ?? 'iPhone',
    modeloId: Device.modelId,
    sistema: Device.osName,
    versaoSistema: Device.osVersion,
  },
  app: { versao: Constants.expoConfig?.version ?? null, compilacao: Constants.platform?.ios?.buildNumber ?? null },
  parametros: parametros(),
  medicoes: [],
  eyeMeasure: [],
});

export default function TelaSerie({ aoFechar }: { aoFechar: () => void }) {
  const [atual] = useState(serieNova);
  const [serie, setSerie] = useState<Serie>(() => {
    const guardada = carregarSerie();
    return guardada && guardada.medicoes.length > 0 ? guardada : atual;
  });
  const [guardada, setGuardada] = useState(true);
  const [rotulo, setRotulo] = useState(ROTULOS[0]);
  const [fase, setFase] = useState<'lista' | 'medindo' | 'pausa'>('lista');
  /** Medições que ainda faltam nesta rodada, contando a atual. */
  const [faltam, setFaltam] = useState(0);
  const comparavel = mesmoAmbiente(serie, atual);

  const medindo = fase !== 'lista';
  useEffect(() => {
    manterTelaAcesa(medindo);
    return () => manterTelaAcesa(false);
  }, [medindo]);

  const mudar = (nova: Serie) => {
    setSerie(nova);
    setGuardada(guardarSerie(nova));
  };

  const comecar = (quantas: number) => {
    setFaltam(quantas);
    setFase('medindo');
  };

  const aoTerminar = (medicao: Omit<MedicaoDaSerie, 'numero'>) => {
    mudar(acrescentar(serie, medicao));
    setFaltam(faltam - 1);
    // Cancelada ou com erro interrompe a rodada; a medição fica registrada assim mesmo.
    setFase(medicao.situacao === 'concluida' && faltam > 1 ? 'pausa' : 'lista');
  };

  if (fase === 'medindo') {
    return <Medindo rotulo={rotulo.trim()} faltam={faltam} aoTerminar={aoTerminar} />;
  }

  const ultima = serie.medicoes.at(-1);
  if (fase === 'pausa' && ultima) {
    return (
      <Pausa
        medicao={ultima}
        faltam={faltam}
        aoDescartar={() => mudar(alternarDescarte(serie, ultima.numero))}
        aoContinuar={() => setFase('medindo')}
        aoParar={() => setFase('lista')}
      />
    );
  }

  const novaSerie = () =>
    Alert.alert('Começar outra série?', 'A série atual será apagada deste iPhone. Exporte antes, se ainda não exportou.', [
      { text: 'Voltar', style: 'cancel' },
      { text: 'Apagar e começar outra', style: 'destructive', onPress: () => mudar(serieNova()) },
    ]);

  const pronta = comparavel && rotulo.trim() !== '';
  return (
    <ScrollView style={estilos.tela} contentContainerStyle={estilos.conteudo} keyboardShouldPersistTaps="handled">
      <Text style={estilos.titulo}>Série de medições</Text>
      <Text style={estilos.texto}>
        Meça a mesma pessoa 10 vezes com o celular apoiado e 10 com ele na mão, olhando sempre para a lente.
      </Text>
      <Text style={estilos.detalhe}>
        A série e a exportação têm só números: medidas, posições em pixels, distâncias, ângulos, tempos, luz e dados da
        câmera e do aparelho. Nenhuma foto, recorte da imagem ou mapa de profundidade é guardado.
      </Text>
      {!guardada && (
        <Text style={estilos.alerta}>Não foi possível guardar a série neste iPhone. Exporte antes de sair desta tela.</Text>
      )}
      {!comparavel && (
        <Text style={estilos.alerta}>
          Esta série é de outra versão do app, do iOS ou dos parâmetros. Exporte e comece outra: misturadas, as medições não
          se comparam.
        </Text>
      )}

      <TextInput
        style={estilos.campo}
        placeholder="Código da pessoa, sem nome (opcional)"
        value={serie.pessoa}
        onChangeText={(pessoa) => mudar({ ...serie, pessoa })}
        autoCapitalize="characters"
      />
      <View style={estilos.linha}>
        {ROTULOS.map((r) => (
          <Pressable key={r} onPress={() => setRotulo(r)} style={[local.opcao, rotulo === r && local.escolhida]}>
            <Text style={[estilos.texto, rotulo === r && { color: '#fff' }]}>{r}</Text>
          </Pressable>
        ))}
        <TextInput
          style={[estilos.campo, estilos.metade]}
          placeholder="outro"
          value={ROTULOS.includes(rotulo) ? '' : rotulo}
          onChangeText={setRotulo}
        />
      </View>
      <Botao titulo={`Medir ${SEGUIDAS} seguidas`} desativado={!pronta} aoTocar={() => comecar(SEGUIDAS)} />
      <Botao titulo="Medir uma" desativado={!pronta} aoTocar={() => comecar(1)} secundario />

      {rotulosDe(serie.medicoes).map((r) => (
        <Grupo
          key={r}
          rotulo={r}
          medicoes={serie.medicoes.filter((m) => m.rotulo === r)}
          aoAlternar={(numero) => mudar(alternarDescarte(serie, numero))}
        />
      ))}

      <EyeMeasure serie={serie} aoMudar={mudar} />

      <Botao
        titulo={`Exportar série (${serie.medicoes.length} medições, ${Math.ceil(paraJson(serie).length / 1000)} KB)`}
        desativado={serie.medicoes.length === 0}
        aoTocar={async () => {
          try {
            const como = await compartilharSerie(serie);
            if (como === 'texto') {
              Alert.alert('Exportada como texto', 'Não foi possível criar o arquivo. Mande por e-mail ou AirDrop: o WhatsApp corta textos longos.');
            }
          } catch (e) {
            Alert.alert('Não foi possível exportar', e instanceof Error ? e.message : String(e));
          }
        }}
      />
      <View style={estilos.linha}>
        <Botao titulo="Voltar" aoTocar={aoFechar} secundario />
        <Botao titulo="Nova série" aoTocar={novaSerie} secundario />
      </View>
    </ScrollView>
  );
}

function Medindo({
  rotulo,
  faltam,
  aoTerminar,
}: {
  rotulo: string;
  faltam: number;
  aoTerminar: (medicao: Omit<MedicaoDaSerie, 'numero'>) => void;
}) {
  const [coletor] = useState(() => criarColetor(parametros(), rotulo, new Date()));
  const terminou = useRef(false);
  const [estado, setEstado] = useState<EstadoSessao | null>(null);
  const [quadro, setQuadro] = useState<QuadroBruto | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const terminar = (situacao: MedicaoDaSerie['situacao'], motivo?: string) => {
    if (terminou.current) return;
    terminou.current = true;
    aoTerminar(coletor.encerrar(situacao, motivo));
  };

  // Sair pelo botão de voltar do iOS também conta como cancelada, em vez de sumir.
  const aoSair = useRef(() => {});
  useEffect(() => {
    aoSair.current = () => {
      if (coletor.recebidos() > 0) terminar('cancelada', 'saiu da tela');
    };
  });
  useEffect(() => () => aoSair.current(), []);

  const aoQuadro = (quadro: QuadroBruto) => {
    if (terminou.current) return;
    setQuadro(quadro);
    try {
      const novo = coletor.adicionar(quadro);
      setEstado(novo);
      if (novo.concluida) terminar('concluida');
    } catch (e) {
      terminar('erro', e instanceof Error ? e.message : String(e));
    }
  };

  const problema = estado ? problemaVisivel(estado) : undefined;
  return (
    <View style={estilos.tela}>
      <MedicaoView ativa style={StyleSheet.absoluteFill} onQuadro={aoQuadro} onErro={setErro} />
      <OvalGuia quadro={quadro} cor={estado && !problema ? '#5fd39b' : '#fff'} />
      <View style={estilos.painel}>
        <Text style={estilos.detalheClaro}>
          {rotulo} · {faltam === 1 ? 'última' : `faltam ${faltam}`} · olhe para a lente
        </Text>
        <Text style={estilos.instrucao}>
          {erro ?? (estado ? instrucaoPara(problema) : 'Preparando a câmera…')}
        </Text>
        <View style={estilos.barra}>
          <View style={[estilos.progresso, { width: `${Math.round((estado?.progresso ?? 0) * 100)}%` }]} />
        </View>
        <Botao titulo="Cancelar" aoTocar={() => terminar('cancelada', erro ?? undefined)} secundario />
      </View>
    </View>
  );
}

function Pausa({
  medicao,
  faltam,
  aoDescartar,
  aoContinuar,
  aoParar,
}: {
  medicao: MedicaoDaSerie;
  faltam: number;
  aoDescartar: () => void;
  aoContinuar: () => void;
  aoParar: () => void;
}) {
  const [segundos, setSegundos] = useState(PAUSA_S);
  const continuar = useRef(aoContinuar);
  useEffect(() => {
    continuar.current = aoContinuar;
  });
  useEffect(() => {
    if (segundos === 0) {
      continuar.current();
      return;
    }
    const espera = setTimeout(() => setSegundos(segundos - 1), 1000);
    return () => clearTimeout(espera);
  }, [segundos]);

  return (
    <View style={[estilos.tela, estilos.centro]}>
      <Text style={estilos.titulo}>Medição {medicao.numero}</Text>
      {METODOS.map((metodo) => (
        <View key={metodo}>
          <Text style={estilos.detalhe}>{NOME_METODO[metodo]}</Text>
          <Text style={estilos.texto}>{descrever(medicao, metodo)}</Text>
        </View>
      ))}
      <Text style={estilos.subtitulo}>
        Próxima em {segundos} s ({faltam === 1 ? 'última' : `faltam ${faltam}`})
      </Text>
      <Botao titulo="Parar aqui" aoTocar={aoParar} />
      <Botao titulo={medicao.descartada ? 'Recuperar esta' : 'Descartar esta'} aoTocar={aoDescartar} secundario />
    </View>
  );
}

function descrever(medicao: MedicaoDaSerie, metodo: MetodoEscala): string {
  const r = medicao.resultados[metodo];
  if (!r || r.situacao === 'falhou') return 'Falhou';
  return `DP ${formatarMm(r.dp)} · OD ${formatarMm(r.dnpOD)} · OE ${formatarMm(r.dnpOE)}`;
}

/** As medições com o mesmo rótulo, um quadro por método. */
function Grupo({
  rotulo,
  medicoes,
  aoAlternar,
}: {
  rotulo: string;
  medicoes: MedicaoDaSerie[];
  aoAlternar: (numero: number) => void;
}) {
  return (
    <>
      <Text style={estilos.subtitulo}>
        {rotulo} ({medicoes.length})
      </Text>
      <Text style={estilos.detalhe}>
        Em mm. Toque numa medição para descartá-la ou recuperá-la: ela continua na exportação, fora das contas.
      </Text>
      {METODOS.map((metodo) => {
        const { linhas, dp, dnpOD, dnpOE } = resumir(medicoes, metodo);
        const contas: [string, (r: Repeticao) => number | null, number][] = [
          ['média', (r) => r.media, 1],
          ['desvio', (r) => r.desvio, 2],
          ['maior − menor', (r) => r.amplitude, 1],
        ];
        return (
          <View key={metodo} style={estilos.cartao}>
            <Text style={local.metodo}>{NOME_METODO[metodo]}</Text>
            <Linha celulas={['', 'DP', 'OD', 'OE', '']} fraca />
            {linhas.map((l) => (
              <Pressable key={l.medicao.numero} onPress={() => aoAlternar(l.medicao.numero)}>
                <Linha celulas={celulasDe(l)} fraca={!l.conta} riscada={l.medicao.descartada} />
              </Pressable>
            ))}
            {contas.map(([nome, ler, casas]) => (
              <Linha
                key={nome}
                forte
                celulas={[nome, ...[dp, dnpOD, dnpOE].map((r) => numero(r && ler(r), casas)), nome === 'média' ? `n = ${dp?.n ?? 0}` : '']}
              />
            ))}
          </View>
        );
      })}
    </>
  );
}

const NOTA = {
  ok: '',
  falhou: 'FALHOU',
  sem_borda: 'sem borda da íris',
  poucos_quadros: 'poucos quadros',
} as const;

function celulasDe({ medicao, resultado }: LinhaDoResumo): string[] {
  const n = String(medicao.numero);
  if (medicao.situacao !== 'concluida' || !resultado) {
    return [n, '–', '–', '–', medicao.situacao === 'erro' ? 'erro' : 'cancelada'];
  }
  const nota = medicao.descartada ? 'descartada' : NOTA[resultado.situacao];
  if (resultado.situacao === 'falhou') return [n, '–', '–', '–', nota];
  const { dp, dnpOD, dnpOE, confianca } = resultado;
  return [n, ...[dp, dnpOD, dnpOE].map((v) => numero(v, 1)), nota || `conf. ${confianca}`];
}

/** Décimos de mm → texto em mm. */
const numero = (decimos: number | null, casas: number) =>
  decimos === null ? '–' : (decimos / 10).toFixed(casas).replace('.', ',');

function Linha({
  celulas,
  forte,
  fraca,
  riscada,
}: {
  celulas: string[];
  forte?: boolean;
  fraca?: boolean;
  riscada?: boolean;
}) {
  return (
    <View style={local.linha}>
      {celulas.map((texto, i) => (
        <Text
          key={i}
          style={[
            local.celula,
            i > 0 && i < 4 ? local.valor : local.ponta,
            forte && { fontWeight: '600' },
            fraca && { color: '#777' },
            riscada && i > 0 && i < 4 && { textDecorationLine: 'line-through' },
          ]}
        >
          {texto}
        </Text>
      ))}
    </View>
  );
}

function EyeMeasure({ serie, aoMudar }: { serie: Serie; aoMudar: (serie: Serie) => void }) {
  const [texto, setTexto] = useState({ dp: '', dnpOD: '', dnpOE: '' });
  const leitura = lerEyeMeasure(texto);
  const r = repeticao(serie.eyeMeasure.map((l) => l.dp));
  const campo = (nome: keyof typeof texto, rotulo: string) => (
    <TextInput
      style={[estilos.campo, estilos.metade]}
      placeholder={rotulo}
      value={texto[nome]}
      onChangeText={(valor) => setTexto({ ...texto, [nome]: valor })}
      keyboardType="decimal-pad"
    />
  );
  return (
    <>
      <Text style={estilos.subtitulo}>Leituras do EyeMeasure (opcional)</Text>
      <Text style={estilos.detalhe}>Em mm, uma por vez, para longe. Se ele só der a DP, deixe OD e OE vazios.</Text>
      <View style={estilos.linha}>
        {campo('dp', 'DP')}
        {campo('dnpOD', 'DNP OD')}
        {campo('dnpOE', 'DNP OE')}
      </View>
      <Botao
        titulo="Adicionar leitura"
        desativado={!leitura}
        aoTocar={() => {
          if (!leitura) return;
          aoMudar({ ...serie, eyeMeasure: [...serie.eyeMeasure, leitura] });
          setTexto({ dp: '', dnpOD: '', dnpOE: '' });
        }}
        secundario
      />
      {serie.eyeMeasure.map((l, i) => (
        <Pressable
          key={i}
          onPress={() => aoMudar({ ...serie, eyeMeasure: serie.eyeMeasure.filter((_, outro) => outro !== i) })}
        >
          <Text style={estilos.texto}>
            {i + 1}. DP {numero(l.dp, 1)} · OD {numero(l.dnpOD ?? null, 1)} · OE {numero(l.dnpOE ?? null, 1)} (tocar apaga)
          </Text>
        </Pressable>
      ))}
      {r && (
        <Text style={estilos.detalhe}>
          DP: média {numero(r.media, 1)} · desvio {numero(r.desvio, 2)} · maior − menor {numero(r.amplitude, 1)}
        </Text>
      )}
    </>
  );
}

const local = StyleSheet.create({
  opcao: { paddingVertical: 11, paddingHorizontal: 16, borderRadius: 8, borderWidth: 1, borderColor: '#1e88e5' },
  escolhida: { backgroundColor: '#1e88e5' },
  metodo: { fontSize: 15, fontWeight: '600' },
  linha: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4, gap: 4 },
  celula: { fontSize: 14, fontVariant: ['tabular-nums'] },
  valor: { flex: 2, textAlign: 'right' },
  ponta: { flex: 3 },
});
