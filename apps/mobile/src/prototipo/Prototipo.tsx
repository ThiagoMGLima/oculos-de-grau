/**
 * Telas DESCARTÁVEIS da fase 0: medir, conferir a orientação e registrar o
 * teste de precisão. O que fica para o app é o módulo modules/medicao.
 */
import * as Device from 'expo-device';
import { useEffect, useRef, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  alinhamentoDoMapa,
  amostrarAlinhamento,
  aparelhoConferido,
  criarSessao,
  distanciaNoMapa,
  Medicao,
  MedicaoView,
  PARAMETROS_PADRAO,
  type AmostraAlinhamento,
  type Disponibilidade,
  type EstadoSessao,
  type MedicaoViewRef,
  type Problema,
  type MetodoEscala,
  type Ponto2D,
  type QuadroBruto,
  type QuadroSalvo,
  type ResultadoSessao,
  type Sessao,
} from '../../modules/medicao';
import { formatarMm, montarRegistro } from './registro';

const MENSAGENS: Record<Problema, string> = {
  sem_rosto: 'Posicione o rosto na tela',
  rosto_virado: 'Olhe reto para a câmera, sem inclinar a cabeça',
  olhos_fechados: 'Mantenha os olhos abertos',
  iris_encoberta: 'Abra mais os olhos',
  muito_perto: 'Afaste um pouco o celular',
  muito_longe: 'Aproxime um pouco o celular',
  pouca_luz: 'Procure um lugar mais iluminado',
  luz_demais: 'Evite luz forte direto no rosto',
  fora_do_centro: 'Centralize o rosto na tela',
};

const NOME_METODO: Record<MetodoEscala, string> = {
  iris: 'Escala pela íris',
  profundidade: 'Escala pelos olhos do ARKit',
  mapa: 'Escala pelo mapa de profundidade',
};

type Tela = 'inicio' | 'medindo' | 'resultado' | 'aparelho';

export default function Prototipo() {
  const [tela, setTela] = useState<Tela>('inicio');
  const [disponibilidade, setDisponibilidade] = useState<Disponibilidade | null>(null);
  const [resultado, setResultado] = useState<ResultadoSessao>({});

  useEffect(() => {
    Medicao.disponibilidade().then(setDisponibilidade);
  }, []);

  if (tela === 'medindo') {
    return (
      <TelaMedicao
        aoConcluir={(r) => {
          setResultado(r);
          setTela('resultado');
        }}
        aoCancelar={() => setTela('inicio')}
      />
    );
  }

  if (tela === 'aparelho') return <TelaAparelho aoFechar={() => setTela('inicio')} />;

  if (tela === 'resultado') {
    return <TelaResultado resultado={resultado} aoMedirDeNovo={() => setTela('medindo')} />;
  }

  return (
    <View style={[estilos.tela, estilos.centro]}>
      <Text style={estilos.titulo}>Medição (protótipo)</Text>
      <Text style={estilos.texto}>
        Tire os óculos, fique num lugar bem iluminado, segure o celular na altura dos olhos, a uns 40 cm, e olhe
        para a lente da câmera, não para a sua imagem.
      </Text>
      {disponibilidade && !disponibilidade.profundidade && (
        <Text style={estilos.alerta}>Este aparelho não tem Face ID: a medição sem profundidade ainda não existe.</Text>
      )}
      {disponibilidade && !disponibilidade.camera ? (
        <Botao
          titulo="Permitir câmera"
          aoTocar={async () => {
            await Medicao.pedirPermissaoCamera();
            setDisponibilidade(await Medicao.disponibilidade());
          }}
        />
      ) : (
        <>
          <Botao titulo="Começar" desativado={!disponibilidade?.profundidade} aoTocar={() => setTela('medindo')} />
          <Botao
            titulo="Conferir aparelho"
            desativado={!disponibilidade?.profundidade}
            aoTocar={() => setTela('aparelho')}
            secundario
          />
        </>
      )}
    </View>
  );
}

