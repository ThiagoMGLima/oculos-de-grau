import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CamposDnp, textoMm } from '@/demo/componentes/campos-dnp';
import { Aviso, Botao, Cartao, Etiqueta, Paragrafo, Rotulo, Tela, Titulo, estilos as base } from '@/demo/componentes/ui';
import { useDemo } from '@/demo/estado';
import { dnpValida, formatarMm, lerMm } from '@/demo/regras';
import { cores, espaco, LARGURA_MAXIMA, raio } from '@/demo/tema';
import {
  criarSessao,
  MedicaoView,
  PARAMETROS_PADRAO,
  PARAMETROS_WEB,
  prepararMedicao,
  type EstadoSessao,
  type EtapaAbertura,
  type Problema,
  type QuadroBruto,
  type ResultadoMetodo,
  type Sessao,
} from '@medicao';

const MENSAGENS: Record<Problema, string> = {
  sem_rosto: 'Posicione o rosto dentro do oval',
  rosto_virado: 'Olhe reto para a câmera, sem inclinar a cabeça',
  olhos_fechados: 'Mantenha os olhos bem abertos',
  muito_perto: 'Afaste um pouco o celular',
  muito_longe: 'Aproxime um pouco o celular',
  pouca_luz: 'Procure um lugar mais iluminado',
  luz_demais: 'Evite luz forte direto no rosto',
  fora_do_centro: 'Centralize o rosto no oval',
};

const TEXTO_ETAPA: Record<EtapaAbertura, string> = {
  camera: 'Abrindo a câmera…',
  analise: 'Preparando a análise do rosto…',
  analise_lenta: 'Conexão lenta, ainda carregando a análise…',
};

const TEXTO_CONFIANCA = { alta: 'Confiança alta', media: 'Confiança média', baixa: 'Confiança baixa' } as const;
const TOM_CONFIANCA = { alta: 'sucesso', media: 'primario', baixa: 'alerta' } as const;

type Fase = 'instrucoes' | 'medindo' | 'resultado';

