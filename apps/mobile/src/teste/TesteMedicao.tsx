/**
 * Modo teste de precisão (navegador). A pessoa da ótica digita o código do
 * participante e o pupilômetro; o app mede REPETICOES vezes SEM mostrar os
 * valores (para ninguém corrigir na hora) e guarda tudo para o relatório.
 */
import { useEffect, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CameraMedicao } from '../demo/componentes/camera-medicao';
import { Aviso, Botao, Campo, Cartao, Paragrafo, Rotulo, Tela, Titulo, estilos as base } from '../demo/componentes/ui';
import { cores, espaco } from '../demo/tema';
import { prepararMedicao, type ResultadoSessao } from '../../modules/medicao';
import type { RegistroTeste } from '@oculos/teste-precisao';
import { carregar, exportar, salvar } from './armazenamento';
import {
  detectarSistema,
  montarRegistroTeste,
  nomeArquivo,
  proximoCodigo,
  REPETICOES,
  validarCadastro,
  type Cadastro,
  type CadastroValido,
} from './registros';

type Fase =
  | { tipo: 'cadastro' }
  | { tipo: 'pronto'; cadastro: CadastroValido; feitas: number; falhou?: boolean }
  | { tipo: 'medindo'; cadastro: CadastroValido; feitas: number }
  | { tipo: 'fim'; cadastro: CadastroValido };

const LEITURA_VAZIA = { od: '', oe: '' };

function cadastroNovo(aparelho: string, registros: readonly RegistroTeste[]): Cadastro {
  return {
    participante: proximoCodigo(registros.map((r) => r.participante)),
    aparelho,
    leitura1: LEITURA_VAZIA,
    leitura2: LEITURA_VAZIA,
    consentimento: false,
  };
}

export default function TesteMedicao() {
  if (Platform.OS !== 'web') {
    return (
      <Tela>
        <Titulo>Teste de precisão</Titulo>
        <Paragrafo>Este modo roda no navegador do celular. No app instalado, use o protótipo de medição.</Paragrafo>
      </Tela>
    );
  }
  return <TesteNavegador />;
}