function TelaMedicao({
  aoConcluir,
  aoCancelar,
}: {
  aoConcluir: (r: ResultadoSessao) => void;
  aoCancelar: () => void;
}) {
  const sessao = useRef<Sessao>(
    criarSessao({ ...PARAMETROS_PADRAO, escalaConferida: aparelhoConferido(Device.modelName) }),
  );
  const camera = useRef<MedicaoViewRef>(null);
  const ultimoQuadro = useRef<QuadroBruto | null>(null);
  const concluiu = useRef(false);
  const [estado, setEstado] = useState<EstadoSessao | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [conferencia, setConferencia] = useState<{ foto: QuadroSalvo; quadro: QuadroBruto } | null>(null);

  const aoQuadro = (quadro: QuadroBruto) => {
    ultimoQuadro.current = quadro;
    const novo = sessao.current.adicionar(quadro);
    setEstado(novo);
    if (novo.concluida && !concluiu.current) {
      concluiu.current = true;
      aoConcluir(sessao.current.resultado());
    }
  };

  const conferir = async () => {
    const foto = await camera.current?.salvarQuadro();
    if (foto && ultimoQuadro.current) setConferencia({ foto, quadro: ultimoQuadro.current });
  };

  if (conferencia) {
    return <TelaConferencia {...conferencia} aoFechar={() => setConferencia(null)} />;
  }

  const problema = estado?.problemas[0];
  return (
    <View style={estilos.tela}>
      <MedicaoView ref={camera} ativa style={StyleSheet.absoluteFill} onQuadro={aoQuadro} onErro={setErro} />
      <View style={estilos.painel}>
        <Text style={estilos.instrucao}>
          {erro ?? (problema ? MENSAGENS[problema] : estado ? 'Mantenha a posição…' : 'Preparando a câmera…')}
        </Text>
        <View style={estilos.barra}>
          <View style={[estilos.progresso, { width: `${Math.round((estado?.progresso ?? 0) * 100)}%` }]} />
        </View>
        <View style={estilos.linha}>
          <Botao titulo="Cancelar" aoTocar={aoCancelar} secundario />
          <Botao titulo="Conferir quadro" aoTocar={conferir} secundario />
        </View>
      </View>
    </View>
  );
}

/**
 * Confere, uma vez por modelo, se o mapa e a imagem estão alinhados: a pessoa olha
 * para a lente e leva o celular de um lado ao outro (ver `alinhamentoDoMapa`).
 * Daqui também sai a foto do gabarito: esta tela não fecha sozinha, como a da medição.
 */
function TelaAparelho({ aoFechar }: { aoFechar: () => void }) {
  const amostras = useRef<AmostraAlinhamento[]>([]);
  const camera = useRef<MedicaoViewRef>(null);
  const ultimoQuadro = useRef<QuadroBruto | null>(null);
  const [gabarito, setGabarito] = useState<{ foto: QuadroSalvo; quadro: QuadroBruto } | null>(null);
  const [quadro, setQuadro] = useState<QuadroBruto | null>(null);
  const [conferencia, setConferencia] = useState<ReturnType<typeof alinhamentoDoMapa> | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const aoQuadro = (q: QuadroBruto) => {
    ultimoQuadro.current = q;
    const amostra = amostrarAlinhamento(q, PARAMETROS_PADRAO);
    if (!amostra) return;
    amostras.current.push(amostra);
    setQuadro(q);
    setConferencia(alinhamentoDoMapa(amostras.current));
  };

  const fotografar = async () => {
    const foto = await camera.current?.salvarQuadro();
    if (foto && ultimoQuadro.current) setGabarito({ foto, quadro: ultimoQuadro.current });
  };

  const recomecar = () => {
    amostras.current = [];
    setConferencia(null);
  };

  if (gabarito) return <TelaConferencia {...gabarito} aoFechar={() => setGabarito(null)} />;

  return (
    <View style={estilos.tela}>
      <MedicaoView ref={camera} ativa style={StyleSheet.absoluteFill} onQuadro={aoQuadro} onErro={setErro} />
      <View style={estilos.painel}>
        <Text style={estilos.instrucao}>
          {erro ??
            (!conferencia?.pronto
              ? `Olhe para a lente e leve o celular devagar de um lado ao outro. Andou ${(conferencia?.amplitude ?? 0).toFixed(0)} de 60 mm.`
              : `${conferencia.alinhado ? 'Mapa alinhado' : 'MAPA DESALINHADO'}: ${(100 * conferencia.desvio).toFixed(1).replace('.', ',')}%`)}
        </Text>
        {quadro && <Text style={estilos.detalheClaro}>{descreverMapa(quadro)}</Text>}
        <Botao titulo="Foto do gabarito" aoTocar={fotografar} />
        <View style={estilos.linha}>
          <Botao titulo="Voltar" aoTocar={aoFechar} secundario />
          <Botao titulo="Recomeçar" aoTocar={recomecar} secundario />
        </View>
      </View>
    </View>
  );
}