export default function TelaMedir() {
  const { atualizarCompra } = useDemo();
  const insets = useSafeAreaInsets();
  const [fase, setFase] = useState<Fase>('instrucoes');
  const [estado, setEstado] = useState<EstadoSessao | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [etapa, setEtapa] = useState<EtapaAbertura>('camera');
  // Muda a cada tentativa, para a câmera ser recriada do zero.
  const [tentativa, setTentativa] = useState(0);
  const [resultado, setResultado] = useState<ResultadoMetodo | null>(null);
  // Valores do resultado, editáveis na própria tela de conclusão.
  const [dnpOD, setDnpOD] = useState('');
  const [dnpOE, setDnpOE] = useState('');
  const sessao = useRef<Sessao | null>(null);
  // ?depurar=1 mostra os números de cada quadro, para calibrar no aparelho.
  const depurar = useLocalSearchParams<{ depurar?: string }>().depurar === '1';
  const [ultimo, setUltimo] = useState<QuadroBruto | null>(null);

  // Começa a baixar a análise do rosto enquanto a pessoa lê as instruções.
  useEffect(() => prepararMedicao(), []);

  const voltar = () => (router.canGoBack() ? router.back() : router.replace('/compra/medidas'));

  function comecar() {
    sessao.current = criarSessao(Platform.OS === 'web' ? PARAMETROS_WEB : PARAMETROS_PADRAO);
    setEstado(null);
    setErro(null);
    setEtapa('camera');
    setTentativa((n) => n + 1);
    setResultado(null);
    setFase('medindo');
  }

  const aoQuadro = useCallback((quadro: QuadroBruto) => {
    const s = sessao.current;
    if (!s) return;
    setUltimo(quadro);
    let novo: EstadoSessao;
    try {
      novo = s.adicionar(quadro);
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
      return;
    }
    setEstado(novo);
    if (novo.concluida) {
      const r = s.resultado();
      const medido = r.profundidade ?? r.iris ?? null;
      sessao.current = null;
      setResultado(medido);
      setDnpOD(medido ? textoMm(medido.dnpOD) : '');
      setDnpOE(medido ? textoMm(medido.dnpOE) : '');
      setFase('resultado');
    }
  }, []);

  const od = lerMm(dnpOD);
  const oe = lerMm(dnpOE);
  const validas = dnpValida(od) && dnpValida(oe);
  const alteradas = !!resultado && validas && (od !== resultado.dnpOD || oe !== resultado.dnpOE);

  function usarMedidas() {
    if (!resultado || !validas) return;
    atualizarCompra({
      medidas: {
        dnpOD: od,
        dnpOE: oe,
        origem: 'app',
        confianca: resultado.confianca,
        alteradaPeloCliente: alteradas,
      },
    });
    voltar();
  }

  if (fase === 'instrucoes') {
    return (
      <Tela
        rodape={
          <>
            <Botao titulo="Começar a medição" onPress={comecar} />
            <Botao titulo="Voltar" variante="texto" onPress={voltar} />
          </>
        }
      >
        <View style={{ height: insets.top }} />
        <Titulo>Antes de começar</Titulo>
        {[
          ['👓', 'Tire os óculos', 'A armação atrapalha a câmera de ver as pupilas.'],
          ['💡', 'Fique num lugar iluminado', 'De frente para a luz, sem sombra no rosto.'],
          ['📱', 'Celular na altura dos olhos', 'Com o braço meio dobrado, a uns 40 cm do rosto.'],
          ['👀', 'Olhe para a câmera', 'Fique parado por alguns segundos até completar.'],
        ].map(([icone, titulo, texto]) => (
          <Cartao key={titulo} style={{ flexDirection: 'row', alignItems: 'center', gap: espaco.lg }}>
            <Text style={{ fontSize: 30 }}>{icone}</Text>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[base.corpo, base.forte]}>{titulo}</Text>
              <Text style={base.pequeno}>{texto}</Text>
            </View>
          </Cartao>
        ))}
        <Paragrafo suave>A imagem do seu rosto é analisada no próprio celular e não é guardada nem enviada.</Paragrafo>
      </Tela>
    );
  }

  if (fase === 'resultado') {
    return (
      <Tela
        rodape={
          <>
            <Botao titulo="Usar estas medidas" onPress={usarMedidas} desabilitado={!resultado || !validas} />
            <Botao titulo="Medir de novo" variante="texto" onPress={comecar} />
          </>
        }
      >
        <View style={{ height: insets.top }} />
        <View style={{ alignItems: 'center', gap: espaco.sm }}>
          <View style={estilos.check}>
            <Text style={{ color: '#fff', fontSize: 34, fontWeight: '700' }}>✓</Text>
          </View>
          <Titulo>Medição concluída</Titulo>
        </View>
        {resultado && (
          <Cartao>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Rotulo>Confira suas medidas</Rotulo>
              <Etiqueta texto={TEXTO_CONFIANCA[resultado.confianca]} tom={TOM_CONFIANCA[resultado.confianca]} />
            </View>
            <CamposDnp od={dnpOD} oe={dnpOE} aoMudarOD={setDnpOD} aoMudarOE={setDnpOE} />
            <View style={estilos.linhaDp}>
              <Text style={base.corpo}>DP (soma das duas)</Text>
              <Text style={[base.corpo, base.forte]}>{validas ? formatarMm(od + oe) : '–'}</Text>
            </View>
            <Text style={base.pequeno}>
              ✏️ Toque num valor para ajustar. Se você já tem as medidas da ótica, pode usá-las aqui.
            </Text>
            {alteradas && (
              <Aviso tom="primario">
                Você alterou o valor medido ({formatarMm(resultado.dnpOD)} / {formatarMm(resultado.dnpOE)}). A ótica
                será avisada e confere antes de produzir as lentes.
              </Aviso>
            )}
          </Cartao>
        )}
        {resultado?.confianca === 'baixa' && (
          <Aviso>A medição oscilou bastante. Tente de novo, parado e num lugar bem iluminado.</Aviso>
        )}
        <Paragrafo suave>
          DNP é a distância do centro do nariz até cada pupila; DP é a soma das duas.
        </Paragrafo>
      </Tela>
    );
  }

  const problema = estado?.problemas[0];
  const ok = !!estado && estado.problemas.length === 0;
  const mensagem = erro
    ? erro
    : !estado
      ? TEXTO_ETAPA[etapa]
      : problema
        ? MENSAGENS[problema]
        : estado.preparo < 1
          ? 'Ótimo! Segure assim…'
          : 'Medindo… continue parado';

  return (
    <View style={estilos.camera}>
      <MedicaoView
        key={tentativa}
        ativa
        malha
        onQuadro={aoQuadro}
        onErro={setErro}
        onEtapa={setEtapa}
        style={StyleSheet.absoluteFill}
      />
      <View pointerEvents="none" style={estilos.guia}>
        <View style={[estilos.oval, { borderColor: ok ? '#5fd39b' : 'rgba(255,255,255,0.85)' }]} />
      </View>

      <View style={[estilos.topo, { paddingTop: insets.top + espaco.md }]}>
        <View style={[estilos.balao, ok && { backgroundColor: 'rgba(30,120,80,0.85)' }]}>
          <Text style={estilos.balaoTexto}>{mensagem}</Text>
        </View>
        {erro && (
          <Pressable onPress={comecar} style={estilos.tentar}>
            <Text style={{ color: cores.primaria, fontSize: 16, fontWeight: '700' }}>Tentar de novo</Text>
          </Pressable>
        )}
      </View>

      {depurar && <Depuracao quadro={ultimo} estado={estado} />}

      <View style={[estilos.base, { paddingBottom: insets.bottom + espaco.lg }]}>
        <View style={estilos.barra}>
          <View style={[estilos.barraCheia, { width: `${Math.round((estado?.progresso ?? 0) * 100)}%` }]} />
        </View>
        <Pressable onPress={() => setFase('instrucoes')} style={estilos.cancelar}>
          <Text style={{ color: '#fff', fontSize: 16, fontWeight: '600' }}>Cancelar</Text>
        </Pressable>
      </View>
    </View>
  );
}