function TesteNavegador() {
  const insets = useSafeAreaInsets();
  const [guardado, setGuardado] = useState(carregar);
  const [fase, setFase] = useState<Fase>({ tipo: 'cadastro' });
  const [cadastro, setCadastro] = useState<Cadastro>(() => cadastroNovo(guardado.aparelho, guardado.registros));
  const [mostrarErros, setMostrarErros] = useState(false);
  const [mensagem, setMensagem] = useState<string | null>(null);

  // Começa a baixar a análise do rosto enquanto a ótica preenche o cadastro.
  useEffect(() => prepararMedicao(), []);

  function atualizarGuardado(novo: typeof guardado) {
    setGuardado(novo);
    salvar(novo);
  }

  async function enviarArquivo() {
    const r = await exportar(guardado.registros, nomeArquivo(guardado.aparelho || 'aparelho', new Date()));
    setMensagem(
      r === 'baixado' ? 'Arquivo baixado.' : r === 'compartilhado' ? 'Arquivo enviado.' : null,
    );
  }

  function apagarTudo() {
    const n = guardado.registros.length;
    if (!globalThis.confirm?.(`Apagar as ${n} medições guardadas neste aparelho? Envie o arquivo antes.`)) return;
    const novo = { ...guardado, registros: [] };
    atualizarGuardado(novo);
    setCadastro(cadastroNovo(novo.aparelho, []));
    setMensagem('Medições apagadas.');
  }

  function comecar() {
    const v = validarCadastro(cadastro);
    if (!v.ok) {
      setMostrarErros(true);
      return;
    }
    setMostrarErros(false);
    setMensagem(null);
    atualizarGuardado({ ...guardado, aparelho: v.valor.aparelho });
    setFase({ tipo: 'pronto', cadastro: v.valor, feitas: 0 });
  }

  function proximoParticipante() {
    setCadastro(cadastroNovo(guardado.aparelho, guardado.registros));
    setFase({ tipo: 'cadastro' });
  }

  if (fase.tipo === 'medindo') {
    const aoConcluir = (resultado: ResultadoSessao) => {
      const registro = montarRegistroTeste({
        cadastro: fase.cadastro,
        resultado,
        tentativa: fase.feitas + 1,
        sistema: detectarSistema(navigator.userAgent),
        data: new Date(),
      });
      if (!registro) {
        setFase({ tipo: 'pronto', cadastro: fase.cadastro, feitas: fase.feitas, falhou: true });
        return;
      }
      atualizarGuardado({ ...guardado, registros: [...guardado.registros, registro] });
      const feitas = fase.feitas + 1;
      setFase(feitas >= REPETICOES ? { tipo: 'fim', cadastro: fase.cadastro } : { tipo: 'pronto', cadastro: fase.cadastro, feitas });
    };
    return (
      <CameraMedicao
        umaRodada
        aoConcluir={aoConcluir}
        aoCancelar={() => setFase({ tipo: 'pronto', cadastro: fase.cadastro, feitas: fase.feitas })}
      />
    );
  }

  if (fase.tipo === 'pronto') {
    const { cadastro: c, feitas } = fase;
    const encerrar = () => {
      if (globalThis.confirm?.(`Encerrar ${c.participante} com ${feitas} de ${REPETICOES} medições?`)) proximoParticipante();
    };
    return (
      <Tela
        rodape={
          <>
            <Botao titulo={`Fazer a medição ${feitas + 1} de ${REPETICOES}`} onPress={() => setFase({ tipo: 'medindo', cadastro: c, feitas })} />
            <Botao titulo="Encerrar este participante" variante="texto" onPress={encerrar} />
          </>
        }
      >
        <View style={{ height: insets.top }} />
        <Rotulo>
          {c.participante} · {c.aparelho}
        </Rotulo>
        <Titulo>
          Medição {feitas + 1} de {REPETICOES}
        </Titulo>
        <Progresso feitas={feitas} />
        {fase.falhou && <Aviso>A última medição não fechou e não foi contada. Faça de novo.</Aviso>}
        <Cartao>
          <Text style={[base.corpo, base.forte]}>Antes de cada medição</Text>
          <Text style={base.corpo}>
            {'• Participante sem óculos, de frente para a luz.\n• O próprio participante segura o celular na altura dos olhos, a 30 cm: o rosto do tamanho do oval.\n• Olhar para a câmera e ficar parado até completar.'}
          </Text>
        </Cartao>
        <Paragrafo suave>
          Os valores medidos não aparecem aqui, de propósito: assim ninguém é tentado a repetir até “acertar”. Eles
          aparecem só no relatório.
        </Paragrafo>
      </Tela>
    );
  }

  if (fase.tipo === 'fim') {
    return (
      <Tela
        rodape={
          <>
            <Botao titulo="Próximo participante" onPress={proximoParticipante} />
            <Botao titulo="Enviar arquivo com tudo" variante="secundario" onPress={enviarArquivo} />
          </>
        }
      >
        <View style={{ height: insets.top }} />
        <View style={{ alignItems: 'center', gap: espaco.sm }}>
          <View style={estiloCheck}>
            <Text style={{ color: '#fff', fontSize: 34, fontWeight: '700' }}>✓</Text>
          </View>
          <Titulo>{fase.cadastro.participante} concluído</Titulo>
          <Paragrafo suave>
            {REPETICOES} medições guardadas neste aparelho. Agora meça o mesmo participante no outro celular, com o
            mesmo código.
          </Paragrafo>
        </View>
        {mensagem && <Aviso tom="sucesso">{mensagem}</Aviso>}
      </Tela>
    );
  }

  const v = validarCadastro(cadastro);
  const participanteNormalizado = cadastro.participante.trim().toUpperCase();
  const repetido = guardado.registros.some(
    (r) => r.participante === participanteNormalizado && r.aparelho === cadastro.aparelho.trim(),
  );
  const participantes = new Set(guardado.registros.map((r) => r.participante)).size;
  const mudar = (parte: Partial<Cadastro>) => setCadastro((c) => ({ ...c, ...parte }));

  return (
    <Tela rodape={<Botao titulo={`Começar as ${REPETICOES} medições`} onPress={comecar} />}>
      <View style={{ height: insets.top }} />
      <Titulo>Teste de precisão</Titulo>

      <Cartao>
        <Rotulo>Guardado neste aparelho</Rotulo>
        <Text style={base.corpo}>
          {guardado.registros.length} medições de {participantes} participante{participantes === 1 ? '' : 's'}
        </Text>
        {guardado.registros.length > 0 && (
          <>
            <Botao titulo="Enviar arquivo com tudo" variante="secundario" onPress={enviarArquivo} />
            <Botao titulo="Apagar tudo" variante="texto" onPress={apagarTudo} />
          </>
        )}
        {mensagem && <Aviso tom="sucesso">{mensagem}</Aviso>}
      </Cartao>

      <Cartao>
        <Rotulo>Participante</Rotulo>
        <View style={{ flexDirection: 'row', gap: espaco.md }}>
          <Campo
            rotulo="Código"
            value={cadastro.participante}
            onChangeText={(t) => mudar({ participante: t })}
            autoCapitalize="characters"
            placeholder="P01"
          />
          <Campo
            rotulo="Aparelho"
            value={cadastro.aparelho}
            onChangeText={(t) => mudar({ aparelho: t })}
            placeholder="ex.: iPhone 14"
          />
        </View>
        {repetido && (
          <Aviso>
            {participanteNormalizado} já tem medições neste aparelho. Continue só se for repetir de propósito.
          </Aviso>
        )}
      </Cartao>

      <Cartao>
        <Rotulo>Pupilômetro (DNP de longe, em mm)</Rotulo>
        <LinhaLeitura titulo="1ª leitura" leitura={cadastro.leitura1} aoMudar={(l) => mudar({ leitura1: l })} />
        <LinhaLeitura titulo="2ª leitura (recomendada)" leitura={cadastro.leitura2} aoMudar={(l) => mudar({ leitura2: l })} />
        <Text style={base.pequeno}>Use os mesmos valores em todos os celulares deste participante.</Text>
      </Cartao>

      <Pressable
        onPress={() => mudar({ consentimento: !cadastro.consentimento })}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: cadastro.consentimento }}
        style={{ flexDirection: 'row', gap: espaco.md, alignItems: 'center' }}
      >
        <View style={[estiloCaixa, cadastro.consentimento && { backgroundColor: cores.primaria, borderColor: cores.primaria }]}>
          {cadastro.consentimento && <Text style={{ color: '#fff', fontWeight: '700' }}>✓</Text>}
        </View>
        <Text style={[base.corpo, { flex: 1 }]}>O participante assinou o termo de consentimento.</Text>
      </Pressable>

      {mostrarErros && !v.ok && <Aviso>{v.erros.join('\n')}</Aviso>}
      <Paragrafo suave>
        Nenhuma foto é guardada. Só os números e o código do participante ficam neste aparelho até você enviar o
        arquivo.
      </Paragrafo>
    </Tela>
  );
}