/** Diferença de 1% entre as distâncias focais vira ~0,6 mm na DP. */
function descreverMapa({ mapa, intrinsecos }: QuadroBruto): string {
  if (!mapa) return 'Sem mapa de profundidade neste quadro.';
  const leituras = Array.from(mapa.mm).filter((z) => z > 0).length / mapa.mm.length;
  return (
    `Mapa: fx ${mapa.fxNaImagem?.toFixed(0) ?? 'não informado'} (imagem ${intrinsecos.fx.toFixed(0)}), ` +
    `referência ${mapa.larguraReferencia ?? '—'} px, ` +
    `${Math.round(leituras * 100)}% com leitura, distância ${mapa.absoluta ? 'absoluta' : 'RELATIVA'}.`
  );
}

/** Mostra o quadro processado com os pontos detectados: OD deve cair no olho direito do cliente. */
function TelaConferencia({
  foto,
  quadro,
  aoFechar,
}: {
  foto: QuadroSalvo;
  quadro: QuadroBruto;
  aoFechar: () => void;
}) {
  const [largura, setLargura] = useState(0);
  /** Os dois últimos toques na foto, em pixels da imagem: a régua do gabarito. */
  const [toques, setToques] = useState<Ponto2D[]>([]);
  const escala = largura / foto.largura;
  const r = quadro.rosto;
  const distancia = toques.length === 2 ? distanciaNoMapa(quadro, toques[0], toques[1]) : null;
  const marcas = r
    ? [
        { rotulo: 'OD', p: r.pupilaOD, cor: '#e53935' },
        { rotulo: 'OE', p: r.pupilaOE, cor: '#1e88e5' },
        { rotulo: 'ponte', p: r.ponte, cor: '#43a047' },
      ]
    : [];

  return (
    <ScrollView style={estilos.tela} contentContainerStyle={estilos.conteudo}>
      <Text style={estilos.titulo}>Conferência do quadro</Text>
      <Text style={estilos.texto}>
        A imagem deve estar em pé e sem espelho, como uma foto tirada por outra pessoa: o seu olho direito aparece à
        esquerda, marcado OD.
      </Text>
      <ScrollView
        maximumZoomScale={12}
        onLayout={(e) => setLargura(e.nativeEvent.layout.width)}
        style={{ aspectRatio: foto.largura / foto.altura }}
      >
        <Pressable
          style={{ width: largura, aspectRatio: foto.largura / foto.altura }}
          onPress={({ nativeEvent: { locationX, locationY } }) =>
            setToques((antes) => [...antes.slice(-1), { x: locationX / escala, y: locationY / escala }])
          }
        >
          {/* Sem receber toques, para a posição vir sempre em relação à foto inteira. */}
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Image source={{ uri: foto.uri }} style={StyleSheet.absoluteFill} />
            {marcas.map(({ rotulo, p, cor }) => (
              <View key={rotulo} style={[estilos.marca, { left: p.x * escala - 4, top: p.y * escala - 4, backgroundColor: cor }]}>
                <Text style={[estilos.rotuloMarca, { color: cor }]}>{rotulo}</Text>
              </View>
            ))}
            {toques.map((p, i) => (
              <View key={i} style={[estilos.toque, { left: p.x * escala - 1, top: p.y * escala - 1 }]} />
            ))}
          </View>
        </Pressable>
      </ScrollView>
      <Text style={estilos.texto}>
        {toques.length < 2
          ? 'Régua: amplie a foto e toque em duas marcas do gabarito.'
          : distancia === null
            ? 'O sensor não leu um dos pontos: use marcas finas, perto dos olhos.'
            : `Distância entre os toques: ${distancia.toFixed(1).replace('.', ',')} mm.`}
      </Text>
      <Text style={estilos.texto}>
        {r
          ? `Pose: guinada ${r.pose.guinada.toFixed(1)}°, arfagem ${r.pose.arfagem.toFixed(1)}°, rolagem ${r.pose.rolagem.toFixed(1)}°. ` +
            `Imagem ${foto.largura}×${foto.altura}, fx ${quadro.intrinsecos.fx.toFixed(0)}. ${descreverMapa(quadro)}`
          : 'Nenhum rosto neste quadro.'}
      </Text>
      <Botao titulo="Voltar" aoTocar={aoFechar} />
    </ScrollView>
  );
}