function Depuracao({ quadro, estado }: { quadro: QuadroBruto | null; estado: EstadoSessao | null }) {
  const r = quadro?.rosto;
  const n = (v: number | undefined, casas = 1) => (v === undefined ? '–' : v.toFixed(casas));
  const iris = r ? Math.abs(r.irisOD[2].x - r.irisOD[0].x) : undefined;
  const distancia = r && iris ? (quadro!.intrinsecos.fx * 11.7) / iris : undefined;
  const linhas = [
    `quadro ${quadro?.largura ?? '–'}×${quadro?.altura ?? '–'} fx ${n(quadro?.intrinsecos.fx, 0)} luz ${n(quadro?.luminancia, 2)}`,
    r
      ? `guinada ${n(r.pose.guinada)} arfagem ${n(r.pose.arfagem)} rolagem ${n(r.pose.rolagem)}`
      : 'sem rosto',
    r ? `abertura OD ${n(r.aberturaOD, 2)} OE ${n(r.aberturaOE, 2)} · íris ${n(iris)} px · ~${n(distancia, 0)} mm` : '',
    `problemas: ${estado?.problemas.join(', ') || 'nenhum'} · válidos ${estado?.quadrosValidos ?? 0}`,
  ];
  return (
    <View pointerEvents="none" style={estilos.depuracao}>
      {linhas.map((l, i) => (
        <Text key={i} style={estilos.depuracaoTexto} testID={`depuracao-${i}`}>
          {l}
        </Text>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  depuracao: { position: 'absolute', left: 8, right: 8, top: 120, backgroundColor: 'rgba(0,0,0,0.6)', padding: 8, borderRadius: 8 },
  depuracaoTexto: { color: '#fff', fontSize: 11, fontFamily: 'monospace' },
  camera: { flex: 1, backgroundColor: '#000', width: '100%', maxWidth: LARGURA_MAXIMA, alignSelf: 'center' },
  guia: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  oval: { width: '64%', aspectRatio: 0.74, borderRadius: 999, borderWidth: 3, borderStyle: 'dashed' },
  topo: { position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center', paddingHorizontal: espaco.lg },
  balao: {
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderRadius: raio.pill,
    paddingHorizontal: espaco.lg,
    paddingVertical: espaco.sm + 2,
  },
  balaoTexto: { color: '#fff', fontSize: 16, fontWeight: '600', textAlign: 'center' },
  tentar: {
    marginTop: espaco.md,
    backgroundColor: '#fff',
    borderRadius: raio.pill,
    paddingHorizontal: espaco.xl,
    paddingVertical: espaco.sm + 2,
  },
  base: { position: 'absolute', bottom: 0, left: 0, right: 0, paddingHorizontal: espaco.xl, gap: espaco.md },
  barra: { height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.3)', overflow: 'hidden' },
  barraCheia: { height: '100%', backgroundColor: '#5fd39b', borderRadius: 4 },
  cancelar: { alignSelf: 'center', paddingVertical: espaco.sm, paddingHorizontal: espaco.xl },
  linhaDp: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: espaco.sm,
    borderTopWidth: 1,
    borderTopColor: cores.borda,
  },
  check: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: cores.sucesso,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