function LinhaLeitura({
  titulo,
  leitura,
  aoMudar,
}: {
  titulo: string;
  leitura: { od: string; oe: string };
  aoMudar: (l: { od: string; oe: string }) => void;
}) {
  return (
    <View style={{ gap: espaco.xs }}>
      <Text style={[base.pequeno, base.forte]}>{titulo}</Text>
      <View style={{ flexDirection: 'row', gap: espaco.md }}>
        <Campo rotulo="OD (direito)" value={leitura.od} onChangeText={(od) => aoMudar({ ...leitura, od })} inputMode="decimal" placeholder="mm" />
        <Campo rotulo="OE (esquerdo)" value={leitura.oe} onChangeText={(oe) => aoMudar({ ...leitura, oe })} inputMode="decimal" placeholder="mm" />
      </View>
    </View>
  );
}

function Progresso({ feitas }: { feitas: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 6 }}>
      {Array.from({ length: REPETICOES }, (_, i) => (
        <View key={i} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: i < feitas ? cores.primaria : cores.borda }} />
      ))}
    </View>
  );
}

const estiloCheck = {
  width: 64,
  height: 64,
  borderRadius: 32,
  backgroundColor: cores.sucesso,
  alignItems: 'center',
  justifyContent: 'center',
} as const;

const estiloCaixa = {
  width: 26,
  height: 26,
  borderRadius: 6,
  borderWidth: 2,
  borderColor: cores.borda,
  backgroundColor: cores.superficie,
  alignItems: 'center',
  justifyContent: 'center',
} as const;