function TelaResultado({ resultado, aoMedirDeNovo }: { resultado: ResultadoSessao; aoMedirDeNovo: () => void }) {
  const [participante, setParticipante] = useState('');
  const [dnpOD, setDnpOD] = useState('');
  const [dnpOE, setDnpOE] = useState('');
  const aparelho = Device.modelName ?? 'iPhone';
  const registro = montarRegistro({
    participante,
    aparelho,
    versaoSistema: Device.osVersion,
    referencia: { dnpOD, dnpOE },
    resultado,
    data: new Date(),
  });

  return (
    <ScrollView style={estilos.tela} contentContainerStyle={estilos.conteudo} keyboardShouldPersistTaps="handled">
      <Text style={estilos.titulo}>Resultado</Text>
      {Object.values(resultado).map(
        (r) =>
          r && (
            <View key={r.metodo} style={estilos.cartao}>
              <Text style={estilos.subtitulo}>{NOME_METODO[r.metodo]}</Text>
              <Text style={estilos.texto}>
                DNP OD {formatarMm(r.dnpOD)} · DNP OE {formatarMm(r.dnpOE)} · DP {formatarMm(r.dp)}
              </Text>
              <Text style={estilos.detalhe}>
                Confiança {r.confianca} · dispersão {r.dispersaoDp.toFixed(2).replace('.', ',')} mm ·{' '}
                {r.quadrosUsados} quadros ({r.quadrosDescartados} descartados)
                {r.diametroIrisMm !== undefined && ` · íris ${r.diametroIrisMm.toFixed(2).replace('.', ',')} mm`}
              </Text>
            </View>
          ),
      )}

      <Text style={estilos.subtitulo}>Teste de precisão</Text>
      <Text style={estilos.detalhe}>Aparelho: {aparelho}. Medida de referência da ótica, em mm.</Text>
      <TextInput style={estilos.campo} placeholder="Código do participante (ex.: P07)" value={participante} onChangeText={setParticipante} autoCapitalize="characters" />
      <View style={estilos.linha}>
        <TextInput style={[estilos.campo, estilos.metade]} placeholder="DNP OD" value={dnpOD} onChangeText={setDnpOD} keyboardType="decimal-pad" />
        <TextInput style={[estilos.campo, estilos.metade]} placeholder="DNP OE" value={dnpOE} onChangeText={setDnpOE} keyboardType="decimal-pad" />
      </View>
      <Botao
        titulo="Exportar registro"
        desativado={!registro}
        aoTocar={() => registro && Share.share({ message: JSON.stringify(registro, null, 2) })}
      />
      <Botao titulo="Medir de novo" aoTocar={aoMedirDeNovo} secundario />
    </ScrollView>
  );
}

function Botao({
  titulo,
  aoTocar,
  desativado,
  secundario,
}: {
  titulo: string;
  aoTocar: () => void;
  desativado?: boolean;
  secundario?: boolean;
}) {
  return (
    <Pressable
      onPress={aoTocar}
      disabled={desativado}
      style={[estilos.botao, secundario && estilos.botaoSecundario, desativado && { opacity: 0.4 }]}
    >
      <Text style={[estilos.textoBotao, secundario && { color: '#1e88e5' }]}>{titulo}</Text>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: '#fff' },
  centro: { justifyContent: 'center', padding: 24, gap: 16 },
  conteudo: { padding: 24, paddingTop: 64, gap: 12 },
  titulo: { fontSize: 28, fontWeight: '700' },
  subtitulo: { fontSize: 18, fontWeight: '600', marginTop: 8 },
  texto: { fontSize: 16, lineHeight: 22 },
  detalhe: { fontSize: 14, color: '#555' },
  detalheClaro: { fontSize: 13, color: '#ddd', textAlign: 'center' },
  alerta: { fontSize: 15, color: '#b71c1c' },
  painel: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 24, paddingBottom: 40, gap: 12, backgroundColor: 'rgba(0,0,0,0.6)' },
  instrucao: { color: '#fff', fontSize: 20, fontWeight: '600', textAlign: 'center' },
  barra: { height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.3)', overflow: 'hidden' },
  progresso: { height: 8, backgroundColor: '#4caf50' },
  linha: { flexDirection: 'row', gap: 12, justifyContent: 'space-between' },
  botao: { backgroundColor: '#1e88e5', paddingVertical: 14, paddingHorizontal: 20, borderRadius: 10, alignItems: 'center', flexGrow: 1 },
  botaoSecundario: { backgroundColor: '#fff' },
  textoBotao: { color: '#fff', fontSize: 16, fontWeight: '600' },
  cartao: { padding: 16, borderRadius: 10, backgroundColor: '#f2f4f7', gap: 4 },
  campo: { borderWidth: 1, borderColor: '#ccc', borderRadius: 8, padding: 12, fontSize: 16 },
  metade: { flex: 1 },
  toque: { position: 'absolute', width: 2, height: 2, borderRadius: 1, backgroundColor: '#ffeb3b' },
  marca: { position: 'absolute', width: 8, height: 8, borderRadius: 4 },
  rotuloMarca: { position: 'absolute', top: 10, left: -6, fontSize: 12, fontWeight: '700' },
});
