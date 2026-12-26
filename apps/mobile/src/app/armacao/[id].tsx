import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { IlustracaoArmacao } from '@/demo/componentes/ilustracao-armacao';
import {
  Botao,
  Cartao,
  Etiqueta,
  LinhaValor,
  Paragrafo,
  Rotulo,
  Separador,
  Tela,
  Titulo,
  estilos as base,
} from '@/demo/componentes/ui';
import { armacao, NIVEIS_LENTE, otica } from '@/demo/dados';
import { useDemo } from '@/demo/estado';
import { formatarPreco, precoLente } from '@/demo/regras';
import { cores, espaco, raio } from '@/demo/tema';

export default function DetalheArmacao() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const a = armacao(id);
  const { iniciarCompra, compra } = useDemo();
  const [corId, setCorId] = useState(a?.cores[0].id);

  if (!a) {
    return (
      <Tela>
        <Titulo>Armação não encontrada</Titulo>
        <Botao titulo="Voltar para a vitrine" onPress={() => router.replace('/')} />
      </Tela>
    );
  }

  const o = otica(a.oticaId);
  const cor = a.cores.find((c) => c.id === corId) ?? a.cores[0];
  const lenteMaisBarata = precoLente(NIVEIS_LENTE[0], o, 1)!;

  return (
    <Tela
      rodape={
        <>
          <Text style={[base.pequeno, { textAlign: 'center' }]}>
            Completo com lentes a partir de {formatarPreco(a.preco + lenteMaisBarata)}
          </Text>
          <Botao
            titulo="Escolher esta armação"
            onPress={() => {
              iniciarCompra(a.id, cor.id);
              router.push(compra.receita ? '/compra/lentes' : '/compra/receita');
            }}
          />
        </>
      }
    >
      <Stack.Screen options={{ title: a.nome }} />
      <Cartao style={{ alignItems: 'center', paddingVertical: espaco.xxl }}>
        <IlustracaoArmacao formato={a.formato} cor={cor.hex} largura={280} />
      </Cartao>

      <View style={{ gap: espaco.xs }}>
        <Text style={base.rotulo}>{a.linha}</Text>
        <Titulo>{a.nome}</Titulo>
        <Text style={[base.subtitulo, { color: cores.primaria }]}>{formatarPreco(a.preco)}</Text>
        <Text style={base.pequeno}>só a armação · em até {o.parcelasSemJuros}x sem juros</Text>
      </View>

      <View style={{ gap: espaco.sm }}>
        <Rotulo>Cor: {cor.nome}</Rotulo>
        <View style={{ flexDirection: 'row', gap: espaco.md }}>
          {a.cores.map((c) => (
            <Pressable
              key={c.id}
              accessibilityLabel={c.nome}
              onPress={() => setCorId(c.id)}
              style={[estilos.cor, c.id === cor.id && estilos.corAtiva]}
            >
              <View style={[estilos.corMiolo, { backgroundColor: c.hex }]} />
            </Pressable>
          ))}
        </View>
      </View>

      <Paragrafo>{a.descricao}</Paragrafo>

      <Cartao>
        <LinhaValor rotulo="Formato" valor={a.formato[0].toUpperCase() + a.formato.slice(1)} />
        <LinhaValor rotulo="Material" valor={a.material} />
        <LinhaValor
          rotulo="Tamanho (lente · ponte · haste)"
          valor={`${a.tamanho.lente} · ${a.tamanho.ponte} · ${a.tamanho.haste}`}
        />
      </Cartao>

      <Cartao>
        <Text style={base.rotulo}>Vendido e produzido por</Text>
        <Text style={[base.subtitulo]}>{o.nome}</Text>
        <Text style={base.pequeno}>{o.endereco}</Text>
        <Separador />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.sm }}>
          <Etiqueta texto={`Produção em ~${o.prazoBaseDias} dias úteis`} tom="primario" />
          <Etiqueta texto="Retirada na loja" />
          {o.freteGratisAcimaDe !== null && (
            <Etiqueta texto={`Frete grátis acima de ${formatarPreco(o.freteGratisAcimaDe)}`} tom="sucesso" />
          )}
        </View>
      </Cartao>
    </Tela>
  );
}

const estilos = StyleSheet.create({
  cor: {
    width: 40,
    height: 40,
    borderRadius: raio.pill,
    padding: 3,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  corAtiva: { borderColor: cores.primaria },
  corMiolo: { flex: 1, borderRadius: raio.pill, borderWidth: 1, borderColor: 'rgba(0,0,0,0.12)' },
});
