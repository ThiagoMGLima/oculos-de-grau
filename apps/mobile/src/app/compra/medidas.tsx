import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import {
  Aviso,
  Botao,
  Campo,
  Cartao,
  Etapas,
  Etiqueta,
  Paragrafo,
  Rotulo,
  Tela,
  Titulo,
  estilos as base,
} from '@/demo/componentes/ui';
import { useDemo } from '@/demo/estado';
import { DNP_MAX, DNP_MIN, dnpValida, formatarMm, lerMm } from '@/demo/regras';
import { espaco } from '@/demo/tema';

const TEXTO_CONFIANCA = { alta: 'Confiança alta', media: 'Confiança média', baixa: 'Confiança baixa' } as const;
const TOM_CONFIANCA = { alta: 'sucesso', media: 'primario', baixa: 'alerta' } as const;
const mm = (d: number) => (d / 10).toFixed(1).replace('.', ',');

export default function TelaMedidas() {
  const { compra, atualizarCompra } = useDemo();
  const medidas = compra.medidas;
  const [editando, setEditando] = useState(false);
  const [dnpOD, setDnpOD] = useState('');
  const [dnpOE, setDnpOE] = useState('');

  function abrirEdicao() {
    setDnpOD(medidas ? mm(medidas.dnpOD) : '');
    setDnpOE(medidas ? mm(medidas.dnpOE) : '');
    setEditando(true);
  }

  if (!compra.armacaoId) return <Redirect href="/" />;

  const od = lerMm(dnpOD);
  const oe = lerMm(dnpOE);
  const erroFaixa = `Entre ${mm(DNP_MIN)} e ${mm(DNP_MAX)} mm`;
  const validas = dnpValida(od) && dnpValida(oe);

  function salvarDigitadas() {
    if (!validas) return;
    const mudou = !medidas || medidas.dnpOD !== od || medidas.dnpOE !== oe;
    atualizarCompra({
      medidas: {
        dnpOD: od,
        dnpOE: oe,
        origem: medidas?.origem ?? 'digitada',
        confianca: medidas?.confianca ?? null,
        alteradaPeloCliente: medidas?.origem === 'app' ? medidas.alteradaPeloCliente || mudou : false,
      },
    });
    setEditando(false);
  }

  const formulario = (
    <Cartao>
      <Rotulo>Distância naso-pupilar (DNP)</Rotulo>
      <View style={{ flexDirection: 'row', gap: espaco.md }}>
        <Campo
          rotulo="OD (direito) em mm"
          value={dnpOD}
          onChangeText={setDnpOD}
          placeholder="31,5"
          inputMode="decimal"
          erro={dnpOD && !dnpValida(od) ? erroFaixa : null}
        />
        <Campo
          rotulo="OE (esquerdo) em mm"
          value={dnpOE}
          onChangeText={setDnpOE}
          placeholder="32,0"
          inputMode="decimal"
          erro={dnpOE && !dnpValida(oe) ? erroFaixa : null}
        />
      </View>
      {medidas?.origem === 'app' && (
        <Text style={base.pequeno}>
          Se você mudar os valores medidos, a ótica é avisada de que eles foram alterados.
        </Text>
      )}
      <Botao titulo="Salvar medidas" variante="secundario" desabilitado={!validas} onPress={salvarDigitadas} />
    </Cartao>
  );

  if (!medidas) {
    return (
      <Tela>
        <Etapas atual="Medidas" />
        <Titulo>Agora, as suas medidas</Titulo>
        <Paragrafo suave>
          Para centralizar as lentes nos seus olhos, a ótica precisa da distância entre o centro do seu nariz e cada
          pupila. Normalmente isso é feito na loja. Aqui, você mede com a câmera do celular em menos de um minuto.
        </Paragrafo>
        <Cartao onPress={() => router.push('/compra/medir')} style={{ alignItems: 'center', paddingVertical: espaco.xl }}>
          <Text style={{ fontSize: 40 }}>🤳</Text>
          <Text style={base.subtitulo}>Medir com a câmera</Text>
          <Text style={base.pequeno}>Recomendado · leva menos de 1 minuto</Text>
        </Cartao>
        {editando ? (
          formulario
        ) : (
          <Botao titulo="Já tenho as minhas medidas" variante="texto" onPress={abrirEdicao} />
        )}
        <Aviso tom="primario">
          Prefere medir pessoalmente? Você pode medir na ótica e informar os valores depois.
        </Aviso>
      </Tela>
    );
  }

  return (
    <Tela rodape={<Botao titulo="Continuar" onPress={() => router.push('/compra/entrega')} />}>
      <Etapas atual="Medidas" />
      <Titulo>Suas medidas</Titulo>
      <Cartao>
        <View style={{ flexDirection: 'row', justifyContent: 'space-around', paddingVertical: espaco.sm }}>
          {(
            [
              ['DNP OD', medidas.dnpOD],
              ['DNP OE', medidas.dnpOE],
              ['DP', medidas.dnpOD + medidas.dnpOE],
            ] as const
          ).map(([rotulo, valor]) => (
            <View key={rotulo} style={{ alignItems: 'center', gap: 2 }}>
              <Text style={base.rotulo}>{rotulo}</Text>
              <Text style={base.titulo}>{formatarMm(valor)}</Text>
            </View>
          ))}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.sm, justifyContent: 'center' }}>
          <Etiqueta
            texto={medidas.origem === 'app' ? 'Medido pelo celular' : 'Informado por você'}
            tom="primario"
          />
          {medidas.confianca && (
            <Etiqueta texto={TEXTO_CONFIANCA[medidas.confianca]} tom={TOM_CONFIANCA[medidas.confianca]} />
          )}
          {medidas.alteradaPeloCliente && <Etiqueta texto="Alterado por você" tom="alerta" />}
        </View>
      </Cartao>

      {medidas.confianca === 'baixa' && (
        <Aviso>A medição oscilou bastante. Recomendamos medir de novo, num lugar bem iluminado.</Aviso>
      )}

      {editando ? formulario : <Botao titulo="Editar valores" variante="texto" onPress={abrirEdicao} />}
      <Botao titulo="Medir de novo" variante="secundario" onPress={() => router.push('/compra/medir')} />
    </Tela>
  );
}
